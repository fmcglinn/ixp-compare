import { describe, expect, test } from 'vitest'
import { fmtDate, fmtLocal, fmtUtc, parseUtc, safeHref } from './format'

describe('fmtUtc', () => {
  test.each([
    ['2026-11-05 07:12:34', '5 Nov 2026, 07:12 UTC'],
    ['2026-11-05T07:26:57+00:00', '5 Nov 2026, 07:26 UTC'],
    ['2026-01-31 23:59:00', '31 Jan 2026, 23:59 UTC'],
    ['not a date', 'not a date'],
  ])('%s -> %s', (s, out) => expect(fmtUtc(s)).toBe(out))
})

describe('fmtDate', () => {
  test.each([
    ['2010-07-29 00:00:00', '2010-07-29'],
    ['2024-04-15 11:32:34', '2024-04-15'],
    ['odd', 'odd'],
  ])('%s -> %s', (s, out) => expect(fmtDate(s)).toBe(out))
})

describe('parseUtc', () => {
  test('offset-less PeeringDB time is UTC', () =>
    expect(parseUtc('2026-11-05 07:12:34')?.toISOString()).toBe('2026-11-05T07:12:34.000Z'))
  test('ISO with offset', () =>
    expect(parseUtc('2026-11-05T07:26:57+00:00')?.toISOString()).toBe('2026-11-05T07:26:57.000Z'))
  test('garbage', () => expect(parseUtc('odd')).toBeNull())
})

describe('fmtLocal', () => {
  // ICU punctuation varies between versions, so match the parts rather than the whole string.
  test('converts to the given zone', () => {
    const s = fmtLocal('2026-11-05 07:12:34', { locale: 'en-GB', timeZone: 'Pacific/Auckland' })
    expect(s).toMatch(/5 Nov 2026/)
    expect(s).toMatch(/20:12/)
    expect(s).toMatch(/GMT\+13|NZDT/)
  })
  test('crosses the date line', () => {
    const s = fmtLocal('2026-11-05 03:00:00', { locale: 'en-GB', timeZone: 'America/New_York' })
    expect(s).toMatch(/4 Nov 2026/)
    expect(s).toMatch(/22:00/)
  })
  test('UTC stays UTC', () =>
    expect(fmtLocal('2026-11-05T07:26:57+00:00', { locale: 'en-GB', timeZone: 'UTC' })).toMatch(/07:26.*UTC/))
  test('garbage passes through', () => expect(fmtLocal('not a date')).toBe('not a date'))
})

describe('safeHref', () => {
  test.each([
    ['https://example.net/', 'https://example.net/'],
    ['http://example.net/stats?x=1', 'http://example.net/stats?x=1'],
    ['javascript:alert(1)', null],
    ['example.net', null],
    ['', null],
    [null, null],
  ])('%s -> %s', (url, out) => expect(safeHref(url)).toBe(out))

  // What comes before an @ in the host part is a login, not the site: the first of these reads
  // as example.org and opens other.example. Such a URL is shown as text, not linked.
  test.each([
    'https://www.example.org@other.example/',
    'https://www.example.org:443@other.example/',
    'http://webmaster@example.net',
  ])('%s has a login part, so it is not linked', (url) => expect(safeHref(url)).toBeNull())

  test('an @ after the host part is not a login', () =>
    expect(safeHref('https://example.net/@someone')).toBe('https://example.net/@someone'))
})
