// Comparing the networks in two facilities, and how many of them are on each selected IX.
// A network is in a facility only when PeeringDB has a netfac for it (facs.json). Facilities
// are matched by PeeringDB facility id and networks by ASN, never by name or location.
import type { FacEntry, IxDetail } from '../data/types'
import { distinctAsns, pctOf } from './metrics'

/** Where a network is, of the two facilities compared. */
export type FacBucket = 'aOnly' | 'both' | 'bOnly'

export const FAC_BUCKETS: readonly FacBucket[] = ['aOnly', 'both', 'bOnly']

export interface BucketCount {
  count: number
  /** % (0-100) of the networks in the bucket; null when the bucket is empty. */
  pct: number | null
}

export interface FacPeerSplit {
  /** ASNs in each bucket, ascending. Every ASN in A or B is in exactly one. */
  asns: Record<FacBucket, number[]>
  /** One entry per IX, in the order given: that IX's members in each bucket. */
  perIx: { ixId: number; counts: Record<FacBucket, BucketCount> }[]
  /** Networks in each bucket that are members of none of the IXs. Null when no IX is given. */
  onNone: Record<FacBucket, BucketCount> | null
}

/** The letter that names a picked facility, by its position: the first is A, the second B. */
export const facSlot = (i: number) => String.fromCharCode(65 + i)

const byNumber = (a: number, b: number) => a - b

export function facPeerSplit(a: FacEntry, b: FacEntry, ixs: IxDetail[]): FacPeerSplit {
  const inA = new Set(a.asns)
  const inB = new Set(b.asns)
  const asns: Record<FacBucket, number[]> = {
    aOnly: [...inA].filter((x) => !inB.has(x)).sort(byNumber),
    both: [...inA].filter((x) => inB.has(x)).sort(byNumber),
    bOnly: [...inB].filter((x) => !inA.has(x)).sort(byNumber),
  }
  const members = ixs.map(distinctAsns)
  const count = (test: (asn: number) => boolean): Record<FacBucket, BucketCount> => {
    const of = (bucket: FacBucket): BucketCount => {
      const n = asns[bucket].filter(test).length
      return { count: n, pct: pctOf(n, asns[bucket].length) }
    }
    return { aOnly: of('aOnly'), both: of('both'), bOnly: of('bOnly') }
  }
  return {
    asns,
    perIx: ixs.map((ix, i) => ({ ixId: ix.id, counts: count((asn) => members[i].has(asn)) })),
    onNone: ixs.length === 0 ? null : count((asn) => !members.some((m) => m.has(asn))),
  }
}

/**
 * Substring search (case-insensitive) over a facility's name, city, country and operator.
 * Facilities with the most networks come first.
 */
export function searchFacs(facs: FacEntry[], query: string, limit = 30): FacEntry[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  return facs
    .filter((f) => [f.name, f.city, f.country, f.org].some((v) => v !== null && v.toLowerCase().includes(q)))
    .sort((x, y) => y.asns.length - x.asns.length || x.name.localeCompare(y.name, 'en'))
    .slice(0, limit)
}
