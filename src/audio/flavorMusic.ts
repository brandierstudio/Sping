import type { FlavourId } from '../types';

interface ActiveVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  flavour: FlavourId;
}

/**
 * Single-AudioContext music buffer crossfader with real AnalyserNode spectrum feed.
 * Guarantees at most 2 active voices during rapid flavour switches, monotonic generation
 * tokens against stale async loads, and clean node disconnection on end/dispose.
 */
export class FlavorMusic {
  private generation = 0;
  private live: ActiveVoice[] = [];
  private currentFlavour: FlavourId | null = null;
  readonly analyser: AnalyserNode;
  readonly bus: GainNode;

  constructor(
    readonly ctx: AudioContext,
    master: AudioNode,
  ) {
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.72;

    this.bus = ctx.createGain();
    this.bus.gain.value = 0.78;

    this.analyser.connect(this.bus);
    this.bus.connect(master);
  }

  private fadeOut(v: ActiveVoice, dur = 0.8) {
    const t = this.ctx.currentTime;
    const p = v.gain.gain;
    if (typeof p.cancelAndHoldAtTime === 'function') {
      p.cancelAndHoldAtTime(t);
    } else {
      const old = p.value;
      p.cancelScheduledValues(t);
      p.setValueAtTime(old, t);
    }
    p.linearRampToValueAtTime(0, t + dur);
    try {
      v.source.stop(t + dur + 0.04);
    } catch {
      // source may already have ended
    }
  }

  async switchTo(
    flavour: FlavourId,
    load: () => Promise<AudioBuffer>,
    fadeSec = 0.85,
  ): Promise<boolean> {
    if (this.currentFlavour === flavour && this.live.length > 0 && this.ctx.state === 'running') {
      return true;
    }

    const token = ++this.generation;
    const buffer = await load();
    if (token !== this.generation || this.ctx.state !== 'running') {
      return false;
    }

    // Retain at most one outgoing fading voice during rapid taps
    while (this.live.length > 1) {
      const old = this.live.shift()!;
      try {
        old.source.stop();
      } catch {
        // ignore
      }
      old.source.disconnect();
      old.gain.disconnect();
    }

    for (const v of this.live) {
      this.fadeOut(v, fadeSec);
    }

    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0;

    source.connect(gain);
    gain.connect(this.analyser);

    const voice: ActiveVoice = { source, gain, flavour };
    this.live.push(voice);
    this.currentFlavour = flavour;

    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      this.live = this.live.filter((x) => x !== voice);
    };

    const t = this.ctx.currentTime;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(1, t + fadeSec);
    source.start(t);
    return true;
  }

  setBusGain(target: number, timeConstant = 0.16) {
    const t = this.ctx.currentTime;
    this.bus.gain.cancelScheduledValues(t);
    this.bus.gain.setTargetAtTime(target, t, timeConstant);
  }

  getActiveFlavour(): FlavourId | null {
    return this.currentFlavour;
  }

  stop(fadeSec = 0.22) {
    ++this.generation;
    this.currentFlavour = null;
    for (const v of [...this.live]) {
      this.fadeOut(v, fadeSec);
    }
  }

  dispose() {
    ++this.generation;
    this.currentFlavour = null;
    for (const v of this.live) {
      try {
        v.source.stop();
      } catch {
        // ignore
      }
      v.source.disconnect();
      v.gain.disconnect();
    }
    this.live = [];
    this.analyser.disconnect();
    this.bus.disconnect();
  }
}
