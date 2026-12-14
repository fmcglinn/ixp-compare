// N-way membership overlap between selected IXs (N >= 1).
// Networks are matched across IXs by ASN only. An ASN with several ports on one IX
// counts once for that IX. If the same IX id is passed twice, the first copy is used.
import type { IxDetail } from '../data/types'
import { distinctAsns, pctOf } from './metrics'

export interface PairwiseMatrix {
  /** Row/column order of the matrix. */
  ixIds: number[]
  /** counts[i][j] = distinct ASNs on both ixIds[i] and ixIds[j]. Diagonal = member count. */
  counts: number[][]
  /** pctOfRow[i][j] = counts[i][j] as % (0-100) of ixIds[i]'s members; null if it has none. */
  pctOfRow: (number | null)[][]
}

export interface IxPresence {
  ports: number
  /** Sum of port speeds in Mbps. */
  totalSpeed: number
  /** At least one port has is_rs_peer. */
  rs: boolean
  /** At least one port has a non-null ipaddr6. */
  v6: boolean
}

export interface PresenceRow {
  asn: number
  /** One entry per selected IX id, in selection order; null when the ASN is absent there. */
  perIx: Map<number, IxPresence | null>
  presentCount: number
}

export interface OverlapResult {
  ixIds: number[]
  atAll: number[]
  onlyAt: Map<number, number[]>
  pairwise: PairwiseMatrix
  presenceRows: PresenceRow[]
}

const byNumber = (a: number, b: number) => a - b

function uniqueIxs(ixs: IxDetail[]): IxDetail[] {
  const seen = new Set<number>()
  return ixs.filter((ix) => !seen.has(ix.id) && seen.add(ix.id))
}

/** ASN -> number of selected IXs it appears on. */
function presenceCounts(sets: Set<number>[]): Map<number, number> {
  const counts = new Map<number, number>()
  for (const s of sets) for (const asn of s) counts.set(asn, (counts.get(asn) ?? 0) + 1)
  return counts
}

export function atAll(ixs: IxDetail[]): number[] {
  const sets = uniqueIxs(ixs).map(distinctAsns)
  if (sets.length === 0) return []
  const counts = presenceCounts(sets)
  return [...counts].filter(([, c]) => c === sets.length).map(([asn]) => asn).sort(byNumber)
}

export function onlyAt(ixs: IxDetail[]): Map<number, number[]> {
  const unique = uniqueIxs(ixs)
  const sets = unique.map(distinctAsns)
  const counts = presenceCounts(sets)
  return new Map(
    unique.map((ix, i) => [ix.id, [...sets[i]].filter((asn) => counts.get(asn) === 1).sort(byNumber)]),
  )
}

function intersectionSize(a: Set<number>, b: Set<number>): number {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a]
  let n = 0
  for (const x of small) if (large.has(x)) n++
  return n
}

export function pairwise(ixs: IxDetail[]): PairwiseMatrix {
  const unique = uniqueIxs(ixs)
  const sets = unique.map(distinctAsns)
  const counts = sets.map((a) => sets.map((b) => intersectionSize(a, b)))
  return {
    ixIds: unique.map((ix) => ix.id),
    counts,
    pctOfRow: counts.map((row, i) => row.map((c) => pctOf(c, sets[i].size))),
  }
}

function presenceByAsn(ix: IxDetail): Map<number, IxPresence> {
  const out = new Map<number, IxPresence>()
  for (const m of ix.members) {
    const p = out.get(m.asn) ?? { ports: 0, totalSpeed: 0, rs: false, v6: false }
    p.ports++
    p.totalSpeed += m.speed
    p.rs ||= m.is_rs_peer
    p.v6 ||= m.ipaddr6 !== null
    out.set(m.asn, p)
  }
  return out
}

type PresenceIndex = (readonly [number, Map<number, IxPresence>])[]

function rowsFor(asns: Iterable<number>, perIx: PresenceIndex): PresenceRow[] {
  const rows = [...new Set(asns)].map((asn): PresenceRow => {
    const cells = new Map(perIx.map(([id, byAsn]) => [id, byAsn.get(asn) ?? null]))
    let presentCount = 0
    for (const c of cells.values()) if (c) presentCount++
    return { asn, perIx: cells, presentCount }
  })
  return rows.sort((a, b) => b.presentCount - a.presentCount || a.asn - b.asn)
}

const presenceIndex = (ixs: IxDetail[]): PresenceIndex =>
  uniqueIxs(ixs).map((ix) => [ix.id, presenceByAsn(ix)] as const)

/** One row per member of any of the IXs. */
export function presenceRows(ixs: IxDetail[]): PresenceRow[] {
  const perIx = presenceIndex(ixs)
  const union = new Set<number>()
  for (const [, byAsn] of perIx) for (const asn of byAsn.keys()) union.add(asn)
  return rowsFor(union, perIx)
}

/** One row per given ASN, whether or not it is a member of any of the IXs. */
export function presenceRowsFor(asns: Iterable<number>, ixs: IxDetail[]): PresenceRow[] {
  return rowsFor(asns, presenceIndex(ixs))
}

export function computeOverlap(ixs: IxDetail[]): OverlapResult {
  const unique = uniqueIxs(ixs)
  return {
    ixIds: unique.map((ix) => ix.id),
    atAll: atAll(unique),
    onlyAt: onlyAt(unique),
    pairwise: pairwise(unique),
    presenceRows: presenceRows(unique),
  }
}

export interface Intersection {
  /** The selected IXs these ASNs are on, in selection order. They are on none of the others. */
  ixIds: number[]
  count: number
}

/**
 * Exact (disjoint) intersections: every ASN counts once, under the precise set of selected IXs
 * it is on. Counts add up to the number of distinct ASNs across all selected IXs.
 * Ordered by count desc, then fewer IXs first, then selection order.
 */
export function intersections(rows: PresenceRow[], ixIds: number[]): Intersection[] {
  return groupIntersections(
    rows.map((r) => ixIds.filter((id) => r.perIx.get(id))),
    ixIds,
  )
}

/**
 * The same grouping for any kind of set. `present` has one entry per network: the ids of the
 * sets it is in, in the order of `ixIds`. A network in none of them is not counted.
 */
export function groupIntersections(present: number[][], ixIds: number[]): Intersection[] {
  const bySig = new Map<string, Intersection>()
  for (const ids of present) {
    if (ids.length === 0) continue
    const sig = ids.join(',')
    const hit = bySig.get(sig)
    if (hit) hit.count++
    else bySig.set(sig, { ixIds: ids, count: 1 })
  }
  const pos = (x: Intersection) => x.ixIds.map((id) => ixIds.indexOf(id))
  return [...bySig.values()].sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count
    if (a.ixIds.length !== b.ixIds.length) return a.ixIds.length - b.ixIds.length
    const pa = pos(a)
    const pb = pos(b)
    for (let i = 0; i < pa.length; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i]
    return 0
  })
}

/**
 * Presence filter: a row must be present at everything in `at` and at nothing in `notAt`.
 * The keys are the members table's own: one per selected IX and one per extra ASN set.
 */
export interface PresenceFilter {
  at: ReadonlySet<string>
  notAt: ReadonlySet<string>
}

export const NO_PRESENCE_FILTER: PresenceFilter = { at: new Set(), notAt: new Set() }

/** The filter key of a selected IX. */
export const ixFilterKey = (ixId: number) => `ix-${ixId}`
/** The filter key of an extra ASN set, from the set's own key. */
export const setFilterKey = (setKey: string) => `set-${setKey}`
