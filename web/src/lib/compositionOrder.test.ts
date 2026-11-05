import { describe, expect, it } from 'vitest'
import { NOT_STATED, type Composition } from './metrics'
import { sharedKeyOrder } from './compositionOrder'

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
