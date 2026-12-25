/**
 * Tiny synthesized UI click (Web Audio). Created lazily on a user gesture,
 * so it always complies with browser autoplay policies. No audio assets.
 */
let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Short soft "pop" for taps & toggles. Safe to call anywhere; no-ops if audio is unavailable. */
export function playClick(): void {
  const ac = getContext();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  const t = ac.currentTime;
  osc.type = 'sine';
  osc.frequency.setValueAtTime(620, t);
  osc.frequency.exponentialRampToValueAtTime(380, t + 0.08);
  gain.gain.setValueAtTime(0.12, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + 0.1);
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
}

/* ---- Phase 3 game sounds (synthesized, optional, no assets) ---- */

function tone(freqFrom: number, freqTo: number, dur: number, type: OscillatorType, vol = 0.1, delay = 0): void {
  const ac = getContext();
  if (!ac) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqFrom, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
}

function noiseBurst(dur = 0.18, vol = 0.12, delay = 0): void {
  const ac = getContext();
  if (!ac) return;
  const t = ac.currentTime + delay;
  const len = Math.floor(ac.sampleRate * dur);
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(gain).connect(ac.destination);
  src.start(t);
}

/** Dice rattling in the cup + landing clicks. */
export function playDice(): void {
  noiseBurst(0.22, 0.1);
  tone(900, 500, 0.06, 'square', 0.04);
  tone(700, 420, 0.06, 'square', 0.04, 0.12);
}

/** One token step. */
export function playStep(): void {
  tone(520, 720, 0.055, 'sine', 0.07);
}

/** Token captured and sent home. */
export function playCapture(): void {
  noiseBurst(0.16, 0.12);
  tone(340, 110, 0.22, 'sawtooth', 0.09);
  tone(220, 90, 0.26, 'square', 0.06, 0.08);
}

/** Token reaches the centre / finishes. */
export function playHome(): void {
  tone(523, 523, 0.12, 'sine', 0.09);
  tone(659, 659, 0.12, 'sine', 0.09, 0.1);
  tone(784, 784, 0.2, 'sine', 0.1, 0.2);
}

/** Victory arpeggio. */
export function playWin(): void {
  // Phase 3.5B: fuller celebration — octave-doubled melody into a final chord.
  const melody = [523, 659, 784, 1047, 784, 1047, 1319];
  melody.forEach((f, i) => {
    tone(f, f, 0.22, 'triangle', 0.13, i * 0.12);
    tone(f / 2, f / 2, 0.22, 'sine', 0.07, i * 0.12);
  });
  [523, 659, 784, 1047].forEach((f) => tone(f, f, 0.7, 'triangle', 0.09, 0.88));
}

/** Phase 3.7J: extra-bright "ta-da!" when the dice settles on a 6. */
export function playSixCelebration(): void {
  tone(261.63, 261.63, 0.34, 'sine', 0.11, 0); // C4 body
  tone(523.25, 523.25, 0.22, 'triangle', 0.16, 0); // C5
  tone(659.25, 659.25, 0.22, 'triangle', 0.16, 0.07); // E5
  tone(783.99, 783.99, 0.24, 'triangle', 0.17, 0.14); // G5
  tone(1046.5, 1046.5, 0.4, 'triangle', 0.18, 0.21); // C6
  tone(1567.98, 1567.98, 0.3, 'sine', 0.06, 0.28); // G6 sparkle
  tone(2093, 2093, 0.36, 'sine', 0.05, 0.34); // C7 sparkle
}

/* ---- Phase 3.10: gentle background pad (settings.music) ---- */

interface MusicNodes {
  oscs: OscillatorNode[];
  gain: GainNode;
  timer: number;
}

let musicNodes: MusicNodes | null = null;

/** Slow Am – F – G – Em pad (root-position triads). */
const MUSIC_CHORDS: number[][] = [
  [220.0, 261.63, 329.63],
  [174.61, 220.0, 261.63],
  [196.0, 246.94, 293.66],
  [164.81, 196.0, 246.94],
];
const MUSIC_CHORD_MS = 8000;

export function isBackgroundMusicPlaying(): boolean {
  return musicNodes !== null;
}

/**
 * Start (idempotent) the soft background pad. Safe before any user
 * gesture: the shared context stays suspended until the first tap
 * (getContext resumes it). Very low volume through a low-pass filter.
 */
export function startBackgroundMusic(): void {
  if (musicNodes) return;
  const ac = getContext();
  if (!ac) return;
  try {
    const t = ac.currentTime;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.045, t + 1.4);
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(640, t);
    filter.Q.setValueAtTime(0.4, t);
    filter.connect(gain).connect(ac.destination);
    const oscs = MUSIC_CHORDS[0].map((freq) => {
      const osc = ac.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.connect(filter);
      osc.start(t);
      return osc;
    });
    let chord = 0;
    const timer = window.setInterval(() => {
      chord = (chord + 1) % MUSIC_CHORDS.length;
      const now = ac.currentTime;
      oscs.forEach((osc, i) => {
        osc.frequency.exponentialRampToValueAtTime(MUSIC_CHORDS[chord][i], now + 2.6);
      });
    }, MUSIC_CHORD_MS);
    musicNodes = { oscs, gain, timer };
  } catch {
    /* audio unavailable — stay silent */
  }
}

/** Fade the pad out and release its nodes. */
export function stopBackgroundMusic(): void {
  if (!musicNodes) return;
  const { oscs, gain, timer } = musicNodes;
  musicNodes = null;
  window.clearInterval(timer);
  try {
    const ac = getContext();
    const t = ac ? ac.currentTime : 0;
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value || 0.0001), t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    window.setTimeout(() => {
      oscs.forEach((o) => {
        try { o.stop(); } catch { /* already stopped */ }
        o.disconnect();
      });
      gain.disconnect();
    }, 650);
  } catch {
    /* ignore */
  }
}
