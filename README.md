# Time Converter

[![Lint](https://github.com/kism/time-calculator/actions/workflows/lint.yml/badge.svg)](https://github.com/kism/time-calculator/actions/workflows/lint.yml)
[![Type Check](https://github.com/kism/time-calculator/actions/workflows/check_types.yml/badge.svg)](https://github.com/kism/time-calculator/actions/workflows/check_types.yml)
[![Test](https://github.com/kism/time-calculator/actions/workflows/test.yml/badge.svg)](https://github.com/kism/time-calculator/actions/workflows/test.yml)
[![Build](https://github.com/kism/time-calculator/actions/workflows/build.yml/badge.svg)](https://github.com/kism/time-calculator/actions/workflows/build.yml)
[![codecov](https://codecov.io/gh/kism/time-calculator/graph/badge.svg)](https://codecov.io/gh/kism/time-calculator)
[![site](https://img.shields.io/website?url=https%3A%2F%2Ftime.autist.network)](https://time.autist.network/)

Paste a time in any format (ISO 8601, RFC 2822, Unix seconds/ms/µs/ns, `10/09/2026 3pm`, `tomorrow at 5pm EST`) and get it back in a pile of other formats. If the date order or timezone is ambiguous, a picker appears for it.

Parsing is [chrono](https://github.com/wanasit/chrono), timezones and formatting are [Luxon](https://moment.github.io/luxon/).

## Prerequisites

- Node, the version in `.nvmrc`. With [nvm](https://github.com/nvm-sh/nvm): `nvm use`
- [pnpm](https://pnpm.io/installation): `npm i -g pnpm`. The version is pinned in `packageManager` in `package.json`

## Run

```bash
nvm use
pnpm install
pnpm dev
```

See [README_dev.md](README_dev.md) for testing, building, previewing and deploying.

## Workflows

| Workflow                   | Runs                                                                                    |
| -------------------------- | --------------------------------------------------------------------------------------- |
| `lint.yml`                 | Biome                                                                                   |
| `check_types.yml`          | `tsc`                                                                                   |
| `test.yml`                 | Vitest with coverage, uploaded to Codecov                                               |
| `build.yml`                | `pnpm build`                                                                            |
| `dependabot_automerge.yml` | Merges minor and patch updates to chrono-node and luxon once lint, build and tests pass |
