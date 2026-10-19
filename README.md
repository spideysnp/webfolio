# webfolio

Cirilo's portfolio site: data engineering and cybersecurity projects in a Frutiger Aero theme. Built with Vite, React, TypeScript and Tailwind CSS v4, served from GitHub Pages at `https://spideysnp.github.io/webfolio/`.

Requires Node 22.13 or newer.

## Install

```sh
npm install
```

## Develop

```sh
npm run dev
```

Opens the dev server (the site lives under `/webfolio/`).

## Test

```sh
npm test
```

Runs Vitest in watch mode; use `npm test -- --run` for a single run.

## Build

```sh
npm run build
```

Type-checks and writes the production site to `dist/`. Preview it with `npm run preview`.

## Deploy

Every push to `main` runs `.github/workflows/deploy.yml` on GitHub Actions: it installs with `npm ci`, runs the tests and the linter, builds, checks the build with `npm run check:dist` (asset URLs under `/webfolio/`, a sample image and sound present), and deploys `dist/` to GitHub Pages. It can also be started by hand from the Actions tab.

One-time setup: in the repo's **Settings → Pages**, set **Source** to **GitHub Actions**.

Live site: https://spideysnp.github.io/webfolio/

To run the same check locally:

```sh
npm run build && npm run check:dist
```
