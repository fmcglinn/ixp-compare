// Small hand-built fixtures shared by the src/lib tests. Not used by the app.
import type { FacDetail, FacIndexEntry, IxDetail, IxMember, NetInfo, NetRecord } from '../data/types'

export function port(asn: number, overrides: Partial<IxMember> = {}): IxMember {
  return {
    asn,
    speed: 10000,
    ipaddr4: '192.0.2.1',
    ipaddr6: null,
    is_rs_peer: false,
    operational: true,
    status: 'ok',
    ...overrides,
  }
}

export function makeIx(id: number, members: IxMember[], overrides: Partial<IxDetail> = {}): IxDetail {
  return {
    id,
    name: `IX${id}`,
    name_long: null,
    city: null,
    country: null,
    region_continent: null,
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
    networks: {},
    ...overrides,
  }
}

export function makeFac(id: number, asns: number[], overrides: Partial<FacDetail> = {}): FacDetail {
  return {
    id,
    name: `Fac${id}`,
    city: null,
    country: null,
    campus_id: null,
    campus: null,
    org: null,
    asns: [...asns].sort((a, b) => a - b),
    networks: {},
    ...overrides,
  }
}

export function makeFacEntry(id: number, netCount: number, overrides: Partial<FacIndexEntry> = {}): FacIndexEntry {
  return {
    id,
    name: `Fac${id}`,
    city: null,
    country: null,
    campus_id: null,
    campus: null,
    org: null,
    net_count: netCount,
    ...overrides,
  }
}

/** The fac/index.json entry for a facility, as the exporter writes it. */
export function facEntry(fac: FacDetail): FacIndexEntry {
  const { asns, networks: _networks, ...rest } = fac
  return { ...rest, net_count: new Set(asns).size }
}

export function net(overrides: Partial<NetInfo> = {}): NetInfo {
  return { name: 'Net', info_types: [], policy_general: null, info_scope: null, info_traffic: null, ...overrides }
}

export function netRecord(ixIds: number[], overrides: Partial<NetInfo> = {}): NetRecord {
  return { ...net(overrides), ix_ids: ixIds }
}
