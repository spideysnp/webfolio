/// <reference types="node" />
import { existsSync } from 'node:fs';
import path from 'node:path';
import { mediaUrl, projectBySlug, projects, slug } from './projects';

const MEDIA_DIR = path.resolve(__dirname, '../../public/media') + path.sep;

describe('slug', () => {
  it('lower-cases and joins words with dashes', () => {
    expect(slug('Game Stats API')).toBe('game-stats-api');
  });
  it('collapses runs of other characters and trims dashes', () => {
    expect(slug('  NYC Taxi -- Warehouse! ')).toBe('nyc-taxi-warehouse');
  });
});

describe('projects', () => {
  it('has the 12 projects with unique slugs', () => {
    expect(projects).toHaveLength(12);
    expect(new Set(projects.map((p) => p.slug)).size).toBe(12);
  });

  it('keeps each slug derived from its name', () => {
    for (const p of projects) expect(p.slug).toBe(slug(p.name));
  });

  it('every project image exists in public/media, full and 480', () => {
    for (const p of projects) {
      expect(existsSync(`${MEDIA_DIR}${p.image}.webp`), `${p.image}.webp`).toBe(true);
      expect(existsSync(`${MEDIA_DIR}${p.image}_480.webp`), `${p.image}_480.webp`).toBe(true);
    }
  });

  it('finds a project by slug, or undefined', () => {
    expect(projectBySlug('game-stats-api')?.name).toBe('Game Stats API');
    expect(projectBySlug('not-a-project')).toBeUndefined();
  });
});

describe('mediaUrl', () => {
  it('builds URLs under the base path', () => {
    expect(mediaUrl('windows_vista_desktop')).toBe('/webfolio/media/windows_vista_desktop.webp');
    expect(mediaUrl('windows_vista_desktop', 480)).toBe('/webfolio/media/windows_vista_desktop_480.webp');
  });
});
