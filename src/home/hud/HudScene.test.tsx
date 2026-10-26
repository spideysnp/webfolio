import { readFileSync } from 'node:fs';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HudScene } from './HudScene';
import { TOWERS } from './sceneModel';

describe('HudScene', () => {
  it('renders one aria-hidden SVG with 14 towers and their mirror', () => {
    const { container } = render(<HudScene />);
    const svgs = container.querySelectorAll('svg');
    expect(svgs).toHaveLength(1);
    expect(svgs[0].getAttribute('aria-hidden')).toBe('true');
    expect(svgs[0].getAttribute('viewBox')).toBe('0 0 1600 900');
    expect(svgs[0].getAttribute('preserveAspectRatio')).toBe('xMidYMid slice');
    expect(container.querySelectorAll('[data-tower]')).toHaveLength(TOWERS.length);
    expect(container.querySelectorAll('[data-tower-mirror]')).toHaveLength(TOWERS.length);
  });

  it('calm: animation lives only in classes that the calm rule overrides', () => {
    const { container } = render(<HudScene />);
    container.querySelectorAll('*').forEach((el) => {
      expect(el.getAttribute('style') ?? '').not.toMatch(/animation/);
    });
    const animated = container.querySelectorAll('.hud-ribbon, .hud-ring');
    expect(animated.length).toBeGreaterThan(0);
    const css = readFileSync('src/styles/index.css', 'utf8');
    expect(css).toMatch(/html\.calm \*/);
    expect(css).toMatch(/#hud\.off \.hud-ribbon/);
    expect(css).toMatch(/#hud\.off \.hud-ring/);
  });
});
