import { render, screen } from '@testing-library/react';
import { HashRouter } from 'react-router-dom';
import App from './App';

it('renders the top bar with Home, Projects and Contact', () => {
  render(<HashRouter><App /></HashRouter>);
  for (const name of ['Home', 'Projects', 'Contact'])
    expect(screen.getByRole('link', { name })).toBeInTheDocument();
});
