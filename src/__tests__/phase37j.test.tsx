import { describe, it, expect, vi, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { Dice } from '../components/Dice';
import { playSixCelebration } from '../lib/sounds';
import { ar } from '../i18n/translations';

/* Minimal Web Audio fakes: record every oscillator the synth creates. */
class FakeParam {
  value = 0;
  setValueAtTime() { /* noop */ }
  exponentialRampToValueAtTime() { /* noop */ }
}
class FakeOsc {
  static created: FakeOsc[] = [];
  type = 'sine';
  frequency = new FakeParam();
  starts = 0;
  constructor() { FakeOsc.created.push(this); }
  connect() { /* noop */ }
  start() { this.starts++; }
  stop() { /* noop */ }
}
class FakeGain {
  gain = new FakeParam();
  connect() { /* noop */ }
}
class FakeAudioContext {
  currentTime = 0;
  state = 'running';
  destination = {};
  createOscillator() { return new FakeOsc(); }
  createGain() { return new FakeGain(); }
  async resume() { /* noop */ }
}

describe('Phase 3.7J — six celebration sound (synthesized, no assets)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    FakeOsc.created = [];
  });

  it('synthesizes a little arpeggio with started oscillators', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    playSixCelebration();
    expect(FakeOsc.created.length).toBeGreaterThanOrEqual(4);
    expect(FakeOsc.created.every((o) => o.starts === 1)).toBe(true);
  });

  it('no-ops silently when Web Audio is unavailable (jsdom)', () => {
    expect(() => playSixCelebration()).not.toThrow();
  });

  it('Dice plays it when a roll settles on 6 — and not on other faces', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const { rerender } = render(<Dice value={6} rolling label={ar.diceLabel} />);
    rerender(<Dice value={6} label={ar.diceLabel} />);
    const afterSix = FakeOsc.created.length;
    expect(afterSix).toBeGreaterThanOrEqual(4);

    rerender(<Dice value={3} rolling label={ar.diceLabel} />);
    rerender(<Dice value={3} label={ar.diceLabel} />);
    expect(FakeOsc.created.length).toBe(afterSix);
  });
});
