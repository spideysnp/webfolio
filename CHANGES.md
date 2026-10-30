# Changes — done and still to do

Last updated 2026-10-30. Everything is local: nothing has been pushed to GitHub or deployed.
Detailed notes live in `handoff/HANDOFF.md` (behaviour and decisions), `docs/notes/performance-rules.md` (speed
numbers) and `docs/superpowers/plans/` (one plan per stage).

## Done

### Plan 1: foundation and deploy
- Vite + React + TypeScript + Tailwind project, tests (Vitest), lint (oxlint), GitHub Pages workflow (not run: no pushing).
- Shared engine: one animation loop, layout store, calm (reduced-motion) mode, sounds, canvas helpers.

### Plan 2: shell and navigation
- Jelly nav pill, menu with two closing panes and the page map, cursor frames with lock-on and click forwarding,
  custom scrollbar, bubble page transition with sound, keyboard section stops.

### Plan 3: quick fixes
- Cursor follows what's really under the pointer (the Projects nav click).
- Scrollbar in the style of `nav-bar.jpg` (blue capsule, grey track, arrow buttons).
- Menu: no seam line, plain labels ("Menu", "Home", …), Audiowide titles (stand-in for Phenotype).
- Page map: one continuous bar, green progress up to the blue knob, clickable section markers with a NEXT tag,
  Racing Sans One labels (stand-in for Bicrode); the scrollbar morphs into it, also from a project page.

### Plan 4: the hero
- Floating soap bubbles that dodge the cursor, bump, stick and pop with sound.
- Sun with turning rays that swells into a light leak as you scroll, clearing into the next section.
- Aurora ribbons down the right of every page.
- **Title:** CIRILO centred, as round polished chrome after your chrome-spheres reference.
  - Drawn on the GPU, or on the CPU when WebGL is switched off (your Firefox).
  - The cursor stirs it like liquid: it smears, splits into drops and settles back exactly.

### Plan 5: the Systems HUD (new Home section after the hero)
- A Frutiger Aero take on the `new-refs/fui-dash` HUD over a recreation of `background2.jpg`:
  - glass panels and tables;
  - glossy rings, globe, charts, waveform, network and scatter;
  - the reference's 6 s boot-up, then idle motion.
- All numbers are SAMPLE data from `src/content/hud.ts`, the one place the future v3 data plugs in.
- Loads as its own small chunk; menu, page map and keyboard stops include it.

### Speed (latency, loading, lag)
- No freeze at start-up: the hero moves from the first frame, and heavy one-time work runs in small slices.
- First click answers in ~1 ms (the sound system starts one frame later).
- Firefox fixes:
  - bubbles no longer re-render every frame;
  - the HUD panels skip the live blur in Firefox;
  - the WebGL-off title stays sharp while moving;
  - the HUD's graphics move on as soon as they're drawn;
  - bubbles ease apart instead of jumping.
- `scripts/perf-check.mjs` measures it all; numbers are in `docs/notes/performance-rules.md`.

### Plan 6: Contact (built from the v44 mockup)
- **"Let's talk."** with letters rising in, the placeholder line about roles, and four glass link bars: Email, GitHub,
  LinkedIn, and Résumé, which shows the "not uploaded yet" bubble (also read out to screen readers).
- **"A little Aero soundtrack"**: a ring of 64 glowing spokes around a glossy orb that react to the music, bubbles rising
  on strong beats, and a Play/Pause button for the soft synth loop made in the browser (placeholder until you pick a track).
- The music stops when you leave Contact and pauses when you switch tabs; calm mode keeps the ring flat.
- Phones: one column, and the soundtrack heading clears the top bar.

### Cleanup
- Removed two project images nothing used (`futuristic_spaceship_command_center`, `nokia_morph_green_concept`).

## Still to do

### Fix later (known issues)
- **Firefox glitches the owner still sees** (2026-10-30, not yet reproduced):
  - the bubbles still glitch;
  - the HUD still pauses like a picture for ~2 s after loading, then carries on.

  Clean real-Firefox runs measured steady 60 fps on the hero (before the last fix), no slow frames through the HUD boot,
  and bubbles jumping 22–32 px in one frame, now eased (`f5d82ad`). The last measurement after that fix ran in a
  background window and was throttled, so the fix was unconfirmed. Re-measured after it in a foreground Firefox with your
  settings (WebGL off, fingerprinting protection on): steady 60 fps, no bubble jumps, no HUD stall, also after a reload,
  so neither glitch reproduces here. Next step: a short screen recording (⌘⇧5) of the glitch, then reproduce with the
  WebDriver BiDi notes in HANDOFF.md.
- **Safari:** check that the first bubble pop has sound (the audio context starts just after the first click).
- **WebGL-off title cost:** one reviewer measured 8.8 ms a frame on a slower machine (budget 8 ms); confirm in Firefox.
- **Smaller items:** HUD placeholder height on phones (3800 px) must be re-measured when real data lands; globe continents are a
  little blocky; a few widget tests are thin (see the review notes in HANDOFF.md).

### Next plans (from the owner's 2026-10-23 list)
1. **About:** ML/AI graphic with step anchors per `new-refs/ml-graphic` (token → embedding → self-attention → feed-forward →
   answers: data pipelines, cloud warehouses, security monitoring, dashboards, automation).
2. **Pipeline:** the WMP-style play bar with five buttons per `new-refs/pics/play-buttons.jpg`.
3. **Say hi:** port from the mockup, without the "synced…" readout and the "move cursor" hint.
4. **Projects** (grid agreed 2026-10-30, project view still to discuss; mockup
   `.superpowers/brainstorm/29142-1793394522/content/projects-grid-v2.html`):
   - background: looping video of a real aquarium, like a live feed (free stock clip for now, your own video later);
   - 12 tiles in 3 rows × 4 columns in front of the tank, wrapping endlessly left/right only, v44 glossy tiles;
   - soft 2000s screen dots over each tile's picture only, kept while the tile grows and in the project view;
   - v44 wall motion sideways: glide, shrink when fast, bob, lean, drift toward the mouse, 1 s spotlight;
   - project view laid out per `main-layout-fruitger-aero-marked.jpg`: what it holds is still open.
5. **HUD interaction:** make the HUD interactive (it is look-only now), and connect the v3 data source.
6. **Fonts:** swap the stand-ins for the real Phenotype and Bicrode if licensed copies are bought.
7. **Deploy:** when you decide to publish, push and let the GitHub Pages workflow run (currently on hold by your request).

### Leftover files you can delete yourself
These are outside git, so deleting them can't be undone (the assistant was not allowed to). None are needed:

```bash
# old mockup sessions (superseded by the final one)
rm -rf .superpowers/brainstorm/11309-1792301354 .superpowers/brainstorm/18068-1792312370 \
       .superpowers/brainstorm/22292-1792323020 .superpowers/brainstorm/29157-1792334444
# old mockup rounds v9–v43 (v44 is the final one the remaining sections are ported from)
for v in $(seq 9 43); do rm -f .superpowers/brainstorm/14703-1792306873/content/aero-page-v$v.html; done
# build output (recreated by npm run build)
rm -rf dist
```

Keep `refs/`, `new-refs/` (the remaining plans use them; `new-refs/fui-dash`, 199 MB, is only needed for future HUD
tweaks) and the v44 mockup (`scripts/preview.sh` serves it).
