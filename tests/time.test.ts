import { DateTime, FixedOffsetZone } from 'luxon'
import { describe, expect, it } from 'vitest'
import { ABBREVIATIONS, describeZone, eraYear, formats, parse } from '../src/time'

const now = new Date('2026-10-09T12:00:00Z')
const iso = (input: string, order: 'MDY' | 'DMY' = 'MDY', zone = 'Australia/Sydney') =>
  parse(input, order, zone, now)?.dt.toISO()

describe('parse', () => {
  it('reads an offset and needs no zone', () => {
    const p = parse('2026-10-09T10:00:00Z', 'MDY', 'Australia/Sydney', now)
    expect(p?.dt.toISO()).toBe('2026-10-09T10:00:00.000Z')
    expect(p?.zoneAmbiguous).toBe(false)
    expect(iso('Fri, 09 Oct 2026 10:00:00 +0200')).toBe('2026-10-09T10:00:00.000+02:00')
    expect(iso('9 Oct 2026 10:00 EST')).toBe('2026-10-09T10:00:00.000-05:00')
  })

  it("reads syslog's microseconds and the offset after them", () => {
    const p = parse('2026-11-30T09:07:26.191586+08:00', 'MDY', 'Australia/Sydney', now)
    expect(p?.dt.toISO()).toBe('2026-11-30T09:07:26.191+08:00')
    expect([p?.zoneAmbiguous, p?.understood, p?.format]).toEqual([false, [0, 32], 'ISO 8601'])
    expect(parse('2026-11-30T09:07:26.191586', 'MDY', 'UTC', now)?.zoneAmbiguous).toBe(true)
  })

  it('puts a bare wall time in the input zone and flags it', () => {
    const p = parse('2026-10-09 10:00', 'MDY', 'Australia/Sydney', now)
    expect(p?.dt.toISO()).toBe('2026-10-09T10:00:00.000+11:00')
    expect(p?.zoneAmbiguous).toBe(true)
    expect(p?.orderAmbiguous).toBe(false)
  })

  it('takes a fixed offset zone as the input zone', () => {
    const p = parse('2026-10-09 10:00', 'MDY', FixedOffsetZone.instance(480), now)
    expect(p?.dt.toISO()).toBe('2026-10-09T10:00:00.000+08:00')
  })

  it('treats a date alone as midnight', () => {
    expect(iso('2026-10-09', 'MDY', 'UTC')).toBe('2026-10-09T00:00:00.000Z')
  })

  it('flags and resolves DD/MM vs MM/DD', () => {
    expect(parse('10/09/2026', 'MDY', 'UTC', now)?.orderAmbiguous).toBe(true)
    expect(iso('10/09/2026', 'MDY', 'UTC')).toBe('2026-10-09T00:00:00.000Z')
    expect(iso('10/09/2026', 'DMY', 'UTC')).toBe('2026-09-10T00:00:00.000Z')
    expect(iso('10.09.2026 14:30', 'DMY', 'UTC')).toBe('2026-09-10T14:30:00.000Z')
  })

  it('reads a two-digit year as the closest to now, with another century on request', () => {
    const p = parse('06/05/04', 'DMY', 'UTC', now)
    expect(p?.years).toEqual([1904, 2004, 2104, 4])
    expect(p?.dt.toISODate()).toBe('2004-05-06')
    expect(parse('06/05/04', 'DMY', 'UTC', now, 0)?.dt.toISODate()).toBe('1904-05-06')
    expect(iso('06/05/77', 'DMY', 'UTC')).toBe('1977-05-06T00:00:00.000Z')
    expect(iso('06/05/75', 'DMY', 'UTC')).toBe('2075-05-06T00:00:00.000Z')
    expect(iso('5 Jan 99', 'DMY', 'UTC')).toBe('1999-01-05T00:00:00.000Z')
    expect(parse('06/05/2004', 'DMY', 'UTC', now)?.years).toBeUndefined()
  })

  it('reads a two-digit year as written on request, and AD/BC', () => {
    expect(parse('02/03/10', 'DMY', 'UTC', now, 3)?.dt.toISODate()).toBe('0010-03-02')
    const caesar = parse('15 March 44 BC', 'DMY', 'UTC', now)
    expect(caesar?.dt.year).toBe(-43)
    expect(caesar?.years).toBeUndefined()
    expect(caesar && formats(caesar.dt, DateTime.fromJSDate(now))[0][1][0][1]).toContain('44 BC')
    const numeric = parse('02/03/10 BC', 'DMY', 'UTC', now)
    expect(numeric?.dt.year).toBe(-9)
    expect(numeric?.understood).toEqual([0, 11])
    expect(eraYear(-43)).toBe('44 BC')
  })

  it("doesn't flag an order only one reading allows", () => {
    for (const order of ['MDY', 'DMY'] as const) {
      const p = parse('13/01/2026', order, 'UTC', now)
      expect(p?.orderAmbiguous).toBe(false)
      expect(p?.dt.toISODate()).toBe('2026-01-13')
    }
  })

  it('guesses epoch units by magnitude', () => {
    const at = '2026-10-09T12:00:00.000Z'
    // seconds, milliseconds, microseconds, nanoseconds
    for (const n of ['1791547200', '1791547200000', '1791547200000000', '1791547200000000000']) {
      expect([n, iso(n, 'MDY', 'UTC')]).toEqual([n, at])
    }
  })

  it('reads relative phrases from now, and nothing from an empty box', () => {
    expect(parse('  ', 'MDY', 'UTC', now)).toBeNull()
    expect(iso('tomorrow at 5pm', 'MDY', 'UTC')).toBe('2026-10-10T17:00:00.000Z')
  })

  it('reports which part of the input it understood', () => {
    expect(parse('2022-01-01 asdfasdf', 'MDY', 'UTC', now)?.understood).toEqual([0, 10])
    expect(parse('  asdf 2022-01-01T10:00:00Z ', 'MDY', 'UTC', now)?.understood).toEqual([7, 27])
    expect(parse(' 1791547200 ', 'MDY', 'UTC', now)?.understood).toEqual([1, 11])
  })

  it('keeps phrases relative to now exact, in the input zone', () => {
    for (const [input, at] of [
      ['now', '2026-10-09T23:00:00.000+11:00'],
      ['in 2 hours', '2026-10-10T01:00:00.000+11:00'],
      ['5 minutes ago', '2026-10-09T22:55:00.000+11:00'],
    ]) {
      const p = parse(input, 'MDY', 'Australia/Sydney', now)
      expect([input, p?.dt.toISO(), p?.dt.zoneName, p?.zoneAmbiguous]).toEqual([input, at, 'Australia/Sydney', false])
    }
  })

  it("reads tomorrow in the input zone's day", () => {
    // 14:00 UTC on the 9th is already 01:00 on the 10th in Sydney
    const p = parse('tomorrow at 5pm', 'MDY', 'Australia/Sydney', new Date('2026-10-09T14:00:00Z'))
    expect(p?.dt.toISO()).toBe('2026-10-11T17:00:00.000+11:00')
  })

  it('rejects nonsense', () => {
    expect(parse('banana', 'MDY', 'UTC', now)).toBeNull()
  })

  it('recognises the format of each row it can read back', () => {
    const dt = DateTime.fromISO('2026-10-09T10:00:00+11:00', { setZone: true })
    const recognised = formats(dt, DateTime.fromJSDate(now)).flatMap(([, rows]) =>
      rows.map(([label, value]) => [label, parse(value, label.startsWith('DD') ? 'DMY' : 'MDY', 'UTC', now)?.format]),
    )
    expect(recognised.filter(([label, format]) => label === format).map(([label]) => label)).toEqual([
      'Readable',
      'DD/MM/YYYY',
      'MM/DD/YYYY 🤮',
      'Relative',
      'ISO 8601',
      'ISO 8601 UTC',
      'RFC 2822',
      'HTTP',
      'Unix seconds',
      'Unix milliseconds',
      'SQL',
    ])
    expect(parse('june 23, 2024', 'MDY', 'UTC', now)?.format).toBe('Readable')
    expect(parse('tomorrow at 5pm', 'MDY', 'UTC', now)?.format).toBe('Relative')
  })
})

describe('ABBREVIATIONS', () => {
  it('agrees with how the input reads each abbreviation chrono knows', () => {
    const disagree = Object.entries(ABBREVIATIONS).flatMap(([abbr, minutes]) => {
      const p = parse(`2026-01-15 10:00 ${abbr}`, 'MDY', 'UTC', now)
      return p && !p.zoneAmbiguous && p.dt.offset !== minutes ? [[abbr, minutes, p.dt.offset]] : []
    })
    expect(disagree).toEqual([])
  })
})

describe('describeZone', () => {
  const at = (zone: string) => DateTime.fromISO('2021-01-01T03:30:00Z').setZone(zone)
  it('names a location with its abbreviation and offset', () => {
    expect(describeZone(at('Australia/Sydney'))).toBe('Australia/Sydney (AEDT, UTC+11:00)')
    expect(describeZone(at('Australia/Perth'))).toBe('Australia/Perth (AWST, UTC+08:00)')
    expect(describeZone(at('Asia/Kolkata'))).toBe('Asia/Kolkata (IST, UTC+05:30)')
  })

  it('names a fixed offset by its label, or the offset alone', () => {
    expect(describeZone(at('UTC+11'), 'AEDT')).toBe('AEDT (UTC+11:00)')
    expect(describeZone(at('UTC+2'))).toBe('UTC+02:00')
    expect(describeZone(at('UTC'))).toBe('UTC')
  })

  it('keeps the abbreviation the input was given in', () => {
    const p = parse('2021-01-01 11:30am AWST', 'MDY', 'UTC', now)
    if (!p) throw new Error('unparsed')
    expect(p.zoneLabel).toBe('AWST')
    expect(describeZone(p.dt, p.zoneLabel)).toBe('AWST (UTC+08:00)')
    expect(parse('2021-01-01T11:30:00+08:00', 'MDY', 'UTC', now)?.zoneLabel).toBeUndefined()
  })
})

describe('formats', () => {
  it('formats one instant every way', () => {
    const dt = DateTime.fromISO('2026-10-09T10:00:00+02:00', { setZone: true })
    const rows = Object.fromEntries(formats(dt, dt.plus({ hours: 2 })).flatMap(([, rows]) => rows))
    expect(rows['ISO 8601 UTC']).toBe('2026-10-09T08:00:00.000Z')
    expect(rows['RFC 2822']).toBe('Fri, 09 Oct 2026 10:00:00 +0200')
    expect(rows.HTTP).toBe('Fri, 09 Oct 2026 08:00:00 GMT')
    expect(rows['Unix seconds']).toBe('1791532800')
    expect(rows['DD/MM/YYYY']).toBe('09/10/2026 10:00:00')
    expect(rows['ISO week date']).toBe('2026-W41-5')
    expect(rows['Ordinal date']).toBe('2026-282')
    expect(rows.Relative).toBe('2 hours ago')
  })
})
