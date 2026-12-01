// Small hand-built fixtures shared by the src/lib tests. Not used by the app.
import type { FacEntry, IxDetail, IxMember, NetInfo } from '../data/types'

export function port(asn: number, overrides: Partial<IxMember> = {}): IxMember {
  return { asn, speed: 10000, v4: '192.0.2.1', v6: null, rs: false, op: true, ...overrides }
}

export function makeIx(id: number, members: IxMember[], overrides: Partial<IxDetail> = {}): IxDetail {
  return {
    id,
    name: `IX${id}`,
    name_long: null,
    city: null,
    country: null,
    region: null,
    media: null,
    website: null,
    url_stats: null,
    service_level: null,
    terms: null,
    proto_unicast: null,
    proto_multicast: null,
    proto_ipv6: null,
    org: null,
    created: null,
    updated: null,
    ixlans: [],
    prefixes: [],
    facilities: [],
    members,
    ...overrides,
  }
}

export function makeFac(id: number, asns: number[], overrides: Partial<FacEntry> = {}): FacEntry {
  return {
    id,
    name: `Fac${id}`,
    city: null,
    country: null,
    campus_id: null,
    campus: null,
    org: null,
    asns: [...asns].sort((a, b) => a - b),
    ...overrides,
  }
}

export function net(ix: number[], overrides: Partial<NetInfo> = {}): NetInfo {
  return { n: 'Net', t: [], p: null, s: null, tr: null, ix, ...overrides }
}
