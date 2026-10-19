// Post-build check: the built site must load from the /webfolio/ base on GitHub Pages.
// Plain Node ESM, no dependencies. Exits 1 with a list of problems, or prints "dist OK".
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Resolved from this script's location, so the check works from any working directory.
const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const BASE = '/webfolio/';
const REQUIRED = ['media/windows_vista_desktop_480.webp', 'sounds/bubble-pop1.mp3'];

const fail = (msgs) => {
  console.error('check:dist failed:\n' + msgs.map((m) => `  - ${m}`).join('\n'));
  process.exit(1);
};

// Absolute URLs to other origins, inline data, mail links and in-page anchors are not local files.
const isExternal = (url) => /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(url);

const indexPath = join(DIST, 'index.html');
if (!existsSync(indexPath)) fail([`${indexPath} missing (run npm run build first)`]);

const problems = [];
const html = readFileSync(indexPath, 'utf8');

// Name must follow whitespace (or the start), so data-src / data-href are not matched.
const localUrls = [...html.matchAll(/(?:^|\s)(?:src|href)\s*=\s*(["'])(.*?)\1/gi)]
  .map((m) => m[2].trim())
  .filter((url) => url && !isExternal(url));

for (const url of localUrls) {
  if (!url.startsWith(BASE)) problems.push(`index.html: "${url}" does not start with ${BASE}`);
}

// CSS linked from index.html: every local url(...) must be under the base (or a data: URI).
const cssFiles = localUrls.filter((url) => url.startsWith(BASE) && /\.css(?:[?#]|$)/.test(url));
for (const url of cssFiles) {
  const file = join(DIST, url.slice(BASE.length).replace(/[?#].*$/, ''));
  if (!existsSync(file)) {
    problems.push(`${url} is linked from index.html but ${file} is missing`);
    continue;
  }
  const css = readFileSync(file, 'utf8');
  for (const m of css.matchAll(/url\(\s*(["']?)([^"')]*)\1\s*\)/gi)) {
    const ref = m[2].trim();
    if (!ref || isExternal(ref)) continue;
    if (!ref.startsWith(BASE)) problems.push(`${file}: url(${ref}) does not start with ${BASE}`);
  }
}

for (const rel of REQUIRED) {
  if (!existsSync(join(DIST, rel))) problems.push(`${join(DIST, rel)} missing`);
}

if (problems.length) fail(problems);
console.log(`dist OK (${localUrls.length} local URLs in index.html, ${cssFiles.length} CSS file(s) checked)`);
