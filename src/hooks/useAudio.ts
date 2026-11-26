import { useCallback } from 'react';
import { getCachedCanOpenBuffer, preloadCanOpeningAudio } from '../audio/canOpeningAudio';
import { FlavorMusic } from '../audio/flavorMusic';
import { getFlavorLoopBuffer } from '../audio/originalLoops';
import { useExperienceStore } from '../store/experienceStore';
import type { FlavourId } from '../types';

export interface MusicBands {
  bass: number;
  mid: number;
  treble: number;
  energy: number;
  bars: [number, number, number, number, number, number, number];
}

export function createEmptyMusicBands(): MusicBands {
  return {
    bass: 0,
    mid: 0,
    treble: 0,
    energy: 0,
    bars: [0, 0, 0, 0, 0, 0, 0],
  };
}

/** Smooth click-free bus ramp helper (V7.1 dual-bus specification) */
function rampBus(ctx: AudioContext, bus: GainNode, enabled: boolean, volume: number, durSec = 0.08) {
  const t = ctx.currentTime;
  const g = bus.gain;
  if (typeof g.cancelAndHoldAtTime === 'function') {
    g.cancelAndHoldAtTime(t);
  } else {
    const current = g.value;
    g.cancelScheduledValues(t);
    g.setValueAtTime(current, t);
  }
  g.linearRampToValueAtTime(enabled ? volume : 0, t + durSec);
}

/**
 * Authoritative single-AudioContext engine for Sprig V7.1:
 * - ZERO continuous ambient noise or idle hiss.
 * - Independent dual gain buses:
 *     1) sfxGain -> masterGain -> compressor -> destination (finite interaction SFX)
 *     2) FlavorMusic -> musicAnalyser -> musicBus -> masterGain (4 original flavour loops)
 * - Commercial can-opening sound preloaded via OfflineAudioContext & played independently of music ON/OFF.
 */
class ExperienceAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private flavorMusic: FlavorMusic | null = null;

  private freqBins: Uint8Array<ArrayBuffer> | null = null;
  private activeSfxNodes = new Set<{ stop: () => void; disconnect: () => void }>();

  private musicPlaying = false;
  private visibilityPaused = false;
  private heroOffscreenPaused = false;
  private cartDucked = false;
  private musicGen = 0;

  // Per-event rate-limit timestamps (ms)
  private lastIceClinkAt = 0;
  private lastSloshAt = 0;
  private lastFizzTapAt = 0;
  private lastClickAt = 0;
  private lastCanOpenAt = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -12;
      compressor.knee.value = 16;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.16;

      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.92;

      const sfxGain = ctx.createGain();
      const sfxOn = useExperienceStore.getState().soundEnabled;
      sfxGain.gain.value = sfxOn ? 0.86 : 0;

      const flavorMusic = new FlavorMusic(ctx, masterGain);

      sfxGain.connect(masterGain);
      masterGain.connect(compressor);
      compressor.connect(ctx.destination);

      this.compressor = compressor;
      this.masterGain = masterGain;
      this.sfxGain = sfxGain;
      this.flavorMusic = flavorMusic;
      this.freqBins = new Uint8Array(new ArrayBuffer(flavorMusic.analyser.frequencyBinCount));

      // Short finite noise buffer used ONLY inside finite transient envelopes (splash, slosh, fizz pop)
      const length = Math.floor(ctx.sampleRate * 1.5);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;

      // Proactively preload the commercial can-opening buffer at this exact context sampleRate
      void preloadCanOpeningAudio(ctx.sampleRate);
    }

    return this.ctx;
  }

  private async resumeContext(): Promise<AudioContext | null> {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return null;
      }
    }
    return ctx;
  }

  private jitter(spread = 0.04): number {
    return 1 + (Math.random() * 2 - 1) * spread;
  }

  private trackSource(src: AudioScheduledSourceNode, extraNodes: AudioNode[]) {
    const handle = {
      stop: () => {
        try {
          src.stop();
        } catch {
          // ignore
        }
      },
      disconnect: () => {
        try {
          src.disconnect();
        } catch {
          // ignore
        }
        for (const n of extraNodes) {
          try {
            n.disconnect();
          } catch {
            // ignore
          }
        }
      },
    };
    this.activeSfxNodes.add(handle);
    src.onended = () => {
      handle.disconnect();
      this.activeSfxNodes.delete(handle);
    };
  }

  /**
   * Must be invoked synchronously inside a user tap, click, pointerdown, or keydown gesture
   * so iOS Safari, Android Chrome, and desktop browsers unlock AudioContext immediately.
   */
  public unlock() {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      void preloadCanOpeningAudio(ctx.sampleRate);
    } catch {
      // Never block interaction if audio fails to initialize
    }
  }

  /** Preload offline-rendered can-opening audio buffers without starting playback */
  public preloadOpeningAssets() {
    try {
      const sr = this.ctx?.sampleRate ?? 44100;
      void preloadCanOpeningAudio(sr);
      if (sr !== 48000) {
        void preloadCanOpeningAudio(48000);
      }
    } catch {
      // ignore
    }
  }

  /** Immediately stop all finite active SFX (used on mute or intro skip) */
  public cancelActiveSfx() {
    for (const h of [...this.activeSfxNodes]) {
      h.stop();
      h.disconnect();
    }
    this.activeSfxNodes.clear();
  }

  public setSfxMuted(muted: boolean) {
    if (muted) {
      this.cancelActiveSfx();
    }
    if (this.ctx && this.sfxGain) {
      rampBus(this.ctx, this.sfxGain, !muted, 0.86, 0.06);
    }
  }

  /** Gently ducks After Hours music volume when the cart/fridge drawer opens */
  public setCartDucking(isCartOpen: boolean) {
    this.cartDucked = isCartOpen;
    if (!this.flavorMusic || !this.musicPlaying) return;
    this.flavorMusic.setBusGain(isCartOpen ? 0.24 : 0.78, 0.16);
  }

  /**
   * Smoothly pause After Hours music when hero leaves viewport
   * so no hidden audio plays while browsing below-the-fold sections.
   */
  public setHeroInView(inView: boolean) {
    if (!this.musicPlaying) {
      this.heroOffscreenPaused = false;
      return;
    }
    if (!inView && !this.heroOffscreenPaused) {
      this.heroOffscreenPaused = true;
      this.flavorMusic?.stop(0.35);
      useExperienceStore.getState().setAfterHoursActive(false);
      this.musicPlaying = false;
    }
  }

  public setVisibilityPaused(hidden: boolean) {
    this.visibilityPaused = hidden;
    if (!this.ctx) return;

    if (hidden) {
      if (this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    } else {
      const needsAudio =
        this.musicPlaying || useExperienceStore.getState().soundEnabled;
      if (needsAudio && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
  }

  // ---------------------------------------------------------------------------
  // FOUR DISTINCT ORIGINAL PER-FLAVOUR AFTER HOURS MUSIC TRACKS
  // ---------------------------------------------------------------------------

  public async startAfterHours(flavour: FlavourId): Promise<boolean> {
    const myGen = ++this.musicGen;
    const ctx = await this.resumeContext();
    if (!ctx || !this.flavorMusic) return false;
    if (myGen !== this.musicGen) return false;

    this.heroOffscreenPaused = false;
    this.flavorMusic.setBusGain(this.cartDucked ? 0.24 : 0.78, 0.08);

    const ok = await this.flavorMusic.switchTo(
      flavour,
      () => getFlavorLoopBuffer(flavour, ctx.sampleRate),
      0.55,
    );
    if (!ok || myGen !== this.musicGen) return false;

    this.musicPlaying = true;
    return true;
  }

  /**
   * Crossfades seamlessly (0.85s) to the newly committed flavour's original composition
   * ONLY if After Hours is actively playing. Normal mode never starts music on flavour switch.
   */
  public async switchAfterHoursFlavour(flavour: FlavourId): Promise<void> {
    if (!this.musicPlaying || this.visibilityPaused) return;
    const ctx = this.ctx;
    if (!ctx || !this.flavorMusic || ctx.state !== 'running') return;
    if (this.flavorMusic.getActiveFlavour() === flavour) return;

    try {
      await this.flavorMusic.switchTo(
        flavour,
        () => getFlavorLoopBuffer(flavour, ctx.sampleRate),
        0.85,
      );
    } catch {
      // Non-blocking error; keep UI responsive
    }
  }

  public stopAfterHours() {
    this.musicGen++;
    this.musicPlaying = false;
    this.heroOffscreenPaused = false;
    this.flavorMusic?.stop(0.24);
  }

  public isMusicPlaying(): boolean {
    return this.musicPlaying && !this.visibilityPaused && !this.heroOffscreenPaused;
  }

  public sampleMusicBands(out: MusicBands): MusicBands {
    if (
      !this.isMusicPlaying() ||
      !this.ctx ||
      !this.flavorMusic ||
      !this.freqBins
    ) {
      out.bass = 0;
      out.mid = 0;
      out.treble = 0;
      out.energy = 0;
      for (let i = 0; i < 7; i++) out.bars[i] = 0;
      return out;
    }

    const analyser = this.flavorMusic.analyser;
    analyser.getByteFrequencyData(this.freqBins);
    const binHz = this.ctx.sampleRate / analyser.fftSize;
    const maxBin = this.freqBins.length - 1;

    const avgRange = (minHz: number, maxHz: number): number => {
      const start = Math.max(0, Math.ceil(minHz / binHz));
      const end = Math.min(maxBin, Math.floor(maxHz / binHz));
      if (end < start) return 0;
      let sum = 0;
      for (let i = start; i <= end; i++) {
        sum += this.freqBins![i];
      }
      return sum / ((end - start + 1) * 255);
    };

    const bass = avgRange(40, 160);
    const mid = avgRange(160, 2200);
    const treble = avgRange(2200, 6500);

    out.bass = bass;
    out.mid = mid;
    out.treble = treble;
    out.energy = Math.min(1, bass * 0.55 + mid * 0.3 + treble * 0.15);

    out.bars[0] = avgRange(40, 95);
    out.bars[1] = avgRange(95, 190);
    out.bars[2] = avgRange(190, 380);
    out.bars[3] = avgRange(380, 780);
    out.bars[4] = avgRange(780, 1650);
    out.bars[5] = avgRange(1650, 3600);
    out.bars[6] = avgRange(3600, 7200);

    return out;
  }

  // ---------------------------------------------------------------------------
  // FINITE EVENT SFX (SILENT WHEN IDLE — ZERO CONTINUOUS HISS)
  // ---------------------------------------------------------------------------

  /**
   * Commercial-grade interactive beverage can-opening SFX:
   * - Plays preloaded offline-rendered buffer (metallic pull-ring click -> score-line crack
   *   + hollow can cavity pop -> short pressurized CO2 carbonation release fading to 0 within 0.35s).
   * - Strictly honors soundEnabled mute preference, completely independent of music ON/OFF.
   * - Duplicate-playback guarded, zero continuous hiss, graceful fallback if buffer not yet ready.
   */
  public playCanOpen(delaySec = 0) {
    try {
      if (!useExperienceStore.getState().soundEnabled) return;

      const nowMs = performance.now();
      if (nowMs - this.lastCanOpenAt < 360) return;
      this.lastCanOpenAt = nowMs;

      const ctx = this.ensureContext();
      if (!ctx || !this.sfxGain) return;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      const startAt = ctx.currentTime + Math.max(0, delaySec);
      const preloaded = getCachedCanOpenBuffer(ctx.sampleRate);

      if (preloaded) {
        const src = ctx.createBufferSource();
        src.buffer = preloaded;
        src.playbackRate.value = this.jitter(0.022);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.9, startAt);
        src.connect(gain);
        gain.connect(this.sfxGain);
        this.trackSource(src, [gain]);
        src.start(startAt);
        return;
      }

      // Immediate zero-latency live fallback if preloaded buffer is still rendering
      void preloadCanOpeningAudio(ctx.sampleRate);
      if (!this.noiseBuffer) return;

      const p = this.jitter(0.025);

      // 1. Crisp metallic pull-ring detent click (0.00s)
      const clickOsc = ctx.createOscillator();
      const clickBp = ctx.createBiquadFilter();
      const clickGain = ctx.createGain();
      clickOsc.type = 'triangle';
      clickOsc.frequency.setValueAtTime(2420 * p, startAt);
      clickOsc.frequency.exponentialRampToValueAtTime(1240 * p, startAt + 0.032);
      clickBp.type = 'bandpass';
      clickBp.frequency.value = 2300;
      clickBp.Q.value = 2.0;
      clickGain.gain.setValueAtTime(0.0001, startAt);
      clickGain.gain.linearRampToValueAtTime(0.24, startAt + 0.002);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.038);
      clickOsc.connect(clickBp);
      clickBp.connect(clickGain);
      clickGain.connect(this.sfxGain);
      this.trackSource(clickOsc, [clickBp, clickGain]);
      clickOsc.start(startAt);
      clickOsc.stop(startAt + 0.045);

      // 2. Aluminum seal crack + hollow can cavity pop (0.055s)
      const crackT = startAt + 0.055;
      const bodyOsc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      bodyOsc.type = 'sine';
      bodyOsc.frequency.setValueAtTime(360 * p, crackT);
      bodyOsc.frequency.exponentialRampToValueAtTime(210 * p, crackT + 0.055);
      bodyGain.gain.setValueAtTime(0.0001, crackT);
      bodyGain.gain.linearRampToValueAtTime(0.22, crackT + 0.003);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, crackT + 0.068);
      bodyOsc.connect(bodyGain);
      bodyGain.connect(this.sfxGain);
      this.trackSource(bodyOsc, [bodyGain]);
      bodyOsc.start(crackT);
      bodyOsc.stop(crackT + 0.075);

      // 3. Finite short pressurized CO2 release (0.065s -> 0.34s, decays to exact 0)
      const fizzT = startAt + 0.065;
      const fizz = ctx.createBufferSource();
      fizz.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1450;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(6000 * p, fizzT);
      bp.frequency.exponentialRampToValueAtTime(2200 * p, fizzT + 0.27);
      bp.Q.value = 1.25;

      const fizzGain = ctx.createGain();
      fizzGain.gain.setValueAtTime(0.0001, fizzT);
      fizzGain.gain.linearRampToValueAtTime(0.26, fizzT + 0.016);
      fizzGain.gain.exponentialRampToValueAtTime(0.0001, fizzT + 0.27);
      fizzGain.gain.linearRampToValueAtTime(0, fizzT + 0.28);

      fizz.connect(hp);
      hp.connect(bp);
      bp.connect(fizzGain);
      fizzGain.connect(this.sfxGain);
      this.trackSource(fizz, [hp, bp, fizzGain]);
      fizz.start(fizzT, 0.12, 0.29);
    } catch {
      // Never interrupt opening animation if audio playback fails
    }
  }

  public playClick() {
    const nowMs = performance.now();
    if (nowMs - this.lastClickAt < 45) return;
    this.lastClickAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const p = this.jitter(0.04);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620 * p, now);
    osc.frequency.exponentialRampToValueAtTime(250 * p, now + 0.04);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.068 * this.jitter(0.05), now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    this.trackSource(osc, [gain]);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playCanDrop() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const p = this.jitter(0.04);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(410 * p, now);
    osc.frequency.exponentialRampToValueAtTime(680 * p, now + 0.038);
    osc.frequency.exponentialRampToValueAtTime(325 * p, now + 0.1);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.088, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    this.trackSource(osc, [gain]);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playLiquidCover() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || !this.sfxGain) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(760, now + 0.24);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.56);
    filter.Q.value = 1.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    this.trackSource(src, [filter, gain]);
    src.start(now, Math.random() * 0.5, 0.62);
  }

  public playSplash(intensity = 1) {
    try {
      const ctx = this.ensureContext();
      if (!ctx || !this.noiseBuffer || !this.sfxGain) return;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});

      const now = ctx.currentTime;
      const clamped = Math.min(1.25, Math.max(0.25, intensity));
      const p = this.jitter(0.04);

      // 1. Sub-surface plunge cavity thump
      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(168 * p, now);
      subOsc.frequency.exponentialRampToValueAtTime(48 * p, now + 0.22);
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.linearRampToValueAtTime(0.22 * clamped, now + 0.01);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      subOsc.connect(subGain);
      subGain.connect(this.sfxGain);
      this.trackSource(subOsc, [subGain]);
      subOsc.start(now);
      subOsc.stop(now + 0.28);

      // 2. Primary wet liquid splash body (clean finite decay <= 0.44s)
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1850 * p, now);
      filter.frequency.exponentialRampToValueAtTime(480 * p, now + 0.38);
      filter.Q.value = 1.35;

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.linearRampToValueAtTime(0.22 * clamped, now + 0.018);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);
      noiseGain.gain.linearRampToValueAtTime(0, now + 0.45);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(this.sfxGain);
      this.trackSource(noise, [filter, noiseGain]);
      noise.start(now, Math.random() * 0.6, 0.48);

      // 3. Crisp bright surface spray crown (very short 0.19s sparkle)
      const spray = ctx.createBufferSource();
      spray.buffer = this.noiseBuffer;
      const sprayBp = ctx.createBiquadFilter();
      sprayBp.type = 'bandpass';
      sprayBp.frequency.setValueAtTime(4200 * p, now + 0.01);
      sprayBp.frequency.exponentialRampToValueAtTime(1600 * p, now + 0.2);
      sprayBp.Q.value = 1.6;
      const sprayGain = ctx.createGain();
      sprayGain.gain.setValueAtTime(0.0001, now + 0.01);
      sprayGain.gain.linearRampToValueAtTime(0.1 * clamped, now + 0.025);
      sprayGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      spray.connect(sprayBp);
      sprayBp.connect(sprayGain);
      sprayGain.connect(this.sfxGain);
      this.trackSource(spray, [sprayBp, sprayGain]);
      spray.start(now + 0.01, Math.random() * 0.5, 0.22);

      // 4. Natural ascending water droplet plinks
      const droplets = Math.round(4 * clamped);
      for (let i = 0; i < droplets; i++) {
        const t = now + 0.075 + Math.random() * 0.26;
        const dropOsc = ctx.createOscillator();
        const dropGain = ctx.createGain();
        const baseFreq = (640 + Math.random() * 820) * p;
        dropOsc.type = 'sine';
        dropOsc.frequency.setValueAtTime(baseFreq, t);
        dropOsc.frequency.exponentialRampToValueAtTime(baseFreq * 1.68, t + 0.048);
        dropGain.gain.setValueAtTime(0.0001, t);
        dropGain.gain.linearRampToValueAtTime(0.03 * clamped, t + 0.004);
        dropGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.056);
        dropOsc.connect(dropGain);
        dropGain.connect(this.sfxGain);
        this.trackSource(dropOsc, [dropGain]);
        dropOsc.start(t);
        dropOsc.stop(t + 0.065);
      }
    } catch {
      // ignore audio failures
    }
  }

  public playIceClink(strength = 0.8) {
    const nowMs = performance.now();
    if (nowMs - this.lastIceClinkAt < 220) return;
    this.lastIceClinkAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const clamped = Math.min(1.1, Math.max(0.25, strength));
    const p = this.jitter(0.05);

    const partials = [
      { freq: 2680 * p, amp: 0.036, dur: 0.085 },
      { freq: 4180 * p, amp: 0.022, dur: 0.068 },
      { freq: 5820 * p, amp: 0.014, dur: 0.048 },
    ];
    partials.forEach((part, idx) => {
      const t = now + idx * 0.006;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(part.freq, t);
      osc.frequency.exponentialRampToValueAtTime(part.freq * 0.985, t + part.dur);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(part.amp * clamped, t + 0.0025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + part.dur);

      osc.connect(gain);
      gain.connect(this.sfxGain!);
      this.trackSource(osc, [gain]);
      osc.start(t);
      osc.stop(t + part.dur + 0.015);
    });
  }

  /**
   * Physics-coupled continuous liquid sloshing triggered during hero can drag/tilt/rotation
   * while the can is touching water (V7.1 Section 5 cooldown = 0.28s).
   */
  public onCanMotion(speed: number, touchingWater: boolean) {
    if (!useExperienceStore.getState().soundEnabled || !touchingWater || speed < 0.45) return;
    const nowMs = performance.now();
    if (nowMs - this.lastSloshAt < 280) return;
    const strength = Math.min(1.0, Math.max(0.24, (speed - 0.45) / 2.8 + 0.25));
    this.playSlosh(strength);
  }

  public playSlosh(strength = 0.7) {
    const nowMs = performance.now();
    if (nowMs - this.lastSloshAt < 240) return;
    this.lastSloshAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || !this.sfxGain) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const clamped = Math.min(1.1, Math.max(0.2, strength));
    const p = this.jitter(0.04);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(460 * p, now);
    bp.frequency.exponentialRampToValueAtTime(1020 * p, now + 0.11);
    bp.frequency.exponentialRampToValueAtTime(310 * p, now + 0.28);
    bp.Q.value = 2.0;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.1 * clamped, now + 0.036);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxGain);
    this.trackSource(src, [bp, gain]);
    src.start(now, Math.random() * 0.6, 0.34);
  }

  public playFizzTap() {
    const nowMs = performance.now();
    if (nowMs - this.lastFizzTapAt < 220) return;
    this.lastFizzTapAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || !this.sfxGain) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 4200;
    bp.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.04, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxGain);
    this.trackSource(src, [bp, gain]);
    src.start(now, Math.random() * 0.6, 0.2);
  }

  public playBubbles(durationSec = 0.55) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const count = 6;
    for (let i = 0; i < count; i++) {
      const start = now + Math.random() * durationSec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const f0 = (340 + Math.random() * 620) * this.jitter(0.04);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, start);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.95, start + 0.05);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.02, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.06);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      this.trackSource(osc, [gain]);
      osc.start(start);
      osc.stop(start + 0.068);
    }
  }

  /** Restrained 3-note chime on successful demo checkout (no noisy hiss) */
  public playCheckout() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.065, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.44);

      osc.connect(gain);
      gain.connect(this.sfxGain!);
      this.trackSource(osc, [gain]);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }
}

export const audioEngine = new ExperienceAudioEngine();

export function useAudio() {
  const soundEnabled = useExperienceStore((s) => s.soundEnabled);
  const afterHoursActive = useExperienceStore((s) => s.afterHoursActive);
  const afterHoursPending = useExperienceStore((s) => s.afterHoursPending);
  const afterHoursError = useExperienceStore((s) => s.afterHoursError);
  const toggleSoundStore = useExperienceStore((s) => s.toggleSound);

  const playClick = useCallback(() => {
    if (!useExperienceStore.getState().soundEnabled) return;
    audioEngine.playClick();
  }, []);

  const playCanDrop = useCallback(() => {
    if (!useExperienceStore.getState().soundEnabled) return;
    audioEngine.playCanDrop();
  }, []);

  const playCanOpen = useCallback(() => {
    if (!useExperienceStore.getState().soundEnabled) return;
    audioEngine.playCanOpen();
  }, []);

  const playSplash = useCallback((intensity = 1) => {
    if (!useExperienceStore.getState().soundEnabled) return;
    audioEngine.playSplash(intensity);
  }, []);

  const playIceClink = useCallback((strength = 0.8) => {
    if (!useExperienceStore.getState().soundEnabled) return;
    audioEngine.playIceClink(strength);
  }, []);

  const playSlosh = useCallback((strength = 0.7) => {
    if (!useExperienceStore.getState().soundEnabled) return;
    audioEngine.playSlosh(strength);
  }, []);

  const playBubbles = useCallback((duration = 0.55) => {
    if (!useExperienceStore.getState().soundEnabled) return;
    audioEngine.playBubbles(duration);
  }, []);

  const playCheckout = useCallback(() => {
    if (!useExperienceStore.getState().soundEnabled) return;
    audioEngine.playCheckout();
  }, []);

  const handleToggleSound = useCallback(() => {
    const next = !useExperienceStore.getState().soundEnabled;
    toggleSoundStore();
    if (next) {
      audioEngine.unlock();
      audioEngine.setSfxMuted(false);
      audioEngine.playClick();
    } else {
      audioEngine.setSfxMuted(true);
    }
  }, [toggleSoundStore]);

  const toggleAfterHours = useCallback(async () => {
    const store = useExperienceStore.getState();

    if (store.afterHoursActive || store.afterHoursPending) {
      audioEngine.stopAfterHours();
      store.setAfterHoursPending(false);
      store.setAfterHoursActive(false);
      store.setAfterHoursError(null);
      if (store.soundEnabled) {
        audioEngine.playClick();
      }
      return;
    }

    store.setAfterHoursError(null);
    store.setAfterHoursPending(true);
    // Unlock audio context synchronously inside click gesture before async offline render
    audioEngine.unlock();

    try {
      const ok = await audioEngine.startAfterHours(store.displayedFlavour);
      if (!ok) {
        store.setAfterHoursPending(false);
        store.setAfterHoursActive(false);
        store.setAfterHoursError('Audio unavailable in this browser');
        return;
      }
      store.setAfterHoursPending(false);
      store.setAfterHoursActive(true);
    } catch {
      store.setAfterHoursPending(false);
      store.setAfterHoursActive(false);
      store.setAfterHoursError('Tap again to enable audio');
    }
  }, []);

  return {
    soundEnabled,
    afterHoursActive,
    afterHoursPending,
    afterHoursError,
    toggleSound: handleToggleSound,
    toggleAfterHours,
    playClick,
    playCanDrop,
    playCanOpen,
    playSplash,
    playIceClink,
    playSlosh,
    playBubbles,
    playCheckout,
  };
}
