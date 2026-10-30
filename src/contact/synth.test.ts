import { BEAT, CHORDS, createSynth, LOOKAHEAD, MUSIC_GAIN, notesAt, TICK_MS } from './synth';

/** A fake AudioContext whose clock the test moves; it counts the oscillators the synth makes. */
function fakeContext() {
  const oscillators: { frequency: { value: number }; type: string }[] = [];
  const ac = {
    currentTime: 0,
    resume: vi.fn(() => Promise.resolve()),
    createOscillator: () => {
      const o = { type: 'sine', frequency: { value: 0 }, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
      oscillators.push(o);
      return o;
    },
    createGain: () => ({
      gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect: vi.fn(),
    }),
  };
  return { ac: ac as unknown as AudioContext & { currentTime: number }, oscillators };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('constants', () => {
  it('keeps the v44 loop values', () => {
    expect(CHORDS).toEqual([
      [261.6, 329.6, 392, 493.9],
      [220, 261.6, 329.6, 392],
      [174.6, 220, 261.6, 329.6],
      [196, 246.9, 293.7, 392],
    ]);
    expect([BEAT, LOOKAHEAD, TICK_MS, MUSIC_GAIN]).toEqual([0.25, 0.3, 60, 0.18]);
  });
});

describe('notesAt', () => {
  it('starts a bar with the pad chord, the arpeggio and the pulse', () => {
    const n = notesAt(0);
    expect(n).toHaveLength(6);
    const pad = n.filter((x) => x.dur === 4.2);
    expect(pad.map((x) => x.f)).toEqual(CHORDS[0].map((f) => f / 2));
    expect(pad.every((x) => x.type === 'sine' && x.vol === 0.22)).toBe(true);
    expect(n).toContainEqual({ f: CHORDS[0][0] * 2, at: 0, dur: 0.4, type: 'triangle', vol: 0.16 });
    expect(n).toContainEqual({ f: CHORDS[0][0] / 4, at: 0, dur: 0.35, type: 'sine', vol: 0.6 });
  });

  it('plays only the arpeggio between pulses, in its order', () => {
    expect(notesAt(1)).toEqual([{ f: CHORDS[0][2] * 2, at: 0, dur: 0.4, type: 'triangle', vol: 0.16 }]);
  });

  it('pulses every 4 steps, changes chord every 16 and loops every 64', () => {
    expect(notesAt(4).some((x) => x.dur === 0.35)).toBe(true);
    expect(notesAt(16).find((x) => x.dur === 0.35)!.f).toBe(CHORDS[1][0] / 4);
    expect(notesAt(64)).toEqual(notesAt(0));
  });
});

describe('createSynth', () => {
  it('schedules notes a little ahead while playing', () => {
    const { ac, oscillators } = fakeContext();
    const s = createSynth(ac, {} as AudioNode);
    s.start();
    vi.advanceTimersByTime(TICK_MS);
    expect(s.playing).toBe(true);
    expect(oscillators.length).toBeGreaterThan(0);
  });

  it('start twice keeps one scheduler', () => {
    const { ac, oscillators } = fakeContext();
    const s = createSynth(ac, {} as AudioNode);
    s.start();
    s.start();
    vi.advanceTimersByTime(TICK_MS);
    s.stop();
    const made = oscillators.length;
    // a second, leaked timer would keep playing after stop
    ac.currentTime = 5;
    vi.advanceTimersByTime(1000);
    expect(oscillators.length).toBe(made);
  });

  it('stop clears the timer', () => {
    const { ac, oscillators } = fakeContext();
    const s = createSynth(ac, {} as AudioNode);
    s.start();
    vi.advanceTimersByTime(TICK_MS);
    s.stop();
    const made = oscillators.length;
    ac.currentTime = 5;
    vi.advanceTimersByTime(1000);
    expect(oscillators.length).toBe(made);
    expect(s.playing).toBe(false);
  });
});
