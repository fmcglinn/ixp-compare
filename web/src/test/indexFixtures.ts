// Index entries for component tests. Not used by the app.
import type { IxIndexEntry } from '../data/types'

export function entry(id: number, overrides: Partial<IxIndexEntry> = {}): IxIndexEntry {
  return {
    id,
    name: `IX${id}`,
    name_long: null,
    city: null,
    country: null,
    region_continent: null,
    campus_ids: [],
    net_count: 0,
    ...overrides,
  }
}

/** DE-CIX-like base plus exact, campus, and near-miss neighbours. */
export const frankfurtIndex: IxIndexEntry[] = [
  entry(31, { name: 'DE-CIX Frankfurt', city: 'Frankfurt', country: 'DE', campus_ids: [22], net_count: 1000 }),
  entry(123, { name: 'KleyReX', city: 'Frankfurt', country: 'DE', net_count: 50 }),
  entry(1998, { name: 'Equinix Frankfurt', city: 'Frankfurt', country: 'DE', campus_ids: [22], net_count: 200 }),
  entry(64, { name: 'NL-ix', city: 'Amsterdam, Frankfurt', country: 'NL', campus_ids: [15, 22], net_count: 600 }),
  entry(2084, { name: 'LOCIX FRANKFURT', city: 'Frankfurt am Main', country: 'DE', net_count: 120 }),
  entry(9001, { name: 'Lowercase IX', city: 'frankfurt', country: 'DE', net_count: 10 }),
  entry(9002, { name: 'Other-country IX', city: 'Frankfurt', country: 'US', net_count: 5 }),
  entry(9003, { name: 'Null city IX', city: null, country: 'DE', net_count: 7 }),
  entry(26, { name: 'AMS-IX', city: 'Amsterdam', country: 'NL', campus_ids: [15], net_count: 900 }),
]
