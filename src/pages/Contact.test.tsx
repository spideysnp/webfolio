import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { site } from '../content/site';
import Contact from './Contact';

const renderContact = () =>
  render(
    <MemoryRouter initialEntries={['/contact']}>
      <Contact />
    </MemoryRouter>,
  );

afterEach(() => vi.useRealTimers());

it("opens with the eyebrow, Let's talk. and the placeholder line", () => {
  renderContact();
  const top = document.getElementById('contactTop')!;
  expect(top).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 1, name: "Let's talk." })).toBeInTheDocument();
  expect(top).toHaveTextContent('Contact');
  expect(
    screen.getByText("Placeholder: a line about the roles you're looking for and the best way to reach you."),
  ).toBeInTheDocument();
});

it('has the three link bars with their handles', () => {
  renderContact();
  const email = screen.getByRole('link', { name: 'Email cperez60@uh.edu' });
  expect(email).toHaveAttribute('href', 'mailto:cperez60@uh.edu');
  expect(email).toHaveAttribute('data-cursor', 'email');
  for (const [name, href, cursor] of [
    ['GitHub @spideysnp', site.github, 'github'],
    ['LinkedIn /in/ciriloperez', site.linkedin, 'linkedin'],
  ]) {
    const a = screen.getByRole('link', { name });
    expect(a).toHaveAttribute('href', href);
    expect(a).toHaveAttribute('target', '_blank');
    expect(a.getAttribute('rel')).toContain('noopener');
    expect(a).toHaveAttribute('data-cursor', cursor);
  }
});

it('the résumé tip is announced', () => {
  vi.useFakeTimers();
  renderContact();
  const resume = screen.getByRole('button', { name: 'Résumé coming soon' });
  expect(resume).toHaveAttribute('data-cursor', 'résumé');
  // the live region is there, empty, before the press: screen readers only announce changes to a region they know
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
  fireEvent.click(resume);
  expect(screen.getByRole('status')).toHaveTextContent(site.resumeNotice);
  act(() => vi.advanceTimersByTime(2600));
  expect(screen.queryByText(site.resumeNotice)).not.toBeInTheDocument();
});

it('a second press keeps the tip up for a fresh 2.6 s', () => {
  vi.useFakeTimers();
  renderContact();
  const resume = screen.getByRole('button', { name: 'Résumé coming soon' });
  fireEvent.click(resume);
  act(() => vi.advanceTimersByTime(2000));
  fireEvent.click(resume);
  act(() => vi.advanceTimersByTime(2000));
  expect(screen.getByRole('status')).toHaveTextContent(site.resumeNotice);
  act(() => vi.advanceTimersByTime(600));
  expect(screen.queryByText(site.resumeNotice)).not.toBeInTheDocument();
});

it('a repeat press is announced again', () => {
  vi.useFakeTimers();
  renderContact();
  const resume = screen.getByRole('button', { name: 'Résumé coming soon' });
  fireEvent.click(resume);
  const first = screen.getByRole('status').firstElementChild;
  fireEvent.click(resume);
  const second = screen.getByRole('status').firstElementChild;
  expect(second).not.toBeNull();
  expect(second).not.toBe(first);
});
