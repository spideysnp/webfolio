import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from './App';
import { site } from './content/site';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}

const tiles = () => screen.getAllByTestId('project-tile');

it('/projects/game-stats-api shows that project', () => {
  renderAt('/projects/game-stats-api');
  expect(screen.getByRole('heading', { level: 1, name: 'Game Stats API' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /back to projects/i })).toHaveAttribute('href', '/projects');
});

it('/projects shows the grid of 12 tiles linking to their slugs', () => {
  renderAt('/projects');
  expect(tiles()).toHaveLength(12);
  expect(screen.getByRole('link', { name: /Game Stats API/ })).toHaveAttribute('href', '/projects/game-stats-api');
});

it('/projects/not-a-project redirects to the grid', () => {
  renderAt('/projects/not-a-project');
  expect(tiles()).toHaveLength(12);
  expect(screen.getByRole('heading', { level: 1, name: 'Projects' })).toBeInTheDocument();
});

it('a tile name separates the project name from its tags', () => {
  renderAt('/projects');
  expect(screen.getByRole('link', { name: /^Game Stats API,\s*FastAPI · Redis$/ })).toBeInTheDocument();
});

it('an unknown route redirects to Home', () => {
  const { container } = renderAt('/nope');
  for (const id of ['hero', 'hud', 'about', 'pipeline', 'talk'])
    expect(container.querySelector(`section#${id}`)).not.toBeNull();
  expect(screen.getByRole('heading', { level: 1, name: site.name })).toBeInTheDocument();
});

it('Home renders #hud between #hero and #about', () => {
  const { container } = renderAt('/');
  const ids = [...container.querySelectorAll('main > section')].map((s) => s.id);
  expect(ids.slice(0, 3)).toEqual(['hero', 'hud', 'about']);
  expect(screen.getByRole('heading', { level: 2, name: 'Systems' })).toBeInTheDocument();
});

it('/contact has the email, GitHub and LinkedIn links and the résumé notice', () => {
  renderAt('/contact');
  fireEvent.click(screen.getByRole('button', { name: /résumé/i }));
  expect(screen.getByRole('link', { name: /cperez60@uh\.edu/ })).toHaveAttribute('href', 'mailto:cperez60@uh.edu');
  const gh = screen.getByRole('link', { name: /github/i });
  expect(gh).toHaveAttribute('href', 'https://github.com/spideysnp');
  expect(gh).toHaveAttribute('rel', 'noopener noreferrer');
  expect(screen.getByRole('link', { name: /linkedin/i })).toHaveAttribute('href', 'https://www.linkedin.com/in/ciriloperez');
  expect(screen.getByRole('status')).toHaveTextContent("My résumé isn't uploaded yet. Check back soon!");
});

it('marks the active top-bar link', () => {
  renderAt('/contact');
  expect(screen.getByRole('link', { name: 'Contact' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
});
