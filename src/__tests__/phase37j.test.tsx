import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, renderHook } from '@testing-library/react';
import { Dice } from '../components/Dice';
import { playSixCelebration } from '../lib/sound';
import { useRemoteGameSounds } from '../lib/useRemoteGameSounds';
import { ar } from '../i18n/translations';

/* Minimal Web Audio fakes: record every oscillator / buffer source. */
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
  connect() { return this; }
  disconnect() { /* noop */ }
  start() { this.starts++; }
  stop() { /* noop */ }
}
class FakeGain {
  gain = new FakeParam();
  connect() { return this; }
  disconnect() { /* noop */ }
}
class FakeBufferSource {
  static created: FakeBufferSource[] = [];
  buffer: unknown = null;
  starts = 0;
  constructor() { FakeBufferSource.created.push(this); }
  connect() { return this; }
  start() { this.starts++; }
  stop() { /* noop */ }
}
class FakeAudioContext {
  currentTime = 0;
  state = 'running';
  destination = {};
  createOscillator() { return new FakeOsc(); }
  createGain() { return new FakeGain(); }
  createBuffer(_ch: number, len: number, _rate: number) {
    return { getChannelData: () => new Float32Array(len) };
  }
  createBufferSource() { return new FakeBufferSource(); }
  async resume() { /* noop */ }
}

const totalStarts = () =>
  FakeOsc.created.reduce((n, o) => n + o.starts, 0) +
  FakeBufferSource.created.reduce((n, o) => n + o.starts, 0);

describe('Phase 3.7J/K — synthesized game sounds (no assets)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    FakeOsc.created = [];
    FakeBufferSource.created = [];
  });

  it('six jingle synthesizes a started arpeggio', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    playSixCelebration();
    expect(FakeOsc.created.length).toBeGreaterThanOrEqual(4);
    expect(FakeOsc.created.every((o) => o.starts === 1)).toBe(true);
  });

  it('no-ops silently when Web Audio is unavailable (jsdom)', () => {
    expect(() => playSixCelebration()).not.toThrow();
  });

  it('Dice plays the jingle when a roll settles on 6 — not on other faces', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const { rerender } = render(<Dice value={6} rolling label={ar.diceLabel} />);
    rerender(<Dice value={6} label={ar.diceLabel} />);
    const afterSix = totalStarts();
    expect(afterSix).toBeGreaterThanOrEqual(4);

    rerender(<Dice value={3} rolling label={ar.diceLabel} />);
    rerender(<Dice value={3} label={ar.diceLabel} />);
    expect(totalStarts()).toBe(afterSix);
  });

  it('Dice rattles on roll start only when playRollSound is enabled', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const { rerender } = render(<Dice value={null} label={ar.diceLabel} playRollSound />);
    expect(FakeBufferSource.created.length).toBe(0);
    rerender(<Dice value={4} rolling label={ar.diceLabel} playRollSound />);
    expect(FakeBufferSource.created.length).toBeGreaterThanOrEqual(1);
    expect(FakeBufferSource.created.every((s) => s.starts === 1)).toBe(true);

    const mid = totalStarts();
    rerender(<Dice value={4} label={ar.diceLabel} />);
    rerender(<Dice value={2} rolling label={ar.diceLabel} />); // no playRollSound
    expect(totalStarts()).toBe(mid);
  });

  it('remote sound hook plays cues on stream events and respects enabled=false', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    type Props = { enabled: boolean; messageKey: string | null; lastMoved: unknown; finished: boolean };
    const { rerender } = renderHook((p: Props) => useRemoteGameSounds(p), {
      initialProps: { enabled: true, messageKey: null, lastMoved: null, finished: false } as Props,
    });
    const base = totalStarts();
    rerender({ enabled: true, messageKey: 'msgCapture', lastMoved: { color: 'red', tokenIndex: 0 }, finished: false });
    expect(totalStarts()).toBeGreaterThan(base);

    const mid = totalStarts();
    rerender({ enabled: false, messageKey: null, lastMoved: { color: 'red', tokenIndex: 1 }, finished: true });
    expect(totalStarts()).toBe(mid);
  });
});
