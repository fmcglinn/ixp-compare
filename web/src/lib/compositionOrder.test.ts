import { describe, expect, it } from 'vitest'
import { NOT_STATED, type Composition } from './metrics'
import { sharedKeyOrder, trafficLabel, TRAFFIC_ORDER } from './compositionOrder'

const comp = (pairs: [string, number][]): Composition => ({
  entries: pairs.map(([key, count]) => ({ key, count, pct: 0 })),
  base: 100,
  multiValued: false,
})

describe('sharedKeyOrder', () => {
  it('orders traffic by PeeringDB enum order, Not stated last, unknown values after the enum', () => {
    const c = comp([['1-5Tbps', 50], [NOT_STATED, 99], ['0-20Mbps', 1], ['weird', 70], ['5-10Gbps', 10]])
    expect(sharedKeyOrder([c], 'tr')).toEqual(['0-20Mbps', '5-10Gbps', '1-5Tbps', 'weird', NOT_STATED])
  })

  it('orders other fields by total count across IXs', () => {
    const a = comp([['Open', 5], ['Selective', 3], [NOT_STATED, 50]])
    const b = comp([['Selective', 4]])
    expect(sharedKeyOrder([a, b], 'p')).toEqual(['Selective', 'Open', NOT_STATED])
  })
})

describe('trafficLabel', () => {
  it('rewrites each PeeringDB range with spaced units, converting a bound only at 1000', () => {
    expect(TRAFFIC_ORDER.map(trafficLabel)).toEqual([
      '0–20 Mbps', '20–100 Mbps', '100 Mbps – 1 Gbps', '1–5 Gbps', '5–10 Gbps', '10–20 Gbps',
      '20–50 Gbps', '50–100 Gbps', '100–200 Gbps', '200–300 Gbps', '300–500 Gbps',
      '500 Gbps – 1 Tbps', '1–5 Tbps', '5–10 Tbps', '10–20 Tbps', '20–50 Tbps', '50–100 Tbps',
      '100+ Tbps',
    ])
  })

  it('leaves values outside the pattern untouched', () => {
    expect(trafficLabel('weird')).toBe('weird')
    expect(trafficLabel(NOT_STATED)).toBe(NOT_STATED)
    expect(trafficLabel('1-5 Gbps')).toBe('1-5 Gbps')
  })
})
