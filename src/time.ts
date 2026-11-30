import * as chrono from 'chrono-node'
import { DateTime, FixedOffsetZone, type Zone } from 'luxon'

export type Order = 'MDY' | 'DMY'
export type Row = [label: string, value: string]
export type Section = [title: string, rows: Row[]]

// Timezone abbreviations for Show in, as minutes east of UTC. Generated once (the browser takes ~300ms) from the short
// names en-US/GB/AU/NZ/IN/CA/ZA/SG give each IANA zone in January and July; IST is India's, as chrono reads it
export const ABBREVIATIONS: Record<string, number> = {
  ACDT: 630,
  ACST: 570,
  ACWST: 525,
  ADT: -180,
  AEDT: 660,
  AEST: 600,
  AKDT: -480,
  AKST: -540,
  AST: -240,
  AWST: 480,
  BST: 60,
  CAT: 120,
  CDT: -300,
  CEST: 120,
  CET: 60,
  CHADT: 825,
  CHAST: 765,
  CST: -360,
  EAT: 180,
  EDT: -240,
  EEST: 180,
  EET: 120,
  EST: -300,
  GST: 240,
  HADT: -540,
  HAST: -600,
  HST: -600,
  IST: 330,
  LHDT: 660,
  LHST: 630,
  MDT: -360,
  MST: -420,
  MYT: 480,
  NDT: -150,
  NST: -210,
  NZDT: 780,
  NZST: 720,
  PDT: -420,
  PMDT: -120,
  PMST: -180,
  PST: -480,
  SAST: 120,
  SGT: 480,
  WAT: 60,
  WEST: 60,
  WET: 0,
}

export interface Parsed {
  dt: DateTime // in the input's own zone: its offset if it had one, else the chosen input zone
  orderAmbiguous: boolean // DD/MM and MM/DD give different dates
  zoneAmbiguous: boolean // no offset or abbreviation, so the input zone was assumed
  years?: number[] // a two-digit year's readings: the century before the closest to now, closest, after, as written
  understood: [start: number, end: number] // the range of the input the parser used; the rest was ignored
  zoneLabel?: string // the abbreviation the input gave its offset with, as Luxon only knows it as UTC+8
  format?: string // the label of the formats() row the input was written in, if any
}

// ponytail: a bare number's unit is guessed by magnitude; seconds stay below 1e11 until the year 5138
// Seconds, milliseconds, microseconds, nanoseconds
const EPOCH_UNITS: [ms: number, below: number, format?: string][] = [
  [1e3, 1e11, 'Unix seconds'],
  [1, 1e14, 'Unix milliseconds'],
  [1e-3, 1e17],
  [1e-6, Number.POSITIVE_INFINITY],
]

// The formats() rows whose output Luxon can read back strictly, tried in order: HTTP is also valid RFC 2822.
// ponytail: Timezone isn't recognised, nor the week and ordinal dates chrono can't read
const STRICT_FORMATS: [format: string, test: (s: string) => boolean][] = [
  ['ISO 8601 UTC', (s) => /Z$/i.test(s) && DateTime.fromISO(s).isValid],
  ['ISO 8601', (s) => DateTime.fromISO(s).isValid],
  ['SQL', (s) => DateTime.fromSQL(s).isValid],
  ['HTTP', (s) => DateTime.fromHTTP(s).isValid],
  ['RFC 2822', (s) => DateTime.fromRFC2822(s).isValid],
]

export function parse(
  input: string,
  order: Order,
  zone: string | Zone,
  now = new Date(),
  yearChoice = 1,
): Parsed | null {
  const s = input.trim()
  const lead = input.length - input.trimStart().length
  const all: [number, number] = [lead, lead + s.length]
  if (!s) return null

  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const n = Number(s)
    const [ms, , format] = EPOCH_UNITS.find(([, below]) => Math.abs(n) < below) ?? EPOCH_UNITS[0]
    return {
      dt: DateTime.fromMillis(n * ms, { zone }),
      orderAmbiguous: false,
      zoneAmbiguous: false,
      understood: all,
      format,
    }
  }

  // chrono's ISO pattern takes at most three fraction digits, so it stops short of syslog's microseconds and drops the
  // offset after them. Luxon reads any number of digits; past milliseconds they're cut, as Luxon can't hold them
  if (/^\d{4}-\d\d-\d\dT/.test(s)) {
    const dt = DateTime.fromISO(s, { zone, setZone: true })
    if (dt.isValid) {
      const utc = /Z$/i.test(s)
      return {
        dt,
        orderAmbiguous: false,
        zoneAmbiguous: !utc && !/[+-]\d\d(:?\d\d)?$/.test(s),
        understood: all,
        format: utc ? 'ISO 8601 UTC' : 'ISO 8601',
      }
    }
  }

  // chrono's en parser reads 10/09 as MM/DD, en.GB as DD/MM; everything else they read the same
  // The abbreviation table overrides chrono's own, which reads Newfoundland's NST and NDT an hour off
  // The reference is now in the input zone, so "tomorrow" is the input zone's tomorrow
  const options = { timezones: ABBREVIATIONS }
  const ref = { instant: now, timezone: DateTime.fromJSDate(now, { zone }).offset }
  const us = chrono.en.parse(s, ref, options)[0]
  const gb = chrono.en.GB.parse(s, ref, options)[0]
  const result = order === 'DMY' ? (gb ?? us) : (us ?? gb)
  if (!result) return null
  const c = result.start
  const offset = c.isCertain('timezoneOffset') ? c.get('timezoneOffset') : null
  // "now", "in 5 minutes" and "2 hours ago" come back with the reference's offset marked certain. Parsing again with
  // the reference a minute off tells them apart from a written offset: theirs moves with it. They're exact instants,
  // shown in the input zone
  const parser = result === gb ? chrono.en.GB : chrono.en
  const moved = parser.parse(result.text, { ...ref, timezone: ref.timezone + 1 }, options)[0]?.start
  const fromNow = offset !== null && moved?.get('timezoneOffset') !== offset
  // A date without a time means midnight, not chrono's implied noon
  const timed = c.isCertain('hour')
  const time = (k: 'hour' | 'minute' | 'second' | 'millisecond') => (timed ? (c.get(k) ?? 0) : 0)
  // chrono turns 04 into 2004 and 77 into 1977 with a fixed pivot; read it as the year closest to now instead, a tie
  // going to the past, and let the user pick another century or the year as written. chrono reads an era after a
  // month name but not after a numeric date, so that one's picked up here
  const written = c.get('year')
  const twoDigit =
    !fromNow && written !== null && c.isCertain('year') && !new RegExp(`\\b${Math.abs(written)}\\b`).test(result.text)
  const era = written === null ? null : s.slice(result.index + result.text.length).match(/^\s*(BCE?|AD|CE)\b/i)
  let year = written ?? undefined
  let years: number[] | undefined
  if (era && written !== null) {
    const typed = twoDigit ? written % 100 : Math.abs(written)
    year = /^B/i.test(era[1]) ? -typed : typed
  } else if (twoDigit && written !== null) {
    const nowYear = now.getUTCFullYear()
    const base = nowYear - (nowYear % 100) + (written % 100)
    const closest = [base - 100, base, base + 100].reduce((a, b) =>
      Math.abs(b - nowYear) < Math.abs(a - nowYear) ? b : a,
    )
    years = [closest - 100, closest, closest + 100, written % 100]
    year = years[yearChoice] ?? closest
  }
  // BC comes back negative, 44 BC as -44; Luxon counts years astronomically, 1 BC as 0
  if (year !== undefined && year < 0) year += 1
  const dt = fromNow
    ? DateTime.fromJSDate(c.date(), { zone })
    : DateTime.fromObject(
        {
          year,
          month: c.get('month') ?? undefined,
          day: c.get('day') ?? undefined,
          hour: time('hour'),
          minute: time('minute'),
          second: time('second'),
          millisecond: time('millisecond'),
        },
        { zone: offset === null ? zone : FixedOffsetZone.instance(offset) },
      )
  const orderAmbiguous =
    !!us && !!gb && (us.start.get('month') !== gb.start.get('month') || us.start.get('day') !== gb.start.get('day'))
  const start = lead + result.index
  const slashed = /^\d{1,2}\/\d{1,2}\/\d{4}\b/.test(result.text)
  // Anything else chrono read is human: relative if it's from a casual word, like "tomorrow at 5pm" or "next friday"
  // ponytail: a word list, so "noon" or "june 23" read as Readable though they're relative to today
  const format = fromNow
    ? 'Relative'
    : slashed
      ? parser === chrono.en.GB
        ? 'DD/MM/YYYY'
        : 'MM/DD/YYYY 🤮'
      : (STRICT_FORMATS.find(([, test]) => test(result.text))?.[0] ??
        (/\b(now|today|tonight|tomorrow|yesterday|ago|next|last|this)\b/i.test(result.text) ? 'Relative' : 'Readable'))
  return {
    dt,
    orderAmbiguous,
    zoneAmbiguous: offset === null,
    years,
    understood: [start, start + result.text.length + (era?.[0].length ?? 0)],
    zoneLabel: fromNow
      ? undefined
      : result.text.match(/\b[A-Z]{2,5}\b/g)?.find((word) => ABBREVIATIONS[word] === offset),
    format,
  }
}

// A year as people write it: 2004, 10 AD, 44 BC (Luxon's -43)
export const eraYear = (year: number): string =>
  year < 1 ? `${1 - year} BC` : year < 1000 ? `${year} AD` : String(year)

// The locales ABBREVIATIONS came from; Luxon's offsetNameShort in the browser's locale is often just GMT+11
const ABBREVIATION_LOCALES = ['en-US', 'en-GB', 'en-AU', 'en-NZ', 'en-IN', 'en-CA', 'en-ZA', 'en-SG']

// "Australia/Sydney (AEDT, UTC+11:00)" for a location; a fixed offset has only the label it was picked or parsed with
export function describeZone(dt: DateTime, label?: string): string {
  const offset = `UTC${dt.toFormat('ZZ')}`
  if (dt.zone.type !== 'iana') return label ? `${label} (${offset})` : dt.offset ? offset : 'UTC'
  const abbr = ABBREVIATION_LOCALES.map((locale) => dt.setLocale(locale).offsetNameShort).find(
    (name) => name && !/^(GMT|UTC)/.test(name),
  )
  return `${dt.zoneName} (${abbr ? `${abbr}, ` : ''}${offset})`
}

export function formats(dt: DateTime, now: DateTime = DateTime.now(), zoneLabel?: string): Section[] {
  return [
    [
      'Human',
      [
        [
          'Readable',
          dt.toLocaleString({ ...DateTime.DATETIME_HUGE_WITH_SECONDS, ...(dt.year < 1000 && { era: 'short' }) }),
        ],
        ['DD/MM/YYYY', dt.toFormat('dd/MM/yyyy HH:mm:ss')],
        ['MM/DD/YYYY 🤮', dt.toFormat('MM/dd/yyyy hh:mm:ss a')],
        ['Relative', dt.toRelative({ base: now }) ?? ''],
        ['Timezone', describeZone(dt, zoneLabel)],
      ],
    ],
    [
      'Standardised',
      [
        ['ISO 8601', dt.toISO() ?? ''],
        ['ISO 8601 UTC', dt.toUTC().toISO() ?? ''],
        ['RFC 2822', dt.toRFC2822() ?? ''],
        ['HTTP', dt.toHTTP() ?? ''],
        ['ISO week date', dt.toISOWeekDate() ?? ''],
        ['Ordinal date', dt.toFormat('yyyy-ooo')],
      ],
    ],
    [
      'Programming',
      [
        ['Unix seconds', String(Math.floor(dt.toSeconds()))],
        ['Unix milliseconds', String(dt.toMillis())],
        ['SQL', dt.toSQL() ?? ''],
      ],
    ],
  ]
}
