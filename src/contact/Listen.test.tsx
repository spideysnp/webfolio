import { act, fireEvent, render, screen } from '@testing-library/react';
import { layout } from '../engine/layout';
import { setShell } from '../shell/shellState';
import Listen from './Listen';

/** A fake Web Audio graph: counts oscillators, records the analyser settings and close(). */
function installFakeAudio(opts: { stuckSuspended?: boolean } = {}) {
  const made = {
    oscillators: 0,
    analysers: [] as { fftSize: number; smoothingTimeConstant: number }[],
    gains: [] as { gain: { value: number; setTargetAtTime: ReturnType<typeof vi.fn>; cancelScheduledValues: ReturnType<typeof vi.fn> } }[],
  };
  const close = vi.fn();
  const node = () => ({ connect: vi.fn(), disconnect: vi.fn() });
  class FakeAudioContext {
    state = opts.stuckSuspended ? 'suspended' : 'running';
    currentTime = 0;
    destination = node();
    resume = vi.fn(() => Promise.resolve());
    close = close;
    createGain() {
      const g = {
        ...node(),
        gain: { value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn(), cancelScheduledValues: vi.fn() },
      };
      made.gains.push(g);
      return g;
    }
    createOscillator() {
      made.oscillators++;
      return { ...node(), type: 'sine', frequency: { value: 0 }, start: vi.fn(), stop: vi.fn() };
    }
    createAnalyser() {
      const a = { ...node(), fftSize: 2048, smoothingTimeConstant: 0.8, frequencyBinCount: 128, getByteFrequencyData: vi.fn() };
      made.analysers.push(a);
      return a;
    }
  }
  vi.stubGlobal('AudioContext', FakeAudioContext);
  return { made, close };
}

/** Let the deferred context creation (a frame, then a task) run. */
const flush = () => act(async () => {
  await vi.advanceTimersByTimeAsync(50);
});
const button = () => screen.getByRole('button', { name: /play|pause/i });

// fake timers fake requestAnimationFrame too, so advancing time runs frames and the deferred context creation
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });
});

it('renders the soundtrack screen', async () => {
  render(<Listen />);
  const sec = document.getElementById('listen')!;
  expect(sec.tagName).toBe('SECTION');
  expect(screen.getByRole('heading', { level: 2, name: 'A little Aero soundtrack' })).toBeInTheDocument();
  expect(sec).toHaveTextContent('Listen');
  expect(screen.getByText('Placeholder music: a soft synth loop generated in the browser. Swap in your own track later.')).toBeInTheDocument();
  expect(button()).toHaveTextContent('▶ Play');
  expect(button()).toHaveAttribute('data-cursor', 'play');
});

it('plays and pauses', async () => {
  const { made } = installFakeAudio();
  render(<Listen />);
  fireEvent.click(button());
  await flush();
  expect(button()).toHaveTextContent('❚❚ Pause');
  expect(made.analysers).toHaveLength(1);
  expect(made.analysers[0].fftSize).toBe(256);
  expect(made.analysers[0].smoothingTimeConstant).toBe(0.82);
  fireEvent.click(button());
  expect(button()).toHaveTextContent('▶ Play');
});

it('stops the music when the page unmounts', async () => {
  const { made, close } = installFakeAudio();
  const { unmount } = render(<Listen />);
  fireEvent.click(button());
  await flush();
  unmount();
  const n = made.oscillators;
  act(() => vi.advanceTimersByTime(1000));
  expect(made.oscillators).toBe(n);
  expect(close).not.toHaveBeenCalled();
});

it('pauses when the tab is hidden', async () => {
  const { made } = installFakeAudio();
  render(<Listen />);
  fireEvent.click(button());
  await flush();
  Object.defineProperty(document, 'hidden', { configurable: true, value: true });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(button()).toHaveTextContent('▶ Play');
  const n = made.oscillators;
  act(() => vi.advanceTimersByTime(1000));
  expect(made.oscillators).toBe(n);
});

it('stays on Play without Web Audio', async () => {
  vi.stubGlobal('AudioContext', undefined);
  render(<Listen />);
  fireEvent.click(button());
  await flush();
  expect(button()).toHaveTextContent('▶ Play');
});

it('registers #listen with the layout store', async () => {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(900);
  render(<Listen />);
  expect(layout.box('listen').h).toBe(900);
});

it('pause silences the notes already ringing', async () => {
  const { made } = installFakeAudio();
  render(<Listen />);
  fireEvent.click(button());
  await flush();
  const master = made.gains[0].gain;
  fireEvent.click(button());
  expect(master.setTargetAtTime).toHaveBeenLastCalledWith(0, expect.any(Number), expect.any(Number));
  fireEvent.click(button());
  await flush();
  expect(master.setTargetAtTime).toHaveBeenLastCalledWith(0.18, expect.any(Number), expect.any(Number));
});

it('stops when a page change starts, before the flood swaps the page', async () => {
  const { made } = installFakeAudio();
  render(<Listen />);
  fireEvent.click(button());
  await flush();
  act(() => setShell({ flooding: true }));
  expect(button()).toHaveTextContent('▶ Play');
  expect(made.gains[0].gain.setTargetAtTime).toHaveBeenLastCalledWith(0, expect.any(Number), expect.any(Number));
  const n = made.oscillators;
  act(() => vi.advanceTimersByTime(1000));
  expect(made.oscillators).toBe(n);
});

it('stays on Play when the browser keeps audio blocked', async () => {
  installFakeAudio({ stuckSuspended: true });
  render(<Listen />);
  fireEvent.click(button());
  await flush();
  expect(button()).toHaveTextContent('▶ Play');
});
