import { NOT_STATED, type Composition, type CompositionField } from './metrics'

/** PeeringDB's own ordering of info_traffic choices (django_peeringdb/const.py TRAFFIC). */
export const TRAFFIC_ORDER = [
  '0-20Mbps', '20-100Mbps', '100-1000Mbps', '1-5Gbps', '5-10Gbps', '10-20Gbps', '20-50Gbps',
  '50-100Gbps', '100-200Gbps', '200-300Gbps', '300-500Gbps', '500-1000Gbps', '1-5Tbps',
  '5-10Tbps', '10-20Tbps', '20-50Tbps', '50-100Tbps', '100+Tbps',
]

/** One key order for all IXs, with "Not stated" last.
 *  For traffic, keys follow PeeringDB's enum order, and values outside the enum come after it.
 *  For the other fields, keys go by total count across IXs desc, then by key. */
export function sharedKeyOrder(comps: Composition[], field?: CompositionField): string[] {
  const totals = new Map<string, number>()
  for (const c of comps) for (const e of c.entries) totals.set(e.key, (totals.get(e.key) ?? 0) + e.count)
  const rank = (k: string) => {
    const i = field === 'tr' ? TRAFFIC_ORDER.indexOf(k) : -1
    return i === -1 ? TRAFFIC_ORDER.length : i
  }
  return [...totals]
    .sort(([ka, a], [kb, b]) => {
      if ((ka === NOT_STATED) !== (kb === NOT_STATED)) return ka === NOT_STATED ? 1 : -1
      return rank(ka) - rank(kb) || b - a || ka.localeCompare(kb, 'en')
    })
    .map(([k]) => k)
}
