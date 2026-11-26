import type { FlavourId } from '../types';

/**
 * Deterministic original per-flavour music loop renderer using OfflineAudioContext.
 *
 * NOTE: Because no external pre-recorded studio vocal stems are bundled in this workspace,
 * all four tracks are 100% original procedural compositions rendered locally into cached
 * seamless AudioBuffers, using formant-filtered oscillators for the warm wordless hum /
 * melodic vocal-chop timbres (disclosed as synthesized, not human vocal recordings).
 * Zero continuous broadband noise is used anywhere.
 */

const loopCache = new Map<FlavourId, Promise<AudioBuffer>>();

const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

function createShortNoiseBuffer(ctx: BaseAudioContext, seconds = 0.25): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  // Deterministic LCG for reproducible clean transients
  let seed = 133791;
  for (let i = 0; i < len; i++) {
    seed = (seed * 16807) % 2147483647;
    ch[i] = ((seed - 1) / 2147483646) * 2 - 1;
  }
  return buf;
}

function scheduleTone(
  ctx: BaseAudioContext,
  dest: AudioNode,
  t: number,
  midi: number,
  dur: number,
  amp = 0.06,
  type: OscillatorType = 'triangle',
  cutoff = 2400,
) {
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const g = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(hz(midi), t);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoff, t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(260, cutoff * 0.42), t + Math.max(0.08, dur));

  const safeDur = Math.max(0.07, dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(Math.max(0.0002, amp), t + Math.min(0.02, safeDur * 0.22));
  g.gain.exponentialRampToValueAtTime(0.0001, t + safeDur);

  osc.connect(filter);
  filter.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(t + safeDur + 0.02);
}

/**
 * Warm vowel-formant synthesized hum / melodic chop (explicitly synthesized).
 */
function scheduleFormantHum(
  ctx: BaseAudioContext,
  dest: AudioNode,
  t: number,
  midi: number,
  dur: number,
  amp = 0.075,
  vowel: 'oo' | 'ah' | 'ee' = 'oo',
  vibratoHz = 4.9,
) {
  const carrier = ctx.createOscillator();
  const harmonic = ctx.createOscillator();
  const vib = ctx.createOscillator();
  const vibGain = ctx.createGain();
  const mix = ctx.createGain();
  const env = ctx.createGain();

  const baseFreq = hz(midi);
  carrier.type = 'sawtooth';
  carrier.frequency.setValueAtTime(baseFreq, t);
  harmonic.type = 'triangle';
  harmonic.frequency.setValueAtTime(baseFreq * 2, t);

  vib.type = 'sine';
  vib.frequency.setValueAtTime(vibratoHz, t);
  vibGain.gain.setValueAtTime(baseFreq * 0.006, t);
  vib.connect(vibGain);
  vibGain.connect(carrier.frequency);

  const cGain = ctx.createGain();
  cGain.gain.value = 0.72;
  const hGain = ctx.createGain();
  hGain.gain.value = 0.24;

  carrier.connect(cGain);
  harmonic.connect(hGain);
  cGain.connect(mix);
  hGain.connect(mix);

  const formants: Array<[number, number, number]> =
    vowel === 'ah'
      ? [
          [700, 2.2, 0.58],
          [1220, 2.8, 0.3],
          [2450, 3.2, 0.12],
        ]
      : vowel === 'ee'
        ? [
            [360, 2.0, 0.62],
            [1850, 3.0, 0.26],
            [2600, 3.4, 0.12],
          ]
        : [
            [340, 1.8, 0.72],
            [820, 2.2, 0.2],
            [1750, 2.6, 0.08],
          ];

  for (const [freq, q, weight] of formants) {
    const bp = ctx.createBiquadFilter();
    const fg = ctx.createGain();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq, t);
    bp.Q.value = q;
    fg.gain.value = weight;
    mix.connect(bp);
    bp.connect(fg);
    fg.connect(env);
  }

  const safeDur = Math.max(0.14, dur);
  const attack = Math.min(0.075, safeDur * 0.28);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(amp, t + attack);
  env.gain.setValueAtTime(amp * 0.85, t + safeDur * 0.68);
  env.gain.exponentialRampToValueAtTime(0.0001, t + safeDur);
  env.connect(dest);

  carrier.start(t);
  harmonic.start(t);
  vib.start(t);
  carrier.stop(t + safeDur + 0.02);
  harmonic.stop(t + safeDur + 0.02);
  vib.stop(t + safeDur + 0.02);
}

function scheduleKick(
  ctx: BaseAudioContext,
  dest: AudioNode,
  t: number,
  amp = 0.34,
  startHz = 122,
  endHz = 44,
  dur = 0.22,
) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(startHz, t);
  osc.frequency.exponentialRampToValueAtTime(endHz, t + dur * 0.55);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(amp, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(t + dur + 0.015);
}

function scheduleBass(
  ctx: BaseAudioContext,
  dest: AudioNode,
  t: number,
  midi: number,
  dur: number,
  amp = 0.22,
  cutoff = 520,
) {
  const osc = ctx.createOscillator();
  const sub = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const g = ctx.createGain();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(hz(midi), t);
  sub.type = 'sine';
  sub.frequency.setValueAtTime(hz(midi), t);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoff, t);
  filter.frequency.exponentialRampToValueAtTime(165, t + Math.max(0.09, dur));
  filter.Q.value = 1.7;

  const subGain = ctx.createGain();
  subGain.gain.value = 0.55;
  const oscGain = ctx.createGain();
  oscGain.gain.value = 0.45;

  osc.connect(oscGain);
  oscGain.connect(filter);
  sub.connect(subGain);
  subGain.connect(g);
  filter.connect(g);

  const safeDur = Math.max(0.08, dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(amp, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + safeDur);
  g.connect(dest);

  osc.start(t);
  sub.start(t);
  osc.stop(t + safeDur + 0.02);
  sub.stop(t + safeDur + 0.02);
}

function schedulePercHit(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noise: AudioBuffer,
  t: number,
  kind: 'hat' | 'openHat' | 'clap' | 'shaker' | 'brush',
  amp: number,
) {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const filter = ctx.createBiquadFilter();
  const g = ctx.createGain();

  let dur = 0.04;
  if (kind === 'hat') {
    filter.type = 'highpass';
    filter.frequency.value = 7400;
    dur = 0.038;
  } else if (kind === 'openHat') {
    filter.type = 'highpass';
    filter.frequency.value = 6200;
    dur = 0.125;
  } else if (kind === 'clap') {
    filter.type = 'bandpass';
    filter.frequency.value = 1480;
    filter.Q.value = 1.6;
    dur = 0.095;
  } else if (kind === 'shaker') {
    filter.type = 'bandpass';
    filter.frequency.value = 5400;
    filter.Q.value = 2.0;
    dur = 0.055;
  } else {
    filter.type = 'bandpass';
    filter.frequency.value = 3400;
    filter.Q.value = 1.1;
    dur = 0.085;
  }

  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(amp, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  src.connect(filter);
  filter.connect(g);
  g.connect(dest);
  src.start(t, 0, dur + 0.01);
}

function scheduleChordPad(
  ctx: BaseAudioContext,
  dest: AudioNode,
  t: number,
  midis: number[],
  dur: number,
  amp: number,
  cutoff = 1350,
  attack = 0.04,
) {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoff, t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(380, cutoff * 0.55), t + dur);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(amp, t + attack);
  g.gain.setValueAtTime(amp * 0.65, t + dur * 0.65);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  filter.connect(g);
  g.connect(dest);

  for (let i = 0; i < midis.length; i++) {
    const osc = ctx.createOscillator();
    osc.type = i % 2 === 0 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(hz(midis[i]) * (1 + (i - 1.5) * 0.0014), t);
    osc.connect(filter);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }
}

function scheduleMarimbaPluck(
  ctx: BaseAudioContext,
  dest: AudioNode,
  t: number,
  midi: number,
  amp = 0.11,
) {
  const fund = ctx.createOscillator();
  const over = ctx.createOscillator();
  const g1 = ctx.createGain();
  const g2 = ctx.createGain();
  fund.type = 'sine';
  fund.frequency.setValueAtTime(hz(midi), t);
  over.type = 'sine';
  over.frequency.setValueAtTime(hz(midi) * 4, t);

  g1.gain.setValueAtTime(0.0001, t);
  g1.gain.linearRampToValueAtTime(amp, t + 0.004);
  g1.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);

  g2.gain.setValueAtTime(0.0001, t);
  g2.gain.linearRampToValueAtTime(amp * 0.25, t + 0.002);
  g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);

  fund.connect(g1);
  g1.connect(dest);
  over.connect(g2);
  g2.connect(dest);
  fund.start(t);
  over.start(t);
  fund.stop(t + 0.28);
  over.stop(t + 0.06);
}

/**
 * Renders an 8-bar seamless loop per flavour with distinct BPM, harmony, bass,
 * percussion groove, and melodic motif/formant hum.
 */
async function renderFlavorBuffer(flavour: FlavourId, sampleRate: number): Promise<AudioBuffer> {
  const bpm =
    flavour === 'rhubarb'
      ? 112
      : flavour === 'passion'
        ? 120
        : flavour === 'indigo'
          ? 96
          : 88;

  const beat = 60 / bpm;
  const step = beat / 4; // 16th note
  const bars = 8;
  const totalSec = bars * 4 * beat;
  const length = Math.ceil(totalSec * sampleRate);

  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  if (!OfflineCtx) {
    throw new Error('OfflineAudioContext unavailable');
  }

  const ctx = new OfflineCtx(2, length, sampleRate);
  const noise = createShortNoiseBuffer(ctx, 0.25);

  const bus = ctx.createGain();
  bus.gain.value = 0.85;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.knee.value = 16;
  comp.ratio.value = 3.5;
  comp.attack.value = 0.006;
  comp.release.value = 0.16;
  bus.connect(comp);
  comp.connect(ctx.destination);

  // Subtle stereo slap delay for lounge polish
  const delayL = ctx.createDelay(0.6);
  const delayR = ctx.createDelay(0.6);
  delayL.delayTime.value = beat * 0.5;
  delayR.delayTime.value = beat * 0.75;
  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.value = 1800;
  const delayWet = ctx.createGain();
  delayWet.gain.value = flavour === 'indigo' ? 0.22 : 0.13;

  const sendBus = ctx.createGain();
  sendBus.connect(delayFilter);
  delayFilter.connect(delayL);
  delayFilter.connect(delayR);
  const merger = ctx.createChannelMerger(2);
  delayL.connect(merger, 0, 0);
  delayR.connect(merger, 0, 1);
  merger.connect(delayWet);
  delayWet.connect(bus);

  if (flavour === 'rhubarb') {
    // 112 BPM — Playful Nu-Disco in D minor / F major warmth
    // Progression: Dm7 – Bbmaj7 – Fmaj7 – Cadd9
    const chords = [
      [50, 53, 57, 60], // Dm7
      [46, 50, 53, 57], // Bbmaj7
      [53, 57, 60, 64], // Fmaj7
      [48, 52, 55, 62], // Cadd9
    ];
    const bassRoots = [38, 34, 41, 36]; // D2, Bb1, F2, C2
    const motif = [65, 69, 72, 69, 67, 65, 62, 65];
    const motifOffsets = [0, 3, 6, 8, 10, 12, 14, 15];

    for (let bar = 0; bar < bars; bar++) {
      const barStart = bar * 16 * step;
      const chord = chords[bar % 4];
      const root = bassRoots[bar % 4];

      // 4-on-the-floor disco kick + crisp backbeat clap + offbeat open hats
      for (let s = 0; s < 16; s++) {
        const t = barStart + s * step;
        if (s % 4 === 0) scheduleKick(ctx, bus, t, s === 0 ? 0.36 : 0.31, 124, 46, 0.2);
        if (s === 4 || s === 12) schedulePercHit(ctx, bus, noise, t, 'clap', 0.11);
        if (s % 4 === 2) schedulePercHit(ctx, bus, noise, t, 'openHat', 0.065);
        else if (s % 2 === 1) schedulePercHit(ctx, bus, noise, t, 'hat', 0.025);
      }

      // Bouncy octave nu-disco bassline
      const bassSteps: Array<[number, number, number]> = [
        [0, root, 2.2],
        [3, root + 12, 1.4],
        [6, root + 7, 1.8],
        [8, root, 2.0],
        [10, root + 12, 1.4],
        [13, root + 10, 1.4],
        [14, root + 7, 1.6],
      ];
      for (const [s, m, len] of bassSteps) {
        scheduleBass(ctx, bus, barStart + s * step, m, len * step, 0.22, 680);
      }

      // Funky muted disco chord stabs
      for (const [s, len, amp] of [
        [0, 3.2, 0.085],
        [6, 1.8, 0.072],
        [10, 2.0, 0.08],
        [14, 1.5, 0.065],
      ] as Array<[number, number, number]>) {
        scheduleChordPad(ctx, bus, barStart + s * step, chord, len * step, amp, 1850, 0.015);
      }

      // Syncopated warm synth pluck hook on odd bars
      if (bar % 2 === 0) {
        for (let i = 0; i < 4; i++) {
          const m = motif[i];
          const t = barStart + motifOffsets[i] * step;
          scheduleTone(ctx, sendBus, t, m, step * 2.4, 0.068, 'triangle', 2600);
          scheduleTone(ctx, bus, t, m, step * 2.2, 0.055, 'triangle', 2200);
        }
      } else {
        // Warm wordless formant hummed answer phrase
        for (let i = 4; i < 8; i++) {
          const m = motif[i];
          const t = barStart + (motifOffsets[i] - 8) * step;
          scheduleFormantHum(ctx, sendBus, t, m, step * 3.1, 0.085, 'oo', 5.2);
          scheduleFormantHum(ctx, bus, t, m, step * 3.1, 0.075, 'oo', 5.2);
        }
      }
    }
  } else if (flavour === 'passion') {
    // 120 BPM — Energetic Tropical House in A minor
    // Progression: Am7 – Fmaj7 – Cadd9 – G6
    const chords = [
      [57, 60, 64, 67], // Am7
      [53, 57, 60, 64], // Fmaj7
      [48, 52, 55, 62], // Cadd9
      [55, 59, 62, 64], // G6
    ];
    const bassRoots = [45, 41, 36, 43]; // A2, F2, C2, G2
    const motif = [76, 74, 72, 69, 72, 74, 76, 79];

    for (let bar = 0; bar < bars; bar++) {
      const barStart = bar * 16 * step;
      const chord = chords[bar % 4];
      const root = bassRoots[bar % 4];

      for (let s = 0; s < 16; s++) {
        const t = barStart + s * step;
        if (s % 4 === 0) scheduleKick(ctx, bus, t, 0.37, 118, 45, 0.21);
        if (s === 4 || s === 12) schedulePercHit(ctx, bus, noise, t, 'clap', 0.1);
        if (s % 2 === 0) schedulePercHit(ctx, bus, noise, t, 'shaker', s % 4 === 2 ? 0.055 : 0.026);
      }

      // Syncopated tropical house bass
      for (const [s, m, len] of [
        [0, root, 2.8],
        [3, root, 2.2],
        [6, root + 7, 1.8],
        [10, root, 2.6],
        [14, root + 5, 1.6],
      ] as Array<[number, number, number]>) {
        scheduleBass(ctx, bus, barStart + s * step, m, len * step, 0.23, 560);
      }

      // Sunny offbeat chord pads
      scheduleChordPad(ctx, bus, barStart, chord, step * 11, 0.085, 1750, 0.025);
      scheduleChordPad(ctx, bus, barStart + 10 * step, chord, step * 5, 0.07, 1950, 0.02);

      // Sparkling marimba plucks across tropical rhythm
      const marimbaSteps = [0, 3, 6, 8, 11, 14];
      marimbaSteps.forEach((s, idx) => {
        const noteMidi = motif[(bar * 2 + idx) % motif.length];
        const t = barStart + s * step;
        scheduleMarimbaPluck(ctx, bus, t, noteMidi, 0.11);
        scheduleMarimbaPluck(ctx, sendBus, t, noteMidi, 0.075);
      });

      // Short rhythmic melodic vocal-chop formant accents on bars 1, 3, 5, 7
      if (bar % 2 === 1) {
        const chopSteps: Array<[number, number]> = [
          [2, motif[0]],
          [6, motif[2]],
          [10, motif[5]],
          [14, motif[7]],
        ];
        for (const [s, m] of chopSteps) {
          const t = barStart + s * step;
          scheduleFormantHum(ctx, sendBus, t, m, step * 1.9, 0.088, 'ah', 5.6);
          scheduleFormantHum(ctx, bus, t, m, step * 1.9, 0.072, 'ah', 5.6);
        }
      }
    }
  } else if (flavour === 'indigo') {
    // 96 BPM — Dreamy Electronic Lounge in F# minor
    // Progression: F#m7 – Dmaj7 – Aadd9 – E6
    const chords = [
      [54, 57, 61, 64], // F#m7
      [50, 54, 57, 61], // Dmaj7
      [57, 61, 64, 71], // Aadd9
      [52, 56, 59, 61], // E6
    ];
    const bassRoots = [42, 38, 45, 40]; // F#2, D2, A2, E2
    const motif = [69, 73, 76, 78, 76, 73, 71, 69];

    for (let bar = 0; bar < bars; bar++) {
      const barStart = bar * 16 * step;
      const chord = chords[bar % 4];
      const root = bassRoots[bar % 4];

      // Deep velvety lounge kick + soft ghost hats
      for (const s of [0, 6, 10]) {
        scheduleKick(ctx, bus, barStart + s * step, s === 0 ? 0.34 : 0.24, 96, 40, 0.26);
      }
      for (const s of [2, 8, 14]) {
        schedulePercHit(ctx, bus, noise, barStart + s * step, 'hat', 0.028);
      }
      schedulePercHit(ctx, bus, noise, barStart + 12 * step, 'brush', 0.045);

      // Warm sustained sub bass
      scheduleBass(ctx, bus, barStart, root, step * 9.5, 0.21, 360);
      scheduleBass(ctx, bus, barStart + 10 * step, root + 7, step * 5.2, 0.17, 340);

      // Lush airy slow-attack pad
      scheduleChordPad(ctx, bus, barStart, chord, step * 15.2, 0.095, 1180, 0.14);
      scheduleChordPad(ctx, sendBus, barStart, chord, step * 14.5, 0.055, 1280, 0.18);

      // Crystalline bell pluck arpeggio
      const bellNote = motif[bar % motif.length];
      const bellNext = motif[(bar + 2) % motif.length];
      scheduleTone(ctx, sendBus, barStart + 4 * step, bellNote + 12, step * 4.5, 0.055, 'sine', 3600);
      scheduleTone(ctx, sendBus, barStart + 12 * step, bellNext + 12, step * 3.8, 0.045, 'sine', 3200);

      // Airy dreamy vowel hum melody drifting gracefully over bars
      const humNoteA = motif[(bar * 2) % motif.length];
      const humNoteB = motif[(bar * 2 + 1) % motif.length];
      scheduleFormantHum(ctx, sendBus, barStart + 2 * step, humNoteA, step * 6.5, 0.08, 'ee', 4.3);
      scheduleFormantHum(ctx, bus, barStart + 2 * step, humNoteA, step * 6.5, 0.065, 'ee', 4.3);
      scheduleFormantHum(ctx, sendBus, barStart + 10 * step, humNoteB, step * 5.4, 0.07, 'oo', 4.1);
    }
  } else {
    // Cucumber: 88 BPM — Organic Chill House in C major
    // Progression: Cmaj7 – Am7 – Fmaj7 – G6
    const chords = [
      [48, 52, 55, 59], // Cmaj7
      [45, 48, 52, 55], // Am7
      [53, 57, 60, 64], // Fmaj7
      [55, 59, 62, 64], // G6
    ];
    const bassRoots = [36, 45, 41, 43]; // C2, A2, F2, G2
    const motif = [67, 69, 64, 62, 64, 67, 69, 72];

    for (let bar = 0; bar < bars; bar++) {
      const barStart = bar * 16 * step;
      const chord = chords[bar % 4];
      const root = bassRoots[bar % 4];

      // Gentle rounded chill kick + soft brushed shaker rhythm
      for (const s of [0, 8]) {
        scheduleKick(ctx, bus, barStart + s * step, 0.3, 98, 44, 0.24);
      }
      for (const s of [4, 12]) {
        schedulePercHit(ctx, bus, noise, barStart + s * step, 'brush', 0.052);
      }
      for (const s of [2, 6, 10, 14]) {
        schedulePercHit(ctx, bus, noise, barStart + s * step, 'shaker', 0.024);
      }

      // Relaxed warm organic bass
      scheduleBass(ctx, bus, barStart, root, step * 7.5, 0.2, 420);
      scheduleBass(ctx, bus, barStart + 8 * step, root + 7, step * 6.5, 0.17, 380);

      // Gentle warm pad + acoustic-like plucked arpeggio
      scheduleChordPad(ctx, bus, barStart, chord, step * 14.5, 0.08, 1250, 0.08);

      const pluckPattern = [0, 3, 6, 10, 13];
      pluckPattern.forEach((s, idx) => {
        const m = chord[idx % chord.length] + 12;
        const t = barStart + s * step;
        scheduleTone(ctx, bus, t, m, step * 2.8, 0.068, 'triangle', 1950);
        scheduleTone(ctx, sendBus, t, m, step * 2.8, 0.042, 'sine', 2400);
      });

      // Soft comforting breathy hummed motif
      const humA = motif[(bar * 2) % motif.length];
      const humB = motif[(bar * 2 + 1) % motif.length];
      scheduleFormantHum(ctx, bus, barStart + 1 * step, humA, step * 6.2, 0.072, 'oo', 4.4);
      scheduleFormantHum(ctx, sendBus, barStart + 1 * step, humA, step * 6.2, 0.055, 'oo', 4.4);
      scheduleFormantHum(ctx, bus, barStart + 9 * step, humB, step * 5.8, 0.068, 'oo', 4.4);
    }
  }

  const rendered = await ctx.startRendering();

  // Ultra-short 12ms edge de-click fade so loop boundary is 100% click-free
  const fadeSamples = Math.min(Math.floor(sampleRate * 0.012), Math.floor(rendered.length * 0.05));
  for (let c = 0; c < rendered.numberOfChannels; c++) {
    const data = rendered.getChannelData(c);
    for (let i = 0; i < fadeSamples; i++) {
      const w = i / fadeSamples;
      data[i] *= w;
      data[data.length - 1 - i] *= w;
    }
  }

  return rendered;
}

export function getFlavorLoopBuffer(
  flavour: FlavourId,
  sampleRate: number,
): Promise<AudioBuffer> {
  const existing = loopCache.get(flavour);
  if (existing) return existing;

  const promise = renderFlavorBuffer(flavour, sampleRate).catch((err) => {
    loopCache.delete(flavour);
    throw err;
  });
  loopCache.set(flavour, promise);
  return promise;
}
