import { describe, expect, test } from 'vitest'
import type { Membership, Networks } from '../data/types'
import { asnView, asnsOnAnyIx } from './asnView'
import { NOT_STATED } from './metrics'
import { makeIx, net, netRecord, port } from './testFixtures'

// Me = AS100, on IX 1 and IX 2.
const membership: Membership = {
  '100': [1, 2],
  '1': [1],
  '2': [2, 3],
  '3': [3],
  '4': [3, 4],
  '5': [4],
  '6': [9], // on an IX I am not on and not selected
}
const me = netRecord([1, 2], { name: 'Me' })

// Network info as the selected IX files carry it, for their own members.
const nets: Networks = {
  '1': net({ policy_general: 'Open' }),
  '2': net({ policy_general: 'Selective' }),
  '3': net({ policy_general: 'Open' }),
  '4': net({ policy_general: null }),
  '100': net({ name: 'Me' }),
}

const ix3 = makeIx(3, [port(2), port(3), port(3), port(4), port(7)]) // AS7 has no network info
const ix1 = makeIx(1, [port(1), port(100)])

describe('asnView', () => {
  test('unknown ASN (no record in its bucket) returns a clear result instead of throwing', () => {
    expect(asnView(64512, undefined, membership, [ix3], nets)).toEqual({ kind: 'unknown-asn', asn: 64512 })
  })

  const r = asnView(100, me, membership, [ix3, ix1], nets)
  if (r.kind !== 'ok') throw new Error('expected ok')

  test('the network and its currentIxs come from its own record', () => {
    expect(r.net.name).toBe('Me')
    expect(r.currentIxs).toEqual([1, 2])
  })

  test('peersReachable = every network whose IX list intersects my IXs, excluding me', () => {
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

  test('newReach split by policy_general; null policy and missing network info are "Not stated"', () => {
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

  test('a network known to PeeringDB but on no IX is ok, and reaches nobody already', () => {
    // It has a bucket record with no IXs, and so no entry in the membership map.
    const lone = asnView(64999, netRecord([], { name: 'Lone' }), membership, [ix3], nets)
    if (lone.kind !== 'ok') throw new Error('expected ok')
    expect(lone.net.name).toBe('Lone')
    expect(lone.currentIxs).toEqual([])
    expect(lone.peersReachable.size).toBe(0)
    expect(lone.perIx[0].newReach).toEqual([2, 3, 4, 7])
  })
})

describe('asnsOnAnyIx', () => {
  test('every ASN in the membership map with an IX in the set', () => {
    expect([...asnsOnAnyIx(membership, new Set([3]))].sort((a, b) => a - b)).toEqual([2, 3, 4])
    expect([...asnsOnAnyIx(membership, new Set([9, 4]))].sort((a, b) => a - b)).toEqual([4, 5, 6])
  })

  test('no IXs: nobody', () => {
    expect(asnsOnAnyIx(membership, new Set()).size).toBe(0)
  })
})
