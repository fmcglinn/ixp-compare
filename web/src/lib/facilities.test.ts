import { describe, expect, test } from 'vitest'
import type { IxFacility } from '../data/types'
import { facilitiesByOperator, sharedFacilities } from './facilities'
import { NOT_STATED } from './metrics'
import { makeIx } from './testFixtures'

const fac = (id: number, org: string | null): IxFacility => ({
  id,
  name: `Fac ${id}`,
  city: null,
  country: null,
  campus_id: null,
  campus: null,
  org,
})

const A = makeIx(1, [], { facilities: [fac(10, 'Equinix, Inc.'), fac(11, 'Equinix, Inc.'), fac(12, null)] })
const B = makeIx(2, [], { facilities: [fac(10, 'Equinix, Inc.'), fac(20, 'Equinix Inc'), fac(20, 'Equinix Inc')] })

describe('sharedFacilities', () => {
  test('matches by facility id only, listing the IXs in selection order', () => {
    expect(sharedFacilities([A, B]).map((s) => [s.fac.id, s.ixIds])).toEqual([[10, [1, 2]]])
  })
})

describe('facilitiesByOperator', () => {
  const { comps, order } = facilitiesByOperator([A, B])

  test('operators match by exact stated name: near-identical names stay separate', () => {
    expect(order).toEqual(['Equinix, Inc.', 'Equinix Inc', NOT_STATED])
  })

  test('shares are of each IX\'s own facilities, and a facility listed twice counts once', () => {
    expect(comps[0].entries).toEqual([
      { key: 'Equinix, Inc.', count: 2, pct: (2 / 3) * 100 },
      { key: NOT_STATED, count: 1, pct: (1 / 3) * 100 },
    ])
    expect(comps[1].base).toBe(2)
    expect(comps[1].entries.find((e) => e.key === 'Equinix Inc')?.count).toBe(1)
  })
})
