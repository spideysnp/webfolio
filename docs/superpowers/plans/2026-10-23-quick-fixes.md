# Webfolio Quick Fixes Implementation Plan (Plan 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the shell issues from the owner's 2026-10-23 review: the cursor frame must follow what the pointer is really on (Projects nav), the scrollbar gets the Aero look of `new-refs/pics/nav-bar.jpg`, the menu loses its seam line and numbered labels, the page map becomes one continuous bar with a progress line and labels, and the menu morph works from a project page too.

**Architecture:** Changes stay inside the existing shell modules (`src/shell/*`) and `src/styles/index.css`. Pure model functions carry the tests; components only wire them up. No new dependencies.

**Tech Stack:** as Plans 1–2 (Vite 8, React 19, TS 6, Tailwind 4, React Router 7, Motion 14.0.0, Vitest 4, oxlint). Fonts already installed: `font-wide` (Audiowide, stands in for "Phenotype") and `font-heavy` (Racing Sans One, stands in for "Bicrode").

**Spec:** the owner's 2026-10-23 message (summarised in `handoff/HANDOFF.md` → "Next batch") and references in `new-refs/pics/` (git-ignored; `nav-bar.jpg` = scrollbar, the red box is the target style). Root causes were reproduced in the dev server before writing this plan:
- Projects nav: with the pointer on a nav link, `pickTarget` keeps the nearby tile locked (26 px hold), so the frame and its "click to open" tag stay on the tile. The click itself does reach the nav link, but the cursor says otherwise.
- Project page menu: `pageKey('/projects/<slug>')` is `/projects`, and `sbarShowing()` returns false for `/projects`, so the scrollbar→map flight is skipped even though the project page shows the scrollbar.

## Global Constraints

- Everything in Plans 1–2's Global Constraints still holds (base `/webfolio/`, Aero tokens, DPR ≤ 1.5, gain 0.15, calm mode, no per-frame React state, Node 22.13+).
- Never push to GitHub. Commit messages follow Conventional Commits (`type(scope): summary`).
- Calm mode: no flight, no glides; everything appears in its end state.

## Review Focus

1. **Pointer on the nav, menu button or scrollbar while a tile is underneath**: the frame lets go and no tile label shows; the click goes to what's under the pointer. Test owned by Task 1.
2. **Opening the menu on a project page (`/projects/<slug>`) vs the projects grid (`/projects`)**: the page has a scrollbar, so it gets the scrollbar→map flight; the grid has none, so it gets the top-down reveal. Test owned by Task 4.
3. **A page that doesn't scroll**: the scrollbar and its arrow buttons stay hidden, and the map values stay finite. Tests owned by Tasks 2 and 4.
4. **Keyboard and screen reader in the menu after the label change**: rows keep accessible names "Home", "About", …; focus order and the Tab trap are unchanged. Test owned by Task 3.
5. **Calm mode**: the arrow buttons jump instantly, the menu shows no seam and no flight, and the progress line appears in its end state. Tests owned by Tasks 2, 3 and 4.

---

### Task 1: The cursor follows what the pointer is really on

**Files:**
- Modify: `src/shell/cursorTarget.ts`
- Test: `src/shell/cursorTarget.test.ts`

**Interfaces:**
- Produces: `OWN_GROUND = 'header, #topnav, #menuBtn, #menu, #sbar, [data-cursor-own]'` and the rule: in `pickTarget`, when the element under the pointer is inside an interactive element (the module's `INTERACTIVE` list: `a, button, input, select, textarea, label, summary, [role="button"], [tabindex]:not([tabindex="-1"]), [contenteditable]`) or inside `OWN_GROUND`, return its own `[data-cursor]` target: a frame if boxable, label-only if not (e.g. nav links, `#menuBtn`, `#sbar`), or `null` if it has none. The 26 px hold and the `NEAR` reach-out still apply, but only to candidates in the same own-ground root as the element under the pointer (`candidate.closest(OWN_GROUND) === under.closest(OWN_GROUND)`, and never when that root is `null`), so rows and map segments inside the open menu keep the frame while a tile outside never holds.

- [ ] **Step 1: Write the failing tests**

```ts
it('lets go of a locked tile when the pointer moves onto a nav link', ...)
// current = tile (locked), under = <nav id="topnav"><a>Home</a></nav> link, pointer 10 px from the tile → pickTarget(...) === null
it('does not reach out to a tile from the menu button or the scrollbar', ...)
// under = #menuBtn (and #sbar), a tile 12 px away found by `at` → null
it('still locks onto a boxable link under the pointer', ...)       // unchanged behaviour
it('still reaches out from empty space', ...)                      // unchanged 14 px case
```

- [ ] **Step 2: Run** — `npx vitest run src/shell/cursorTarget.test.ts` → the first two FAIL.
- [ ] **Step 3: Implement** the rule at the top of `pickTarget`.
- [ ] **Step 4: Run** — `npm test -- --run` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "fix(cursor): release the frame over the nav, menu and scrollbar"`

---

### Task 2: Scrollbar in the style of nav-bar.jpg

**Files:**
- Modify: `src/shell/Scrollbar.tsx`, `src/shell/scrollbarModel.ts`, `src/styles/index.css`
- Test: `src/shell/scrollbarModel.test.ts`, `src/shell/Scrollbar.test.tsx`

**Interfaces:**
- Consumes: `glideTo`, `layout`, `isCalm`.
- Produces: `arrowStep(vh: number): number` = `Math.round(vh * 0.6)`; the scrollbar renders two arrow buttons (`aria-label` "Scroll up" / "Scroll down", `data-cursor="scroll"`) stacked at the bottom of the track; each click glides (`'key'` kind, instant in calm) by `∓arrowStep(vh)`, clamped to `[0, docH - vh]`. `thumbGeometry` is unchanged except the track excludes the arrow cap (track = bar height − cap height, cap = 26 px).
- Look (from `nav-bar.jpg`, red box): track 14 px wide, fully rounded, `background: linear-gradient(90deg, #f7f8fa, #e4e8ed 45%, #f4f6f8)`, `border: 1px solid #b8c0ca`, `box-shadow: inset 0 0 3px rgba(0,0,0,.14)`; thumb = blue glossy capsule: `background: linear-gradient(90deg, #1d56c9 0%, #4f93f0 30%, #a9d0ff 50%, #4f93f0 70%, #1d56c9 100%)`, `border: 1px solid #1a4cae`, `border-radius: 999px`, a white highlight stripe (`::before`, left 2 px, top 4 px, bottom 4 px, width 3 px, `rgba(255,255,255,.65)`, radius 999px); held: `box-shadow: 0 0 0 2px rgba(255,255,255,.9), 0 0 10px 3px rgba(90,160,255,.75)`; arrow cap: two 9 px grey triangles (`#6b737d`) on the light track gradient, each a button. The green fill is removed from the scrollbar (keep the element out of the DOM; update `sbarRefs` to `{ bar, thumb }`).

- [ ] **Step 1: Write the failing tests**

```ts
expect(arrowStep(800)).toBe(480);
expect(thumbGeometry(8000, 800, 0, 674)).toEqual({ h: 67.4, y: 0, fill: 32.7 });   // track 700 - 26 cap
it('down arrow glides by 0.6 vh, clamped at the bottom', ...)   // sy 7000, docH 8000, vh 800 → target 7200
it('arrows jump instantly in calm mode', ...)
it('arrows are hidden with the bar on a page that does not scroll', ...)
```

- [ ] **Step 2: Run** — `npx vitest run src/shell/scrollbar` → FAIL.
- [ ] **Step 3: Implement**; keep the existing drag, click and held behaviour.
- [ ] **Step 4: Run** — `npm test -- --run` → PASS; dev-server check against `new-refs/pics/nav-bar.jpg`.
- [ ] **Step 5: Commit** — `git commit -m "feat(scrollbar): aero capsule thumb, grey track and arrow buttons"`

---

### Task 3: Menu labels, fonts and the seam line

**Files:**
- Modify: `src/shell/Menu.tsx`, `src/shell/menuModel.ts`, `src/styles/index.css`
- Test: `src/shell/menuModel.test.ts`, `src/shell/Menu.test.tsx`

**Interfaces:**
- Produces: the head reads "Menu" (no "(06)") and "Esc to close"; rows show only the title (no "01"–"06" number column) set in `font-wide`; the "you are here" marker becomes a small green dot after the title; the preview's small label is the section name in title case ("Home", "About", "Pipeline", "Say hi", "Projects", "Contact") instead of "01 · home"; `MENU_ITEMS` drops `n`.
- Seam: the two panes' shadows meet in the middle and leave a faint horizontal line. Once the panes have closed (after `.7s`), a full-screen backing layer `.mfill` (same gradient as the panes, `#ffffff → #eaf6ff`) is shown under the body and the panes' shadows are removed; on close `.mfill` hides first (no delay) so the panes can open from the middle. In calm, `.mfill` shows at once.

- [ ] **Step 1: Write the failing tests**

```ts
it('rows are named Home, About, Pipeline, Say hi, Projects, Contact with no numbers', ...)   // getAllByRole('link', { name }) inside the dialog; no text /^0[1-6]$/
it('the head reads "Menu"', ...)
it('the preview label is the plain section name', ...)          // hover About → preview small text 'About'
it('the seam backing appears once the panes have closed and goes first on close', ...)   // fake timers: .mfill visible at 700 ms, hidden right after close
it('calm: the backing shows at once', ...)
```

- [ ] **Step 2: Run** — `npx vitest run src/shell/menu` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — `npm test -- --run` → PASS; dev-server check: no line across the middle once the menu is open.
- [ ] **Step 5: Commit** — `git commit -m "fix(menu): plain labels, wide titles, no seam line"`

---

### Task 4: One-piece page map with a progress line, and the morph from project pages

**Files:**
- Modify: `src/shell/menuModel.ts`, `src/shell/mapFly.ts`, `src/shell/Menu.tsx`, `src/styles/index.css`
- Test: `src/shell/menuModel.test.ts`, `src/shell/Menu.test.tsx`

**Interfaces:**
- Consumes: `sbarRefs` (`{ bar, thumb }` after Task 2).
- Produces:
  - `GAP = 0`: the six regions sit flush in one continuous track (same look as the new scrollbar track: grey gradient, 1 px border, fully rounded ends); region boundaries are 1 px separators `rgba(11,63,107,.12)`; hovering a region tints it `rgba(90,160,255,.18)`; clicking a region still chooses that item.
  - YOU knob = the blue capsule from Task 2 (30 px tall, full track width), with "YOU" label kept.
  - Progress line: a 2 px grey line (`#9aa6b2`) 8 px left of the track, from the top of the track down to the YOU knob's centre (`progressEnd(youY) = youY`); it glides with the knob (850 ms) when an item is chosen.
  - Section labels in `font-heavy`, 11 px, letter-spacing .08em, to the left of the progress line, each at its region's top: "Home", "About", "Pipeline", "Say hi", "Projects", "Contact"; labels for regions above the knob are ink `#0b3f6b`, the current one sky1 `#2a8fe6`, those below `#9aa6b2`.
  - The green fills (`--f`) are removed from the map; `mapValues` keeps returning `f` (used for the label colours and tests) but nothing paints it.
  - `sbarShowing(): boolean` (no page argument): true when not calm and the real scrollbar is visible (`!bar.hidden && bar.offsetHeight > 0`).
  - `barRects(page)`: the flight source is the scrollbar track and thumb; on `/` the regions start as the stretches of the bar they stand for (as now); on `/contact` and on a project page the whole bar is that page's region (Contact = 5, Projects = 4); the flight animates the track and the knob (no green layer).
- Flight and reveal timings are unchanged (760/40 open, 720/380 close, reveal 360 ms + top/H·520).

- [ ] **Step 1: Write the failing tests**

```ts
expect(mapSegments(600, [800, 1760, 3200, 1600]).every((s, i, a) => i === 0 || Math.abs(s.top - (a[i-1].top + a[i-1].h)) < 1e-9)).toBe(true);   // flush
expect(progressEnd(212)).toBe(212);
it('on a project page the menu flies the scrollbar into the map', ...)   // route /projects/game-stats-api, bar visible → #mapFly created, no clip-path reveal
it('on the projects grid it reveals the map top-down', ...)              // route /projects, bar hidden → no #mapFly
it('labels: above the knob ink, current sky1, below grey', ...)
it('calm: the progress line and knob are drawn in their end state', ...)
```

- [ ] **Step 2: Run** — `npx vitest run src/shell/menu` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — `npm test -- --run`, `npx tsc -b`, `npm run lint`, `npm run build`, `npm run check:dist` → all pass; dev-server check on `/`, `/projects` and `/projects/game-stats-api`.
- [ ] **Step 5: Commit** — `git commit -m "feat(menu): one-piece page map with progress line and labels"`

---

## Not in this plan

- **Say hi readout** ("synced · rows 1000/1000 · lag 0.000s") and the "move the cursor through it" hint exist only in the mockup; the React Say hi section is still a placeholder. The Say hi port must leave both out (recorded in the handoff).
