import { act, fireEvent, render, screen } from '@testing-library/react';
import { layout } from '../engine/layout';
import Listen from './Listen';

/** A fake Web Audio graph: counts oscillators, records the analyser settings and close(). */
function installFakeAudio() {
  const made = { oscillators: 0, analysers: [] as { fftSize: number; smoothingTimeConstant: number }[] };
  const close = vi.fn();
  const node = () => ({ connect: vi.fn(), disconnect: vi.fn() });
  class FakeAudioContext {
    state = 'running';
    currentTime = 0;
    destination = node();
    resume = vi.fn(() => Promise.resolve());
    close = close;
    createGain() {
      return { ...node(), gain: { value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() } };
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
const flush = () => act(() => vi.advanceTimersByTime(50));
const button = () => screen.getByRole('button', { name: /play|pause/i });

// fake timers fake requestAnimationFrame too, so advancing time runs frames and the deferred context creation
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });
});

it('renders the soundtrack screen', () => {
  render(<Listen />);
  const sec = document.getElementById('listen')!;
  expect(sec.tagName).toBe('SECTION');
  expect(screen.getByRole('heading', { level: 2, name: 'A little Aero soundtrack' })).toBeInTheDocument();
  expect(sec).toHaveTextContent('Listen');
  expect(screen.getByText('Placeholder music: a soft synth loop generated in the browser. Swap in your own track later.')).toBeInTheDocument();
  expect(button()).toHaveTextContent('▶ Play');
  expect(button()).toHaveAttribute('data-cursor', 'play');
});

it('plays and pauses', () => {
  const { made } = installFakeAudio();
  render(<Listen />);
  fireEvent.click(button());
  flush();
  expect(button()).toHaveTextContent('❚❚ Pause');
  expect(made.analysers).toHaveLength(1);
  expect(made.analysers[0].fftSize).toBe(256);
  expect(made.analysers[0].smoothingTimeConstant).toBe(0.82);
  fireEvent.click(button());
  expect(button()).toHaveTextContent('▶ Play');
});

it('stops the music when the page unmounts', () => {
  const { made, close } = installFakeAudio();
  const { unmount } = render(<Listen />);
  fireEvent.click(button());
  flush();
  unmount();
  const n = made.oscillators;
  act(() => vi.advanceTimersByTime(1000));
  expect(made.oscillators).toBe(n);
  expect(close).not.toHaveBeenCalled();
});

it('pauses when the tab is hidden', () => {
  const { made } = installFakeAudio();
  render(<Listen />);
  fireEvent.click(button());
  flush();
  Object.defineProperty(document, 'hidden', { configurable: true, value: true });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(button()).toHaveTextContent('▶ Play');
  const n = made.oscillators;
  act(() => vi.advanceTimersByTime(1000));
  expect(made.oscillators).toBe(n);
});

it('stays on Play without Web Audio', () => {
  vi.stubGlobal('AudioContext', undefined);
  render(<Listen />);
  expect(() => {
    fireEvent.click(button());
    flush();
  }).not.toThrow();
  expect(button()).toHaveTextContent('▶ Play');
});

it('registers #listen with the layout store', () => {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(900);
  render(<Listen />);
  expect(layout.box('listen').h).toBe(900);
});
