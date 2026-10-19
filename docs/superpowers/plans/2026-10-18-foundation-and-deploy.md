# Webfolio Foundation & Deploy Implementation Plan (Plan 1 of 8)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Vite + React + TypeScript + Tailwind site, live on GitHub Pages at `/webfolio/` on every push, with the shared animation engine, the Aero theme, the three routes (Home, Projects, Contact) and placeholder sections that later plans fill in.

**Architecture:** One shared `requestAnimationFrame` loop (`src/engine/loop.ts`) with a read phase then a write phase; animation state lives in plain module objects and refs, never in React state. A cached layout store (`src/engine/layout.ts`) measures sections once and on resize, and exposes pure progress helpers the sections use. Routing is hash-based (`HashRouter`), so deep links like `/webfolio/#/projects/weather-etl` survive a reload on GitHub Pages without a 404 fallback.

**Tech Stack:** Vite, React 19, TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), React Router (`HashRouter`), Vitest + Testing Library + jsdom, `@fontsource/fredoka` + `@fontsource/nunito`, GitHub Actions (`actions/deploy-pages`). Motion, Recharts/D3 and React Three Fiber are installed by the plans that first use them (YAGNI).

**Spec:** `handoff/HANDOFF.md` (what the site is, section by section) and `docs/notes/performance-rules.md` (how it must run). The visual reference is the local mockup `.superpowers/brainstorm/14703-1792306873/content/aero-page-v44.html` (git-ignored; view it with `bash scripts/preview.sh`).

## Global Constraints

- Site is served from `https://spideysnp.github.io/webfolio/`: Vite `base: '/webfolio/'`; every asset URL is built from `import.meta.env.BASE_URL`, never a hard-coded `/files/...` path like the mockup used.
- Theme is permanent Frutiger Aero / Neo-Aero. Colour tokens, verbatim from the mockup `:root`: ink `#0b3f6b`, sky1 `#2a8fe6`, sky2 `#7cc7ff`, sky3 `#e3f5ff`, lime `#8fe04a`, aqua `#5fd8ff`.
- Fonts: Fredoka (display, weights 400/500/600/700) and Nunito (body, 500/700), self-hosted through Fontsource, `font-display: swap`.
- Owner details, verbatim: name `CIRILO`; subtitle `DATA ENGINEERING & CYBERSECURITY · BUILDING INTELLIGENCE FOR THE PHYSICAL WORLD`; email `cperez60@uh.edu`; GitHub `https://github.com/spideysnp`; LinkedIn `https://www.linkedin.com/in/ciriloperez`; résumé notice `My résumé isn't uploaded yet. Check back soon!`.
- Canvas resolution is capped at 1.5× (`Math.min(1.5, devicePixelRatio || 1)`), re-read on resize.
- Every sound effect plays at its own gain of 0.15; the page's master volume is never touched.
- Reduced motion: honour `prefers-reduced-motion: reduce`; the `M` key toggles a preview of it (class `calm` on `<html>`).
- Animation and scroll state never live in React state (no per-frame `setState`).
- CI uses Node 22; local development needs Node 22.13+ (or 24+), matching the toolchain's engines.

## Review Focus

1. **Reloading a deep link on Pages** (`/webfolio/#/projects/<slug>`, also an unknown slug or route) should land on the right page, or fall back to Projects/Home, never a blank screen. Test owned by Task 4.
2. **Asset URLs under the `/webfolio/` base**: images and sounds must resolve under the base path, and every project image named in content must exist in `public/`. Tests owned by Task 3 and Task 5.
3. **A visitor whose system asks for reduced motion** gets calm mode from the first paint, and pressing `M` inside a text field must not toggle it. Test owned by Task 2.
4. **Sound before any click**: browsers block audio until a gesture, and jsdom/old browsers have no `AudioContext`. Calling a sound must never throw. Test owned by Task 3.
5. **Zero-size or degenerate layout** (a hidden tab, a 0 × 0 frame, or a section no taller than the window) must give finite progress values, never `NaN`; the mockup hit exactly this. Test owned by Task 2.

---

## File Structure

```
index.html                     Vite entry: title, meta description, theme colour
vite.config.ts                 base '/webfolio/', React + Tailwind plugins, Vitest config
src/main.tsx                   mounts <App/> inside <HashRouter>
src/App.tsx                    routes + page shell (top bar + <Outlet/>)
src/styles/index.css           Tailwind import, @theme tokens, .glass, calm rules
src/engine/math.ts             clamp, lerp, seg, ease, smooth (pure)
src/engine/layout.ts           cached layout store + pinProgress/enterProgress/inView (pure cores)
src/engine/loop.ts             the one shared rAF loop (read → write)
src/engine/calm.ts             reduced-motion state, M-key toggle, useCalm() hook
src/engine/canvas.ts           canvasDPR(), sizeCanvas(), sprite cache
src/engine/sfx.ts              soundUrl(), sfxPlay(), popSfx()
src/content/site.ts            owner details (Global Constraints values)
src/content/projects.ts        the 12 projects, slug(), mediaUrl()
src/shell/TopBar.tsx           glass nav: Home · Projects · Contact (plain links for now)
src/pages/Home.tsx             sections hero/about/pipeline/talk as placeholders
src/pages/Projects.tsx         placeholder grid + /projects/:slug view
src/pages/Contact.tsx          links + résumé notice
public/media/*.webp            photos copied from the mockup folder (full + _480)
public/sounds/*.mp3            the four sounds from the mockup folder
scripts/check-dist.mjs         post-build check of base-path asset URLs
.github/workflows/deploy.yml   test → build → check → deploy to Pages
```

---

### Task 1: Scaffold Vite + React + TS + Tailwind + Vitest

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig*.json`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/styles/index.css`, `src/test/setup.ts`
- Test: `src/App.test.tsx`
- Modify: `.gitignore` (add `node_modules`, `dist`), `README.md`

**Interfaces:**
- Produces: `npm run dev | build | test | preview`; `App` default export; Tailwind theme tokens `--color-ink`, `--color-sky1`, `--color-sky2`, `--color-sky3`, `--color-lime`, `--color-aqua`, `--font-display`, `--font-body` (usable as `text-ink`, `font-display`, …); `.glass` class.

- [ ] **Step 1: Scaffold in place**

Run: `npm create vite@latest . -- --template react-ts` (keep existing files), then `npm i react-router-dom @fontsource/fredoka @fontsource/nunito` and `npm i -D tailwindcss @tailwindcss/vite vitest jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event`.
Expected: `npm run dev` serves the Vite starter.

- [ ] **Step 2: Write the failing test** in `src/App.test.tsx`

```tsx
it('renders the top bar with Home, Projects and Contact', () => {
  render(<HashRouter><App /></HashRouter>);
  for (const name of ['Home', 'Projects', 'Contact'])
    expect(screen.getByRole('link', { name })).toBeInTheDocument();
});
```

- [ ] **Step 3: Run it** — `npx vitest run src/App.test.tsx` → FAIL (starter App has no such links).

- [ ] **Step 4: Configure and implement**

`vite.config.ts`: `base: '/webfolio/'`, plugins `react()` and `tailwindcss()`, `test: { environment: 'jsdom', setupFiles: './src/test/setup.ts', globals: true }`. `src/styles/index.css`: `@import "tailwindcss";`, Fontsource imports, an `@theme` block with the Global Constraints colours and `--font-display: "Fredoka", …` / `--font-body: "Nunito", …` (fallback lists from the mockup `:root`), and `.glass` copied from the mockup (`background: linear-gradient(180deg, rgba(255,255,255,.85), rgba(210,240,255,.55)); border:1px solid rgba(255,255,255,.9); box-shadow: 0 6px 18px rgba(0,60,120,.18), inset 0 -8px 14px rgba(120,200,255,.25); backdrop-filter: blur(12px) saturate(1.3);`). `App.tsx`: renders a `<nav>` with three `<Link>`s (Task 4 turns it into `TopBar`) and an empty `<main/>`. Remove the starter's demo files and assets.

- [ ] **Step 5: Run tests** — `npm test -- --run` → PASS. Also `npm run build` → succeeds.

- [ ] **Step 6: Commit** — `git add -A && git commit -m "chore: scaffold Vite React TS Tailwind with Vitest"`

---

### Task 2: Engine core — math, layout store, frame loop, calm mode

**Files:**
- Create: `src/engine/math.ts`, `src/engine/layout.ts`, `src/engine/loop.ts`, `src/engine/calm.ts`
- Test: `src/engine/math.test.ts`, `src/engine/layout.test.ts`, `src/engine/loop.test.ts`, `src/engine/calm.test.ts`

**Interfaces:**
- Produces:
  - `clamp(v, a, b): number`, `lerp(a, b, t): number`, `seg(p, a, b): number` (= clamp((p-a)/(b-a),0,1)), `ease(x): number` (cubic in-out), `smooth(a, b, x): number` (smoothstep)
  - `type SectionBox = { top: number; h: number }`
  - `pinProgressOf(box: SectionBox, sy: number, vh: number): number` — 0 when `box.h <= vh` or `vh <= 0`, else `clamp((sy - top) / (h - vh), 0, 1)`
  - `enterProgressOf(box: SectionBox, sy: number, vh: number): number` — `clamp((sy + vh - top) / vh, 0, 1)`, 0 when `vh <= 0`
  - `inViewOf(box: SectionBox, sy: number, vh: number, margin = 0): boolean` — false when `h === 0`
  - `layout` store `{ sy, vw, vh, docH }` plus `measure(): void`, `register(id: string, el: HTMLElement): () => void`, `box(id): SectionBox`, `pinProgress(id)`, `enterProgress(id)`, `inView(id, margin?)`, `onResize(cb: (live: boolean) => void): () => void` (called every frame while resizing with `live = true`, then once 200 ms after it stops with `live = false`)
  - `addFrameTask(task: { read?: () => void; write: (t: number) => void }): () => void` — one shared rAF; per frame: `layout.sy = scrollY`, all reads, then all writes; returns an unsubscribe; the loop stops requesting frames when no tasks remain
  - `isCalm(): boolean`, `setCalm(on: boolean): void`, `useCalm(): boolean` (via `useSyncExternalStore`), `initCalm(): void` (reads `matchMedia('(prefers-reduced-motion: reduce)')`, binds the `M` key, toggles `html.calm`)

- [ ] **Step 1: Write the failing tests**

```ts
// math.test.ts
expect(clamp(5, 0, 1)).toBe(1); expect(lerp(0, 10, .25)).toBe(2.5);
expect(seg(.5, .4, .6)).toBeCloseTo(.5); expect(ease(.5)).toBe(.5); expect(smooth(0, 1, .5)).toBe(.5);
// layout.test.ts
expect(pinProgressOf({ top: 1000, h: 3000 }, 2000, 800)).toBeCloseTo(1000 / 2200);
expect(pinProgressOf({ top: 0, h: 800 }, 50, 800)).toBe(0);           // not taller than the window
expect(pinProgressOf({ top: 0, h: 3000 }, 50, 0)).toBe(0);            // zero-size window: finite, not NaN
expect(enterProgressOf({ top: 900, h: 500 }, 500, 800)).toBe(0.5);
expect(enterProgressOf({ top: 900, h: 500 }, 500, 0)).toBe(0);
expect(inViewOf({ top: 0, h: 0 }, 0, 800)).toBe(false);
expect(inViewOf({ top: 2000, h: 500 }, 0, 800, 1300)).toBe(true);
// loop.test.ts  (stub requestAnimationFrame with a manual queue)
it('runs every read before any write, once per frame', ...)  // order log === ['r1','r2','w1','w2']
it('stops calling a task after unsubscribe', ...)
it('requests one frame per tick no matter how many tasks', ...)
// calm.test.ts
it('starts calm when the system prefers reduced motion', ...)  // stub matchMedia → matches: true; initCalm(); isCalm() === true; html has class 'calm'
it('M toggles calm', ...)                                       // keydown 'm' on window → flips
it('M typed in an input does not toggle', ...)                  // keydown 'm' with target <input> → unchanged
```

- [ ] **Step 2: Run** — `npx vitest run src/engine` → FAIL (modules missing).

- [ ] **Step 3: Implement** the four modules with the signatures above. `layout.measure()` reads `offsetTop`/`offsetHeight` of each registered element (hidden pages measure 0 high, which `inViewOf` treats as out of view). The resize listener schedules a live callback on the next frame and the full callback with a 200 ms debounce, and re-reads the DPR (see Task 3's `canvasDPR`).

- [ ] **Step 4: Run** — `npx vitest run src/engine` → PASS.

- [ ] **Step 5: Commit** — `git commit -am "feat(engine): math, layout store, shared frame loop, calm mode"`

---

### Task 3: Engine media — canvas helpers, sprites, sounds, copied assets

**Files:**
- Create: `src/engine/canvas.ts`, `src/engine/sfx.ts`, `public/media/` (all `*.webp` from the mockup folder), `public/sounds/` (`bubble-pop1.mp3`, `bubble-pop2.mp3`, `bubble-pop3.mp3`, `bubble-sound-transition.mp3`)
- Test: `src/engine/canvas.test.ts`, `src/engine/sfx.test.ts`

**Interfaces:**
- Produces:
  - `canvasDPR(): number` (= `Math.min(1.5, devicePixelRatio || 1)`), `sizeCanvas(cv: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D` (sets the backing store to `w*dpr × h*dpr`, CSS size `w × h`, transform scaled by the DPR)
  - `sprite(key: string, size: number, paint: (g: CanvasRenderingContext2D, size: number) => void): HTMLCanvasElement` (painted once, cached by key)
  - `soundUrl(name: string): string` (= `${import.meta.env.BASE_URL}sounds/${name}`)
  - `sfxPlay(name: string, maxDur?: number, fade = 0.02): void` (gain 0.15; lazily creates the `AudioContext`; resumes it if suspended; cuts at `maxDur` with a linear fade; swallows every error)
  - `popSfx(rand = Math.random): void` (one of the three pops, never the same one twice in a row)
  - `POPS: readonly string[]`, `SFX_GAIN = 0.15`, `TRANSITION_SOUND = { name: 'bubble-sound-transition.mp3', maxDur: 2.3, fade: 0.03 }`

- [ ] **Step 1: Copy the assets**

Run: `mkdir -p public/media public/sounds && cp .superpowers/brainstorm/14703-1792306873/content/*.webp public/media/ && cp .superpowers/brainstorm/14703-1792306873/content/*.mp3 public/sounds/`
Expected: 28 `.webp` files (14 pairs, full + `_480`) and 4 `.mp3` files.

- [ ] **Step 2: Write the failing tests**

```ts
expect(soundUrl('bubble-pop1.mp3')).toBe('/webfolio/sounds/bubble-pop1.mp3');
it('never plays the same pop twice in a row', ...)   // spy on the chosen name with rand stubbed to return 0,0,0 → indices differ each call
it('does not throw when AudioContext is missing', () => { expect(() => sfxPlay('bubble-pop1.mp3')).not.toThrow(); });
it('caps the canvas DPR at 1.5', ...)                // devicePixelRatio = 3 → canvasDPR() === 1.5
it('sizes the backing store by the DPR', ...)        // devicePixelRatio = 2 → sizeCanvas(cv, 100, 50): cv.width 150, cv.height 75, style.width '100px'
it('paints a sprite only once per key', ...)         // paint spy called once across two sprite('k', 32, paint) calls
```

(jsdom has no 2D context: give `HTMLCanvasElement.prototype.getContext` a stub returning `{ setTransform: vi.fn() }` in the test.)

- [ ] **Step 3: Run** — `npx vitest run src/engine/canvas.test.ts src/engine/sfx.test.ts` → FAIL.

- [ ] **Step 4: Implement** `canvas.ts` and `sfx.ts` to the interfaces above (decoded buffers cached per name; fetch from `soundUrl`).

- [ ] **Step 5: Run** — same command → PASS.

- [ ] **Step 6: Commit** — `git add public src/engine && git commit -m "feat(engine): canvas helpers, sprite cache, sounds; copy media"`

---

### Task 4: Content, routes and placeholder pages

**Files:**
- Create: `src/content/site.ts`, `src/content/projects.ts`, `src/shell/TopBar.tsx`, `src/pages/Home.tsx`, `src/pages/Projects.tsx`, `src/pages/Contact.tsx`
- Modify: `src/App.tsx`, `src/main.tsx`
- Test: `src/content/projects.test.ts`, `src/App.routes.test.tsx`

**Interfaces:**
- Consumes: `layout.register` (Task 2), `initCalm` (Task 2).
- Produces:
  - `site = { name, subtitle, email, github, linkedin, resumeNotice }` (Global Constraints values)
  - `type Project = { name: string; tags: string; image: string; slug: string }`; `projects: Project[]` (the 12 from the mockup, in order: Weather ETL / Airflow · Postgres / grass_shore_blue_waves; Spotify Listening Lake / Python · S3 · dbt / sunflowers_underwater_glass_tower; NYC Taxi Warehouse / Snowflake · SQL / tomorrowland_futuristic_city; Stream Monitor / Kafka · Grafana / chrome_spheres_ocean_reflection; Crypto Price Pipeline / Spark · Delta / underwater_eco_dome_city; Retail Forecast / scikit-learn / ladybug_lily_pad_ripples; Wind Power Analytics / Pandas · Streamlit / ocean_city_wind_turbine; Log Search / Elasticsearch / glowing_green_glass_shelves; Sensor Lakehouse / Databricks / underwater_grass_daisies_bubbles; Game Stats API / FastAPI · Redis / windows_vista_desktop; Fish Species CV / PyTorch / fresh_betta_fish_poster; Data Quality Checks / Great Expectations / green_hills_waterfall_bubbles)
  - `slug(name: string): string` — the mockup's rule: lower-case, runs of non `[a-z0-9]` → `-`, trim leading/trailing `-`
  - `mediaUrl(image: string, size?: 480): string` → `${BASE_URL}media/${image}.webp` or `…/${image}_480.webp`
  - `projectBySlug(s: string): Project | undefined`
  - Routes: `/` → `Home` (sections with ids `hero`, `about`, `pipeline`, `talk`, each registered with `layout`); `/projects` and `/projects/:slug` → `Projects` (`:slug` unknown → the grid); `/contact` → `Contact`; `*` → redirect to `/`.

- [ ] **Step 1: Write the failing tests**

```ts
// projects.test.ts
expect(slug('Game Stats API')).toBe('game-stats-api');
expect(slug('  NYC Taxi -- Warehouse! ')).toBe('nyc-taxi-warehouse');
expect(projects).toHaveLength(12);
expect(new Set(projects.map(p => p.slug)).size).toBe(12);
it('every project image exists in public/media, full and 480', ...)   // fs.existsSync for both files
expect(mediaUrl('windows_vista_desktop', 480)).toBe('/webfolio/media/windows_vista_desktop_480.webp');
// App.routes.test.tsx  (render <MemoryRouter initialEntries={[path]}><AppRoutes/></MemoryRouter>)
'/projects/game-stats-api' → heading 'Game Stats API' is shown
'/projects/not-a-project'  → the projects grid is shown (12 tiles), no crash
'/nope'                    → Home (section #hero present)
'/contact'                 → links to mailto:cperez60@uh.edu, GitHub and LinkedIn, and the résumé notice text
```

- [ ] **Step 2: Run** — `npx vitest run src/content src/App.routes.test.tsx` → FAIL.

- [ ] **Step 3: Implement** content modules, `TopBar` (glass capsule, `NavLink`s with an active pill, top-right), placeholder pages (Home: four full-height sections with the hero photo `grass_shore_blue_waves` as background and the name + subtitle in `font-display`; Projects: a simple 3-column grid of tiles using `_480` images, each a `Link` to its slug, and a full view for `:slug`; Contact: the four links). Export `AppRoutes` from `App.tsx` for tests; `main.tsx` wraps `<App/>` in `<HashRouter>` and calls `initCalm()`.

- [ ] **Step 4: Run** — `npm test -- --run` → PASS.

- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: content, hash routes and placeholder pages"`

---

### Task 5: Deploy to GitHub Pages on every push

**Files:**
- Create: `.github/workflows/deploy.yml`, `scripts/check-dist.mjs`
- Modify: `package.json` (script `"check:dist": "node scripts/check-dist.mjs"`), `README.md` (dev, test, deploy notes)

**Interfaces:**
- Consumes: `npm test`, `npm run build` (Task 1).
- Produces: a `deploy` workflow; the site at `https://spideysnp.github.io/webfolio/`.

- [ ] **Step 1: Write the failing check** — `scripts/check-dist.mjs` exits 1 with a message unless: `dist/index.html` exists; every `src`/`href` in it that points at a local file starts with `/webfolio/`; `dist/media/windows_vista_desktop_480.webp` and `dist/sounds/bubble-pop1.mp3` exist.

- [ ] **Step 2: Run it before building** — `rm -rf dist && npm run check:dist` → exits 1 ("dist/index.html missing").

- [ ] **Step 3: Build and re-run** — `npm run build && npm run check:dist` → exits 0.

- [ ] **Step 4: Write the workflow** — on `push` to `main` and `workflow_dispatch`; `permissions: { contents: read, pages: write, id-token: write }`; `concurrency: { group: pages, cancel-in-progress: true }`; job `build`: `actions/checkout`, `actions/setup-node` (`node-version: 22`, `cache: npm`), `npm ci`, `npm test -- --run`, `npm run build`, `npm run check:dist`, `actions/configure-pages`, `actions/upload-pages-artifact` (`path: dist`); job `deploy` (needs build, `environment: github-pages`): `actions/deploy-pages`.

- [ ] **Step 5: Verify locally** — `npm run preview` and open `http://localhost:4173/webfolio/#/projects/game-stats-api` → the project view shows with its image; reload → same page.

- [ ] **Step 6: Commit** — `git add -A && git commit -m "ci: test, build and deploy to GitHub Pages"`

- [ ] **Step 7: Enable Pages (owner action)** — in the repo's Settings → Pages, set Source to "GitHub Actions". Pushing to `main` then deploys; ask the owner before pushing.

---

## Roadmap: the plans after this one

Each is its own plan, written when the previous one lands, and each ports one area of `handoff/HANDOFF.md` from the mockup:

2. **Shell & navigation** (installs Motion): jelly nav pill, menu with two panes + page map, cursor frames with lock-on and click forwarding, custom scrollbar with the green fill, bubble page transition with its sound, keyboard section stops, section glides.
3. **Hero**: floating soap bubbles (DOM physics, sticking, tear-open pop, baked film image), sun + bokeh + light leak, smoke title with the circular parting, aurora ribbons.
4. **About**: the token → attention → network → answer-cards canvas build-up (640vh pin).
5. **Pipeline**: Ingest/Transform/Store/Serve stage canvas, WMP-style player, rail and knob, autoplay and snapping.
6. **Say hi**: bubble letters, cursor gap, the fish, sync readout, Contact me pop.
7. **Projects** (installs Recharts; D3 only for a chart Recharts can't do): endless glossy grid, spotlight, tile lean, hint bubble, project view open/close (the resized fly frame), close bubble goo, live charts per project.
8. **Contact & polish**: links, résumé notice, Aero visualizer, performance pass against `docs/notes/performance-rules.md` (`?fps` meter), accessibility pass. React Three Fiber only if a section is redesigned in 3D.
