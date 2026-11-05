// Small hand-built fixtures shared by the src/lib tests. Not used by the app.
import type { IxDetail, IxMember, NetInfo } from '../data/types'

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
    tech_email: null,
    policy_email: null,
    sales_email: null,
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

export function net(ix: number[], overrides: Partial<NetInfo> = {}): NetInfo {
  return { n: 'Net', t: [], p: null, s: null, tr: null, ix, ...overrides }
}
