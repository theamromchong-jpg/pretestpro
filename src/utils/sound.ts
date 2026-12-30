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

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playClapBurst(ctx: AudioContext, startTime: number, volume = 0.05): void {
  const sampleRate = ctx.sampleRate;
  const duration = 0.075;
  const length = Math.max(1, Math.floor(sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    const env = Math.pow(1 - i / length, 2.6);
    data[i] = (Math.random() * 2 - 1) * env;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1150 + Math.random() * 450, startTime);
  filter.Q.setValueAtTime(0.9, startTime);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, startTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(startTime);
  source.stop(startTime + duration + 0.01);
}

export function playSoundEffect(effect: SoundEffect, enabled: boolean): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    const playTone = (
      freq: number,
      startOffset: number,
      duration: number,
      type: OscillatorType = 'sine',
      gainLevel = 0.08
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainLevel, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (effect === 'click') {
      playTone(540, 0, 0.05, 'triangle', 0.04);
    } else if (effect === 'correct') {
      playTone(523.25, 0, 0.1, 'sine', 0.08);
      playTone(659.25, 0.07, 0.1, 'sine', 0.08);
      playTone(783.99, 0.14, 0.16, 'sine', 0.08);
    } else if (effect === 'wrong') {
      playTone(164.81, 0, 0.14, 'sawtooth', 0.05);
      playTone(155.56, 0.12, 0.18, 'sawtooth', 0.05);
    } else if (effect === 'timeup') {
      playTone(440, 0, 0.12, 'triangle', 0.07);
      playTone(329.63, 0.14, 0.12, 'triangle', 0.07);
      playTone(440, 0.28, 0.12, 'triangle', 0.07);
      playTone(329.63, 0.42, 0.18, 'triangle', 0.07);
    } else if (effect === 'finish') {
      playTone(523.25, 0, 0.12, 'sine', 0.08);
      playTone(659.25, 0.11, 0.12, 'sine', 0.08);
      playTone(783.99, 0.22, 0.22, 'sine', 0.09);
    } else if (effect === 'celebrate') {
      // Warm sparkling major arpeggio chime
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      notes.forEach((n, idx) => {
        playTone(n, idx * 0.075, 0.28, idx % 2 === 0 ? 'triangle' : 'sine', 0.075);
      });
      playTone(1046.5, 0.42, 0.45, 'sine', 0.06);
      playTone(1567.98, 0.45, 0.5, 'sine', 0.045);
    } else if (effect === 'medal') {
      // Dignified golden medal fanfare chord
      playTone(587.33, 0, 0.14, 'triangle', 0.075);
      playTone(783.99, 0.1, 0.16, 'triangle', 0.08);
      playTone(987.77, 0.2, 0.2, 'triangle', 0.085);
      playTone(1174.66, 0.3, 0.48, 'sine', 0.09);
      playTone(1567.98, 0.32, 0.5, 'sine', 0.055);
      playTone(783.99, 0.3, 0.45, 'triangle', 0.05);
    } else if (effect === 'levelup') {
      // Heroic ascending level-up fanfare
      const seq = [
        { f: 392.0, t: 0, d: 0.1 },
        { f: 523.25, t: 0.09, d: 0.1 },
        { f: 659.25, t: 0.18, d: 0.1 },
        { f: 783.99, t: 0.27, d: 0.16 },
        { f: 1046.5, t: 0.42, d: 0.5 },
      ];
      for (const s of seq) {
        playTone(s.f, s.t, s.d, 'triangle', 0.085);
      }
      playTone(1318.51, 0.42, 0.52, 'sine', 0.055);
      playTone(1567.98, 0.46, 0.54, 'sine', 0.045);
      for (let i = 0; i < 6; i++) {
        playClapBurst(ctx, now + 0.36 + i * 0.1, 0.028);
      }
    } else if (effect === 'applause') {
      // Gentle rhythmic applause burst + bright chime
      const offsets = [0, 0.06, 0.11, 0.16, 0.21, 0.26, 0.33, 0.39, 0.46, 0.54, 0.62, 0.72, 0.84];
      for (const off of offsets) {
        playClapBurst(ctx, now + off, 0.036 + Math.random() * 0.02);
      }
      playTone(523.25, 0.05, 0.22, 'sine', 0.055);
      playTone(659.25, 0.15, 0.24, 'sine', 0.055);
      playTone(783.99, 0.25, 0.32, 'sine', 0.06);
      playTone(1046.5, 0.38, 0.46, 'triangle', 0.065);
    }
  } catch {
    // Audio playback may be restricted before user gesture or in headless environments.
  }
}
