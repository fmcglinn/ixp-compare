import { describe, expect, test } from 'vitest'
import { atAll, computeOverlap, intersections, onlyAt, pairwise, presenceRows, presenceRowsFor } from './overlap'
import { makeIx, port } from './testFixtures'

// IX 10: AS1 (two ports), AS2, AS3
// IX 20: AS1, AS2, AS4
// IX 30: AS1, AS5
const ixA = makeIx(10, [
  port(1, { speed: 10000, is_rs_peer: true }),
  port(1, { speed: 100000, ipaddr6: '2001:db8::1' }),
  port(2),
  port(3),
])
const ixB = makeIx(20, [port(1), port(2, { is_rs_peer: true }), port(4)])
const ixC = makeIx(30, [port(1), port(5)])

describe('atAll', () => {
  test('ASNs present at every selected IX, sorted', () => {
    expect(atAll([ixA, ixB, ixC])).toEqual([1])
    expect(atAll([ixA, ixB])).toEqual([1, 2])
  })
  test('one IX: all its distinct members', () => {
    expect(atAll([ixA])).toEqual([1, 2, 3])
  })
  test('no IXs: empty', () => {
    expect(atAll([])).toEqual([])
  })
})

describe('onlyAt', () => {
  test('ASNs present at that IX only, among the selected', () => {
    const o = onlyAt([ixA, ixB, ixC])
    expect(o.get(10)).toEqual([3])
    expect(o.get(20)).toEqual([4])
    expect(o.get(30)).toEqual([5])
  })
  test('one IX: everything is only-at', () => {
    expect(onlyAt([ixA]).get(10)).toEqual([1, 2, 3])
  })
  test('duplicate rows for the same ASN do not make it look like it is elsewhere', () => {
    const o = onlyAt([makeIx(1, [port(7), port(7)]), makeIx(2, [port(8)])])
    expect(o.get(1)).toEqual([7])
  })
})

describe('pairwise', () => {
  test('shared distinct-ASN counts with % of the row IX members', () => {
    const p = pairwise([ixA, ixB, ixC])
    expect(p.ixIds).toEqual([10, 20, 30])
    expect(p.counts).toEqual([
      [3, 2, 1],
      [2, 3, 1],
      [1, 1, 2],
    ])
    expect(p.pctOfRow[0][1]).toBeCloseTo((2 / 3) * 100)
    expect(p.pctOfRow[2][0]).toBe(50)
    expect(p.pctOfRow[0][0]).toBe(100)
  })
  test('row IX with no members gives null %', () => {
    const p = pairwise([makeIx(1, []), ixA])
    expect(p.counts[0]).toEqual([0, 0])
    expect(p.pctOfRow[0]).toEqual([null, null])
    expect(p.pctOfRow[1][0]).toBe(0)
  })
})

describe('presenceRows', () => {
  const rows = presenceRows([ixA, ixB, ixC])

  test('one row per ASN in the union, sorted by presentCount desc then ASN', () => {
    expect(rows.map((r) => [r.asn, r.presentCount])).toEqual([
      [1, 3],
      [2, 2],
      [3, 1],
      [4, 1],
      [5, 1],
    ])
  })

  test('per-IX aggregates over multiple ports; null when absent', () => {
    const as1 = rows[0]
    expect(as1.perIx.get(10)).toEqual({ ports: 2, totalSpeed: 110000, rs: true, v6: true })
    expect(as1.perIx.get(20)).toEqual({ ports: 1, totalSpeed: 10000, rs: false, v6: false })
    const as3 = rows.find((r) => r.asn === 3)!
    expect(as3.perIx.get(20)).toBeNull()
    expect(as3.perIx.get(30)).toBeNull()
  })

  test('every selected IX has an entry in every row', () => {
    for (const r of rows) expect([...r.perIx.keys()]).toEqual([10, 20, 30])
  })
})

describe('computeOverlap', () => {
  test('bundles all views and ignores a repeated IX', () => {
    const o = computeOverlap([ixA, ixB, ixA])
    expect(o.ixIds).toEqual([10, 20])
    expect(o.atAll).toEqual([1, 2])
    expect(o.onlyAt.get(10)).toEqual([3])
    expect(o.pairwise.counts).toEqual([
      [3, 2],
      [2, 3],
    ])
    expect(o.presenceRows).toHaveLength(4)
  })
})

describe('intersections', () => {
  // 1: on A,B,C · 2: A,B · 3: A · 4: A · 5: C · 6: B,C
  const A = makeIx(1, [port(1), port(2), port(3), port(4), port(4)])
  const B = makeIx(2, [port(1), port(2), port(6)])
  const C = makeIx(3, [port(1), port(5), port(6)])
  const ids = [1, 2, 3]
  const result = intersections(presenceRows([A, B, C]), ids)

  test('each ASN counts once, under its exact set of IXs', () => {
    expect(result).toEqual([
      { ixIds: [1], count: 2 },
      { ixIds: [3], count: 1 },
      { ixIds: [1, 2], count: 1 },
      { ixIds: [2, 3], count: 1 },
      { ixIds: [1, 2, 3], count: 1 },
    ])
  })

  test('counts add up to the distinct ASNs across all IXs', () => {
    expect(result.reduce((n, x) => n + x.count, 0)).toBe(6)
  })

  test('a single IX gives one intersection with all its members', () => {
    expect(intersections(presenceRows([A]), [1])).toEqual([{ ixIds: [1], count: 4 }])
  })
})

describe('presenceRowsFor', () => {
  test('one row per given ASN, including ones on none of the IXs', () => {
    const rows = presenceRowsFor([7, 2, 1, 7], [ixA, ixB])
    // most IXs first, then by ASN; AS7 is on neither IX and still gets a row
    expect(rows.map((r) => [r.asn, r.presentCount])).toEqual([[1, 2], [2, 2], [7, 0]])
    expect(rows[0].perIx.get(10)).toEqual({ ports: 2, totalSpeed: 110000, rs: true, v6: true })
    expect([...rows[2].perIx.values()]).toEqual([null, null])
  })

  test('IX members that were not asked for get no row', () => {
    expect(presenceRowsFor([1], [ixA, ixB, ixC]).map((r) => r.asn)).toEqual([1])
  })

  test('no IXs: rows with no IX cells', () => {
    const rows = presenceRowsFor([3, 1], [])
    expect(rows.map((r) => r.asn)).toEqual([1, 3])
    expect(rows[0].perIx.size).toBe(0)
  })
})
