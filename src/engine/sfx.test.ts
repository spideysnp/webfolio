import { __resetForTests, armSfx, POPS, SFX_GAIN, TRANSITION_SOUND, popSfx, sfxPlay, soundUrl, withAudioContext } from './sfx';

/** A fake Web Audio graph that records what was played and how. */
function installFakeAudio(opts: { state?: AudioContextState; duration?: number } = {}) {
  const played: string[] = [];
  const gains: Array<{
    value: number;
    setValueAtTime: ReturnType<typeof vi.fn>;
    linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  }> = [];
  const sources: Array<{ start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }> = [];
  const resume = vi.fn(() => Promise.resolve());
  const decodeAudioData = vi.fn((a: { name: string }) =>
    Promise.resolve({ name: a.name, duration: opts.duration ?? 1 }),
  );
  let constructed = 0;

  class FakeAudioContext {
    state = opts.state ?? 'running';
    currentTime = 10;
    destination = {};
    constructor() {
      constructed++;
    }
    resume = resume;
    decodeAudioData = decodeAudioData;
    createBufferSource() {
      const src = {
        buffer: null as { name: string } | null,
        connect: vi.fn(),
        start: vi.fn(() => {
          if (src.buffer) played.push(src.buffer.name);
        }),
        stop: vi.fn(),
      };
      sources.push(src);
      return src;
    }
    createGain() {
      const gain = { value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() };
      gains.push(gain);
      return { gain, connect: vi.fn() };
    }
  }

  const fetchMock = vi.fn((url: string) =>
    Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve({ name: url.split('/').pop() }) }),
  );
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal('fetch', fetchMock);
  return { played, gains, sources, resume, decodeAudioData, fetchMock, constructions: () => constructed };
}

/** Let the deferred context creation (a frame, then a task) and the fetch/decode promises run. */
const flush = async () => {
  for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 0));
};

beforeEach(() => {
  __resetForTests();
  // a frame is a task here, so tests can wait for the deferred context creation
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0) as unknown as number);
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
});
afterEach(() => {
  __resetForTests();
  vi.unstubAllGlobals();
});

describe('soundUrl', () => {
  it('builds the URL under the /webfolio/ base', () => {
    expect(soundUrl('bubble-pop1.mp3')).toBe('/webfolio/sounds/bubble-pop1.mp3');
  });
});

describe('constants', () => {
  it('exposes the pops, the gain and the transition sound', () => {
    expect(POPS).toEqual(['bubble-pop1.mp3', 'bubble-pop2.mp3', 'bubble-pop3.mp3']);
    expect(SFX_GAIN).toBe(0.15);
    expect(TRANSITION_SOUND).toEqual({ name: 'bubble-sound-transition.mp3', maxDur: 2.3, fade: 0.03 });
  });
});

describe('sfxPlay', () => {
  it('does not throw when AudioContext is missing', () => {
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', undefined);
    expect(() => sfxPlay('bubble-pop1.mp3')).not.toThrow();
  });

  it('does not throw (or reject unhandled) when fetch or decode fails', async () => {
    const audio = installFakeAudio();
    audio.fetchMock.mockImplementationOnce(() => Promise.reject(new Error('offline')));
    expect(() => sfxPlay('bubble-pop1.mp3')).not.toThrow();
    audio.decodeAudioData.mockImplementationOnce(() => Promise.reject(new Error('bad data')));
    expect(() => sfxPlay('bubble-pop2.mp3')).not.toThrow();
    await flush();
    expect(audio.played).toEqual([]);
  });

  it('plays through its own gain of 0.15, lazily creating one context', async () => {
    const audio = installFakeAudio();
    expect(audio.constructions()).toBe(0);
    sfxPlay('bubble-pop1.mp3');
    sfxPlay('bubble-pop2.mp3');
    await flush();
    expect(audio.constructions()).toBe(1);
    expect(audio.played).toEqual(['bubble-pop1.mp3', 'bubble-pop2.mp3']);
    expect(audio.gains.map((g) => g.value)).toEqual([SFX_GAIN, SFX_GAIN]);
    expect(audio.fetchMock).toHaveBeenCalledWith('/webfolio/sounds/bubble-pop1.mp3');
  });

  it('fetches and decodes each sound only once', async () => {
    const audio = installFakeAudio();
    sfxPlay('bubble-pop1.mp3');
    sfxPlay('bubble-pop1.mp3');
    await flush();
    sfxPlay('bubble-pop1.mp3');
    await flush();
    expect(audio.fetchMock).toHaveBeenCalledTimes(1);
    expect(audio.decodeAudioData).toHaveBeenCalledTimes(1);
    expect(audio.played).toHaveLength(3);
  });

  it('retries a sound whose fetch failed', async () => {
    const audio = installFakeAudio();
    audio.fetchMock.mockImplementationOnce(() => Promise.reject(new Error('offline')));
    sfxPlay('bubble-pop1.mp3');
    await flush();
    sfxPlay('bubble-pop1.mp3');
    await flush();
    expect(audio.fetchMock).toHaveBeenCalledTimes(2);
    expect(audio.played).toEqual(['bubble-pop1.mp3']);
  });

  it('resumes a suspended context', async () => {
    const audio = installFakeAudio({ state: 'suspended' });
    sfxPlay('bubble-pop1.mp3');
    await flush();
    expect(audio.resume).toHaveBeenCalled();
  });

  it('cuts at maxDur with a linear fade', async () => {
    const audio = installFakeAudio({ duration: 5 });
    sfxPlay(TRANSITION_SOUND.name, TRANSITION_SOUND.maxDur, TRANSITION_SOUND.fade);
    await flush();
    const [g] = audio.gains;
    const [src] = audio.sources;
    expect(g.setValueAtTime).toHaveBeenCalledWith(SFX_GAIN, expect.closeTo(10 + 2.3 - 0.03));
    expect(g.linearRampToValueAtTime).toHaveBeenCalledWith(0, expect.closeTo(12.3));
    expect(src.stop).toHaveBeenCalledWith(expect.closeTo(12.31));
  });

  it('does not cut a sound shorter than maxDur', async () => {
    const audio = installFakeAudio({ duration: 1 });
    sfxPlay('bubble-pop1.mp3', 2.3);
    await flush();
    expect(audio.sources[0].stop).not.toHaveBeenCalled();
    expect(audio.gains[0].linearRampToValueAtTime).not.toHaveBeenCalled();
  });
});

describe('popSfx', () => {
  it('never plays the same pop twice in a row', async () => {
    const audio = installFakeAudio();
    const rand = () => 0;
    for (let i = 0; i < 6; i++) {
      popSfx(rand);
      await flush(); // let each pop start before the next, so `played` is in call order
    }
    expect(audio.played).toHaveLength(6);
    for (let i = 1; i < audio.played.length; i++) expect(audio.played[i]).not.toBe(audio.played[i - 1]);
    for (const name of audio.played) expect(POPS).toContain(name);
  });

  it('does not throw without audio', () => {
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', undefined);
    expect(() => popSfx()).not.toThrow();
  });
});

describe('armSfx', () => {
  it('armSfx preloads every sound on the first pointerdown, once', async () => {
    const audio = installFakeAudio({ state: 'suspended' });
    armSfx();
    armSfx(); // idempotent
    expect(audio.fetchMock).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('pointerdown'));
    await flush();
    const names = [...POPS, TRANSITION_SOUND.name];
    expect(audio.fetchMock).toHaveBeenCalledTimes(4);
    for (const n of names) expect(audio.fetchMock).toHaveBeenCalledWith(soundUrl(n));
    expect(audio.decodeAudioData).toHaveBeenCalledTimes(4);
    expect(audio.resume).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event('pointerdown'));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    await flush();
    expect(audio.fetchMock).toHaveBeenCalledTimes(4);
    expect(audio.resume).toHaveBeenCalledTimes(1);
    expect(audio.played).toEqual([]); // preloading plays nothing
  });

  it('arms on the first keydown too, and a later play reuses the preloaded buffer', async () => {
    const audio = installFakeAudio();
    armSfx();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    await flush();
    expect(audio.fetchMock).toHaveBeenCalledTimes(4);
    sfxPlay(POPS[0]);
    await flush();
    expect(audio.fetchMock).toHaveBeenCalledTimes(4);
    expect(audio.played).toEqual([POPS[0]]);
  });

  it('does not throw without audio', async () => {
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', undefined);
    armSfx();
    expect(() => window.dispatchEvent(new Event('pointerdown'))).not.toThrow();
    await flush();
  });

  it('never creates the context inside the gesture handler: only after the next frame', async () => {
    const audio = installFakeAudio({ state: 'suspended' });
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    armSfx();
    window.dispatchEvent(new Event('pointerdown'));
    expect(audio.constructions()).toBe(0);
    expect(frames).toHaveLength(1);
    await flush();
    expect(audio.constructions()).toBe(0); // still waiting for the frame
    frames[0](16);
    await flush();
    expect(audio.constructions()).toBe(1);
    expect(audio.resume).toHaveBeenCalledTimes(1);
    expect(audio.fetchMock).toHaveBeenCalledTimes(4);
  });

  it('a pop asked for before the context exists plays once it is ready', async () => {
    const audio = installFakeAudio();
    armSfx();
    // the bubble's own pointerdown pops in the same gesture as the arming one
    window.dispatchEvent(new Event('pointerdown'));
    popSfx(() => 0);
    expect(audio.constructions()).toBe(0);
    await flush();
    expect(audio.constructions()).toBe(1);
    expect(audio.played).toEqual([POPS[0]]);
  });

  it('keeps only the newest few plays waiting for the context', async () => {
    const audio = installFakeAudio();
    for (const n of [POPS[0], POPS[1], POPS[2], POPS[0], POPS[1]]) sfxPlay(n);
    await flush();
    expect(audio.played).toEqual([POPS[2], POPS[0], POPS[1]]);
  });
});

describe('withAudioContext', () => {
  it('hands out the same context the sounds use', async () => {
    const audio = installFakeAudio();
    const seen: AudioContext[] = [];
    sfxPlay(POPS[0]);
    withAudioContext((ac) => seen.push(ac));
    await flush();
    withAudioContext((ac) => seen.push(ac));
    expect(audio.constructions()).toBe(1);
    expect(seen).toHaveLength(2);
    expect(seen[0]).toBe(seen[1]);
  });
});
