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
