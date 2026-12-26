# time-calculator: development

## Setup

```bash
nvm use
pnpm install
```

pnpm only runs dependency install scripts that are approved in `pnpm-workspace.yaml` (`allowBuilds`). If a new
dependency needs one, `pnpm install` stops and names it, then approve it with `pnpm approve-builds <package>`.

## Commands

```bash
pnpm dev                     # vite dev server
pnpm lint                    # biome check (pnpm format to fix)
pnpm typecheck               # tsc, then tsc -p tests
pnpm test                    # vitest run, unit tests in tests/
pnpm test -t 'midnight'      # a single test by name
pnpm coverage                # vitest with coverage, lcov in coverage/
pnpm build                   # scripts/build.sh: typecheck, then cf build (vite build) into .cloudflare/output/
pnpm preview                 # serve the build in workerd, as it would run deployed
```

`scripts/run-ci-local.sh` runs everything the workflows do, in order, and formats while it's at it.

Vite doesn't typecheck, so `pnpm build` runs `pnpm typecheck` first.

### Tests

- **Vitest** runs `tests/**/*.test.ts` in Node. Keep logic in plain functions that don't touch the DOM so it can be
  tested here. The Cloudflare plugin is off under Vitest (see `vite.config.ts`).

### Build-time values

`scripts/build.sh` sets `VITE_SOURCE` to `<repo> @ <sha>`, which ends up in an HTML comment at the top of the page and as a commit link in the footer.
`.env.development` is the fallback for `pnpm dev`. `VITE_FAVICON` picks the red dev favicon under `pnpm dev`
(`.env.development`) and the real one in builds (`.env.production`).

`vite.config.ts` defines `__LIBRARIES__`, the installed versions of chrono-node and luxon and their npm release dates for
the footer. The dates are skipped under Vitest and when the registry can't be reached.

## Deploying

Link the repo in the Cloudflare dashboard (Workers & Pages → Create → Import a repository) with:

- Build command: `pnpm run build`
- Deploy command: `pnpm cf deploy --prebuilt`
- Non-production branch deploy command: `pnpm run build previews deploy`

Config is in `cloudflare.config.ts`, managed by the `cf` CLI. `pnpm build` writes Build Output to `.cloudflare/output/`,
which `--prebuilt` uploads as-is. A Preview needs its own build, so `pnpm run build previews deploy` runs `cf previews
deploy` in place of `cf build`. To check what would be uploaded without deploying:

```bash
pnpm build && pnpm cf deploy --prebuilt --dry-run
```

Production is served at <https://time.autist.network>. Non-production branches get a Preview at
`<branch>.time-preview.autist.network`, plus a per-version link at
`<version>-time-calculator.<subdomain>.workers.dev`.

### Custom domain

The domains are the `domains` in `cloudflare.config.ts`. Deploys replace every custom domain on the Worker with that
list, so add domains there, not in the dashboard.
