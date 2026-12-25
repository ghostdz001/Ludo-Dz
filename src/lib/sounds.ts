/**
 * Tiny synthesized sound effects (Phase 3.7J).
 *
 * No audio assets: every sound is generated live with the Web Audio
 * API, so the bundle stays light, works offline, and needs no
 * licensing. Sounds are purely decorative — if Web Audio is
 * unavailable (older browser, jsdom in tests) they silently no-op
 * and never break the game.
 */

let ctx: AudioContext | null = null;

function ensureContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    const w = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const AC =
      w.AudioContext ??
      (globalThis as unknown as { AudioContext?: typeof AudioContext }).AudioContext ??
      w.webkitAudioContext;
    if (!AC) return null;
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

interface NoteSpec {
  freq: number;
  at: number;
  dur: number;
  type: OscillatorType;
  vol: number;
}

/**
 * Cheerful "ta-da!" when the dice settles on 6: a soft bass root, a
 * quick C–E–G–C arpeggio climbing up, and a sparkle on top.
 */
export function playSixCelebration(): void {
  const ac = ensureContext();
  if (!ac) return;
  try {
    const t0 = ac.currentTime + 0.02;
    const master = ac.createGain();
    master.gain.setValueAtTime(0.22, t0);
    master.connect(ac.destination);

    const notes: NoteSpec[] = [
      { freq: 261.63, at: 0, dur: 0.34, type: 'sine', vol: 0.5 }, // C4 body
      { freq: 523.25, at: 0, dur: 0.22, type: 'triangle', vol: 0.9 }, // C5
      { freq: 659.25, at: 0.07, dur: 0.22, type: 'triangle', vol: 0.9 }, // E5
      { freq: 783.99, at: 0.14, dur: 0.24, type: 'triangle', vol: 0.95 }, // G5
      { freq: 1046.5, at: 0.21, dur: 0.4, type: 'triangle', vol: 1 }, // C6
      { freq: 1567.98, at: 0.28, dur: 0.3, type: 'sine', vol: 0.35 }, // G6 sparkle
      { freq: 2093, at: 0.34, dur: 0.36, type: 'sine', vol: 0.25 }, // C7 sparkle
    ];

    for (const n of notes) {
      const osc = ac.createOscillator();
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, t0 + n.at);
      const g = ac.createGain();
      const start = t0 + n.at;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(n.vol, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + n.dur);
      osc.connect(g);
      g.connect(master);
      osc.start(start);
      osc.stop(start + n.dur + 0.05);
    }
  } catch {
    /* audio is decorative — never break the game */
  }
}
