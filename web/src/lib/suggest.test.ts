import { describe, expect, test } from 'vitest'
import { entry, frankfurtIndex } from '../test/indexFixtures'
import { metroSuggestions, reasonLabel, searchIndex } from './suggest'

const ids = (s: { ix: { id: number } }[]) => s.map((x) => x.ix.id)

describe('metroSuggestions', () => {
  test('exact city+country or shared campus only, sorted by net_count desc', () => {
    const s = metroSuggestions(frankfurtIndex, [31])
    // NL-ix (campus 22, 600), Equinix (city + campus, 200), KleyReX (city, 50)
    expect(ids(s)).toEqual([64, 1998, 123])
  })

  test('near misses are not suggested: "Frankfurt am Main", case difference, other country, null city', () => {
    const s = ids(metroSuggestions(frankfurtIndex, [31]))
    for (const id of [2084, 9001, 9002, 9003]) expect(s).not.toContain(id)
  })

  test('labels which rule matched', () => {
    const s = metroSuggestions(frankfurtIndex, [31])
    const byId = new Map(s.map((x) => [x.ix.id, x.reasons.map(reasonLabel)]))
    expect(byId.get(123)).toEqual(['same city: Frankfurt, DE'])
    expect(byId.get(64)).toEqual(['shared campus'])
    expect(byId.get(1998)).toEqual(['same city: Frankfurt, DE', 'shared campus'])
  })

  test('null city on both sides never matches', () => {
    const idx = [entry(1, { country: 'DE' }), entry(2, { country: 'DE' })]
    expect(metroSuggestions(idx, [1])).toEqual([])
  })

  test('excludes selected IXs and returns nothing with none selected', () => {
    expect(ids(metroSuggestions(frankfurtIndex, [31, 1998]))).toEqual([64, 123])
    expect(metroSuggestions(frankfurtIndex, [])).toEqual([])
  })
})

describe('searchIndex', () => {
  test('substring, case-insensitive over name, name_long, city, country', () => {
    expect(ids(searchIndex(frankfurtIndex, 'frank').map((ix) => ({ ix })))).toContain(2084)
    expect(searchIndex(frankfurtIndex, '  ')).toEqual([])
    expect(searchIndex(frankfurtIndex, 'nl').map((e) => e.id)).toEqual([26, 64])
  })
})
