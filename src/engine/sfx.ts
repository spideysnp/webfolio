/**
 * Sound effects. Each effect plays through its own GainNode at SFX_GAIN; the
 * page's master volume is never touched. The AudioContext is created lazily on
 * the first play, and every failure (no Web Audio, autoplay block, fetch or
 * decode error) is swallowed: calling a sound never throws.
 */

export const SFX_GAIN = 0.15;
export const POPS: readonly string[] = ['bubble-pop1.mp3', 'bubble-pop2.mp3', 'bubble-pop3.mp3'];
export const TRANSITION_SOUND = { name: 'bubble-sound-transition.mp3', maxDur: 2.3, fade: 0.03 } as const;

export const soundUrl = (name: string): string => `${import.meta.env.BASE_URL}sounds/${name}`;

type AudioCtor = typeof AudioContext;

let ctx: AudioContext | undefined;
const buffers = new Map<string, Promise<AudioBuffer>>();
let lastPop = -1;
let armed = false;
const ARM_EVENTS = ['pointerdown', 'keydown'] as const;

function audio(): AudioContext {
  if (ctx) return ctx;
  const w = window as Window & { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) throw new Error('Web Audio unavailable');
  ctx = new Ctor();
  return ctx;
}

/** Fetch and decode `name` once; a failed load is evicted so a later play can retry. */
function load(ac: AudioContext, name: string): Promise<AudioBuffer> {
  let p = buffers.get(name);
  if (!p) {
    p = fetch(soundUrl(name))
      .then((r) => r.arrayBuffer())
      .then((a) => ac.decodeAudioData(a));
    p.catch(() => buffers.delete(name));
    buffers.set(name, p);
  }
  return p;
}

/** Play `name`; with `maxDur` it is cut there after a linear fade of `fade` seconds. */
export function sfxPlay(name: string, maxDur?: number, fade = 0.02): void {
  try {
    const ac = audio();
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    load(ac, name)
      .then((buf) => {
        const t = ac.currentTime;
        const src = ac.createBufferSource();
        const g = ac.createGain();
        src.buffer = buf;
        g.gain.value = SFX_GAIN;
        src.connect(g);
        g.connect(ac.destination);
        src.start(t);
        if (maxDur && buf.duration > maxDur) {
          g.gain.setValueAtTime(SFX_GAIN, t + maxDur - fade);
          g.gain.linearRampToValueAtTime(0, t + maxDur);
          src.stop(t + maxDur + 0.01);
        }
      })
      .catch(() => {});
  } catch {
    // No Web Audio, or the browser refused: stay silent.
  }
}

/** One of the three pops at random, never the same one twice in a row. */
export function popSfx(rand: () => number = Math.random): void {
  const n = POPS.length;
  // Pick uniformly among the pops other than the last one: skip over the last
  // index instead of re-rolling, so a stuck `rand` can never loop forever.
  const pool = lastPop < 0 ? n : n - 1;
  let i = Math.min(pool - 1, Math.floor(rand() * pool));
  if (lastPop >= 0 && i >= lastPop) i++;
  lastPop = i;
  sfxPlay(POPS[i]);
}

function onFirstGesture() {
  for (const type of ARM_EVENTS) window.removeEventListener(type, onFirstGesture, true);
  try {
    const ac = audio();
    ac.resume().catch(() => {});
    for (const name of [...POPS, TRANSITION_SOUND.name]) load(ac, name).catch(() => {});
  } catch {
    // No Web Audio: the sounds stay silent.
  }
}

/**
 * Idempotent. On the first pointerdown or keydown (a user gesture, so the
 * browser allows audio) resume the context and pre-load every sound, so the
 * first real play has no fetch delay.
 */
export function armSfx(): void {
  if (armed) return;
  armed = true;
  for (const type of ARM_EVENTS) window.addEventListener(type, onFirstGesture, { capture: true, passive: true });
}

/** Test hook: drop the context, the decoded buffers, the pop history and the arming listeners. */
export function __resetForTests(): void {
  for (const type of ARM_EVENTS) window.removeEventListener(type, onFirstGesture, true);
  armed = false;
  ctx = undefined;
  buffers.clear();
  lastPop = -1;
}
