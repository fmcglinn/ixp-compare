// "What would joining these IXs give me?" for one ASN.
// "On one of my IXs" is decided from the NetsFile ix lists only (matched by ASN).
// A member ASN missing from the NetsFile has no ix list to check, so it is not counted
// as already shared; its policy shows as "Not stated".
import type { IxDetail, NetInfo, NetsFile } from '../data/types'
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
      net: NetInfo
      currentIxs: number[]
      /** ASNs (excluding me) with a netixlan on any of my current IXs. */
      peersReachable: Set<number>
      /** One entry per selected IX, in the order given. */
      perIx: AsnIxView[]
    }

const byNumber = (a: number, b: number) => a - b

/** Single pass over the NetsFile: every net whose ix list intersects `ixIds`. */
export function asnsOnAnyIx(nets: NetsFile, ixIds: Set<number>): Set<number> {
  const out = new Set<number>()
  if (ixIds.size === 0) return out
  for (const [asn, info] of Object.entries(nets)) {
    if (info.ix.some((id) => ixIds.has(id))) out.add(Number(asn))
  }
  return out
}

function viewForIx(
  ix: IxDetail,
  me: number,
  current: Set<number>,
  reachable: Set<number>,
  nets: NetsFile,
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
    newReachByPolicy: compositionOf(newReach, nets, 'p'),
  }
}

export function asnView(asn: number, nets: NetsFile, selected: IxDetail[]): AsnViewResult {
  const info = nets[String(asn)]
  if (!info) return { kind: 'unknown-asn', asn }
  const current = new Set(info.ix)
  const reachable = asnsOnAnyIx(nets, current)
  reachable.delete(asn)
  return {
    kind: 'ok',
    asn,
    net: info,
    currentIxs: [...current],
    peersReachable: reachable,
    perIx: selected.map((ix) => viewForIx(ix, asn, current, reachable, nets)),
  }
}
