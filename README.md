# webfolio

[![Deploy](https://github.com/spideysnp/webfolio/actions/workflows/deploy.yml/badge.svg)](https://github.com/spideysnp/webfolio/actions/workflows/deploy.yml)
[![React](https://img.shields.io/badge/react-19-1f2933?logo=react&logoColor=white)](https://react.dev/)
[![Vite](https://img.shields.io/badge/vite-8-1f2933?logo=vite&logoColor=white)](https://vite.dev/)
[![TypeScript](https://img.shields.io/badge/typescript-6.0-1f2933?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/tailwind-4-1f2933?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Tests](https://img.shields.io/badge/tests-vitest-1f2933?logo=vitest&logoColor=white)](#testing)
[![Commits](https://img.shields.io/badge/commits-conventional-1f2933?logo=git&logoColor=white)](https://www.conventionalcommits.org/)

Cirilo's portfolio site for data engineering and cybersecurity work, in a Frutiger Aero theme: soap bubbles you can pop, a polished chrome title that moves like liquid under the cursor, a Systems HUD that boots up on scroll, and a Contact page with a little Aero soundtrack. Built with React, TypeScript and Tailwind CSS, and served from GitHub Pages at **https://spideysnp.github.io/webfolio/**.

<p align="center">
  <img src="docs/screenshot.jpg" alt="The hero: the chrome CIRILO title over a grassy shore, with soap bubbles floating up" width="720">
</p>

## Table of Contents

- [Features](#features)
- [Requirements](#requirements)
- [Installation](#installation)
- [Usage](#usage)
- [Architecture](#architecture)
- [Routes](#routes)
- [Testing](#testing)
- [Deployment](#deployment)
- [Project Structure](#project-structure)
- [Design Decisions](#design-decisions)
- [Build Plans](#build-plans)
- [Development Conventions](#development-conventions)
- [Acknowledgments](#acknowledgments)

## Features

- **Hero:** 36 soap bubbles float up, dodge the cursor, bump, stick together and tear open with a pop sound. A sun swells into a light leak as you scroll.
- **Liquid chrome title:** `CIRILO` is drawn on the GPU (WebGL2), or on the CPU when WebGL is off. The cursor smears it like water and it settles back exactly.
- **Systems HUD:** glass panels, rings, a globe, charts and a network graph that play a 6 s boot-up the first time they come into view, then idle. All numbers come from one sample-data file.
- **Contact:** "Let's talk." with glass link bars, and a soundtrack screen whose visualizer reacts to a synth loop made in the browser.
- **Shell:** a jelly nav pill, a two-pane menu with a page map, cursor frames that lock onto links, a custom scrollbar, a bubble-flood page transition, and keyboard stops (↓ → Space, ↑ ← Shift+Space).
- **Calm mode:** follows `prefers-reduced-motion`, and **M** toggles it. Motion stops and everything shows in its end state.
- **Speed:** one shared animation loop, work only while a section is on screen, heavy start-up work split into small slices, and the HUD loaded as its own chunk.

## Requirements

| Dependency | Version |
|---|---|
| Node.js | 22.13 or newer (or 24+) |
| npm | the version that ships with Node |

> [!NOTE]
> Everything runs in the browser; there is no server. A browser with WebGL2 gets the GPU title, and any other browser gets the same look drawn on a 2D canvas.

## Installation

```bash
git clone https://github.com/spideysnp/webfolio.git
cd webfolio

npm install
```

## Usage

```bash
npm run dev
```

Open `http://localhost:5173/webfolio/`. The site lives under `/webfolio/` to match GitHub Pages.

| Script | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm test` | Vitest in watch mode (`npm test -- --run` for one run) |
| `npm run lint` | oxlint |
| `npm run build` | Type-check, then build the site into `dist/` |
| `npm run preview` | Serve the built `dist/` |
| `npm run check:dist` | Check the build: asset URLs under `/webfolio/`, a sample image and sound present |

| In the browser | Effect |
|---|---|
| **M** | Toggle calm (reduced-motion) mode |
| `?nogl` before the `#` (dev only) | Force the WebGL-off title path |

## Architecture

The app is a thin React tree over a small animation engine. React renders structure once; everything that moves is written straight to the DOM or a canvas from one shared `requestAnimationFrame` loop, never through React state.

```mermaid
flowchart LR
    Loop[engine/loop<br/>one rAF loop] --> Tasks
    Layout[engine/layout<br/>cached section boxes] --> Tasks
    Calm[engine/calm] --> Tasks
    Tasks[frame tasks<br/>read, then write] --> Hero[home/hero]
    Tasks --> HUD[home/hud]
    Tasks --> Contact[contact]
    Tasks --> Shell[shell<br/>cursor, scrollbar, flood]
    SFX[engine/sfx<br/>one AudioContext] --> Hero
    SFX --> Contact
    SFX --> Shell
```

### One frame

| Stage | Where | Responsibility |
|---|---|---|
| 1 | `engine/loop.ts` | Write `layout.sy`, compute `dt` (capped) |
| 2 | every task's `read` | Measure what this frame needs (pointer, rects) |
| 3 | every task's `write` | Step models and write transforms, styles or canvas pixels |
| 4 | each task | Return early when its section is off screen, the page is covered, or calm is on |

## Routes

Hash routing, so deep links survive a reload on GitHub Pages without a 404 page.

| Route | Page |
|---|---|
| `#/` | Home: hero, Systems HUD, About, Pipeline, Say hi |
| `#/projects` | Projects grid |
| `#/projects/:slug` | One project (an unknown slug goes back to the grid) |
| `#/contact` | Contact: links, then the soundtrack |

## Testing

```bash
npm test -- --run
```

416 tests in 48 files run in jsdom. Models are pure functions tested directly. Components are tested through what a visitor sees and does, with fake timers, a fake Web Audio graph, and canvases stubbed.

| Area | Coverage |
|---|---|
| Engine | Frame loop order and `dt`, layout measuring, calm mode, sounds, canvas sizing, time slicing |
| Shell | Nav pill, menu and page map, cursor lock-on, scrollbar, page transition, keyboard stops |
| Hero | Bubble physics, light leak, liquid flow model, GPU and CPU title, WebGL warm-up |
| Systems HUD | Boot timeline, idle motion, lazy loading and chunk-load failure |
| Contact | Synth pattern and scheduler, visualizer numbers, play/pause, leaving the page, hidden tab, blocked audio, résumé notice |
| Content | Every project image exists, unique slugs, HUD sample data shape |

Speed is measured separately with `scripts/perf-check.mjs` against the production build; the budgets and latest numbers are in [`docs/notes/performance-rules.md`](docs/notes/performance-rules.md).

## Deployment

Every push to `main` runs [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml): `npm ci`, the tests, the linter, the build and `check:dist`, then GitHub Pages deploys `dist/`. It can also be started by hand from the Actions tab.

> [!IMPORTANT]
> One-time setup: in the repository's **Settings → Pages**, set **Source** to **GitHub Actions**. Until then the workflow stops at `configure-pages` with "Get Pages site failed … Not Found".

## Project Structure

```text
.
├── src/
│   ├── engine/          # loop, layout, calm, sfx, canvas helpers, time slicing
│   ├── shell/           # top bar, menu + page map, cursor, scrollbar, page transition, keyboard
│   ├── home/
│   │   ├── hero/        # bubbles, light leak, liquid chrome title (GPU + CPU)
│   │   └── hud/         # Systems HUD: scene, panels, widgets, boot clock
│   ├── contact/         # soundtrack screen, synth, visualizer model, résumé tip
│   ├── pages/           # Home, Projects, Contact
│   ├── content/         # site details, projects, HUD sample data
│   ├── styles/          # Tailwind entry and component styles
│   └── test/            # shared test setup
├── public/
│   ├── media/           # project and hero images (full + 480 px)
│   └── sounds/          # bubble pops and the transition sound
├── scripts/
│   ├── perf-check.mjs   # speed measurements over the DevTools Protocol
│   ├── check-dist.mjs   # build check run in CI
│   └── preview.sh       # serves the design mockup
├── docs/
│   ├── notes/           # performance rules and numbers
│   ├── superpowers/plans/  # one plan per build stage
│   └── screenshot.jpg
├── handoff/HANDOFF.md   # current state, decisions and gotchas
├── CHANGES.md           # what is done and still to do
└── .github/workflows/deploy.yml
```

## Design Decisions

**One loop, no per-frame React state.** Every animation is a frame task with a read phase then a write phase, so layout is never read after a write in the same frame and React re-renders only when structure changes.

**Work only where it shows.** Tasks skip themselves when their section is off screen, while the page transition or menu covers the page, and in calm mode. An idle page draws almost nothing.

**Same look without WebGL.** The chrome title has a GPU renderer and a 2D-canvas renderer. The CPU one shades the title once at rest, then warps that image through the flow while it moves, instead of re-shading every frame.

**Sample data behind one door.** Every HUD number comes from `src/content/hud.ts`, typed as `HudData`. The future live data source replaces that one export.

**One audio context.** Pops, the page-transition sound and the Contact music share one `AudioContext`, created just after the first press, so a press never waits on audio start-up.

**Calm first.** Reduced motion is decided before the first paint and applied in CSS and in every task, not bolted on later.

## Build Plans

The site was built in stages, each with a written plan and its own branch.

| Stage | Plan | Main code |
|---|---|---|
| 1. Foundation and deploy | [`2026-10-18-foundation-and-deploy.md`](docs/superpowers/plans/2026-10-18-foundation-and-deploy.md) | `src/engine/`, `deploy.yml` |
| 2. Shell and navigation | [`2026-10-19-shell-and-navigation.md`](docs/superpowers/plans/2026-10-19-shell-and-navigation.md) | `src/shell/` |
| 3. Quick fixes | [`2026-10-23-quick-fixes.md`](docs/superpowers/plans/2026-10-23-quick-fixes.md) | cursor, scrollbar, menu, page map |
| 4. Hero | [`2026-10-23-hero.md`](docs/superpowers/plans/2026-10-23-hero.md) | `src/home/hero/` |
| 5. Systems HUD | [`2026-10-26-hud.md`](docs/superpowers/plans/2026-10-26-hud.md) | `src/home/hud/`, `src/content/hud.ts` |
| 6. Contact | [`2026-10-30-contact.md`](docs/superpowers/plans/2026-10-30-contact.md) | `src/contact/`, `src/pages/Contact.tsx` |

Still to come: About, Pipeline, Say hi, Projects, and an interactive HUD with live data. See [`CHANGES.md`](CHANGES.md).

## Development Conventions

| Area | Standard |
|---|---|
| Commit messages | [Conventional Commits](https://www.conventionalcommits.org/) (`feat`, `fix`, `docs`, `perf`, `test`, `chore`, …) |
| Branches | one `build/<stage>` branch per plan, merged into `main` through a pull request |
| Tests | written first; each test names the behaviour it protects |
| Linting | [oxlint](https://oxc.rs/docs/guide/usage/linter) |
| Types | TypeScript, checked by `tsc -b` on every build; no unused locals or parameters |

## Acknowledgments

- Fonts, all under the SIL Open Font License and self-hosted through [Fontsource](https://fontsource.org/): Fredoka, Nunito, Audiowide (stand-in for Phenotype) and Racing Sans One (stand-in for Bicrode).
- The motion was inspired by Bhuvan S Prasad's portfolio (menu, cursor frames, page map) and the Frutiger Aero design era.
- Built with help from [Claude Code](https://claude.com/claude-code); the plans in `docs/superpowers/plans/` record each stage.
- Licensed under the [MIT License](LICENSE).
