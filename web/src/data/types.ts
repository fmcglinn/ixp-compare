// Shapes of the static JSON written by sync/export.py.
// Values come straight from PeeringDB. Fields that are empty in PeeringDB are null,
// and the UI renders null as "Not stated".

export interface IxIndexEntry {
  id: number
  name: string
  name_long: string | null
  city: string | null
  country: string | null
  region: string | null
  /** Campus ids of the facilities this IX is present in (PeeringDB fac.campus_id). */
  campus_ids: number[]
  /** Distinct ASNs with a netixlan on this IX (computed by the exporter). */
  net_count: number
}

export interface NetInfo {
  /** name */
  n: string
  /** info_types: PeeringDB multi-choice network types. An empty array means not stated.
   *  A network can carry several types (e.g. ["NSP","Cable/DSL/ISP"]). */
  t: string[]
  /** policy_general */
  p: string | null
  /** info_scope */
  s: string | null
  /** info_traffic */
  tr: string | null
  /** ids of the IXs this network has a netixlan on */
  ix: number[]
}

/** Keyed by ASN as a string, since JSON object keys are strings. */
export type NetsFile = Record<string, NetInfo>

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

/** One facility in facs.json, with the networks that list it (PeeringDB netfac). */
export interface FacEntry extends IxFacility {
  /** Distinct ASNs of the networks with a netfac at this facility, ascending. May be empty. */
  asns: number[]
}

/** Every live PeeringDB facility, ordered by id. */
export type FacsFile = FacEntry[]

/** One PeeringDB netixlan row. An ASN with several ports appears more than once. */
export interface IxMember {
  asn: number
  /** Port speed in Mbps, as stated in PeeringDB. */
  speed: number
  v4: string | null
  v6: string | null
  /** is_rs_peer */
  rs: boolean
  /** operational */
  op: boolean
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
  region: string | null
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
}

export interface MetaFile {
  /** ISO timestamp the export ran. */
  exported_at: string
  /** Most recent `updated` across synced objects, which is the effective data freshness. */
  data_updated: string | null
  counts: { ix: number; net: number; netixlan: number; fac: number; netfac: number }
}
