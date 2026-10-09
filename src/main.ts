import { FixedOffsetZone } from 'luxon'
import { combobox } from './combobox'
import { ABBREVIATIONS, formats, type Order, parse, type Section } from './time'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const input = $<HTMLInputElement>('input')
const backdrop = $<HTMLSpanElement>('backdrop-text')
const ambiguity = $<HTMLParagraphElement>('ambiguity')
const orderBox = $<HTMLDivElement>('order-box')
const order = $<HTMLSelectElement>('order')
const zoneBox = $<HTMLDivElement>('zone-box')
const inZone = $<HTMLInputElement>('in-zone')
const outZone = $<HTMLInputElement>('out-zone')
const results = $<HTMLDivElement>('results')

// From vite.config.ts at build time
declare const __LIBRARIES__: { name: string; version: string; date: string }[]
$('footer').append(
  'Parsing and timezones by ',
  ...__LIBRARIES__.flatMap(({ name, version, date }, i) => [
    i ? ' and ' : '',
    Object.assign(document.createElement('a'), {
      href: `https://www.npmjs.com/package/${name}/v/${version}`,
      textContent: `${name} ${version}`,
    }),
    date ? ` (released ${date})` : '',
  ]),
)

// The browser's list can leave out UTC or the user's own zone if it's an alias (Asia/Calcutta)
const userZone = Intl.DateTimeFormat().resolvedOptions().timeZone
const zones = [...new Set([...Intl.supportedValuesOf('timeZone'), userZone, 'UTC'])].sort()
combobox(
  inZone,
  zones.map((zone) => [zone]),
)
// Show in also takes abbreviations, after the locations, each labelled with its offset
const abbreviations = Object.keys(ABBREVIATIONS)
combobox(outZone, [
  ...zones.map((zone): [string] => [zone]),
  ...abbreviations.map((abbr): [string, string] => [abbr, FixedOffsetZone.instance(ABBREVIATIONS[abbr]).name]),
])
inZone.value = userZone
let inZoneValue = userZone

// The zone boxes are free text searching their list; only an exact (any case) name counts
function lookup(names: string[]): (box: HTMLInputElement) => string | undefined {
  const byLowerCase = new Map(names.map((name) => [name.toLowerCase(), name]))
  return (box) => byLowerCase.get(box.value.trim().toLowerCase())
}
const zoneOf = lookup(zones)
const outZoneOf = lookup([...zones, ...abbreviations])
// Focusing a zone box empties it, its zone kept as the placeholder, so its list starts unfiltered. Leaving without
// typing puts the zone back, otherwise the box is tidied to the zone in use: the last valid one, or empty (= the
// input's zone) for Show in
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
    else box.value = box === inZone ? inZoneValue : (outZoneOf(outZone) ?? '')
    if (box === outZone) update() // refreshes Show in's placeholder
  })
}

// A captioned table per section; an untitled one (the error) has no caption
function render(sections: Section[]): void {
  results.textContent = ''
  for (const [title, rows] of sections) {
    const table = results.appendChild(document.createElement('table'))
    if (title) table.createCaption().textContent = title
    for (const [label, value] of rows) {
      const tr = table.insertRow()
      tr.append(Object.assign(document.createElement('th'), { scope: 'row', textContent: label }))
      tr.insertCell().textContent = value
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
  const parsed = parse(input.value, order.value as Order, inZoneValue)
  const [start, end] = parsed?.understood ?? [0, 0]
  highlight(start, end)
  orderBox.hidden = !parsed?.orderAmbiguous
  zoneBox.hidden = !parsed?.zoneAmbiguous
  ambiguity.hidden = orderBox.hidden && zoneBox.hidden
  if (!parsed?.dt.isValid) {
    render([['', [['Error', parsed?.dt.invalidExplanation ?? "Couldn't understand that as a time"]]]])
    return
  }
  outZone.placeholder = `Input timezone (${parsed.zoneLabel ?? parsed.dt.zoneName})`
  const out = outZoneOf(outZone)
  const abbr = out && out in ABBREVIATIONS ? out : undefined
  const dt = !out ? parsed.dt : parsed.dt.setZone(abbr ? FixedOffsetZone.instance(ABBREVIATIONS[abbr]) : out)
  const sections = formats(dt, undefined, out ? abbr : parsed.zoneLabel)
  sections[0][1].unshift(['Understood', parsed.text])
  render(sections)
}

for (const el of [input, order, inZone, outZone]) el.addEventListener('input', update)

// Start on now, ready to be typed over. Escape or Enter goes back to the time box, selected; Enter in a select is
// left to open it
function selectInput(): void {
  input.focus()
  input.select()
}
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || (e.key === 'Enter' && !(e.target instanceof HTMLSelectElement))) selectInput()
})
input.value = 'now'
update()
selectInput()
