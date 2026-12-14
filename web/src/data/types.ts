// Shapes of the static JSON written by sync/export.py under data/v1/, as described by the JSON
// Schemas in sync/schema/v1/. Values and field names come straight from PeeringDB. Fields that are empty in PeeringDB are null,
// and the UI renders null as "Not stated".

export interface IxIndexEntry {
  id: number
  name: string
  name_long: string | null
  city: string | null
  country: string | null
  region_continent: string | null
  /** Campus ids of the facilities this IX is present in (PeeringDB fac.campus_id). */
  campus_ids: number[]
  /** Distinct ASNs with a netixlan on this IX (computed by the exporter). */
  net_count: number
}

/** What a network states about itself in PeeringDB. */
export interface NetInfo {
  name: string
  /** PeeringDB multi-choice network types. An empty array means not stated.
   *  A network can carry several types (e.g. ["NSP","Cable/DSL/ISP"]). */
  info_types: string[]
  policy_general: string | null
  info_scope: string | null
  info_traffic: string | null
}

/** A network in a net/bucket/<n>.json file, with the IXs it is on. */
export interface NetRecord extends NetInfo {
  /** Ids of the IXs this network has a netixlan on, ascending. Empty when it has none. */
  ix_ids: number[]
}

/**
 * Network info keyed by ASN as a string, since JSON object keys are strings. An ASN with no
 * live PeeringDB network record has no entry.
 */
export type Networks = Record<string, NetInfo>

/** One net/bucket/<n>.json: every network whose ASN modulo 256 is n, keyed by ASN. */
export type NetBucket = Record<string, NetRecord>

/** net/membership.json: ASN -> ids of the IXs it is on, only for networks on at least one IX. */
export type Membership = Record<string, number[]>

export interface IxPrefix {
  protocol: 'IPv4' | 'IPv6'
  prefix: string
}

export interface IxFacility {
  id: number
  name: string
  city: string | null
  country: string | null
  campus_id: number | null
  campus: string | null
  org: string | null
}

/** One facility in fac/index.json. */
export interface FacIndexEntry extends IxFacility {
  /** Distinct ASNs of the networks with a netfac at this facility. At 0 it has no fac/<id>.json. */
  net_count: number
}

/**
 * One fac/<id>.json: a facility with the networks that list it (PeeringDB netfac). A facility
 * with no networks has no file; the loader builds this from its index entry, with `asns` empty.
 */
export interface FacDetail extends IxFacility {
  /** Distinct ASNs of the networks with a netfac at this facility, ascending. Never empty in a file. */
  asns: number[]
  /** Network info for those ASNs. */
  networks: Networks
}

/** One PeeringDB netixlan row. An ASN with several ports appears more than once. */
export interface IxMember {
  asn: number
  /** Port speed in Mbps, as stated in PeeringDB. */
  speed: number
  ipaddr4: string | null
  ipaddr6: string | null
  is_rs_peer: boolean
  operational: boolean
  /** Deleted rows are not exported. */
  status: 'ok' | 'not-operational'
}

export interface IxLan {
  id: number
  name: string | null
  mtu: number | null
  dot1q_support: boolean | null
  rs_asn: number | null
  arp_sponge: string | null
  ixf_ixp_member_list_url_visible: string | null
}

export interface IxDetail {
  id: number
  name: string
  name_long: string | null
  city: string | null
  country: string | null
  region_continent: string | null
  media: string | null
  website: string | null
  url_stats: string | null
  service_level: string | null
  terms: string | null
  proto_unicast: boolean | null
  proto_multicast: boolean | null
  proto_ipv6: boolean | null
  org: string | null
  created: string | null
  updated: string | null
  ixlans: IxLan[]
  prefixes: IxPrefix[]
  facilities: IxFacility[]
  members: IxMember[]
  /** Network info for the member ASNs. */
  networks: Networks
}

export interface MetaFile {
  /** Version of the file layout; also in the path, data/v1/. */
  format_version: 1
  /** ISO timestamp the export ran. */
  exported_at: string
  /** Most recent `updated` across synced objects, which is the effective data freshness. */
  data_updated: string | null
  counts: { ix: number; net: number; netixlan: number; fac: number; netfac: number }
}
