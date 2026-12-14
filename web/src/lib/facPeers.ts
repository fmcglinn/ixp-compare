// Comparing the networks in any number of facilities, and how many of them are on each
// selected IX. A network is in a facility only when PeeringDB has a netfac for it (fac/<id>.json).
// Facilities are matched by PeeringDB facility id and networks by ASN, never by name or location.
import type { FacDetail, FacIndexEntry, IxDetail } from '../data/types'
import { distinctAsns, pctOf } from './metrics'
import { groupIntersections, type Intersection } from './overlap'
import type { SuggestionReason } from './suggest'

export interface FacOverlap {
  /** Distinct ASNs across the facilities, ascending. */
  union: number[]
  /** ASNs in every one of the facilities. */
  inAll: number[]
  /** Facility id -> the ASNs in that facility and in no other. */
  onlyIn: Map<number, number[]>
  /**
   * Exact intersections: every ASN counts once, under the precise set of facilities it is in.
   * `ixIds` holds facility ids here. Most networks first.
   */
  sets: Intersection[]
}

const byNumber = (a: number, b: number) => a - b

/** If the same facility is given twice, the first copy is used. */
function uniqueFacs(facs: FacDetail[]): FacDetail[] {
  const seen = new Set<number>()
  return facs.filter((f) => !seen.has(f.id) && seen.add(f.id))
}

export function facOverlap(facs: FacDetail[]): FacOverlap {
  const unique = uniqueFacs(facs)
  const ids = unique.map((f) => f.id)
  /** ASN -> the facilities it is in, in the order given. */
  const where = new Map<number, number[]>()
  for (const f of unique)
    for (const asn of new Set(f.asns)) {
      const at = where.get(asn)
      if (at) at.push(f.id)
      else where.set(asn, [f.id])
    }
  const union = [...where.keys()].sort(byNumber)
  return {
    union,
    inAll: unique.length === 0 ? [] : union.filter((asn) => where.get(asn)!.length === unique.length),
    onlyIn: new Map(
      ids.map((id) => [id, union.filter((asn) => where.get(asn)!.length === 1 && where.get(asn)![0] === id)]),
    ),
    sets: groupIntersections([...where.values()], ids),
  }
}

export interface Share {
  count: number
  /** % (0-100) of the networks counted against; null when there are none. */
  pct: number | null
}

export interface IxGaps {
  /** Distinct networks counted. */
  total: number
  /** One entry per IX, in the order given: how many of the networks are not members of it. */
  notAt: Share[]
  /** Networks that are members of none of the IXs. Null when no IX is given. */
  notAtAny: Share | null
}

/** How many of these networks are missing from each IX, and from all of them. */
export function ixGaps(asns: number[], ixs: IxDetail[]): IxGaps {
  const nets = [...new Set(asns)]
  const members = ixs.map(distinctAsns)
  const share = (test: (asn: number) => boolean): Share => {
    const count = nets.filter(test).length
    return { count, pct: pctOf(count, nets.length) }
  }
  return {
    total: nets.length,
    notAt: members.map((m) => share((asn) => !m.has(asn))),
    notAtAny: ixs.length === 0 ? null : share((asn) => !members.some((m) => m.has(asn))),
  }
}

/**
 * The letters that name a picked facility, by its position: A, B, ... Z, then AA, AB, ...
 * as spreadsheet columns are named.
 */
export function facSlot(i: number): string {
  let out = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) out = String.fromCharCode(65 + ((n - 1) % 26)) + out
  return out
}

export interface FacSuggestion {
  fac: FacIndexEntry
  reasons: SuggestionReason[]
}

/**
 * Other facilities in the same metro as the picked ones, by the same two rules as the IX picker,
 * both stated by PeeringDB itself: exact city AND country equality (both non-null), or the same
 * campus id. No fuzzy, substring or case-folded matching. Most networks first, then by name.
 */
export function facMetroSuggestions(facs: FacIndexEntry[], selectedIds: number[]): FacSuggestion[] {
  const selectedSet = new Set(selectedIds)
  const selected = facs.filter((f) => selectedSet.has(f.id))
  const out: FacSuggestion[] = []
  for (const cand of facs) {
    if (selectedSet.has(cand.id)) continue
    const cities = new Map<string, SuggestionReason>()
    const campuses = new Set<number>()
    for (const sel of selected) {
      if (sel.city !== null && sel.country !== null && cand.city === sel.city && cand.country === sel.country)
        cities.set(`${sel.city}\u0000${sel.country}`, { rule: 'same-city', city: sel.city, country: sel.country })
      if (sel.campus_id !== null && cand.campus_id === sel.campus_id) campuses.add(sel.campus_id)
    }
    const reasons: SuggestionReason[] = [...cities.values()]
    if (campuses.size > 0) reasons.push({ rule: 'shared-campus', campusIds: [...campuses].sort((a, b) => a - b) })
    if (reasons.length > 0) out.push({ fac: cand, reasons })
  }
  return out.sort((a, b) => b.fac.net_count - a.fac.net_count || a.fac.name.localeCompare(b.fac.name, 'en'))
}

export interface IxFacSuggestion {
  fac: FacIndexEntry
  /** The given IXs that list this facility, in the order given. */
  ixIds: number[]
}

/**
 * The facilities the given IXs list in PeeringDB (ix/<id>.json facilities), other than the picked
 * ones. This is not a metro: a regional IX lists facilities in several cities or countries.
 * Listed by the most of the IXs first, then most networks, then by name.
 */
export function ixFacSuggestions(facs: FacIndexEntry[], ixs: IxDetail[], selectedIds: number[]): IxFacSuggestion[] {
  const byId = new Map(facs.map((f) => [f.id, f]))
  const picked = new Set(selectedIds)
  const listedBy = new Map<number, number[]>()
  for (const ix of ixs)
    for (const f of ix.facilities) {
      if (picked.has(f.id) || !byId.has(f.id)) continue
      const by = listedBy.get(f.id) ?? []
      if (!by.includes(ix.id)) by.push(ix.id)
      listedBy.set(f.id, by)
    }
  return [...listedBy]
    .map(([id, ixIds]) => ({ fac: byId.get(id)!, ixIds }))
    .sort(
      (a, b) =>
        b.ixIds.length - a.ixIds.length ||
        b.fac.net_count - a.fac.net_count ||
        a.fac.name.localeCompare(b.fac.name, 'en'),
    )
}

/**
 * Substring search (case-insensitive) over a facility's name, city, country and operator.
 * Facilities with the most networks come first.
 */
export function searchFacs(facs: FacIndexEntry[], query: string, limit = 30): FacIndexEntry[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  return facs
    .filter((f) => [f.name, f.city, f.country, f.org].some((v) => v !== null && v.toLowerCase().includes(q)))
    .sort((x, y) => y.net_count - x.net_count || x.name.localeCompare(y.name, 'en'))
    .slice(0, limit)
}
