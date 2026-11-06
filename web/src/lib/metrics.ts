// Overview metrics for one IX. Pure functions over the exported PeeringDB data.
//
// Definitions:
// - Every netixlan row counts as a port, operational or not. Non-operational rows are
//   also reported separately (nonOperationalPorts) so nothing is hidden.
// - Member-level ratios (ipv6Pct, rsPct, composition) are over distinct ASNs.
// - Port-level figures (portCount, capacity, median, speed distribution) are per row.
// - A ratio with a zero denominator is null, not 0: there is nothing to measure.
import type { IxDetail, NetInfo, NetsFile } from '../data/types'

export const NOT_STATED = 'Not stated'

export interface IxMetrics {
  memberCount: number
  portCount: number
  nonOperationalPorts: number
  totalCapacityMbps: number
  /** Median of per-row speeds; mean of the middle two for an even count. Null when no ports. */
  medianPortMbps: number | null
  /** % (0-100) of distinct ASNs with at least one row with a non-null v6 address. */
  ipv6Pct: number | null
  /** % (0-100) of distinct ASNs with at least one rs=true row. */
  rsPct: number | null
  facilityCount: number
  prefixesV4: string[]
  prefixesV6: string[]
}

export interface CompositionEntry {
  key: string
  count: number
  /** % (0-100) of the total being split. */
  pct: number
}

export interface SpeedBucket {
  speedMbps: number
  /** Number of ports (rows) at exactly this stated speed. */
  count: number
  /** % (0-100) of all ports. */
  pct: number
}

export interface Composition {
  entries: CompositionEntry[]
  /** Number of networks split (pct denominator). */
  base: number
  /** True when a network can count under several keys, so pcts can sum past 100. */
  multiValued: boolean
}

export type CompositionField = 't' | 'p' | 's' | 'tr'

export function distinctAsns(ix: IxDetail): Set<number> {
  return new Set(ix.members.map((m) => m.asn))
}

export function pctOf(part: number, whole: number): number | null {
  return whole === 0 ? null : (part / whole) * 100
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null
  const s = [...values].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

export function ixMetrics(ix: IxDetail): IxMetrics {
  const asns = distinctAsns(ix)
  const v6Asns = new Set<number>()
  const rsAsns = new Set<number>()
  let total = 0
  let nonOp = 0
  for (const m of ix.members) {
    total += m.speed
    if (!m.op) nonOp++
    if (m.v6 !== null) v6Asns.add(m.asn)
    if (m.rs) rsAsns.add(m.asn)
  }
  return {
    memberCount: asns.size,
    portCount: ix.members.length,
    nonOperationalPorts: nonOp,
    totalCapacityMbps: total,
    medianPortMbps: median(ix.members.map((m) => m.speed)),
    ipv6Pct: pctOf(v6Asns.size, asns.size),
    rsPct: pctOf(rsAsns.size, asns.size),
    facilityCount: ix.facilities.length,
    prefixesV4: ix.prefixes.filter((p) => p.protocol === 'IPv4').map((p) => p.prefix),
    prefixesV6: ix.prefixes.filter((p) => p.protocol === 'IPv6').map((p) => p.prefix),
  }
}

/**
 * The keys a network counts under for a field: its stated value(s), or [NOT_STATED] when
 * the field is null / an empty list, or the NetInfo is missing. 't' (info_types) is
 * multi-choice; repeated types are counted once.
 */
export function fieldKeys(info: NetInfo | undefined, field: CompositionField): string[] {
  if (field === 't') {
    const types = info?.t ?? []
    return types.length === 0 ? [NOT_STATED] : [...new Set(types)]
  }
  return [info?.[field] ?? NOT_STATED]
}

/** Count networks under each of their keys, ordered by count desc, then key. */
export function tally(keysPerNetwork: string[][], multiValued: boolean): Composition {
  const counts = new Map<string, number>()
  for (const keys of keysPerNetwork) for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1)
  const base = keysPerNetwork.length
  const entries = [...counts]
    .map(([key, count]) => ({ key, count, pct: (count / base) * 100 }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, 'en'))
  return { entries, base, multiValued }
}

/**
 * The same split without "Not stated": each % is of the networks that state a value. Not stated
 * only ever stands alone (a network with no value at all), so the base drops by exactly its count.
 */
export function statedOnly(c: Composition): Composition {
  const notStated = c.entries.find((e) => e.key === NOT_STATED)?.count ?? 0
  const base = c.base - notStated
  const entries = c.entries
    .filter((e) => e.key !== NOT_STATED)
    .map((e) => ({ ...e, pct: base === 0 ? 0 : (e.count / base) * 100 }))
  return { entries, base, multiValued: c.multiValued }
}

/** Split a set of ASNs by a NetInfo field. */
export function compositionOf(
  asns: Iterable<number>,
  nets: NetsFile,
  field: CompositionField,
): Composition {
  const keys = [...asns].map((asn) => fieldKeys(nets[String(asn)], field))
  return tally(keys, field === 't')
}

/** Split an IX's distinct ASNs by a NetInfo field. */
export function compositionBy(ix: IxDetail, nets: NetsFile, field: CompositionField): Composition {
  return compositionOf(distinctAsns(ix), nets, field)
}

export function speedDistribution(ix: IxDetail): SpeedBucket[] {
  const counts = new Map<number, number>()
  for (const m of ix.members) counts.set(m.speed, (counts.get(m.speed) ?? 0) + 1)
  const total = ix.members.length
  return [...counts]
    .map(([speedMbps, count]) => ({ speedMbps, count, pct: (count / total) * 100 }))
    .sort((a, b) => a.speedMbps - b.speedMbps)
}

const UNITS = ['Mbps', 'Gbps', 'Tbps', 'Pbps']

/** Human-readable bandwidth from Mbps, e.g. 1.2 Tbps / 400 Gbps / 100 Mbps. */
export function formatMbps(mbps: number): string {
  let value = mbps
  let unit = 0
  while (unit < UNITS.length - 1 && Math.abs(Math.round(value * 10) / 10) >= 1000) {
    value /= 1000
    unit++
  }
  return `${Math.round(value * 10) / 10} ${UNITS[unit]}`
}

/**
 * Label for one stated port speed. Unlike formatMbps it never rounds: speeds that are not a
 * whole (or one-decimal) number of Gbps/Tbps are shown in Mbps, so 1000 and 1024 stay distinct.
 */
export function speedLabel(mbps: number): string {
  let unit = 0
  let value = mbps
  while (unit < UNITS.length - 1 && Math.abs(value) >= 1000) {
    value /= 1000
    unit++
  }
  if (Number.isInteger(Math.round(value * 1e6) / 1e5)) return `${Math.round(value * 10) / 10} ${UNITS[unit]}`
  return `${mbps.toLocaleString('en')} Mbps`
}

export interface SpeedSplit {
  /** Speeds holding at least `minPct` of ports at one or more of the IXs, ascending. */
  main: number[]
  /** Every other stated speed, ascending. */
  other: number[]
}

/** Split the union of stated speeds into common and rare ones, across several IXs' distributions. */
export function splitSpeeds(dists: SpeedBucket[][], minPct = 1): SpeedSplit {
  const all = [...new Set(dists.flatMap((d) => d.map((b) => b.speedMbps)))].sort((a, b) => a - b)
  const common = new Set(dists.flatMap((d) => d.filter((b) => b.pct >= minPct).map((b) => b.speedMbps)))
  return { main: all.filter((s) => common.has(s)), other: all.filter((s) => !common.has(s)) }
}
