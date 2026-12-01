import { describe, expect, test } from 'vitest'
import { facOverlap, facSlot, ixCounts, searchFacs } from './facPeers'
import { makeFac, makeIx, port } from './testFixtures'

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

describe('ixCounts', () => {
  test('members of each IX among the networks, as a count and a %', () => {
    const c = ixCounts(facA.asns, [ix10, ix20])
    expect(c.total).toBe(4)
    expect(c.perIx).toEqual([
      { count: 2, pct: 50 }, // AS1 and AS3; AS3 has two ports but is one network
      { count: 1, pct: 25 }, // AS4
    ])
  })

  test('on none: networks that are members of no given IX', () => {
    expect(ixCounts(facA.asns, [ix10, ix20]).onNone).toEqual({ count: 1, pct: 25 }) // AS2
  })

  test('no IX given: nothing to say about IX membership', () => {
    expect(ixCounts(facA.asns, [])).toEqual({ total: 4, perIx: [], onNone: null })
  })

  test('no networks: a count of 0 with no percentage', () => {
    expect(ixCounts([], [ix10])).toEqual({ total: 0, perIx: [{ count: 0, pct: null }], onNone: { count: 0, pct: null } })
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
    makeFac(1, [1], { name: 'Alpha DC1', city: 'Metro', country: 'XX', org: 'Alpha Ltd' }),
    makeFac(2, [1, 2, 3], { name: 'Beta Tower', city: 'Metro', country: 'XX', org: 'Beta Inc' }),
    makeFac(3, [1, 2], { name: 'Gamma', city: 'Elsewhere', country: 'YY', org: null }),
    makeFac(4, [1, 2], { name: 'Delta', city: null, country: 'YY', org: 'Alpha Ltd' }),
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

  test('blank query finds nothing; limit caps the list', () => {
    expect(ids('  ')).toEqual([])
    expect(ids('a', 2)).toEqual([2, 4])
  })

  test('a null field never matches', () => {
    expect(ids('null')).toEqual([])
  })
})
