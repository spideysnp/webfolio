# Webfolio Shell & Navigation Implementation Plan (Plan 2 of 8)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Port the mockup's site-wide shell to React: the jelly nav pill, the menu with its page map, the framed cursor, the Aero scrollbar, the bubble-flood page transition with its sound, keyboard section stops and the in-between section glides.

**Architecture:** Each shell piece is a small React component over a pure model module (geometry, timing, stop lists) that carries the tests. Per-frame work runs as tasks on the shared loop (`src/engine/loop.ts`) and writes styles through refs. Shared flags (menu open, screen covered) live in a tiny external store (`src/shell/shellState.ts`) read with `useSyncExternalStore` for rendering and with plain getters inside frame tasks. Motion drives the menu, the pill spring and the scrollbar↔map flight. Page changes render through a "shown location" that only updates once the bubble flood covers the screen.

**Tech Stack:** Plan 1 stack (Vite 8, React 19, TS 6, Tailwind 4, React Router 7 `HashRouter`, Vitest 4 + Testing Library, oxlint) plus `motion` (import from `motion/react`).

**Spec:** `handoff/HANDOFF.md` ("Global" and "Carry into Plan 2"), `docs/notes/performance-rules.md`, and the mockup `.superpowers/brainstorm/14703-1792306873/content/aero-page-v44.html` (git-ignored; `bash scripts/preview.sh` serves it at http://localhost:8000). Every value below is copied from that mockup.

## Global Constraints

- Everything in Plan 1's Global Constraints still holds (base `/webfolio/`, Aero tokens, fonts, owner details, DPR ≤ 1.5, gain 0.15 per effect, calm mode, no per-frame React state, Node 22.13+).
- Never push to GitHub; commit locally only.
- Scrolling to a section always uses `layout.box(id).top`; never `#id` anchors or `scrollIntoView` (the hash belongs to the router).
- Easing names used below: `EASE_MENU = cubic-bezier(.76,0,.24,1)`, `EASE_OUT_SOFT = cubic-bezier(.2,.8,.2,1)`, `EASE_IN_HARD = cubic-bezier(.55,0,.8,.3)`.
- Reduced motion (`isCalm()`): no flood (instant page swap), no glides (instant jumps), no pill spring (snap), menu opens and closes without the staged delays, custom cursor off.
- The custom cursor only exists on `(hover: hover) and (pointer: fine)` devices and when not calm; otherwise the native cursor stays.

## Review Focus

1. **Navigating again while the flood is running** (a second nav click, browser Back mid-flood) should end on the last requested page, with the flood finishing and never leaving the screen covered. Test owned by Task 7.
2. **Keyboard and screen-reader use of the menu**: when it opens, focus moves into it and Tab stays inside; Esc closes it and returns focus to the menu button; `aria-expanded` and `aria-hidden` stay in sync. Test owned by Task 6.
3. **Touch devices (no fine pointer)**: no custom cursor is rendered, the native cursor is kept, and click forwarding is off. Test owned by Task 5.
4. **Reduced motion across the shell**: the page swaps without a flood, keyboard and menu jumps are instant, and the pill snaps. Tests owned by Tasks 2, 6 and 7.
5. **A page that doesn't scroll** (Contact on a tall screen, Projects): the scrollbar hides, keyboard stops do nothing, and the page map shows finite values. Tests owned by Tasks 2, 3 and 6.

---

## File Structure

```
src/engine/loop.ts            write(t, dt): dt in ms since the previous frame (first frame: 16.7)
src/engine/layout.ts          + onLayoutChange(cb): fires (next frame) when the body observer re-measures
src/engine/sfx.ts             + armSfx(): first pointerdown/keydown pre-loads all four sounds and resumes the context
src/test/setup.ts             afterEach resets every engine + shell module; ResizeObserver/matchMedia stubs
src/styles/index.css          calm rules, prefers-reduced-motion fallback, hidden native scrollbar, has-cursor rules
src/shell/shellState.ts       { menuOpen, covered, menuCovering } store: get/set/subscribe + useShell()
src/shell/scroll.ts           glide controller + homeStops/nextStop/nudgeTarget (pure) + nudge watcher
src/shell/keyboard.ts         key handling → scroll.ts
src/shell/scrollbarModel.ts   thumbGeometry() (pure)
src/shell/Scrollbar.tsx       track, green fill, knob; drag, click, held glow
src/shell/jelly.ts            pill stretch/squish math (pure)
src/shell/TopBar.tsx          rewritten: glass capsule, pressed pill + hover bubble on Motion springs
src/shell/cursorTarget.ts     pickTarget(), frameFor(), tagText() (pure-ish, DOM queries injected)
src/shell/Cursor.tsx          brackets, dot, tag; click forwarding
src/shell/menuModel.ts        MENU_ITEMS, mapShares(), mapValues(), fillLine(), whereAmI() (pure)
src/shell/Menu.tsx            MenuButton + panes + list + preview + page map + footer
src/shell/mapFly.ts           scrollbar ↔ page-map flight (Motion animate)
src/shell/wipe.ts             flood model: makeFlood(), floodFrame() (pure) + wipeBubble sprite
src/shell/PageTransition.tsx  canvas overlay + useShownLocation() (route swap when covered)
src/App.tsx                   Shell mounts TopBar, Menu, Scrollbar, Cursor, PageTransition; Routes use the shown location
```

---

### Task 1: Engine follow-ups, shell state, base CSS

**Files:**
- Modify: `src/engine/loop.ts`, `src/engine/layout.ts`, `src/engine/sfx.ts`, `src/test/setup.ts`, `src/styles/index.css`, `src/main.tsx`, `docs/notes/performance-rules.md`
- Create: `src/shell/shellState.ts`, `src/shell/CalmBadge.tsx` (glass badge bottom-left, `left:16px; bottom:16px`, text "Calm mode: reduced motion · press M to switch", rendered only while `useCalm()`)
- Test: `src/engine/loop.test.ts`, `src/engine/layout.test.ts`, `src/engine/sfx.test.ts`, `src/shell/shellState.test.ts`

**Interfaces:**
- Produces:
  - `type FrameTask = { read?: () => void; write: (t: number, dt: number) => void }` (dt in ms, clamped to 0–100; first frame 16.7)
  - `onLayoutChange(cb: () => void): () => void` (also `layout.onLayoutChange`): called once on the next frame after a body-observer re-measure, and after the 200 ms resize settle
  - `armSfx(): void` (idempotent; adds once-listeners for `pointerdown` and `keydown` that call the context's `resume()` and fetch+decode `POPS` and `TRANSITION_SOUND.name`)
  - `shellState`: `getShell(): { menuOpen: boolean; covered: boolean; menuCovering: boolean; skipNextFlood: boolean }` (`skipNextFlood`: set by the menu before it navigates, consumed and cleared by Task 7's `useShownLocation`), `setShell(patch: Partial<…>): void`, `subscribeShell(cb): () => void`, `useShell(): ShellSnapshot`, `pageHidden(): boolean` (= covered || menuCovering), `__resetForTests()`

- [ ] **Step 1: Write the failing tests**

```ts
// loop.test.ts
it('passes dt to write, 16.7 on the first frame', ...)  // frames at t=1000 then 1033 → dts [16.7, 33]
it('clamps dt to 100 after a stall', ...)              // t=1000 then 5000 → second dt 100
// layout.test.ts
it('onLayoutChange fires once on the next frame after the body observer re-measures', ...)
it('onLayoutChange fires after the resize settle', ...)
// sfx.test.ts
it('armSfx preloads every sound on the first pointerdown, once', ...)  // fake fetch called for 4 names; a second pointerdown adds none
// shellState.test.ts
it('notifies subscribers only when a value changes', ...)
it('pageHidden is true while covered or while the menu covers', ...)
it('CalmBadge shows only in calm mode', ...)
```

- [ ] **Step 2: Run** — `npx vitest run src/engine src/shell` → FAIL.

- [ ] **Step 3: Implement** the interfaces. Update every existing `FrameTask` caller/test to the new `write(t, dt)`. In `src/test/setup.ts` add `afterEach` calling every module's `__resetForTests()` (engine: layout, loop, calm, canvas, sfx; shell: shellState and, as later tasks add them, scroll/keyboard), plus stubs when missing: `window.matchMedia` (matches false, add/removeEventListener) and `ResizeObserver` (observe/disconnect no-ops). `main.tsx` calls `armSfx()` next to `initCalm()`. `index.css`: hide the native page scrollbar (`html { scrollbar-width:none } html::-webkit-scrollbar { display:none }`); `html.calm *, html.calm *::before, html.calm *::after { animation-duration:0s !important; transition-duration:0s !important; scroll-behavior:auto !important }` and the same block inside `@media (prefers-reduced-motion: reduce)`; `html.has-cursor, html.has-cursor * { cursor:none }`. In `performance-rules.md` change the resize line to "Resize: live re-size every frame while resizing, full rebuild 200 ms after it stops."

- [ ] **Step 4: Run** — `npm test -- --run`, `npx tsc -b`, `npm run lint` → all pass.

- [ ] **Step 5: Commit** — `git commit -am "feat(engine): frame dt, layout-change signal, sound arming, shell state"`

---

### Task 2: Scroll controller and keyboard stops

**Files:**
- Create: `src/shell/scroll.ts`, `src/shell/keyboard.ts`
- Modify: `src/App.tsx` (start both in `Shell` with an effect)
- Test: `src/shell/scroll.test.ts`, `src/shell/keyboard.test.ts`

**Interfaces:**
- Consumes: `layout`, `addFrameTask` (dt), `isCalm`, `getShell`.
- Produces:
  - `homeStops(b: Record<'hero'|'about'|'pipeline'|'talk', SectionBox>, vh: number): number[]` → sorted, de-duplicated `[0, aT, aE, pT, pT+(pE-pT)/3, pT+2(pE-pT)/3, pE, tT, tE]`, where `xT = top` and `xE = top + max(0, h - vh)`
  - `contactStops(listenTop: number): number[]` → `[0, listenTop]`
  - `nextStop(stops: number[], from: number, dir: 1 | -1): number | null` (first stop beyond `from ± 4`)
  - `nudgeTarget(b, sy: number, vh: number, dir: 1 | -1): number | null` — if `sy` is more than 2 px past a section's hold end and more than 2 px before the next section's top, return the next top (dir 1) or that hold end (dir -1); else null
  - `glideTo(y: number, kind: 'key' | 'nudge' | 'jump'): void` — durations: key `min(1450, 780 + d*0.26)` with ease-out `1-(1-x)^3.2`; nudge `950 + d*0.75` with cubic in-out; jump (and any kind when calm) instant
  - `glideTarget(): number | null` (where a running glide is headed), `cancelGlide(): void`
  - `startScroll(getPage: () => string): () => void` — runs the glide frame task and the nudge watcher (Home only; 240 ms after scrolling stops; off when calm, menu open, covered, or a pointer is held on the scrollbar); a `wheel` or `pointerdown` cancels a glide
  - `startKeyboard(getPage: () => string): () => void` — forward: ArrowDown, ArrowRight, Space; back: ArrowUp, ArrowLeft, Shift+Space; ignored when the menu is open, on `/projects`, with meta/ctrl/alt, or when the target is input/textarea/select/contenteditable/button; stops from `homeStops` on `/`, `contactStops` on `/contact`; pressing again mid-glide continues from `glideTarget()`
  - `__resetForTests()` in both

- [ ] **Step 1: Write the failing tests**

```ts
const b = { hero: { top: 0, h: 800 }, about: { top: 800, h: 1760 }, pipeline: { top: 2560, h: 3200 }, talk: { top: 5760, h: 1600 } };
expect(homeStops(b, 800)).toEqual([0, 800, 1760, 2560, 3360, 4160, 4960, 5760, 6560]);
expect(nextStop([0, 800, 1760], 0, 1)).toBe(800);
expect(nextStop([0, 800, 1760], 802, 1)).toBe(1760);     // within 4 px counts as "at" the stop
expect(nextStop([0, 800], 0, -1)).toBeNull();
expect(nudgeTarget(b, 2000, 800, 1)).toBe(2560);           // between About's hold end (1760) and Pipeline
expect(nudgeTarget(b, 2000, 800, -1)).toBe(1760);
expect(nudgeTarget(b, 1000, 800, 1)).toBeNull();           // inside About's hold
it('a key glide lasts min(1450, 780 + d*0.26) ms', ...)    // fake loop: 0 → 2000 px ends at 1300 ms
it('calm makes every glide instant', ...)
it('a wheel event cancels a running glide', ...)
it('ArrowDown on Home glides to the next stop; Shift+Space goes back', ...)
it('keys do nothing on /projects, with the menu open, or inside an input', ...)
it('on a page that does not scroll the keys do nothing', ...)   // all stops equal 0
```

- [ ] **Step 2: Run** — `npx vitest run src/shell/scroll.test.ts src/shell/keyboard.test.ts` → FAIL.

- [ ] **Step 3: Implement** both modules; `Shell` starts them with the current page from `useLocation()` (read through a ref, so the effect runs once).

- [ ] **Step 4: Run** — `npm test -- --run` → PASS.

- [ ] **Step 5: Commit** — `git commit -am "feat(shell): scroll glides, section nudge, keyboard stops"`

---

### Task 3: Aero scrollbar

**Files:**
- Create: `src/shell/scrollbarModel.ts`, `src/shell/Scrollbar.tsx`
- Modify: `src/App.tsx` (mount in `Shell`)
- Test: `src/shell/scrollbarModel.test.ts`, `src/shell/Scrollbar.test.tsx`

**Interfaces:**
- Consumes: `layout`, `addFrameTask`, `onLayoutChange`, `glideTo`, `cancelGlide`, `getShell`.
- Produces:
  - `thumbGeometry(docH: number, vh: number, sy: number, track: number): { h: number; y: number; fill: number } | null` — null when `docH <= vh + 1` or `track <= 0`; `h = max(44, track*vh/docH)`, `y = (track - h) * sy/(docH - vh)`, `fill = max(0, y + h/2 - 1)`
  - `<Scrollbar />` with `data-testid="sbar"`, `data-cursor="scroll"`, `role="scrollbar"` + `aria-controls`/`aria-valuenow` (0–100); hidden (`hidden` attr) when geometry is null, on `/projects`, or while `html.sbar-morph` is set; refs exported for Task 6: `sbarRefs = { bar, fill, thumb }`
- Look (mockup `#sbar`, `#sfill`, `#sthumb`): fixed `top:12px; bottom:12px; right:6px; width:12px`, glass track, green fill gradient `linear-gradient(90deg, #d2f7b4 0%, #7bd847 48%, #45b417 52%, #86e156 100%)`, silver knob with green end caps; class `held` adds the glow `0 0 0 2px rgba(255,255,255,.95), 0 0 12px 4px rgba(120,225,80,.85)`.
- Behaviour: the frame task writes height/transform/fill only when changed; dragging the knob maps pixels to scroll (`dy * (docH - vh) / (track - h)`); clicking the track jumps (smooth via `glideTo(…, 'key')`) to centre that point; `held` while any pointer is down on it.

- [ ] **Step 1: Write the failing tests**

```ts
expect(thumbGeometry(800, 800, 0, 700)).toBeNull();                 // page doesn't scroll
expect(thumbGeometry(8000, 800, 0, 700)).toEqual({ h: 70, y: 0, fill: 34 });
expect(thumbGeometry(8000, 800, 7200, 700)).toEqual({ h: 70, y: 630, fill: 664 });
expect(thumbGeometry(80000, 800, 0, 700)!.h).toBe(44);              // minimum knob
it('is hidden on /projects and when the page does not scroll', ...)
it('adds held while the pointer is down and removes it on pointerup', ...)
```

- [ ] **Step 2: Run** — `npx vitest run src/shell/scrollbar` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — `npm test -- --run` → PASS. Then `npm run dev`, open `http://localhost:5173/webfolio/` next to the mockup (`bash scripts/preview.sh`, port 8000): the knob, fill and glow match.
- [ ] **Step 5: Commit** — `git commit -am "feat(shell): aero scrollbar"`

---

### Task 4: Nav bar with the jelly pill (installs Motion)

**Files:**
- Create: `src/shell/jelly.ts`
- Modify: `src/shell/TopBar.tsx`, `package.json`
- Test: `src/shell/jelly.test.ts`, `src/shell/TopBar.test.tsx`

**Interfaces:**
- Produces:
  - `pillStretch(vxPxPerSec: number): number` = `min(0.18, |vx| / 4200)`
  - `pillScale(w: number, stretch: number, squish: number): { sx: number; sy: number }` = `{ sx: (w/100)*(1+stretch)*(1-squish*0.12), sy: (1-stretch*0.45)*(1-squish*0.2) }` (the pill element is 100 px wide and scaled)
  - `PILL_SPRING = { stiffness: 123.5, damping: 18.06, mass: 1 }` (the exact conversion of the mockup's per-frame k 0.04 / damping 0.74 at 60 fps); squish starts at 0.45 on click and decays ×0.93 per frame (≈ `exp(-4.35·s)`)
  - `hoverTarget(pointerX: number, links: { left: number; width: number }[]): { x: number; w: number }` — width of the nearest link, `x = clamp(pointerX - w/2, firstLeft, lastRight - w)`
- Look and placement: mockup `nav`, `nav::before` (rainbow rim), `nav::after` (gloss cap), `.nav-pill.on` (pressed, follows the current route), `.nav-pill.hover` (bubble that follows the pointer while hovering); fixed `top:14px; right:96px`; link text 13px/700. Keep `NavLink` accessible names "Home", "Projects", "Contact" and `aria-current`.
- Calm: springs replaced by direct set (no stretch, no squish).

- [ ] **Step 1: Install** — `npm i motion`.
- [ ] **Step 2: Write the failing tests**

```ts
expect(pillStretch(0)).toBe(0); expect(pillStretch(420)).toBeCloseTo(0.1); expect(pillStretch(-2100)).toBe(0.18);   // capped
expect(pillScale(100, 0, 0)).toEqual({ sx: 1, sy: 1 });
expect(hoverTarget(5, [{ left: 0, width: 60 }, { left: 64, width: 80 }])).toEqual({ x: 0, w: 60 });
expect(hoverTarget(500, [{ left: 0, width: 60 }, { left: 64, width: 80 }])).toEqual({ x: 64, w: 80 });
it('the pressed pill sits under the active link after navigating', ...)   // its target x equals the active link's offsetLeft (jsdom: stub offsetLeft/offsetWidth)
it('in calm mode the pill snaps without a spring', ...)
```


- [ ] **Step 3: Run** — `npx vitest run src/shell/jelly.test.ts src/shell/TopBar.test.tsx` → FAIL.
- [ ] **Step 4: Implement** with `useSpring` for x and width, `useVelocity` on x for the stretch, a squish motion value, and a `useTransform` composing the transform string; the existing `App.test.tsx` and route tests keep passing.
- [ ] **Step 5: Run** — `npm test -- --run` → PASS; check in the dev server that hovering glides the bubble after the pointer and clicking settles with one small give, as in the mockup.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "feat(shell): glass nav with jelly pill (Motion)"`

---

### Task 5: Framed cursor

**Files:**
- Create: `src/shell/cursorTarget.ts`, `src/shell/Cursor.tsx`
- Modify: `src/App.tsx` (mount in `Shell`)
- Test: `src/shell/cursorTarget.test.ts`, `src/shell/Cursor.test.tsx`

**Interfaces:**
- Produces:
  - `BOXABLE = 'a, button, .tile, [data-boxable]'`, `BUBBLY = '.rb, nav a, [data-bubbly]'`; `boxable(el: Element | null): el is HTMLElement` (matches BOXABLE and not BUBBLY)
  - `NEAR`: 16 sample offsets, 8 directions at radius 11 and 18
  - `pickTarget(x, y, under: Element | null, current: HTMLElement | null, rectOf: (el) => DOMRect, at: (x, y) => Element | null): HTMLElement | null` — 1) the `[data-cursor]` ancestor of `under` if boxable; 2) `current` while the pointer is within 26 px of its frame; 3) the first boxable `[data-cursor]` found at `NEAR` offsets; 4) the non-boxable `[data-cursor]` ancestor (label only)
  - `framePad(el, rect): number` → 12 for `.tile`, 7 when `rect.width < 16`, else 8
  - `tagText(label: string, rand = Math.random): string` → `${label} ${(rand()*0.9+0.05).toFixed(2)}`
  - `<Cursor />`: renders `.cur-box` (four corner brackets), `.cur-dot`, `.cur-tag` only when `matchMedia('(hover: hover) and (pointer: fine)').matches` and not calm, and sets `html.has-cursor`; frame task lerps: box position 0.22 framed / 0.35 free, box size 0.22, dot 0.3 framed / 0.09 free; tag at the frame's top-left minus 24 px when framed (tiles: beside the pointer +22/+18); hides (`cur-off`) when the pointer leaves the window or the window blurs; brackets turn ink-coloured while the menu is open
  - Click forwarding (capture listener): a trusted click while framed on a boxable target, landing just outside it, calls `target.click()` instead
- Look: mockup `.cur-box`, `.cur-dot`, `.cur-tag` CSS.

- [ ] **Step 1: Write the failing tests**

```ts
it('locks onto a link 14 px away, holds it at 24 px, lets go at 40 px', ...)   // fake rects + `at` returning the link only for points inside it
it('ignores bubbly elements (nav links)', ...)
expect(framePad(tile, { width: 300 } as DOMRect)).toBe(12);
expect(tagText('open', () => 0)).toBe('open 0.05');
it('renders nothing and keeps the native cursor on a touch device', ...)      // matchMedia(hover/fine) → false: no .cur-box, no html.has-cursor
it('forwards a click that lands just outside the locked target', ...)
```

- [ ] **Step 2: Run** — `npx vitest run src/shell/cursor` → FAIL.
- [ ] **Step 3: Implement.** Give the existing links/buttons `data-cursor` labels: nav links none (bubbly), project tiles "click to open", contact links "open", the email link "write to me".
- [ ] **Step 4: Run** — `npm test -- --run` → PASS; dev-server check: the frame wraps links and project tiles and reaches out to them from about 18 px.
- [ ] **Step 5: Commit** — `git commit -am "feat(shell): framed cursor with lock-on"`

---

### Task 6: Menu and page map

**Files:**
- Create: `src/shell/menuModel.ts`, `src/shell/mapFly.ts`, `src/shell/Menu.tsx`
- Modify: `src/App.tsx` (mount in `Shell`)
- Test: `src/shell/menuModel.test.ts`, `src/shell/Menu.test.tsx`

**Interfaces:**
- Consumes: `layout`, `glideTo`, `cancelGlide`, `setShell`, `getShell`, `sbarRefs`, `useNavigate`, `site`, `projects.length`.
- Produces:
  - `MENU_ITEMS`: `[{ n:'01', title:'Home', em:'the top', go:'hero' }, { '02','About','who I am','about' }, { '03','Pipeline','how it flows','pipeline' }, { '04','Say hi','bubble letters','talk' }, { '05','Projects','the grid','/projects' }, { '06','Contact','links + music','/contact' }]`
  - `MENU_TITLE = ['Cirilo', 'Where data matters.', 'How it flows.', 'Say hi.', 'Rendered on drag.', "Let's build something."]`; `MENU_SUB = ['data engineering & cybersecurity', 'who i am · what i care about', 'ingest · transform · store · serve', 'bubble letters · a passing fish', `${projects.length} projects · case files`, 'email · github · linkedin · music']`; `MAP_NAMES = ['home', 'about', 'pipeline', 'say hi', 'projects', 'contact']`
  - `mapShares(homeH: number[]): number[]` → the four Home sections at `0.72 * h / sum`, then `0.14`, `0.14`
  - `mapSegments(H: number, homeH: number[], gap = 5): { top: number; h: number }[]` (heights `share * (H - 5*gap)`)
  - `whereAmI(page: string, sy: number, vh: number, tops: number[]): number` → 4 on `/projects`, 5 on `/contact`, else the last Home section whose `top - vh/2 <= sy`
  - `mapValues(page, segs, homeH, sy, vh, docH): { f: number[]; youY: number; here: number; read: string }` — Home: fills by `homeP*homeT` through the four sections; Projects: `[1,1,1,1,0.5,0]`, YOU at the middle of segment 4, read `'ON PROJECTS'`; Contact: first five full, Contact by page progress; `youY` clamped to `[15, H-15]`; read `${round(pageP*100)}% READ`
  - `fillLine(f: number[], segs): number` (where the green ends)
  - `<Menu />` = menu button (top 14, right 30, 50×50, two lines → X with `.45s cubic-bezier(.7,0,.2,1)`) + `#menu` panel
- Timings (mockup): panes `transform .7s EASE_MENU`, closing waits `.45s`; body fades in `.35s` after `.62s`; rows rise from `translateY(110%)` over `.7s EASE_OUT_SOFT` with delay `.62s + i*55ms`; closing rows drop `.42s EASE_IN_HARD` with delay `(5-i)*45ms`; `menuCovering` turns on 760 ms after opening; choosing an item glides the map (knob and green together, 850 ms ease in-out quad) then closes 60 ms later; scrollbar → map flight 760 ms after 40 ms, map → scrollbar 720 ms after 380 ms, both `EASE_MENU`; on Projects (no scrollbar) the map draws in top-down: each segment `clip-path inset(0 0 100% 0) → inset(0)` over 360 ms with delay `760 + top/H*520`, and closing squeezes the bars (`scaleY(.04)`, `.38s EASE_IN_HARD`, delay `j*40ms`).
- Behaviour: the row for where you are shows a green " ●" after its number (`#5ec22b`); hovering a row or a map segment fills the preview (`NN · name`, title, subtitle) and slides it to sit level with that segment (`top .45s EASE_OUT_SOFT`), and the hovered segment gets a blue ring; a Home item scrolls instantly to `layout.box(go).top` behind the panes (navigating to `/` first if needed, without the flood); a page item sets `skipNextFlood` and navigates (the panes already cover the screen); Esc closes; the wheel is blocked while open; focus moves to the first item on open, Tab is trapped, focus returns to the button on close; footer: "Say hello" + email, "Elsewhere" + GitHub ↗ and LinkedIn ↗ (no résumé).

- [ ] **Step 1: Write the failing tests**

```ts
expect(mapShares([800, 1760, 3200, 1600]).map(x => +x.toFixed(4))).toEqual([0.0783, 0.1722, 0.313, 0.1565, 0.14, 0.14]);
expect(whereAmI('/', 0, 800, [0, 800, 2560, 5760])).toBe(0);
expect(whereAmI('/', 2200, 800, [0, 800, 2560, 5760])).toBe(2);
expect(whereAmI('/contact', 0, 800, [])).toBe(5);
it('Projects map: four full, projects half, YOU mid-segment, ON PROJECTS', ...)
it('youY never leaves the bar', ...)                              // sy beyond docH → youY === H - 15
it('values stay finite when the page does not scroll', ...)       // docH === vh
expect(fillLine([1, 1, 0.5, 0, 0, 0], segs)).toBe(segs[2].top + 0.5 * segs[2].h);
it('opens with aria-expanded, moves focus in, traps Tab, Esc closes and returns focus', ...)
it('choosing Pipeline scrolls to layout.box("pipeline").top and closes', ...)   // fake timers
it('choosing Contact navigates without starting the flood', ...)
it('in calm mode it opens and closes without the staged delays', ...)
```

- [ ] **Step 2: Run** — `npx vitest run src/shell/menu` → FAIL.
- [ ] **Step 3: Implement** (`AnimatePresence` + `motion` variants for panes, rows and the body; `mapFly.ts` uses Motion's `animate()` on cloned segment elements, the way the mockup's `fly()` does, and toggles `html.sbar-morph`).
- [ ] **Step 4: Run** — `npm test -- --run` → PASS; dev-server check against the mockup: panes meet, rows rise one by one, the scrollbar flies into the map and back, choosing an item glides the knob before closing.
- [ ] **Step 5: Commit** — `git commit -am "feat(shell): menu with page map"`

---

### Task 7: Bubble-flood page transition

**Files:**
- Create: `src/shell/wipe.ts`, `src/shell/PageTransition.tsx`
- Modify: `src/App.tsx` (Routes render the shown location; remove the old scroll-reset effect)
- Test: `src/shell/wipe.test.ts`, `src/shell/PageTransition.test.tsx`

**Interfaces:**
- Consumes: `addFrameTask`, `sizeCanvas`, `sprite`, `sfxPlay`, `TRANSITION_SOUND`, `setShell`, `isCalm`.
- Produces:
  - `makeFlood(W: number, H: number, rand = Math.random): Bubble[]` — 340 bubbles: `r = 5 + rand^2.2 * 140`, `x = rand*W`, `y0 = H + r + rand*1.5H`, `sp = 0.85 + rand*0.5 + (r < 20 ? 0.25 : 0)`, `sway = 2 + rand*9`, `wob = 0.03 + rand*0.04`, `wf = 90 + rand*80`, `v = i % 6`, `ph = rand*6`; sorted by `r` ascending (big ones drawn last, in front)
  - `floodFrame(e: number, H: number): { k: number; top: number; covered: boolean; done: boolean }` — `TOTAL = 1050`, `k = min(1, e/TOTAL)`, `top = H*(1.05 - 3k)`, band height `1.8H`, `covered` once `top + 0.1H <= 0`, `done` when `e > TOTAL + 80`
  - `bubbleY(b, k, H) = b.y0 - k*H*3.1*b.sp`; `bubbleX(b, e) = b.x + sin(e/160 + b.ph)*b.sway`; wobble `w = sin(e/b.wf + b.ph)*b.wob`, drawn `rx = r(1+w)`, `ry = r(1-w)`
  - `wipeBubble(v: number): HTMLCanvasElement` — the mockup's 160 px sprite recipe (conic film ring, clear body, bright rim, window highlight, two soft hot spots, faint low reflection), cached via `sprite('wipeBub'+v, 160, …)`
  - water band gradient stops: `0 rgba(190,232,255,0)`, `.1 rgba(170,224,252,.96)`, `.5 rgba(120,196,244,1)`, `.9 rgba(95,175,238,.96)`, `1 rgba(95,175,238,0)`
  - `useShownLocation(): Location` — returns the location to render; when the top-level page changes (`/`, `/projects`, `/contact`; `/projects/:slug` counts as `/projects`) it starts a flood, plays the transition sound, sets `covered` while covered, swaps the shown location and scrolls to 0 when covered, and clears the overlay when done; first load, calm, or a navigation made from the menu swap at once; a new navigation during a flood retargets the same flood (the swap uses the latest location)
  - `<PageTransition />` — fixed full-screen canvas (`z-index:81; pointer-events:none`), shown only during a flood

- [ ] **Step 1: Write the failing tests**

```ts
expect(makeFlood(1000, 800, () => 0.5)).toHaveLength(340);
expect(floodFrame(0, 800)).toMatchObject({ covered: false, done: false });
expect(floodFrame(402, 800).covered).toBe(false);          // covered once 1.15 <= 3k, i.e. e >= 402.5 ms
expect(floodFrame(403, 800).covered).toBe(true);
expect(floodFrame(1131, 800).done).toBe(true);
it('swaps the page only once the flood covers the screen', ...)         // fake loop + timers: Home stays rendered until covered, then Contact
it('a second navigation during a flood ends on the last page, overlay cleared', ...)
it('first load, calm mode, and menu navigation swap without a flood', ...)
it('/projects ↔ /projects/:slug does not flood', ...)
it('plays the transition sound once per flood, cut at 2.3 s', ...)      // sfxPlay spy: ('bubble-sound-transition.mp3', 2.3, 0.03)
```


- [ ] **Step 2: Run** — `npx vitest run src/shell/wipe.test.ts src/shell/PageTransition.test.tsx` → FAIL.
- [ ] **Step 3: Implement**; `Shell` renders `<Outlet />` through `useShownLocation()` (`<Routes location={shown}>` in `AppRoutes`), and the menu marks its navigations so they skip the flood.
- [ ] **Step 4: Run** — `npm test -- --run`, `npx tsc -b`, `npm run lint`, `npm run build`, `npm run check:dist` → all pass; dev-server check: clicking Contact floods the screen with bubbles and water, the page changes out of sight, and the sound plays once.
- [ ] **Step 5: Commit** — `git commit -am "feat(shell): bubble-flood page transition"`

---

## Deviations (recorded after the build, 2026-10-19)

- `motion` is pinned to exactly `14.0.0` (the newest release at least two weeks old), not `npm i motion` latest.
- `PILL_SPRING` is `{ stiffness: 123.5, damping: 18.06, mass: 1 }`, the exact conversion of the mockup's per-frame spring.
- The pill uses plain spans written from Motion values (no `motion.span`) to keep the bundle small.
- The menu's panes, rows and body use CSS transitions copied from the mockup (not `AnimatePresence` variants); Motion is
  used only for the scrollbar ↔ map flight (`motion/mini` `animate`). Mockup classes `hidden`/`collapse` became
  `mhide`/`mcollapse` (they clashed with Tailwind utilities).
- `floodFrame` also returns `hides` (the water fully covers the window); `shellState.covered` follows `hides`, while the
  swap still happens on the plan's `covered`.
- Routes render the *shown* location; only the TopBar pill and the menu's close-on-route read the target
  (`useTargetPathname`).
