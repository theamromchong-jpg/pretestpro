export type SoundEffect = 'click' | 'correct' | 'wrong' | 'timeup' | 'finish';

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
    }
  } catch {
    // Audio playback may be restricted before user gesture or in headless environments.
  }
}
