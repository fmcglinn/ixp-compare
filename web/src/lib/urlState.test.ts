import { describe, expect, test } from 'vitest'
import { parseUrlState, serializeUrlState } from './urlState'

describe('parseUrlState', () => {
  test('parses ix list, asn and tab', () => {
    expect(parseUrlState('?ix=26,31,87&asn=1234&tab=overlap')).toEqual({
      ix: [26, 31, 87],
      asn: 1234,
      tab: 'overlap',
    })
  })

  test('works without the leading ?', () => {
    expect(parseUrlState('ix=5').ix).toEqual([5])
  })

  test('empty query gives empty state', () => {
    expect(parseUrlState('')).toEqual({ ix: [], asn: null, tab: null })
  })

  test('ignores invalid ix ids, dedupes and keeps first-seen order', () => {
    expect(parseUrlState('?ix=31,abc,26,,-4,0,31,1.5,26,87').ix).toEqual([31, 26, 87])
  })

  test('accepts percent-encoded commas and repeated ix params', () => {
    expect(parseUrlState('?ix=1%2C2&ix=3,1').ix).toEqual([1, 2, 3])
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
    expect(serializeUrlState({ ix: [26, 31, 87], asn: 1234, tab: 'overlap' })).toBe(
      '?ix=26,31,87&asn=1234&tab=overlap',
    )
  })

  test('omits empty parts; fully empty state is the empty string', () => {
    expect(serializeUrlState({ ix: [], asn: null, tab: null })).toBe('')
    expect(serializeUrlState({ ix: [1], asn: null, tab: null })).toBe('?ix=1')
  })

  test('encodes the tab', () => {
    expect(serializeUrlState({ ix: [], asn: null, tab: 'a b&c' })).toBe('?tab=a%20b%26c')
  })
})

describe('round trip', () => {
  test.each([
    { ix: [26, 31, 87], asn: 1234, tab: 'overlap' },
    { ix: [1], asn: null, tab: null },
    { ix: [], asn: 65000, tab: 'a b&c' },
    { ix: [], asn: null, tab: null },
  ])('%o', (state) => {
    expect(parseUrlState(serializeUrlState(state))).toEqual(state)
  })

  test('canonicalises a messy query', () => {
    const messy = '?tab=asn&ix=3,x,3,2&asn=AS65001'
    expect(serializeUrlState(parseUrlState(messy))).toBe('?ix=3,2&asn=65001&tab=asn')
  })
})
