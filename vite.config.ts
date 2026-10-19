import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// The site is served from https://spideysnp.github.io/webfolio/.
const BASE = '/webfolio/';

// https://vite.dev/config/
export default defineConfig({
  base: BASE,
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    globals: true,
    // Vitest forces `base: '/'`; give tests the real BASE_URL so asset URLs are checked under it.
    env: { BASE_URL: BASE },
  },
});
