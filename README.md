# Time Converter

[![Lint](https://github.com/kism/time-calculator/actions/workflows/lint.yml/badge.svg)](https://github.com/kism/time-calculator/actions/workflows/lint.yml)
[![Test](https://github.com/kism/time-calculator/actions/workflows/test.yml/badge.svg)](https://github.com/kism/time-calculator/actions/workflows/test.yml)
[![site](https://img.shields.io/website?url=https%3A%2F%2Ftime.autist.network)](https://time.autist.network/)

Paste a time in any format (ISO 8601, RFC 2822, Unix seconds/ms/µs/ns, `10/09/2026 3pm`, `tomorrow at 5pm EST`) and get it back in a pile of other formats. If the date order or timezone is ambiguous, a picker appears for it.

Parsing is [chrono](https://github.com/wanasit/chrono), timezones and formatting are [Luxon](https://moment.github.io/luxon/).

## Development

```sh
nvm use
npm ci
npm run dev
npm test
```

Deployment is done by linking the repo in Cloudflare workers.
