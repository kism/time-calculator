import { FixedOffsetZone, IANAZone } from 'luxon'
import { combobox } from './combobox'
import type { ClockTime } from './ps2'
import './dweet'
import './js1k'
import { ABBREVIATIONS, eraYear, formats, type Order, parse, type Section } from './time'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const input = $<HTMLInputElement>('input')
const backdrop = $<HTMLSpanElement>('backdrop-text')
const ambiguity = $<HTMLParagraphElement>('ambiguity')
const orderBox = $<HTMLDivElement>('order-box')
const order = $<HTMLSelectElement>('order')
const yearBox = $<HTMLDivElement>('year-box')
const year = $<HTMLSelectElement>('year')
const zoneBox = $<HTMLDivElement>('zone-box')
const inZone = $<HTMLInputElement>('in-zone')
const outZone = $<HTMLInputElement>('out-zone')
const outPick = $<HTMLInputElement>('out-pick')
const outModes = [...document.querySelectorAll<HTMLInputElement>('input[name="out"]')]
const [, outSource, outLocal] = outModes
const outSourceLabel = $('out-source')
// Show in's pick as the user made it, kept apart from the checked radio since Source can be hidden. Not saved, so a
// reload starts on Source
let outChoice = outSource
const results = $<HTMLDivElement>('results')
const live = $<HTMLInputElement>('live')
const liveBox = $<HTMLLabelElement>('live-box')

// From vite.config.ts at build time
declare const __LIBRARIES__: { name: string; version: string; date: string }[]
// build.sh sets VITE_SOURCE to "<remote> @ <sha>"; the dev server's fallback has no " @ " and is shown as it is
// ponytail: the commit link assumes a GitHub-style https remote, which CI's is
const [remote, sha] = import.meta.env.VITE_SOURCE.split(' @ ')
const repo = remote.replace(/\.git$/, '')
// Segments are split by an em space, wider than the spaces inside them
$('footer').append(
  sha
    ? Object.assign(document.createElement('a'), {
        href: `${repo}/commit/${sha}`,
        textContent: `${repo.replace(/^https?:\/\//, '')} @ ${sha.slice(0, 7)}`,
      })
    : remote,
  ...__LIBRARIES__.flatMap(({ name, version, date }) => [
    ' ',
    Object.assign(document.createElement('a'), {
      href: `https://www.npmjs.com/package/${name}/v/${version}`,
      textContent: `${name} ${version}`,
    }),
    date ? ` (${date})` : '',
  ]),
)

// What the PS2 clock theme shows: the converted time, ticking on, or the wall clock when there's none
const wallClock = (): ClockTime => ({ at: 0, offset: -new Date().getTimezoneOffset() })
let clock = wallClock()

// The header's buttons step through the themes, remembered between visits
const themes = [...document.querySelectorAll<HTMLStyleElement>('style.theme')]
function showTheme(i: number): void {
  const n = (i + themes.length) % themes.length
  themes.forEach((style, j) => {
    style.media = j === n ? 'all' : 'not all'
  })
  // Its name between the buttons, linked to where it's from if it's someone else's
  const { name, href, ps2 } = themes[n].dataset
  // three.js is big, so the PS2 clock's only fetched once its theme is on
  if (ps2 !== undefined) import('./ps2').then((m) => m.start(() => clock))
  $('theme-name').replaceChildren(
    href ? Object.assign(document.createElement('a'), { href, textContent: name }) : (name ?? ''),
  )
  try {
    // biome-ignore lint/suspicious/noDocumentCookie: cookieStore is async, so the saved theme would flash in late
    document.cookie = `theme=${n}; max-age=31536000; path=/; SameSite=Lax`
  } catch {}
}
const currentTheme = () => themes.findIndex((style) => style.media === 'all')
let saved = 1
try {
  saved = Number(document.cookie.match(/(?:^|; )theme=(\d+)/)?.[1] ?? 1)
} catch {}
showTheme(saved)
$('prev-theme').addEventListener('click', () => showTheme(currentTheme() - 1))
$('next-theme').addEventListener('click', () => showTheme(currentTheme() + 1))

// The browser's list can leave out UTC or the user's own zone if it's an alias (Asia/Calcutta)
const userZone = Intl.DateTimeFormat().resolvedOptions().timeZone
const zones = [...new Set([...Intl.supportedValuesOf('timeZone'), userZone, 'UTC'])].sort()
// Both zone boxes also take abbreviations, after the locations, each labelled with its offset
const abbreviations = Object.keys(ABBREVIATIONS)
const zoneOptions = [
  ...zones.map((zone): [string] => [zone]),
  ...abbreviations.map((abbr): [string, string] => [abbr, FixedOffsetZone.instance(ABBREVIATIONS[abbr]).name]),
]
combobox(inZone, zoneOptions)
combobox(outZone, zoneOptions)
// A name from either box as a Luxon zone: an abbreviation is its fixed offset
const toZone = (name: string) =>
  name in ABBREVIATIONS ? FixedOffsetZone.instance(ABBREVIATIONS[name]) : IANAZone.create(name)
inZone.value = userZone
$('local-zone').textContent = userZone
let inZoneValue = userZone

// The zone boxes are free text searching their list; only an exact (any case) name counts
function lookup(names: string[]): (box: HTMLInputElement) => string | undefined {
  const byLowerCase = new Map(names.map((name) => [name.toLowerCase(), name]))
  return (box) => byLowerCase.get(box.value.trim().toLowerCase())
}
const zoneOf = lookup([...zones, ...abbreviations])
// Focusing a zone box empties it, its zone kept as the placeholder, so its list starts unfiltered. Leaving without
// typing puts the zone back, otherwise the box is tidied to the zone in use: the last valid one, or empty for Show in
for (const box of [inZone, outZone]) {
  let saved = ''
  let placeholder = ''
  let edited = false
  box.addEventListener('focus', () => {
    ;[saved, placeholder, edited] = [box.value, box.placeholder, false]
    if (saved) [box.placeholder, box.value] = [saved, '']
  })
  box.addEventListener('input', () => {
    edited = true
  })
  box.addEventListener('blur', () => {
    box.placeholder = placeholder
    if (!edited) box.value = saved
    else box.value = box === inZone ? inZoneValue : (zoneOf(outZone) ?? '')
    if (box === outZone) update()
  })
}

// A captioned table per section; an untitled one (the error) has no caption. The row in the input's format is marked
function render(sections: Section[], format?: string): void {
  results.textContent = ''
  for (const [title, rows] of sections) {
    const table = results.appendChild(Object.assign(document.createElement('table'), { border: '1' }))
    if (title) table.createCaption().textContent = title
    for (const [label, value] of rows) {
      const tr = table.insertRow()
      tr.append(Object.assign(document.createElement('th'), { scope: 'row', textContent: label }))
      Object.assign(tr.insertCell(), { textContent: value, className: label === format ? 'recognised' : '' })
    }
  }
}

// Copies the time box's text into its backdrop, marking whatever's outside [start, end) and not whitespace
function highlight(start: number, end: number): void {
  const text = input.value
  backdrop.textContent = ''
  for (const [from, to, ignored] of [
    [0, start, true],
    [start, end, false],
    [end, text.length, true],
  ] as const) {
    for (const part of text.slice(from, to).split(/(\S(?:.*\S)?)/s)) {
      backdrop.append(
        ignored && part.trim() ? Object.assign(document.createElement('mark'), { textContent: part }) : part,
      )
    }
  }
  backdrop.scrollLeft = input.scrollLeft
}
input.addEventListener('scroll', () => {
  backdrop.scrollLeft = input.scrollLeft
})

function update(): void {
  inZoneValue = zoneOf(inZone) ?? inZoneValue
  const inputZone = toZone(inZoneValue)
  const parsed = parse(input.value, order.value as Order, inputZone, undefined, Number(year.value))
  const [start, end] = parsed?.understood ?? [0, 0]
  highlight(start, end)
  liveBox.hidden = parsed?.format !== 'Relative'
  orderBox.hidden = !parsed?.orderAmbiguous
  yearBox.hidden = !parsed?.years
  zoneBox.hidden = !parsed?.zoneAmbiguous
  ambiguity.hidden = orderBox.hidden && yearBox.hidden && zoneBox.hidden
  // The century choices are labelled with the years they give
  for (const option of year.options) option.textContent = parsed?.years ? eraYear(parsed.years[option.index]) : ''
  clock = wallClock()
  // An empty box shows nothing, not an error
  if (!input.value.trim()) {
    render([])
    return
  }
  if (!parsed?.dt.isValid) {
    render([['', [['Error', parsed?.dt.invalidExplanation ?? "Couldn't understand that as a time"]]]])
    return
  }
  // An abbreviation names its fixed offset, whether the input wrote it or it was picked as the input zone
  const inLabel =
    parsed.zoneLabel ?? (inZoneValue in ABBREVIATIONS && parsed.dt.zone.equals(inputZone) ? inZoneValue : undefined)
  $('source-zone').textContent = inLabel ?? parsed.dt.zoneName
  // Source and Local naming the same zone is one choice, so Source goes and Local stands in for it until they differ
  const sameZone = $('source-zone').textContent === userZone
  outSourceLabel.hidden = sameZone
  ;(sameZone && outChoice === outSource ? outLocal : outChoice).checked = true
  // Show in's box with nothing valid in it falls back to the source zone
  const mode = outModes.find((radio) => radio.checked)?.value
  const out = mode === 'zone' ? zoneOf(outZone) : mode === 'local' ? userZone : undefined
  const dt = out ? parsed.dt.setZone(toZone(out)) : parsed.dt
  clock = { at: dt.toMillis() - Date.now(), offset: dt.offset }
  const sections = formats(dt, undefined, out ? (out in ABBREVIATIONS ? out : undefined) : inLabel)
  render(sections, parsed.format)
}

for (const radio of outModes) radio.addEventListener('input', () => (outChoice = radio))
for (const el of [input, order, year, inZone, outZone, ...outModes]) el.addEventListener('input', update)
// Going to Show in's box picks it
outZone.addEventListener('focus', () => {
  outChoice = outPick
  outPick.checked = true
  update()
})

// Start on now, ready to be typed over. Escape or Enter goes back to the time box, selected; Enter in a select is
// left to open it
function selectInput(): void {
  input.focus()
  input.select()
}
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || (e.key === 'Enter' && !(e.target instanceof HTMLSelectElement))) selectInput()
})
// Live re-reads a relative time against the clock, on each second's boundary so the seconds turn over on time
function tick(): void {
  if (live.checked && !liveBox.hidden) update()
  setTimeout(tick, 1000 - (Date.now() % 1000))
}
tick()
update()
selectInput()
