# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

A static, single-page time converter: paste a time in any format and get it back in many formats. No framework, no backend. It's deployed to Cloudflare Workers as an assets-only Worker built by the Cloudflare Vite plugin (`cloudflare.config.ts`, managed by the `cf` CLI). Pushing to the repo deploys it, with preview URLs for other branches.

## Commands

```sh
nvm use && pnpm install
pnpm dev                        # vite dev server
pnpm test                       # vitest run
pnpm test -t 'midnight'         # single test by name
pnpm lint                       # biome check (pnpm format to fix)
pnpm typecheck                  # tsc, then tsc -p tests
pnpm build                      # scripts/build.sh: typecheck, then cf build (vite build)
scripts/run-ci-local.sh         # everything CI runs
```

CI has one workflow per check: lint, typecheck, coverage, and build. Vite doesn't typecheck, so `pnpm build`
runs `pnpm typecheck` first. See README_dev.md for deploying. Dependabot PRs for the `time-libraries` group (chrono-node, luxon) auto-merge when checks pass, except major versions.

## Architecture

- `src/time.ts` is the pure logic and the only unit-tested module (`tests/time.test.ts`).
  - `parse()` handles a bare number as a Unix time, with the unit guessed from its magnitude. Anything else goes through chrono.
  - It runs chrono's `en` (MM/DD) and `en.GB` (DD/MM) parsers. If they disagree, it sets `orderAmbiguous`.
  - It re-parses with the reference offset shifted by a minute to tell relative times ("now", "in 5 minutes") from a written offset.
  - It returns a Luxon `DateTime` plus the ambiguity flags and the range of input the parser understood.
  - `formats()` builds the output tables. `ABBREVIATIONS` is a hand-generated table of timezone abbreviations (minutes east of UTC). It overrides chrono's built-in table.
  - Tests pass a fixed `now`.
- `src/main.ts` holds all the DOM wiring. It fetches elements by id from `index.html`, re-renders on every input, and highlights ignored input text in a backdrop span behind the `<input>`.
  - The timezone boxes use `src/combobox.ts`, a styleable replacement for `<datalist>`. They accept IANA zones and abbreviations.
- **Themes** all live inline in `index.html` as `<style class="theme" data-name=…>` blocks. Exactly one has `media="all"` and the rest are `media="not all"`.
  - `main.ts` switches between them and saves the index in a `theme` cookie.
  - `data-href` links the theme name to its source. `data-dweet` picks which dweet `src/dweet.ts` draws on the `#dweet` canvas.
  - `src/js1k.ts` draws a WebGL 2 voxel landscape on `#js1k`.
  - `data-ps2` makes `main.ts` lazy-import `src/ps2.ts`, a three.js port of richiepreece/clock (the PS2 system clock) on `#ps2`. It shows the converted time, ticking on.
  - These canvas backgrounds only draw while their canvas is shown by the active theme.
- **Build-time values**: `vite.config.ts` defines `__LIBRARIES__`, the versions of chrono-node and luxon plus their npm release dates. The release dates are skipped in test mode and on network failure. `VITE_SOURCE` (repo @ sha, set by `build.sh`, with `.env.development` as the fallback) goes into an HTML comment and, as a commit link, the footer.

## Conventions

- Biome: single quotes, no semicolons, 120-column lines, 2-space indent.
- Comments explain _why_ in plain prose. Deliberate shortcuts are marked `ponytail:` and name their limit.
- The page targets ES2022 (`Intl.supportedValuesOf`), so don't use newer APIs in `src/`. Tests run in Node and may.
