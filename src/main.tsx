import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import './styles/index.css';
import App from './App';
import { initCalm } from './engine/calm';
import { armSfx } from './engine/sfx';

// Before the first render, so a reduced-motion visitor is calm from the first paint.
initCalm();
// Pre-load the sounds on the first click or key press.
armSfx();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
);
