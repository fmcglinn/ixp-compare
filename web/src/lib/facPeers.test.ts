import { describe, expect, test } from 'vitest'
import { facPeerSplit, searchFacs } from './facPeers'
import { makeFac, makeIx, port } from './testFixtures'

// Facility 1: AS1, AS2, AS3, AS4      Facility 2: AS3, AS4, AS5
// IX 10: AS1, AS3 (two ports), AS9    IX 20: AS4, AS5
const facA = makeFac(1, [1, 2, 3, 4])
const facB = makeFac(2, [5, 4, 3])
const ix10 = makeIx(10, [port(1), port(3), port(3), port(9)])
const ix20 = makeIx(20, [port(4), port(5)])

describe('facPeerSplit', () => {
  test('every ASN lands in exactly one bucket, sorted', () => {
    const s = facPeerSplit(facA, facB, [])
    expect(s.asns).toEqual({ aOnly: [1, 2], both: [3, 4], bOnly: [5] })
  })

  test('per IX: members in each bucket, as a count and a % of the bucket', () => {
    const s = facPeerSplit(facA, facB, [ix10, ix20])
    expect(s.perIx.map((x) => x.ixId)).toEqual([10, 20])
    expect(s.perIx[0].counts).toEqual({
      aOnly: { count: 1, pct: 50 },
      both: { count: 1, pct: 50 }, // AS3 has two ports but is one network
      bOnly: { count: 0, pct: 0 },
    })
    expect(s.perIx[1].counts).toEqual({
      aOnly: { count: 0, pct: 0 },
      both: { count: 1, pct: 50 },
      bOnly: { count: 1, pct: 100 },
    })
  })

  test('on none: networks that are members of no given IX', () => {
    const s = facPeerSplit(facA, facB, [ix10, ix20])
    expect(s.onNone).toEqual({
      aOnly: { count: 1, pct: 50 }, // AS2
      both: { count: 0, pct: 0 },
      bOnly: { count: 0, pct: 0 },
    })
  })

  test('no IX given: nothing to say about IX membership', () => {
    const s = facPeerSplit(facA, facB, [])
    expect(s.perIx).toEqual([])
    expect(s.onNone).toBeNull()
  })

  test('an empty bucket has no percentage', () => {
    const s = facPeerSplit(makeFac(1, [1]), makeFac(2, [1]), [ix10])
    expect(s.asns).toEqual({ aOnly: [], both: [1], bOnly: [] })
    expect(s.perIx[0].counts.aOnly).toEqual({ count: 0, pct: null })
    expect(s.onNone?.bOnly).toEqual({ count: 0, pct: null })
  })

  test('a facility with no networks', () => {
    const s = facPeerSplit(makeFac(1, []), facB, [])
    expect(s.asns).toEqual({ aOnly: [], both: [], bOnly: [3, 4, 5] })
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
