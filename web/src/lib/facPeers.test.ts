import { describe, expect, test } from 'vitest'
import { facMetroSuggestions, facOverlap, facSlot, ixFacSuggestions, ixGaps, searchFacs } from './facPeers'
import type { IxFacility } from '../data/types'
import { makeFac, makeFacEntry, makeIx, port } from './testFixtures'

// Facility 1: AS1, AS2, AS3, AS4      Facility 2: AS3, AS4, AS5      Facility 3: AS4, AS6
// IX 10: AS1, AS3 (two ports), AS9    IX 20: AS4, AS5
const facA = makeFac(1, [1, 2, 3, 4])
const facB = makeFac(2, [5, 4, 3])
const facC = makeFac(3, [4, 6])
const ix10 = makeIx(10, [port(1), port(3), port(3), port(9)])
const ix20 = makeIx(20, [port(4), port(5)])

describe('facOverlap', () => {
  test('two facilities: only in each, and in both', () => {
    const o = facOverlap([facA, facB])
    expect(o.union).toEqual([1, 2, 3, 4, 5])
    expect(o.inAll).toEqual([3, 4])
    expect(o.onlyIn.get(1)).toEqual([1, 2])
    expect(o.onlyIn.get(2)).toEqual([5])
  })

  test('three facilities: in all means in every one', () => {
    const o = facOverlap([facA, facB, facC])
    expect(o.union).toEqual([1, 2, 3, 4, 5, 6])
    expect(o.inAll).toEqual([4])
    expect(o.onlyIn.get(1)).toEqual([1, 2])
    expect(o.onlyIn.get(2)).toEqual([5])
    expect(o.onlyIn.get(3)).toEqual([6])
  })

  test('exact sets count every network once, most networks first', () => {
    const o = facOverlap([facA, facB, facC])
    // AS1, AS2: facility 1 · AS3: 1+2 · AS4: all · AS5: 2 · AS6: 3
    expect(o.sets).toEqual([
      { ixIds: [1], count: 2 },
      { ixIds: [2], count: 1 },
      { ixIds: [3], count: 1 },
      { ixIds: [1, 2], count: 1 },
      { ixIds: [1, 2, 3], count: 1 },
    ])
    expect(o.sets.reduce((n, s) => n + s.count, 0)).toBe(o.union.length)
  })

  test('one facility: all its networks are in all and only in it', () => {
    const o = facOverlap([facB])
    expect(o.inAll).toEqual([3, 4, 5])
    expect(o.onlyIn.get(2)).toEqual([3, 4, 5])
  })

  test('none, an empty one, and the same one twice', () => {
    expect(facOverlap([])).toEqual({ union: [], inAll: [], onlyIn: new Map(), sets: [] })
    expect(facOverlap([makeFac(9, []), facB]).inAll).toEqual([])
    expect(facOverlap([facB, facB]).onlyIn.get(2)).toEqual([3, 4, 5])
  })
})

describe('ixGaps', () => {
  test('networks that are not members of each IX, as a count and a %', () => {
    const g = ixGaps(facA.asns, [ix10, ix20])
    expect(g.total).toBe(4)
    expect(g.notAt).toEqual([
      { count: 2, pct: 50 }, // AS2, AS4; AS3 has two ports on IX 10 but is one network
      { count: 3, pct: 75 }, // AS1, AS2, AS3
    ])
  })

  test('not at any: networks that are members of none of the IXs', () => {
    expect(ixGaps(facA.asns, [ix10, ix20]).notAtAny).toEqual({ count: 1, pct: 25 }) // AS2
    // with one IX it is the same as that IX's figure
    const one = ixGaps(facA.asns, [ix10])
    expect(one.notAtAny).toEqual(one.notAt[0])
  })

  test('no IX given: nothing to say about IX membership', () => {
    expect(ixGaps(facA.asns, [])).toEqual({ total: 4, notAt: [], notAtAny: null })
  })

  test('no networks: a count of 0 with no percentage', () => {
    expect(ixGaps([], [ix10])).toEqual({ total: 0, notAt: [{ count: 0, pct: null }], notAtAny: { count: 0, pct: null } })
  })
})

describe('facSlot', () => {
  test('letters by position, continuing past Z as spreadsheet columns do', () => {
    expect([0, 1, 25, 26, 27, 51, 52, 701, 702].map(facSlot)).toEqual([
      'A', 'B', 'Z', 'AA', 'AB', 'AZ', 'BA', 'ZZ', 'AAA',
    ])
  })
})

describe('searchFacs', () => {
  const facs = [
    makeFacEntry(1, 1, { name: 'Alpha DC1', city: 'Metro', country: 'XX', org: 'Alpha Ltd' }),
    makeFacEntry(2, 3, { name: 'Beta Tower', city: 'Metro', country: 'XX', org: 'Beta Inc' }),
    makeFacEntry(3, 2, { name: 'Gamma', city: 'Elsewhere', country: 'YY', org: null }),
    makeFacEntry(4, 2, { name: 'Delta', city: null, country: 'YY', org: 'Alpha Ltd' }),
  ]
  const ids = (q: string, limit?: number) => searchFacs(facs, q, limit).map((f) => f.id)

  test('case-insensitive substring over name, city, country and operator', () => {
    expect(ids('beta')).toEqual([2])
    expect(ids('METRO')).toEqual([2, 1])
    expect(ids('yy')).toEqual([4, 3])
    expect(ids('alpha')).toEqual([4, 1])
  })

  test('most networks first, then by name', () => {
    expect(ids('a')).toEqual([2, 4, 3, 1])
  })

  test("ranks by the index's net_count", () => {
    const ranked = [makeFacEntry(1, 5, { name: 'Small' }), makeFacEntry(2, 500, { name: 'Large' })]
    expect(searchFacs(ranked, 'l').map((f) => f.id)).toEqual([2, 1])
  })

  test('blank query finds nothing; limit caps the list', () => {
    expect(ids('  ')).toEqual([])
    expect(ids('a', 2)).toEqual([2, 4])
  })

  test('a null field never matches', () => {
    expect(ids('null')).toEqual([])
  })
})

describe('facMetroSuggestions', () => {
  const facs = [
    makeFacEntry(1, 2, { name: 'Base', city: 'Makati', country: 'PH', campus_id: 7 }),
    makeFacEntry(2, 1, { name: 'Same city', city: 'Makati', country: 'PH' }),
    makeFacEntry(3, 3, { name: 'Same campus', city: 'Taguig', country: 'PH', campus_id: 7 }),
    makeFacEntry(4, 2, { name: 'City and campus', city: 'Makati', country: 'PH', campus_id: 7 }),
    makeFacEntry(5, 4, { name: 'Near miss', city: 'Makati City', country: 'PH' }),
    makeFacEntry(6, 1, { name: 'Lower case', city: 'makati', country: 'PH' }),
    makeFacEntry(7, 1, { name: 'Other country', city: 'Makati', country: 'XX' }),
    makeFacEntry(8, 1, { name: 'No city', city: null, country: 'PH' }),
  ]
  const ids = (sel: number[]) => facMetroSuggestions(facs, sel).map((s) => s.fac.id)

  test('exact city + country or shared campus only, most networks first', () => {
    expect(ids([1])).toEqual([3, 4, 2])
  })

  test("ranks by the index's net_count, then by name", () => {
    const ranked = [
      makeFacEntry(1, 1, { name: 'Base', city: 'Makati', country: 'PH' }),
      makeFacEntry(2, 10, { name: 'B small', city: 'Makati', country: 'PH' }),
      makeFacEntry(3, 900, { name: 'C large', city: 'Makati', country: 'PH' }),
      makeFacEntry(4, 10, { name: 'A small', city: 'Makati', country: 'PH' }),
    ]
    expect(facMetroSuggestions(ranked, [1]).map((s) => s.fac.id)).toEqual([3, 4, 2])
  })

  test('labels which rule matched', () => {
    const byId = new Map(facMetroSuggestions(facs, [1]).map((s) => [s.fac.id, s.reasons]))
    expect(byId.get(2)).toEqual([{ rule: 'same-city', city: 'Makati', country: 'PH' }])
    expect(byId.get(3)).toEqual([{ rule: 'shared-campus', campusIds: [7] }])
    expect(byId.get(4)).toHaveLength(2)
  })

  test('picked facilities are left out; none picked suggests nothing', () => {
    expect(ids([1, 3])).toEqual([4, 2])
    expect(ids([])).toEqual([])
  })

  test('a null city or campus never matches another null', () => {
    expect(ids([8])).toEqual([])
  })
})

describe('ixFacSuggestions', () => {
  const facs = [makeFacEntry(1, 1), makeFacEntry(2, 2), makeFacEntry(3, 3), makeFacEntry(4, 1)]
  // An IX lists a facility without its networks.
  const at = (...ids: number[]): IxFacility[] => ids.map((id) => {
    const { net_count: _, ...fac } = facs[id - 1]
    return fac
  })
  const ixA = makeIx(10, [], { facilities: at(1, 2, 3) })
  const ixB = makeIx(20, [], { facilities: at(2, 4) })
  // a facility not in the facility index is skipped
  const ixC = makeIx(30, [], { facilities: [{ ...at(4)[0], id: 99 }] })

  test("the IXs' facilities, most IXs first, then most networks; picked ones left out", () => {
    const s = ixFacSuggestions(facs, [ixA, ixB, ixC], [1])
    expect(s.map((x) => [x.fac.id, x.ixIds])).toEqual([
      [2, [10, 20]],
      [3, [10]],
      [4, [20]],
    ])
  })

  test("among facilities listed by as many IXs, the index's net_count ranks them", () => {
    const ranked = [makeFacEntry(1, 3, { name: 'A' }), makeFacEntry(2, 300, { name: 'B' })]
    const listed = ranked.map((f): IxFacility => {
      const { net_count: _, ...fac } = f
      return fac
    })
    const ix = makeIx(10, [], { facilities: listed })
    expect(ixFacSuggestions(ranked, [ix], []).map((x) => x.fac.id)).toEqual([2, 1])
  })

  test('no IX: nothing', () => {
    expect(ixFacSuggestions(facs, [], [])).toEqual([])
  })
})
