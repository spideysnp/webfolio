import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { site } from '../content/site';
import Home from './Home';

// the HUD chunk fails to load (a stale hash after a redeploy, a flaky network)
vi.mock('../home/hud/Hud', () => {
  throw new Error('Failed to fetch dynamically imported module');
});

it('a failed HUD chunk leaves the placeholder and the rest of Home in place', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => null) as never);
  const { container } = render(
    <MemoryRouter initialEntries={['/']}>
      <Home />
    </MemoryRouter>,
  );
  // no IntersectionObserver in jsdom: the slot mounts the HUD at once, the import rejects, React reports it
  await waitFor(() => expect(errors).toHaveBeenCalled(), { timeout: 2000 });
  await new Promise((r) => setTimeout(r, 50));
  const hud = container.querySelector('section#hud')!;
  expect(hud.querySelector('.hud-placeholder')).not.toBeNull();
  expect(hud.querySelector('.hud-frame')).toBeNull();
  expect(screen.getByRole('heading', { level: 2, name: 'Systems' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 1, name: site.name })).toBeInTheDocument();
  expect(container.querySelector('section#about')).not.toBeNull();
  vi.restoreAllMocks();
});
