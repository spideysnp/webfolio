import { act, renderHook } from '@testing-library/react';
import { __resetForTests, initCalm, isCalm, setCalm, useCalm } from './calm';

const stubReducedMotion = (matches: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));

const pressM = (target: EventTarget = window, init: KeyboardEventInit = {}) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true, ...init }));

beforeEach(() => __resetForTests());
afterEach(() => {
  __resetForTests();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('calm mode', () => {
  it('starts calm when the system prefers reduced motion', () => {
    stubReducedMotion(true);
    initCalm();
    expect(isCalm()).toBe(true);
    expect(document.documentElement.classList.contains('calm')).toBe(true);
  });

  it('M toggles calm', () => {
    stubReducedMotion(false);
    initCalm();
    expect(isCalm()).toBe(false);
    pressM();
    expect(isCalm()).toBe(true);
    expect(document.documentElement.classList.contains('calm')).toBe(true);
    pressM();
    expect(isCalm()).toBe(false);
    expect(document.documentElement.classList.contains('calm')).toBe(false);
  });

  it('M typed in an input does not toggle', () => {
    stubReducedMotion(false);
    initCalm();
    const input = document.createElement('input');
    document.body.append(input);
    pressM(input);
    expect(isCalm()).toBe(false);
  });

  it('M with a modifier held does not toggle', () => {
    stubReducedMotion(false);
    initCalm();
    pressM(window, { metaKey: true });
    pressM(window, { ctrlKey: true });
    pressM(window, { altKey: true });
    expect(isCalm()).toBe(false);
  });

  it('useCalm re-renders when calm changes', () => {
    const { result } = renderHook(() => useCalm());
    expect(result.current).toBe(false);
    act(() => setCalm(true));
    expect(result.current).toBe(true);
  });
});
