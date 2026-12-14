import { NOT_STATED, speedLabel, type Composition, type CompositionField } from './metrics'

/** PeeringDB's own ordering of info_traffic choices (django_peeringdb/const.py TRAFFIC). */
export const TRAFFIC_ORDER = [
  '0-20Mbps', '20-100Mbps', '100-1000Mbps', '1-5Gbps', '5-10Gbps', '10-20Gbps', '20-50Gbps',
  '50-100Gbps', '100-200Gbps', '200-300Gbps', '300-500Gbps', '500-1000Gbps', '1-5Tbps',
  '5-10Tbps', '10-20Tbps', '20-50Tbps', '50-100Tbps', '100+Tbps',
]

const SCALE: Record<string, number> = { Mbps: 1, Gbps: 1e3, Tbps: 1e6 }

/**
 * A PeeringDB traffic range with spaced units, e.g. "100-1000Mbps" -> "100 Mbps – 1 Gbps".
 * Same range, same numbers: a bound changes unit only when it reaches 1000. Anything that is not
 * exactly a PeeringDB range is returned as stated.
 */
export function trafficLabel(key: string): string {
  const plus = /^(\d+)\+(Mbps|Gbps|Tbps)$/.exec(key)
  if (plus) return `${plus[1]}+ ${plus[2]}`
  const m = /^(\d+)-(\d+)(Mbps|Gbps|Tbps)$/.exec(key)
  if (!m) return key
  const lo = speedLabel(Number(m[1]) * SCALE[m[3]])
  const hi = speedLabel(Number(m[2]) * SCALE[m[3]])
  const [loN, loU] = lo.split(' ')
  const [hiN, hiU] = hi.split(' ')
  return loU === hiU ? `${loN}–${hiN} ${hiU}` : `${lo} – ${hi}`
}

/** One key order for all IXs, with "Not stated" last.
 *  For traffic, keys follow PeeringDB's enum order, and values outside the enum come after it.
 *  For the other fields, keys go by total count across IXs desc, then by key. */
export function sharedKeyOrder(comps: Composition[], field?: CompositionField): string[] {
  const totals = new Map<string, number>()
  for (const c of comps) for (const e of c.entries) totals.set(e.key, (totals.get(e.key) ?? 0) + e.count)
  const rank = (k: string) => {
    const i = field === 'info_traffic' ? TRAFFIC_ORDER.indexOf(k) : -1
    return i === -1 ? TRAFFIC_ORDER.length : i
  }
  return [...totals]
    .sort(([ka, a], [kb, b]) => {
      if ((ka === NOT_STATED) !== (kb === NOT_STATED)) return ka === NOT_STATED ? 1 : -1
      return rank(ka) - rank(kb) || b - a || ka.localeCompare(kb, 'en')
    })
    .map(([k]) => k)
}

/**
 * Fixed colour slot (1-8) per value of the unordered fields, so a value has the same colour on
 * every IX and for every selection. Slots go by how many networks state each value across all
 * of PeeringDB (Nov 2026), because slot order is the order the palette is validated in when
 * segments sit side by side. Rarer values, "Not Disclosed" and anything new get grey (null).
 */
const VALUE_SLOTS: Partial<Record<CompositionField, string[]>> = {
  policy_general: ['Open', 'Selective', 'Restrictive', 'No'],
  info_types: [
    'Cable/DSL/ISP', 'NSP', 'Content', 'Enterprise', 'Network Services', 'Educational/Research',
    'Non-Profit', 'Route Server',
  ],
  info_scope: ['Regional', 'Europe', 'Asia Pacific', 'Global', 'North America', 'South America', 'Africa', 'Australia'],
}

export function valueSlot(field: CompositionField, key: string): number | null {
  const i = VALUE_SLOTS[field]?.indexOf(key) ?? -1
  return i === -1 ? null : i + 1
}

/** Segment order for a stacked bar of an unordered field: coloured values in slot order, then the
 *  grey ones in `shared` order (so "Not stated" stays last). */
export function stackOrder(field: CompositionField, shared: string[]): string[] {
  const slotted = shared.filter((k) => valueSlot(field, k) !== null)
  slotted.sort((a, b) => (valueSlot(field, a) ?? 0) - (valueSlot(field, b) ?? 0))
  return [...slotted, ...shared.filter((k) => valueSlot(field, k) === null)]
}
