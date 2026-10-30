/**
 * The Contact page's placeholder music (v44): a soft loop made in the browser, so there is sound
 * without a music file. Pad chords every bar, a plucked arpeggio every step, a gentle pulse every
 * beat. `notesAt` is the pattern; `createSynth` schedules it a little ahead on a timer, so the
 * timing stays steady even when the main thread is busy.
 */

export type Note = { f: number; at: number; dur: number; type: OscillatorType; vol: number };

export const CHORDS: readonly (readonly number[])[] = [
  [261.6, 329.6, 392, 493.9],
  [220, 261.6, 329.6, 392],
  [174.6, 220, 261.6, 329.6],
  [196, 246.9, 293.7, 392],
];
/** Seconds per step. */
export const BEAT = 0.25;
/** How far ahead (s) notes are scheduled. */
export const LOOKAHEAD = 0.3;
export const TICK_MS = 60;
export const MUSIC_GAIN = 0.18;

const ARP = [0, 2, 1, 3, 2, 1, 3, 2];

/** The notes that start on `step` (16 steps a chord, 4 chords, so it repeats every 64). */
export function notesAt(step: number): Note[] {
  const ch = CHORDS[Math.floor(step / 16) % CHORDS.length];
  const out: Note[] = [];
  if (step % 16 === 0) for (const f of ch) out.push({ f: f / 2, at: 0, dur: 4.2, type: 'sine', vol: 0.22 });
  out.push({ f: ch[ARP[step % 8]] * 2, at: 0, dur: 0.4, type: 'triangle', vol: 0.16 });
  if (step % 4 === 0) out.push({ f: ch[0] / 4, at: 0, dur: 0.35, type: 'sine', vol: 0.6 });
  return out;
}

export function createSynth(ac: AudioContext, out: AudioNode): { start(): void; stop(): void; readonly playing: boolean } {
  let timer: ReturnType<typeof setInterval> | undefined;
  let step = 0;
  let next = 0;

  const play = (n: Note, t: number) => {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = n.type;
    o.frequency.value = n.f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(n.vol, t + Math.min(0.02, n.dur / 4));
    g.gain.exponentialRampToValueAtTime(0.001, t + n.dur);
    o.connect(g);
    g.connect(out);
    o.start(t);
    o.stop(t + n.dur + 0.05);
  };

  return {
    get playing() {
      return timer !== undefined;
    },
    start() {
      if (timer !== undefined) return;
      ac.resume().catch(() => {});
      next = ac.currentTime + 0.05;
      timer = setInterval(() => {
        while (next < ac.currentTime + LOOKAHEAD) {
          for (const n of notesAt(step)) play(n, next + n.at * BEAT);
          step++;
          next += BEAT;
        }
      }, TICK_MS);
    },
    stop() {
      clearInterval(timer);
      timer = undefined;
    },
  };
}
