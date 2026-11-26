/**
 * Commercial-grade procedural beverage can-opening sound pre-rendered offline
 * via OfflineAudioContext (zero network latency, zero external licensing issues,
 * zero continuous hiss, guaranteed clip-free finite 0.36s envelope).
 *
 * Acoustic stages synchronized to CanLidRig pull-tab kinematics:
 *  1) 0.000s - 0.048s : Crisp metallic pull-ring detent click (aluminum plate partials)
 *  2) 0.056s - 0.132s : Pressurized aluminum score-line fracture pop + hollow can resonance
 *  3) 0.068s - 0.348s : Short pressurized CO2 carbonation release fading smoothly to 0.0
 */

const bufferCache = new Map<number, AudioBuffer>();
const inflightCache = new Map<number, Promise<AudioBuffer | null>>();

function createDeterministicNoise(length: number, seedInit = 13371): Float32Array {
  const out = new Float32Array(length);
  let s = seedInit;
  for (let i = 0; i < length; i++) {
    s = (s * 16807) % 2147483647;
    out[i] = ((s - 1) / 2147483646) * 2 - 1;
  }
  return out;
}

async function renderCanOpenBuffer(sampleRate: number): Promise<AudioBuffer | null> {
  if (typeof window === 'undefined') return null;

  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (!OfflineCtx) return null;

  const durationSec = 0.4;
  const frameCount = Math.ceil(sampleRate * durationSec);
  const offline = new OfflineCtx(2, frameCount, sampleRate);

  const noiseBuf = offline.createBuffer(2, frameCount, sampleRate);
  noiseBuf.getChannelData(0).set(createDeterministicNoise(frameCount, 48271));
  noiseBuf.getChannelData(1).set(createDeterministicNoise(frameCount, 91373));

  const master = offline.createGain();
  master.gain.value = 0.92;
  master.connect(offline.destination);

  // -------------------------------------------------------------------------
  // STAGE 1 (0.000s): Crisp metallic pull-ring detent click
  // -------------------------------------------------------------------------
  const clickImpulse = offline.createBufferSource();
  clickImpulse.buffer = noiseBuf;
  const clickHp = offline.createBiquadFilter();
  clickHp.type = 'bandpass';
  clickHp.frequency.setValueAtTime(3800, 0);
  clickHp.Q.value = 1.9;
  const clickEnv = offline.createGain();
  clickEnv.gain.setValueAtTime(0.0001, 0);
  clickEnv.gain.linearRampToValueAtTime(0.55, 0.0018);
  clickEnv.gain.exponentialRampToValueAtTime(0.0001, 0.018);
  clickImpulse.connect(clickHp);
  clickHp.connect(clickEnv);
  clickEnv.connect(master);
  clickImpulse.start(0, 0.01, 0.024);

  const clickPartials = [
    { freq: 2420, endFreq: 1960, amp: 0.24, dur: 0.036 },
    { freq: 4180, endFreq: 3720, amp: 0.16, dur: 0.028 },
    { freq: 6720, endFreq: 6100, amp: 0.09, dur: 0.02 },
  ];
  for (const part of clickPartials) {
    const osc = offline.createOscillator();
    const g = offline.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(part.freq, 0);
    osc.frequency.exponentialRampToValueAtTime(part.endFreq, part.dur);
    g.gain.setValueAtTime(0.0001, 0);
    g.gain.linearRampToValueAtTime(part.amp, 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, part.dur);
    osc.connect(g);
    g.connect(master);
    osc.start(0);
    osc.stop(part.dur + 0.005);
  }

  // -------------------------------------------------------------------------
  // STAGE 2 (0.055s): Aluminum score-line shear crack + pressurized can cavity pop
  // -------------------------------------------------------------------------
  const crackT = 0.055;

  // Hollow chilled aluminum body cavity resonance ("tunk/pop")
  const bodyOsc = offline.createOscillator();
  const bodyGain = offline.createGain();
  bodyOsc.type = 'sine';
  bodyOsc.frequency.setValueAtTime(365, crackT);
  bodyOsc.frequency.exponentialRampToValueAtTime(215, crackT + 0.055);
  bodyGain.gain.setValueAtTime(0.0001, crackT);
  bodyGain.gain.linearRampToValueAtTime(0.32, crackT + 0.003);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, crackT + 0.068);
  bodyOsc.connect(bodyGain);
  bodyGain.connect(master);
  bodyOsc.start(crackT);
  bodyOsc.stop(crackT + 0.075);

  const bodyHarm = offline.createOscillator();
  const bodyHarmGain = offline.createGain();
  bodyHarm.type = 'triangle';
  bodyHarm.frequency.setValueAtTime(1480, crackT);
  bodyHarm.frequency.exponentialRampToValueAtTime(520, crackT + 0.044);
  bodyHarmGain.gain.setValueAtTime(0.0001, crackT);
  bodyHarmGain.gain.linearRampToValueAtTime(0.22, crackT + 0.0025);
  bodyHarmGain.gain.exponentialRampToValueAtTime(0.0001, crackT + 0.052);
  bodyHarm.connect(bodyHarmGain);
  bodyHarmGain.connect(master);
  bodyHarm.start(crackT);
  bodyHarm.stop(crackT + 0.06);

  // Metallic aluminum tear burst (very tight 28ms high-Q snap)
  const tearSrc = offline.createBufferSource();
  tearSrc.buffer = noiseBuf;
  const tearBp = offline.createBiquadFilter();
  tearBp.type = 'bandpass';
  tearBp.frequency.setValueAtTime(2850, crackT);
  tearBp.frequency.exponentialRampToValueAtTime(1350, crackT + 0.032);
  tearBp.Q.value = 1.65;
  const tearGain = offline.createGain();
  tearGain.gain.setValueAtTime(0.0001, crackT);
  tearGain.gain.linearRampToValueAtTime(0.58, crackT + 0.003);
  tearGain.gain.exponentialRampToValueAtTime(0.0001, crackT + 0.036);
  tearSrc.connect(tearBp);
  tearBp.connect(tearGain);
  tearGain.connect(master);
  tearSrc.start(crackT, 0.04, 0.044);

  // -------------------------------------------------------------------------
  // STAGE 3 (0.066s -> 0.345s): Short pressurized CO2 carbonation release
  // Decays smoothly to exact zero within 0.28s (zero lingering radio hiss)
  // -------------------------------------------------------------------------
  const fizzT = 0.066;
  const fizzEnd = 0.345;

  // Primary pressurized gas jet (sweeping downward as pressure equalizes)
  const jetSrc = offline.createBufferSource();
  jetSrc.buffer = noiseBuf;
  const jetHp = offline.createBiquadFilter();
  jetHp.type = 'highpass';
  jetHp.frequency.value = 1450;
  const jetBp = offline.createBiquadFilter();
  jetBp.type = 'bandpass';
  jetBp.frequency.setValueAtTime(6200, fizzT);
  jetBp.frequency.exponentialRampToValueAtTime(3400, fizzT + 0.09);
  jetBp.frequency.exponentialRampToValueAtTime(2150, fizzEnd);
  jetBp.Q.value = 1.15;

  const jetGain = offline.createGain();
  jetGain.gain.setValueAtTime(0.0001, fizzT);
  jetGain.gain.linearRampToValueAtTime(0.42, fizzT + 0.016);
  jetGain.gain.exponentialRampToValueAtTime(0.11, fizzT + 0.115);
  jetGain.gain.exponentialRampToValueAtTime(0.0001, fizzEnd - 0.01);
  jetGain.gain.linearRampToValueAtTime(0, fizzEnd);

  jetSrc.connect(jetHp);
  jetHp.connect(jetBp);
  jetBp.connect(jetGain);
  jetGain.connect(master);
  jetSrc.start(fizzT, 0.08, fizzEnd - fizzT + 0.01);

  // Crisp upper-air effervescence sheen (fades even faster so tail stays clean)
  const airSrc = offline.createBufferSource();
  airSrc.buffer = noiseBuf;
  const airBp = offline.createBiquadFilter();
  airBp.type = 'bandpass';
  airBp.frequency.setValueAtTime(9200, fizzT);
  airBp.frequency.exponentialRampToValueAtTime(4800, fizzT + 0.18);
  airBp.Q.value = 1.4;

  const airGain = offline.createGain();
  airGain.gain.setValueAtTime(0.0001, fizzT);
  airGain.gain.linearRampToValueAtTime(0.19, fizzT + 0.012);
  airGain.gain.exponentialRampToValueAtTime(0.0001, fizzT + 0.19);
  airGain.gain.linearRampToValueAtTime(0, fizzT + 0.2);

  airSrc.connect(airBp);
  airBp.connect(airGain);
  airGain.connect(master);
  airSrc.start(fizzT, 0.14, 0.22);

  // 5 subtle micro-effervescence bubble pops inside the carbonation tail
  const bubblePopTimes = [0.092, 0.128, 0.165, 0.205, 0.252];
  const bubblePopFreqs = [3450, 4620, 3920, 5180, 4280];
  bubblePopTimes.forEach((bt, i) => {
    const osc = offline.createOscillator();
    const g = offline.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(bubblePopFreqs[i], bt);
    osc.frequency.exponentialRampToValueAtTime(bubblePopFreqs[i] * 1.45, bt + 0.014);
    g.gain.setValueAtTime(0.0001, bt);
    g.gain.linearRampToValueAtTime(0.036 * (1 - i * 0.13), bt + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, bt + 0.016);
    osc.connect(g);
    g.connect(master);
    osc.start(bt);
    osc.stop(bt + 0.02);
  });

  const rendered = await offline.startRendering();

  // Normalize peak cleanly below 0.86 so mobile speakers never clip
  let peak = 0;
  for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
    const data = rendered.getChannelData(ch);
    for (let i = 0; i < data.length; i++) {
      const a = Math.abs(data[i]);
      if (a > peak) peak = a;
    }
  }
  if (peak > 0.001) {
    const scale = 0.84 / peak;
    for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
      const data = rendered.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        data[i] *= scale;
      }
    }
  }

  return rendered;
}

export function getCachedCanOpenBuffer(sampleRate: number): AudioBuffer | null {
  return bufferCache.get(sampleRate) ?? null;
}

export function preloadCanOpeningAudio(sampleRate = 44100): Promise<AudioBuffer | null> {
  const cached = bufferCache.get(sampleRate);
  if (cached) return Promise.resolve(cached);

  const existing = inflightCache.get(sampleRate);
  if (existing) return existing;

  const task = renderCanOpenBuffer(sampleRate)
    .then((buf) => {
      if (buf) {
        bufferCache.set(sampleRate, buf);
      }
      inflightCache.delete(sampleRate);
      return buf;
    })
    .catch(() => {
      inflightCache.delete(sampleRate);
      return null;
    });

  inflightCache.set(sampleRate, task);
  return task;
}
