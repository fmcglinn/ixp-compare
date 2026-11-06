import { describe, expect, it, test } from 'vitest'
import type { IxFacility, NetsFile } from '../data/types'
import {
  NOT_STATED,
  compositionBy,
  formatMbps,
  ixMetrics,
  speedDistribution,
  speedLabel,
  splitSpeeds,
  statedOnly,
  tally,
} from './metrics'
import { makeIx, net, port } from './testFixtures'

const fac = (id: number): IxFacility => ({
  id,
  name: `F${id}`,
  city: null,
  country: null,
  campus_id: null,
  campus: null,
  org: null,
})

describe('ixMetrics', () => {
  // AS1 has two ports (one non-operational), AS2 one, AS3 one.
  const ix = makeIx(
    1,
    [
      port(1, { speed: 10000, v6: '2001:db8::1', rs: true }),
      port(1, { speed: 100000, op: false }),
      port(2, { speed: 1000, rs: false }),
      port(3, { speed: 400000, v6: '2001:db8::3', rs: true }),
    ],
    {
      facilities: [fac(10), fac(11)],
      prefixes: [
        { protocol: 'IPv4', prefix: '192.0.2.0/24' },
        { protocol: 'IPv6', prefix: '2001:db8::/64' },
        { protocol: 'IPv4', prefix: '198.51.100.0/24' },
      ],
    },
  )
  const m = ixMetrics(ix)

  test('memberCount counts distinct ASNs', () => {
    expect(m.memberCount).toBe(3)
  })

  test('portCount counts every netixlan row, including non-operational ones', () => {
    expect(m.portCount).toBe(4)
    expect(m.nonOperationalPorts).toBe(1)
  })

  test('totalCapacityMbps sums speed over all rows', () => {
    expect(m.totalCapacityMbps).toBe(511000)
  })

  test('medianPortMbps is per row; even count averages the middle two', () => {
    // sorted: 1000, 10000, 100000, 400000
    expect(m.medianPortMbps).toBe(55000)
    expect(ixMetrics(makeIx(2, [port(1, { speed: 1 }), port(2, { speed: 5 }), port(3, { speed: 9 })])).medianPortMbps).toBe(5)
  })

  test('ipv6Pct is % of distinct ASNs with any v6 row', () => {
    expect(m.ipv6Pct).toBeCloseTo((2 / 3) * 100)
  })

  test('rsPct is % of distinct ASNs with any rs=true row', () => {
    expect(m.rsPct).toBeCloseTo((2 / 3) * 100)
  })

  test('an ASN counts once for v6/rs even with several qualifying rows', () => {
    const ix2 = makeIx(2, [port(1, { v6: 'a', rs: true }), port(1, { v6: 'b', rs: true }), port(2)])
    expect(ixMetrics(ix2).ipv6Pct).toBe(50)
    expect(ixMetrics(ix2).rsPct).toBe(50)
  })

  test('facility count and prefixes split by protocol', () => {
    expect(m.facilityCount).toBe(2)
    expect(m.prefixesV4).toEqual(['192.0.2.0/24', '198.51.100.0/24'])
    expect(m.prefixesV6).toEqual(['2001:db8::/64'])
  })

  test('empty IX gives zero counts and null ratios rather than invented values', () => {
    const e = ixMetrics(makeIx(9, []))
    expect(e.memberCount).toBe(0)
    expect(e.portCount).toBe(0)
    expect(e.totalCapacityMbps).toBe(0)
    expect(e.medianPortMbps).toBeNull()
    expect(e.ipv6Pct).toBeNull()
    expect(e.rsPct).toBeNull()
  })
})

describe('compositionBy', () => {
  const ix = makeIx(1, [port(1), port(1), port(2), port(3), port(4), port(5)])
  const nets: NetsFile = {
    '1': net([1], { t: ['NSP'], p: 'Open' }),
    '2': net([1], { t: ['Content'], p: 'Open' }),
    '3': net([1], { t: ['NSP', 'Cable/DSL/ISP'], p: null }),
    '4': net([1], { t: [], p: 'Selective' }),
    // AS5 is absent from the NetsFile.
  }

  test('single-valued field: distinct ASNs per value, count desc then key', () => {
    const p = compositionBy(ix, nets, 'p')
    expect(p.multiValued).toBe(false)
    expect(p.base).toBe(5)
    expect(p.entries).toEqual([
      { key: NOT_STATED, count: 2, pct: 40 },
      { key: 'Open', count: 2, pct: 40 },
      { key: 'Selective', count: 1, pct: 20 },
    ])
  })

  test('null field and missing NetInfo both become "Not stated", never dropped', () => {
    const p = compositionBy(ix, nets, 'p')
    expect(p.entries.reduce((a, e) => a + e.count, 0)).toBe(5)
  })

  test('types (t) is multi-valued: a network counts once under each type; pcts may exceed 100 in sum', () => {
    const t = compositionBy(ix, nets, 't')
    expect(t.multiValued).toBe(true)
    expect(t.base).toBe(5)
    expect(t.entries).toEqual([
      { key: NOT_STATED, count: 2, pct: 40 }, // AS4 empty array, AS5 missing
      { key: 'NSP', count: 2, pct: 40 },
      { key: 'Cable/DSL/ISP', count: 1, pct: 20 },
      { key: 'Content', count: 1, pct: 20 },
    ])
    expect(t.entries.reduce((a, e) => a + e.pct, 0)).toBe(120)
  })

  test('a type repeated within one network is still counted once for it', () => {
    const t = compositionBy(makeIx(2, [port(1)]), { '1': net([2], { t: ['NSP', 'NSP'] }) }, 't')
    expect(t.entries).toEqual([{ key: 'NSP', count: 1, pct: 100 }])
  })

  test('works for scope and traffic fields', () => {
    expect(compositionBy(ix, nets, 's').entries).toEqual([{ key: NOT_STATED, count: 5, pct: 100 }])
    expect(compositionBy(ix, nets, 'tr').entries).toEqual([{ key: NOT_STATED, count: 5, pct: 100 }])
  })

  test('empty IX gives no entries', () => {
    expect(compositionBy(makeIx(2, []), nets, 't')).toEqual({ entries: [], multiValued: true, base: 0 })
  })
})

describe('speedDistribution', () => {
  test('buckets ports by exact stated speed, sorted ascending, odd speeds kept as their own bucket', () => {
    const ix = makeIx(1, [
      port(1, { speed: 100000 }),
      port(1, { speed: 10000 }),
      port(2, { speed: 10000 }),
      port(3, { speed: 2500 }),
      port(4, { speed: 1000 }),
    ])
    expect(speedDistribution(ix)).toEqual([
      { speedMbps: 1000, count: 1, pct: 20 },
      { speedMbps: 2500, count: 1, pct: 20 },
      { speedMbps: 10000, count: 2, pct: 40 },
      { speedMbps: 100000, count: 1, pct: 20 },
    ])
  })

  test('empty IX gives an empty list', () => {
    expect(speedDistribution(makeIx(1, []))).toEqual([])
  })
})

describe('formatMbps', () => {
  test.each([
    [0, '0 Mbps'],
    [100, '100 Mbps'],
    [1000, '1 Gbps'],
    [2500, '2.5 Gbps'],
    [400000, '400 Gbps'],
    [1200000, '1.2 Tbps'],
    [12345678, '12.3 Tbps'],
    [999999, '1 Tbps'],
  ])('%d -> %s', (mbps, out) => {
    expect(formatMbps(mbps)).toBe(out)
  })
})

describe('speedLabel', () => {
  test.each([
    [0, '0 Mbps'],
    [100, '100 Mbps'],
    [1000, '1 Gbps'],
    [1024, '1,024 Mbps'],
    [1500, '1.5 Gbps'],
    [2048, '2,048 Mbps'],
    [10000, '10 Gbps'],
    [10024, '10,024 Mbps'],
    [10240, '10,240 Mbps'],
    [400000, '400 Gbps'],
    [1200000, '1.2 Tbps'],
  ])('%d -> %s', (mbps, out) => expect(speedLabel(mbps)).toBe(out))

  test('distinct stated speeds never share a label', () => {
    const speeds = [1000, 1024, 2000, 2048, 10000, 10024, 10240]
    expect(new Set(speeds.map(speedLabel)).size).toBe(speeds.length)
  })
})

describe('splitSpeeds', () => {
  test('a speed is common if it reaches minPct at any IX', () => {
    const a = [
      { speedMbps: 1000, count: 50, pct: 50 },
      { speedMbps: 1024, count: 1, pct: 0.5 },
    ]
    const b = [
      { speedMbps: 1024, count: 5, pct: 5 },
      { speedMbps: 9000, count: 1, pct: 0.2 },
    ]
    expect(splitSpeeds([a, b])).toEqual({ main: [1000, 1024], other: [9000] })
  })
})

describe('statedOnly', () => {
  it('drops Not stated and recomputes each % over the networks that state a value', () => {
    const c = tally([['Open'], ['Open'], ['Selective'], [NOT_STATED]], false)
    const s = statedOnly(c)
    expect(s.base).toBe(3)
    expect(s.entries.map((e) => [e.key, e.count, e.pct.toFixed(1)])).toEqual([
      ['Open', 2, '66.7'],
      ['Selective', 1, '33.3'],
    ])
  })

  it('works for multi-valued fields, where Not stated means no value at all', () => {
    const c = tally([['NSP', 'Content'], ['NSP'], [NOT_STATED]], true)
    const s = statedOnly(c)
    expect(s.base).toBe(2)
    expect(s.entries.find((e) => e.key === 'NSP')?.pct).toBe(100)
    expect(s.multiValued).toBe(true)
  })

  it('leaves a composition with nothing stated empty, not dividing by zero', () => {
    expect(statedOnly(tally([[NOT_STATED]], false))).toEqual({ entries: [], base: 0, multiValued: false })
  })
})
