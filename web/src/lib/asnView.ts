// "What would joining these IXs give me?" for one ASN.
// My own IXs come from my network record (net/bucket/<n>.json). "On one of my IXs" is decided
// from the IX membership map only (net/membership.json, matched by ASN). A member ASN missing from
// that map has no IX list to check, so it is not counted as already shared. Policies come from the
// selected IXs' network info; an ASN without it shows as "Not stated".
import type { IxDetail, Membership, NetRecord, Networks } from '../data/types'
import { type Composition, compositionOf, distinctAsns } from './metrics'

export interface AsnIxView {
  ixId: number
  /** Distinct member ASNs, sorted. */
  members: number[]
  /** Members (other than me) that are on at least one of my current IXs. */
  alreadyShared: number[]
  /** Members (other than me) that are on none of my current IXs. */
  newReach: number[]
  alreadyOnThisIx: boolean
  /** newReach split by policy_general; null or missing NetInfo is "Not stated". */
  newReachByPolicy: Composition
}

export type AsnViewResult =
  | { kind: 'unknown-asn'; asn: number }
  | {
      kind: 'ok'
      asn: number
      net: NetRecord
      currentIxs: number[]
      /** ASNs (excluding me) with a netixlan on any of my current IXs. */
      peersReachable: Set<number>
      /** One entry per selected IX, in the order given. */
      perIx: AsnIxView[]
    }

const byNumber = (a: number, b: number) => a - b

/** Single pass over the membership map: every network whose IX list intersects `ixIds`. */
export function asnsOnAnyIx(membership: Membership, ixIds: Set<number>): Set<number> {
  const out = new Set<number>()
  if (ixIds.size === 0) return out
  for (const [asn, ids] of Object.entries(membership)) {
    if (ids.some((id) => ixIds.has(id))) out.add(Number(asn))
  }
  return out
}

function viewForIx(
  ix: IxDetail,
  me: number,
  current: Set<number>,
  reachable: Set<number>,
  nets: Networks,
): AsnIxView {
  const members = [...distinctAsns(ix)].sort(byNumber)
  const others = members.filter((asn) => asn !== me)
  const newReach = others.filter((asn) => !reachable.has(asn))
  return {
    ixId: ix.id,
    members,
    alreadyShared: others.filter((asn) => reachable.has(asn)),
    newReach,
    alreadyOnThisIx: current.has(ix.id),
    newReachByPolicy: compositionOf(newReach, nets, 'policy_general'),
  }
}

/**
 * `record` is the network's own record from its bucket; undefined when PeeringDB has no network
 * with this ASN. A network on no IX has a record but no membership entry, and is still 'ok'.
 * `nets` is network info for the members of the selected IXs.
 */
export function asnView(
  asn: number,
  record: NetRecord | undefined,
  membership: Membership,
  selected: IxDetail[],
  nets: Networks,
): AsnViewResult {
  if (!record) return { kind: 'unknown-asn', asn }
  const current = new Set(record.ix_ids)
  const reachable = asnsOnAnyIx(membership, current)
  reachable.delete(asn)
  return {
    kind: 'ok',
    asn,
    net: record,
    currentIxs: [...current],
    peersReachable: reachable,
    perIx: selected.map((ix) => viewForIx(ix, asn, current, reachable, nets)),
  }
}
