import { describe, expect, test } from 'vitest'
import { fmtDate, fmtUtc } from './format'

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
