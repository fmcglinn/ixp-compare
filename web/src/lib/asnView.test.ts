import { describe, expect, test } from 'vitest'
import type { NetsFile } from '../data/types'
import { asnView } from './asnView'
import { NOT_STATED } from './metrics'
import { makeIx, net, port } from './testFixtures'

// Me = AS100, on IX 1 and IX 2.
const nets: NetsFile = {
  '100': net([1, 2], { n: 'Me' }),
  '1': net([1], { p: 'Open' }),
  '2': net([2, 3], { p: 'Selective' }),
  '3': net([3], { p: 'Open' }),
  '4': net([3, 4], { p: null }),
  '5': net([4], { p: 'Restrictive' }),
  '6': net([9]), // on an IX I am not on and not selected
}

const ix3 = makeIx(3, [port(2), port(3), port(3), port(4), port(7)]) // AS7 has no NetInfo
const ix1 = makeIx(1, [port(1), port(100)])

describe('asnView', () => {
  test('unknown ASN returns a clear result instead of throwing', () => {
    expect(asnView(64512, nets, [ix3])).toEqual({ kind: 'unknown-asn', asn: 64512 })
  })

  const r = asnView(100, nets, [ix3, ix1])
  if (r.kind !== 'ok') throw new Error('expected ok')

  test('currentIxs come from the NetsFile entry', () => {
    expect(r.currentIxs).toEqual([1, 2])
  })

  test('peersReachable = every net whose ix list intersects my IXs, excluding me', () => {
    expect([...r.peersReachable].sort((a, b) => a - b)).toEqual([1, 2])
  })

  test('per selected IX: members, alreadyShared, newReach', () => {
    const v3 = r.perIx[0]
    expect(v3.ixId).toBe(3)
    expect(v3.members).toEqual([2, 3, 4, 7])
    expect(v3.alreadyShared).toEqual([2])
    expect(v3.newReach).toEqual([3, 4, 7])
    expect(v3.alreadyOnThisIx).toBe(false)
  })

  test('newReach split by policy_general; null policy and missing NetInfo are "Not stated"', () => {
    expect(r.perIx[0].newReachByPolicy.base).toBe(3)
    expect(r.perIx[0].newReachByPolicy.entries).toEqual([
      { key: NOT_STATED, count: 2, pct: (2 / 3) * 100 },
      { key: 'Open', count: 1, pct: (1 / 3) * 100 },
    ])
  })

  test('an IX I am already on: flagged, and I am not counted as new reach or shared', () => {
    const v1 = r.perIx[1]
    expect(v1.alreadyOnThisIx).toBe(true)
    expect(v1.members).toEqual([1, 100])
    expect(v1.alreadyShared).toEqual([1])
    expect(v1.newReach).toEqual([])
    expect(v1.newReachByPolicy.entries).toEqual([])
  })

  test('an ASN with no IXs reaches nobody already', () => {
    const lone = asnView(5, { ...nets, '5': net([]) }, [ix3])
    if (lone.kind !== 'ok') throw new Error('expected ok')
    expect(lone.currentIxs).toEqual([])
    expect(lone.peersReachable.size).toBe(0)
    expect(lone.perIx[0].newReach).toEqual([2, 3, 4, 7])
  })
})
