export type SoundEffect =
  | 'click'
  | 'correct'
  | 'wrong'
  | 'timeup'
  | 'finish'
  | 'celebrate'
  | 'medal'
  | 'levelup'
  | 'applause';

interface StudioBus {
  ctx: AudioContext;
  dryGain: GainNode;
  reverbInput: GainNode;
  wetGain: GainNode;
}

let cachedBus: StudioBus | null = null;

function createStudioImpulseBuffer(ctx: AudioContext, durationSec = 2.05): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const impulse = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lpState = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // Smooth pre-attack rise (first ~8ms) avoids metallic crackle
      const attack = Math.min(1, i / (sampleRate * 0.008));
      // Warm dual-slope decay tail (fast early reflection + soft silky tail)
      const decay = 0.62 * Math.pow(1 - t, 3.1) + 0.38 * Math.pow(1 - t, 1.85);
      // One-pole low-pass noise smoothing so reverb stays warm and velvety
      const white = Math.random() * 2 - 1;
      const damp = 0.18 + (1 - t) * 0.36;
      lpState = lpState + damp * (white - lpState);
      data[i] = lpState * attack * decay;
    }
  }
  return impulse;
}

function getStudioBus(): StudioBus | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;

  if (cachedBus && cachedBus.ctx.state === 'closed') {
    cachedBus = null;
  }

  if (!cachedBus) {
    const ctx = new Ctx();

    // Warm master low-pass to remove harsh digital upper-partials
    const masterFilter = ctx.createBiquadFilter();
    masterFilter.type = 'lowpass';
    masterFilter.frequency.setValueAtTime(6400, ctx.currentTime);
    masterFilter.Q.setValueAtTime(0.45, ctx.currentTime);

    // Gentle studio compressor keeps layered chords silky and never clipping
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, ctx.currentTime);
    compressor.knee.setValueAtTime(18, ctx.currentTime);
    compressor.ratio.setValueAtTime(3.2, ctx.currentTime);
    compressor.attack.setValueAtTime(0.008, ctx.currentTime);
    compressor.release.setValueAtTime(0.22, ctx.currentTime);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.9, ctx.currentTime);

    const dryGain = ctx.createGain();
    dryGain.gain.setValueAtTime(0.82, ctx.currentTime);

    const reverbInput = ctx.createGain();
    reverbInput.gain.setValueAtTime(0.95, ctx.currentTime);

    const convolver = ctx.createConvolver();
    convolver.buffer = createStudioImpulseBuffer(ctx, 2.05);

    const reverbTone = ctx.createBiquadFilter();
    reverbTone.type = 'bandpass';
    reverbTone.frequency.setValueAtTime(1850, ctx.currentTime);
    reverbTone.Q.setValueAtTime(0.32, ctx.currentTime);

    const wetGain = ctx.createGain();
    wetGain.gain.setValueAtTime(0.34, ctx.currentTime);

    dryGain.connect(masterFilter);
    reverbInput.connect(convolver);
    convolver.connect(reverbTone);
    reverbTone.connect(wetGain);
    wetGain.connect(masterFilter);

    masterFilter.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    cachedBus = { ctx, dryGain, reverbInput, wetGain };
  }

  if (cachedBus.ctx.state === 'suspended') {
    cachedBus.ctx.resume().catch(() => {});
  }
  return cachedBus;
}

function connectWithPanAndReverb(
  bus: StudioBus,
  source: AudioNode,
  pan: number,
  reverbSend: number
): void {
  const { ctx, dryGain, reverbInput } = bus;
  const clampedPan = Math.max(-1, Math.min(1, pan));

  let outputNode: AudioNode = source;
  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(clampedPan, ctx.currentTime);
    source.connect(panner);
    outputNode = panner;
  }

  outputNode.connect(dryGain);
  if (reverbSend > 0.001) {
    const sendGain = ctx.createGain();
    sendGain.gain.setValueAtTime(reverbSend, ctx.currentTime);
    outputNode.connect(sendGain);
    sendGain.connect(reverbInput);
  }
}

/**
 * Soft studio bell / celesta harmonic voice.
 * Layers a warm sine fundamental with gentle octave and subtle glassy shimmer overtone.
 */
function playStudioBell(
  bus: StudioBus,
  freq: number,
  startOffset: number,
  duration: number,
  volume = 0.09,
  pan = 0,
  reverbSend = 0.48
): void {
  const { ctx } = bus;
  const t0 = ctx.currentTime + startOffset;

  const voiceGain = ctx.createGain();
  voiceGain.gain.setValueAtTime(0.0001, t0);
  voiceGain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
  voiceGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.36), t0 + duration * 0.28);
  voiceGain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  // Subtle warmth low-pass per voice
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(7200, freq * 5.5), t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(700, freq * 1.8), t0 + duration);

  // Fundamental sine
  const osc1 = ctx.createOscillator();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(freq * 1.003, t0);
  osc1.frequency.exponentialRampToValueAtTime(freq, t0 + 0.035);
  const g1 = ctx.createGain();
  g1.gain.setValueAtTime(0.78, t0);
  osc1.connect(g1);
  g1.connect(filter);

  // Gentle octave chime partial
  const osc2 = ctx.createOscillator();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(freq * 2.0, t0);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.2, t0);
  g2.gain.exponentialRampToValueAtTime(0.0001, t0 + duration * 0.55);
  osc2.connect(g2);
  g2.connect(filter);

  // Delicate celesta shimmer overtone (3x harmonic, short tail)
  const osc3 = ctx.createOscillator();
  osc3.type = 'sine';
  osc3.frequency.setValueAtTime(freq * 3.005, t0);
  const g3 = ctx.createGain();
  g3.gain.setValueAtTime(0.085, t0);
  g3.gain.exponentialRampToValueAtTime(0.0001, t0 + duration * 0.26);
  osc3.connect(g3);
  g3.connect(filter);

  filter.connect(voiceGain);
  connectWithPanAndReverb(bus, voiceGain, pan, reverbSend);

  const stopAt = t0 + duration + 0.04;
  osc1.start(t0);
  osc2.start(t0);
  osc3.start(t0);
  osc1.stop(stopAt);
  osc2.stop(stopAt);
  osc3.stop(stopAt);
}

/**
 * Warm felt-piano / soft pad tone for harmonic beds and gentle cues.
 */
function playFeltTone(
  bus: StudioBus,
  freq: number,
  startOffset: number,
  duration: number,
  volume = 0.055,
  pan = 0,
  reverbSend = 0.55
): void {
  const { ctx } = bus;
  const t0 = ctx.currentTime + startOffset;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(2800, freq * 3.2), t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.15), t0 + duration);

  const voiceGain = ctx.createGain();
  voiceGain.gain.setValueAtTime(0.0001, t0);
  voiceGain.gain.linearRampToValueAtTime(volume, t0 + 0.045);
  voiceGain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  const oscA = ctx.createOscillator();
  oscA.type = 'triangle';
  oscA.frequency.setValueAtTime(freq, t0);
  oscA.detune.setValueAtTime(-4, t0);

  const oscB = ctx.createOscillator();
  oscB.type = 'sine';
  oscB.frequency.setValueAtTime(freq, t0);
  oscB.detune.setValueAtTime(4, t0);

  oscA.connect(filter);
  oscB.connect(filter);
  filter.connect(voiceGain);
  connectWithPanAndReverb(bus, voiceGain, pan, reverbSend);

  const stopAt = t0 + duration + 0.05;
  oscA.start(t0);
  oscB.start(t0);
  oscA.stop(stopAt);
  oscB.stop(stopAt);
}

/**
 * Refined wooden / soft-glass micro click with zero harshness.
 */
function playAcousticClick(bus: StudioBus): void {
  const { ctx } = bus;
  const t0 = ctx.currentTime;

  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(980, t0);
  osc.frequency.exponentialRampToValueAtTime(420, t0 + 0.036);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(0.042, t0 + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.044);

  osc.connect(gain);
  connectWithPanAndReverb(bus, gain, 0, 0.14);
  osc.start(t0);
  osc.stop(t0 + 0.055);
}

/**
 * Natural multi-tap studio handclap burst with warm room bandpass & stereo pan.
 */
function playStudioClap(
  bus: StudioBus,
  startOffset: number,
  volume = 0.04,
  pan = 0,
  brightness = 1250
): void {
  const { ctx } = bus;
  const t0 = ctx.currentTime + startOffset;
  const duration = 0.095;
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < length; i++) {
    const t = i / length;
    // Slight double-palm micro-envelope softens synthetic noise feel
    const palm = t < 0.18 ? 0.65 + (t / 0.18) * 0.35 : Math.pow(1 - (t - 0.18) / 0.82, 2.5);
    data[i] = (Math.random() * 2 - 1) * palm;
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(brightness + (Math.random() - 0.5) * 320, t0);
  bp.Q.setValueAtTime(1.15, t0);

  const hs = ctx.createBiquadFilter();
  hs.type = 'lowpass';
  hs.frequency.setValueAtTime(3400, t0);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  source.connect(bp);
  bp.connect(hs);
  hs.connect(gain);
  connectWithPanAndReverb(bus, gain, pan, 0.38);

  source.start(t0);
  source.stop(t0 + duration + 0.02);
}

export function playSoundEffect(effect: SoundEffect, enabled: boolean): void {
  if (!enabled) return;
  try {
    const bus = getStudioBus();
    if (!bus) return;

    if (effect === 'click') {
      playAcousticClick(bus);
    } else if (effect === 'correct') {
      // Soft Major 9th studio bell dyad (C5 -> E5 -> G5 -> D6 airy lift)
      playStudioBell(bus, 523.25, 0, 0.42, 0.075, -0.18, 0.38);
      playStudioBell(bus, 659.25, 0.065, 0.45, 0.078, 0.16, 0.4);
      playStudioBell(bus, 783.99, 0.13, 0.58, 0.082, 0.0, 0.46);
      playFeltTone(bus, 261.63, 0, 0.52, 0.032, 0, 0.42);
    } else if (effect === 'wrong') {
      // Warm gentle muted felt minor interval (non-harsh, encouraging)
      playFeltTone(bus, 261.63, 0, 0.28, 0.06, -0.1, 0.34);
      playFeltTone(bus, 220.0, 0.11, 0.38, 0.058, 0.1, 0.38);
    } else if (effect === 'timeup') {
      // Calm resonant studio reminder chime (3 soft bell pulses)
      playStudioBell(bus, 659.25, 0, 0.72, 0.082, -0.2, 0.55);
      playStudioBell(bus, 523.25, 0.26, 0.72, 0.075, 0.2, 0.55);
      playStudioBell(bus, 440.0, 0.52, 0.95, 0.08, 0.0, 0.62);
    } else if (effect === 'finish') {
      // Graceful 4-note resolution (C5 - E5 - G5 - C6) over warm bass pad
      playFeltTone(bus, 261.63, 0, 1.05, 0.04, 0, 0.52);
      playStudioBell(bus, 523.25, 0, 0.62, 0.072, -0.25, 0.45);
      playStudioBell(bus, 659.25, 0.11, 0.68, 0.075, 0.2, 0.48);
      playStudioBell(bus, 783.99, 0.22, 0.78, 0.078, -0.12, 0.52);
      playStudioBell(bus, 1046.5, 0.34, 1.12, 0.088, 0.08, 0.58);
    } else if (effect === 'celebrate') {
      // Silky stereo-sweeping sparkling studio bell arpeggio (C maj9)
      playFeltTone(bus, 261.63, 0, 1.4, 0.045, -0.15, 0.6);
      playFeltTone(bus, 392.0, 0.08, 1.35, 0.036, 0.15, 0.6);
      const notes = [
        { f: 523.25, p: -0.45 },
        { f: 659.25, p: 0.38 },
        { f: 783.99, p: -0.28 },
        { f: 987.77, p: 0.32 },
        { f: 1174.66, p: -0.16 },
        { f: 1567.98, p: 0.12 },
      ];
      notes.forEach((n, idx) => {
        playStudioBell(bus, n.f, idx * 0.072, 0.85 + idx * 0.06, 0.072, n.p, 0.56);
      });
      playStudioBell(bus, 1046.5, 0.48, 1.25, 0.065, 0, 0.66);
    } else if (effect === 'medal') {
      // Dignified golden bell & warm orchestral chord (D major add9)
      playFeltTone(bus, 146.83, 0, 1.85, 0.048, 0, 0.68);
      playFeltTone(bus, 293.66, 0.04, 1.75, 0.04, -0.22, 0.66);
      playFeltTone(bus, 440.0, 0.12, 1.65, 0.036, 0.22, 0.66);

      playStudioBell(bus, 587.33, 0, 0.9, 0.078, -0.32, 0.6);
      playStudioBell(bus, 739.99, 0.11, 0.95, 0.082, 0.28, 0.62);
      playStudioBell(bus, 880.0, 0.22, 1.05, 0.084, -0.18, 0.65);
      playStudioBell(bus, 1174.66, 0.34, 1.55, 0.095, 0.0, 0.72);
      playStudioBell(bus, 1479.98, 0.42, 1.45, 0.055, 0.35, 0.72);
      playStudioBell(bus, 1760.0, 0.48, 1.35, 0.04, -0.35, 0.74);
    } else if (effect === 'levelup') {
      // Ascending studio chime fanfare + warm pad + soft hall applause
      playFeltTone(bus, 196.0, 0, 1.85, 0.046, 0, 0.66);
      playFeltTone(bus, 261.63, 0.22, 1.65, 0.042, -0.2, 0.66);
      playFeltTone(bus, 392.0, 0.36, 1.55, 0.036, 0.2, 0.66);

      const seq = [
        { f: 392.0, t: 0, d: 0.45, p: -0.38 },
        { f: 523.25, t: 0.085, d: 0.5, p: 0.32 },
        { f: 659.25, t: 0.17, d: 0.58, p: -0.26 },
        { f: 783.99, t: 0.26, d: 0.72, p: 0.22 },
        { f: 1046.5, t: 0.39, d: 1.55, p: 0.0 },
      ];
      for (const s of seq) {
        playStudioBell(bus, s.f, s.t, s.d, 0.084, s.p, 0.62);
      }
      playStudioBell(bus, 1318.51, 0.42, 1.48, 0.055, -0.36, 0.7);
      playStudioBell(bus, 1567.98, 0.48, 1.42, 0.046, 0.36, 0.72);

      // Gentle supportive stereo applause tail
      const claps = [
        { t: 0.38, p: -0.5, v: 0.026 },
        { t: 0.47, p: 0.45, v: 0.03 },
        { t: 0.56, p: -0.25, v: 0.028 },
        { t: 0.66, p: 0.3, v: 0.025 },
        { t: 0.77, p: -0.4, v: 0.022 },
        { t: 0.89, p: 0.35, v: 0.02 },
      ];
      for (const c of claps) {
        playStudioClap(bus, c.t, c.v, c.p, 1180);
      }
    } else if (effect === 'applause') {
      // Warm room-mic stereo applause layered with uplifting soft bell chord
      const claps = [
        { t: 0.0, p: -0.55, v: 0.03, b: 1080 },
        { t: 0.05, p: 0.42, v: 0.032, b: 1280 },
        { t: 0.09, p: -0.15, v: 0.035, b: 1180 },
        { t: 0.14, p: 0.58, v: 0.028, b: 1360 },
        { t: 0.19, p: -0.42, v: 0.036, b: 1060 },
        { t: 0.25, p: 0.18, v: 0.034, b: 1240 },
        { t: 0.31, p: -0.58, v: 0.032, b: 1320 },
        { t: 0.37, p: 0.48, v: 0.034, b: 1140 },
        { t: 0.45, p: -0.22, v: 0.03, b: 1220 },
        { t: 0.53, p: 0.36, v: 0.028, b: 1160 },
        { t: 0.62, p: -0.45, v: 0.024, b: 1280 },
        { t: 0.72, p: 0.28, v: 0.02, b: 1100 },
        { t: 0.84, p: -0.18, v: 0.017, b: 1200 },
        { t: 0.98, p: 0.2, v: 0.014, b: 1120 },
      ];
      for (const c of claps) {
        playStudioClap(bus, c.t, c.v, c.p, c.b);
      }

      playFeltTone(bus, 261.63, 0.04, 1.3, 0.038, 0, 0.6);
      playStudioBell(bus, 523.25, 0.06, 0.7, 0.056, -0.28, 0.56);
      playStudioBell(bus, 659.25, 0.18, 0.75, 0.058, 0.26, 0.58);
      playStudioBell(bus, 783.99, 0.3, 0.88, 0.062, -0.15, 0.62);
      playStudioBell(bus, 1046.5, 0.44, 1.18, 0.072, 0.12, 0.66);
    }
  } catch {
    // Audio playback may be restricted before user gesture or in headless environments.
  }
}
