import { describe, expect, test } from 'vitest'
import { MAX_FACS, MAX_IXS, parseUrlState, serializeUrlState } from './urlState'

describe('parseUrlState', () => {
  test('parses ix list, asn and tab', () => {
    expect(parseUrlState('?ix=26,31,87&asn=1234&tab=overlap')).toEqual({
      ix: [26, 31, 87],
      fac: [],
      asn: 1234,
      tab: 'overlap',
    })
  })

  test('works without the leading ?', () => {
    expect(parseUrlState('ix=5').ix).toEqual([5])
  })

  test('empty query gives empty state', () => {
    expect(parseUrlState('')).toEqual({ ix: [], fac: [], asn: null, tab: null })
  })

  test('ignores invalid ix ids, dedupes and keeps first-seen order', () => {
    expect(parseUrlState('?ix=31,abc,26,,-4,0,31,1.5,26,87').ix).toEqual([31, 26, 87])
  })

  test('accepts percent-encoded commas and repeated ix params', () => {
    expect(parseUrlState('?ix=1%2C2&ix=3,1').ix).toEqual([1, 2, 3])
  })

  test('ix keeps the first MAX_IXS ids and drops the rest', () => {
    const ids = Array.from({ length: MAX_IXS + 10 }, (_, i) => i + 1)
    expect(parseUrlState(`?ix=${ids.join(',')}`).ix).toEqual(ids.slice(0, MAX_IXS))
    // Invalid and repeated ids do not use up the allowance.
    expect(parseUrlState(`?ix=x,1,1,${ids.join(',')}`).ix).toEqual(ids.slice(0, MAX_IXS))
    expect(parseUrlState(`?ix=${ids.slice(0, MAX_IXS).join(',')}`).ix).toHaveLength(MAX_IXS)
  })

  test('fac keeps every valid id, deduped, in order', () => {
    expect(parseUrlState('?fac=34,1').fac).toEqual([34, 1])
    expect(parseUrlState('?fac=34,x,34,1,7').fac).toEqual([34, 1, 7])
    expect(parseUrlState('?fac=').fac).toEqual([])
  })

  test('fac keeps the first MAX_FACS ids and drops the rest', () => {
    const ids = Array.from({ length: MAX_FACS + 10 }, (_, i) => i + 1)
    expect(parseUrlState(`?fac=${ids.join(',')}`).fac).toEqual(ids.slice(0, MAX_FACS))
    expect(parseUrlState(`?fac=x,1,1,${ids.join(',')}`).fac).toEqual(ids.slice(0, MAX_FACS))
  })

  test('invalid asn becomes null', () => {
    expect(parseUrlState('?asn=abc').asn).toBeNull()
    expect(parseUrlState('?asn=0').asn).toBeNull()
    expect(parseUrlState('?asn=4294967296').asn).toBeNull()
    expect(parseUrlState('?asn=4294967295').asn).toBe(4294967295)
  })

  test('empty tab becomes null', () => {
    expect(parseUrlState('?tab=').tab).toBeNull()
  })
})

describe('serializeUrlState', () => {
  test('writes ix with literal commas, then asn, then tab', () => {
    expect(serializeUrlState({ ix: [26, 31, 87], fac: [], asn: 1234, tab: 'overlap' })).toBe(
      '?ix=26,31,87&asn=1234&tab=overlap',
    )
  })

  test('omits empty parts; fully empty state is the empty string', () => {
    expect(serializeUrlState({ ix: [], fac: [], asn: null, tab: null })).toBe('')
    expect(serializeUrlState({ ix: [1], fac: [], asn: null, tab: null })).toBe('?ix=1')
  })

  test('writes fac after ix', () => {
    expect(serializeUrlState({ ix: [26], fac: [34, 1], asn: null, tab: 'facpeers' })).toBe(
      '?ix=26&fac=34,1&tab=facpeers',
    )
  })

  test('encodes the tab', () => {
    expect(serializeUrlState({ ix: [], fac: [], asn: null, tab: 'a b&c' })).toBe('?tab=a%20b%26c')
  })
})

describe('round trip', () => {
  test.each([
    { ix: [26, 31, 87], fac: [], asn: 1234, tab: 'overlap' },
    { ix: [1], fac: [], asn: null, tab: null },
    { ix: [26], fac: [34, 1, 7], asn: null, tab: 'facpeers' },
    { ix: [], fac: [], asn: 65000, tab: 'a b&c' },
    { ix: [], fac: [], asn: null, tab: null },
  ])('%o', (state) => {
    expect(parseUrlState(serializeUrlState(state))).toEqual(state)
  })

  test('canonicalises a messy query', () => {
    const messy = '?tab=asn&ix=3,x,3,2&asn=AS65001'
    expect(serializeUrlState(parseUrlState(messy))).toBe('?ix=3,2&asn=65001&tab=asn')
  })
})
