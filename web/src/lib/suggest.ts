// "Same metro" suggestions for the IX picker.
// Only two rules, both stated by PeeringDB itself, never resemblance:
//  1. exact city AND country equality (string-equal, both non-null), or
//  2. a shared campus id (PeeringDB fac.campus_id) in campus_ids.
// No fuzzy, substring or case-folded matching: "Frankfurt am Main" is not "Frankfurt".
import type { IxIndexEntry } from '../data/types'

export type SuggestionReason =
  | { rule: 'same-city'; city: string; country: string }
  | { rule: 'shared-campus'; campusIds: number[] }

export interface Suggestion {
  ix: IxIndexEntry
  reasons: SuggestionReason[]
}

export function reasonLabel(r: SuggestionReason): string {
  return r.rule === 'same-city' ? `same city: ${r.city}, ${r.country}` : 'shared campus'
}

/** Suggestions for the selected IXs, excluding them, sorted by net_count desc then name. */
export function metroSuggestions(index: IxIndexEntry[], selectedIds: number[]): Suggestion[] {
  const selectedSet = new Set(selectedIds)
  const selected = index.filter((e) => selectedSet.has(e.id))
  const out = new Map<number, Suggestion>()
  for (const cand of index) {
    if (selectedSet.has(cand.id)) continue
    const cities = new Map<string, SuggestionReason>()
    const campuses = new Set<number>()
    for (const sel of selected) {
      if (
        sel.city !== null &&
        sel.country !== null &&
        cand.city === sel.city &&
        cand.country === sel.country
      ) {
        cities.set(`${sel.city}\u0000${sel.country}`, {
          rule: 'same-city',
          city: sel.city,
          country: sel.country,
        })
      }
      for (const c of cand.campus_ids) if (sel.campus_ids.includes(c)) campuses.add(c)
    }
    const reasons: SuggestionReason[] = [...cities.values()]
    if (campuses.size > 0)
      reasons.push({ rule: 'shared-campus', campusIds: [...campuses].sort((a, b) => a - b) })
    if (reasons.length > 0) out.set(cand.id, { ix: cand, reasons })
  }
  return [...out.values()].sort(
    (a, b) => b.ix.net_count - a.ix.net_count || a.ix.name.localeCompare(b.ix.name, 'en'),
  )
}

/** Substring search (case-insensitive) over name, name_long, city and country. */
export function searchIndex(index: IxIndexEntry[], query: string, limit = 30): IxIndexEntry[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  return index
    .filter((e) =>
      [e.name, e.name_long, e.city, e.country].some((f) => f !== null && f.toLowerCase().includes(q)),
    )
    .sort((a, b) => b.net_count - a.net_count || a.name.localeCompare(b.name, 'en'))
    .slice(0, limit)
}
