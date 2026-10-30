# Performance rules for the real build

These rules came out of the brainstorm mockups (rounds 6 and 7). Each one was tried in the mockup
(`.superpowers/brainstorm/.../aero-page-v7.html`) and measured. They carry over to the
Vite + React + TypeScript build and go into the written design.

## Measured in the mockup

| Section  | Round 5 | Round 7 |
|----------|---------|---------|
| Hero     | 33 fps  | ~60 fps |
| About    | 61 fps  | ~60 fps |
| Pipeline | 9 fps   | ~60 fps |
| Projects | 16 fps  | ~60 fps |
| Say hi   | 18 fps  | ~60 fps |

The first second after load can dip while fonts and images arrive. That is warm-up, not steady state.

## Canvas

- Canvas resolution is capped at 1.5x (`DPR = Math.min(1.5, devicePixelRatio)`).
- No `shadowBlur` and no CSS `filter` on individual letters. Glows are a wide, faint stroke under a thin line.
  Letter blur is a same-colour `text-shadow` with a transparent fill.
- Every soft circle (bubbles, bokeh, vapour, data drops) is drawn once into a small sprite and stamped with `drawImage`.
- A canvas is never wider than the screen. The pipeline uses a one-screen canvas with a moving "camera",
  not a 4-screen canvas.
- Skip the redraw when nothing changed: pipeline (scroll position unchanged), spiral (scroll unchanged),
  project wall (not moving), Say hi (letters settled and mouse away), vapour (no puffs).
- One shared animation loop drives every section. Only the cursor has its own small loop.

## Layout and scheduling

- Sizes and positions are measured once, then again after a resize, and reused every frame.
- Each frame reads first, then writes: scroll position and the few live rects are read up front, styles are written after.
- Resize: live re-size every frame while resizing, full rebuild 200 ms after it stops.
- A section's animation only runs while that section is on screen. Heavy sections (pipeline, wall, Say hi)
  build themselves only when they come within one screen of view.
- Styles are only written when the value actually changed.
- Sections use `contain: layout paint` so one section can't make the browser re-lay-out the others.
  Sticky pinning still works with it.

## Assets

- Photos are WebP. Project tiles use 480px-wide versions (1.8 MB → 470 KB for 14 images).
  The preview card loads the full image only when it opens.
- The hero photo and the font stylesheet are preloaded. Fonts use `display=swap`.
- The hero placeholder photo is only 630px wide. The real hero photo needs to be at least ~2000px,
  with smaller versions served to phones (`srcset` / `image-set`).

## Accessibility tier

- Reduced motion (`prefers-reduced-motion: reduce`): text appears instantly, bubbles and bokeh stand still,
  no cloud drift, no wall shrink, native cursor, no smooth scrolling. The pipeline still follows the scroll,
  because the visitor controls it. In the mockup, press **M** to preview this mode.

## React-specific (for the real build)

- Animation and scroll state never live in React state. Canvases and transforms are updated directly through refs.
  One `setState` per frame would re-render the whole tree 60 times a second.
- Section components are memoized (`React.memo` and stable callbacks), so an update in the hero
  doesn't re-render the project wall.
- Sections below the hero are code-split with dynamic `import()`, so the hero paints before
  their code arrives.
- The project wall only mounts the tiles on screen plus a small buffer (the mockup already does this).
- Check speed with the browser's Performance panel (long tasks and flame chart), not only an fps counter.

## Later, only if something measures slow

- Zero allocation inside the frame loop (to avoid memory clean-up pauses). No hitching from it was measured yet.
- Automatic quality drop when frames run long (fewer particles and effects on older phones).
- Snapping draw positions to whole pixels.
- Moving canvas drawing into a Web Worker (`OffscreenCanvas`). A big rewrite. Skip unless a section proves slow.
- `backdrop-filter` stays, because the frosted glass is the Frutiger Aero look. Use it on a few small
  pieces (top bar, cards), never on large areas or many elements.

## Measured after the HUD (plan 5, task 6)

Production build (`npm run build && npx vite preview --port 4173`), Home at 1440 × 900, DPR 2 (canvases capped at 1.5),
headless Chrome for Testing 151 on an Apple M3, CPU not throttled. Repeat with `node scripts/perf-check.mjs`
(add `--no-webgl` for the CPU title, `--profile` for the busiest functions, `--shots <dir>` for title screenshots,
`--sizes` for JS sizes). "Before" is e2afe3d (the HUD finished, before this pass).

| Budget | Before | After |
|---|---|---|
| Long tasks, navigation → hero interactive (≤ 50 ms) | GPU 115–121 ms; WebGL off 99 + 62 ms | none (both) |
| First bubble motion after first paint (≤ 100 ms) | 32–45 ms (the start-up task froze ~40 ms of it) | already moving when first paint is reported |
| Longest frame gap, first 2 s after first paint (≤ 50 ms) | GPU 42 ms; WebGL off 50 ms | GPU 17–25 ms; WebGL off 18–33 ms |
| Title visible | after its bake (~120 ms task) | soft preview from the first frames, real title at ~250 ms |
| Initial JS gzip (≤ before plan 5 + 10 kB) | 118.0 KiB at b29fc74 | 120.0 KiB (+2.0); HUD chunk 13.8 KiB, lazy |
| Scroll Home top → bottom (≤ 5 % dropped, none > 50 ms) | 0.3 %; WebGL off one 250 ms frame | 0.3 %, max 33 ms (both) |
| Idle HUD script per frame (≤ 4 ms) | 0.8 ms (3.4 ms main thread in all) | 0.8 ms (3.4–3.5 ms main thread) |
| Title stirred, GPU (≤ 4 ms/frame) | ~0.1 ms own, 0.8 ms median of all frame script | ~0.1 ms own, 0.9–1.0 ms median of all frame script |
| Title stirred, WebGL off (≤ 8 ms/frame) | 19.9 ms median, 24.4 max (frames dropped) | 4.9–5.6 ms median, 5.6–6.9 p95, 8.3–8.7 max over two runs (all frame script; the title's own ≈ 3.9–4.7 median) |
| Pointer handlers (≤ 16 ms) | ≤ 0.2 ms | ≤ 0.2 ms |
| First press (handler ≤ 16 ms) | 72–90 ms handler (first `new AudioContext()` inside it) | handler ≤ 1 ms; the context is created one frame later, a ~105 ms task once (see below) |

What changed:
- The CPU title's gap takes no trig per pixel, and a coarse shade fills its flow and gap on its own coarse grid.
- The title's letter bake and the CPU title's first full shade run in ~6 ms slices (`engine/slice.ts`);
  the shader links in the background (KHR_parallel_shader_compile).
- The page's first WebGL context costs 55–80 ms of main thread while the hero's first frames draw (~5 ms on an
  idle page). A throw-away worker now creates it first (`glWarmup.ts`); the title's own context then takes ~3 ms.
- A small CPU preview of the letters (a third of the size, stretched) stands in until the real bake lands.
- The bubbles' film is painted when idle, on a `willReadFrequently` (CPU) canvas: a GPU canvas cost a blocking set-up.
- The AudioContext is created after the first press's first frame, not inside its handler (plays wait in a queue of 3).

Still open:
- The first `new AudioContext()` blocks the main thread for ~80–105 ms (the browser's audio start-up, measured in headless
  Chrome even with `sinkId: {type: 'none'}`). `engine/sfx.ts` no longer creates it inside the press: the arming listener and
  any early pop queue up, and the context is made after the press's first frame (rAF, then a task). The press responds
  at once, and that one task follows a frame later (a ~105 ms long animation frame, once per visit). It can't be removed on
  the main thread, and creating it earlier (when idle) would put the same stall in the first seconds.
- Event Timing shows pointerover/out at 56–72 ms to the next paint with handlers ≤ 0.2 ms and frames at 16.7 ms:
  that is headless Chrome's presentation latency, not page work. Check in a real browser before acting on it.
- `--cpu 4` throttling did not stick reliably in this Chrome build (check `calibMs` in the output), so there are no
  trusted 4× numbers. Firefox (the owner's WebGL-off browser) was not measured; its CPU path should match the `--no-webgl` figures.

### Firefox follow-up (2026-10-30, owner's report: blurry title, bubbles glitching, HUD freezing mid-boot)

Measured in Firefox 1xx headless with `webgl.disabled` (as on the owner's machine), driven over WebDriver BiDi;
headless Firefox renders in software, so absolute numbers run high, but the causes were clear by switching parts off.

| Issue | Cause | Fix | Before → after (Firefox) |
|---|---|---|---|
| Bubbles stutter | `contain: layout paint` on each `.rb` made Firefox re-rasterise every bubble's layer as its film turned | dropped `contain` (kept `will-change`; Chrome unchanged) | idle hero frames p95 50 → 17–33 ms |
| HUD freezes mid-boot | every frosted panel's `backdrop-filter` re-blurred each frame over the moving scene | in Firefox only (`@supports (-moz-appearance: none)`): no live blur (frosted white), still scene; widgets on their own layers | 8 s boot 137 → 363 frames, max gap 150 → 50 ms |
| Title blurry while touched (CPU path) | moving areas were shaded at ½–¼ resolution and stretched | rest image shaded once with 2 × 2 samples; while moving, that image is warped through the flow at full resolution and the gap cut in; restored exactly when it settles | sharp throughout; Chrome `--no-webgl` title 4.9 ms/frame |

Rules learned:
- Don't combine `contain: paint` with a continuously animated child inside a `will-change` layer (Firefox re-rasterises).
- `backdrop-filter` over anything that animates is a per-frame cost in Firefox; keep what is behind frosted glass still.
- On the CPU, move pixels (warp a pre-shaded image) rather than re-shade them every frame.
