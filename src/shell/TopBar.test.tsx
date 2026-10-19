import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { setCalm } from '../engine/calm';
import TopBar from './TopBar';

const OFFSETS: Record<string, { left: number; width: number }> = {
  Home: { left: 9, width: 70 },
  Projects: { left: 83, width: 86 },
  Contact: { left: 173, width: 82 },
};

/** jsdom has no layout: give each link the offsets a browser would measure. */
function stubOffsets() {
  for (const [name, { left, width }] of Object.entries(OFFSETS)) {
    const a = screen.getByRole('link', { name });
    Object.defineProperty(a, 'offsetLeft', { configurable: true, get: () => left });
    Object.defineProperty(a, 'offsetWidth', { configurable: true, get: () => width });
  }
}

// The offsets must exist before the mount-time measure, so stub them on the prototype by text.
function stubPrototype() {
  const byText = (el: HTMLElement) => OFFSETS[el.textContent ?? ''];
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
    return byText(this)?.left ?? 0;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return byText(this)?.width ?? 0;
  });
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <TopBar />
    </MemoryRouter>,
  );
const pressed = () => document.querySelector<HTMLElement>('.nav-pill.on')!;

afterEach(() => {
  vi.restoreAllMocks();
});

it('keeps the link names and marks the current page', () => {
  renderAt('/projects');
  for (const name of ['Home', 'Projects', 'Contact']) expect(screen.getByRole('link', { name })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Projects' })).toHaveAttribute('aria-current', 'page');
});

it('the pressed pill is placed under the route\'s link on first render, with no click', () => {
  stubPrototype();
  renderAt('/projects');
  expect(pressed().dataset.targetX).toBe('83');
  expect(pressed().dataset.targetW).toBe('86');
  // Snapped before first paint, not sprung in from 0.
  expect(pressed().style.transform).toBe(`translateX(${83 + 86 / 2 - 50}px) scale(0.86, 1)`);
});

it('keeps the banner landmark around the main nav', () => {
  renderAt('/');
  expect(screen.getByRole('banner')).toContainElement(screen.getByRole('navigation', { name: 'Main' }));
});

it('the pressed pill sits under the active link after navigating', () => {
  renderAt('/');
  stubOffsets();
  fireEvent.click(screen.getByRole('link', { name: 'Contact' }));
  expect(screen.getByRole('link', { name: 'Contact' })).toHaveAttribute('aria-current', 'page');
  expect(pressed().dataset.targetX).toBe('173');
  expect(pressed().dataset.targetW).toBe('82');
});

it('in calm mode the pill snaps without a spring', async () => {
  stubPrototype();
  renderAt('/');
  act(() => setCalm(true));
  fireEvent.click(screen.getByRole('link', { name: 'Projects' }));
  expect(pressed().dataset.targetX).toBe('83');
  // Snapped: the drawn transform is already the target, with no stretch or squish.
  await waitFor(() => expect(pressed().style.transform).toBe(`translateX(${83 + 86 / 2 - 50}px) scale(0.86, 1)`), {
    timeout: 150, // a spring would still be travelling
  });
});

it('turning calm on mid-flight lands the pill on its target at once', () => {
  stubPrototype();
  renderAt('/');
  fireEvent.click(screen.getByRole('link', { name: 'Contact' })); // springing, squished
  act(() => setCalm(true));
  expect(pressed().style.transform).toBe(`translateX(${173 + 82 / 2 - 50}px) scale(0.82, 1)`);
});
