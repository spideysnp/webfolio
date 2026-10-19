import '@testing-library/jest-dom/vitest';

// jsdom does not implement scrolling; keep calls quiet in tests.
window.scrollTo = (() => {}) as typeof window.scrollTo;
