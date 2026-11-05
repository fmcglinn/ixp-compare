// Facility comparisons across selected IXs. Facilities match by PeeringDB facility id only;
// operators by their exact stated PeeringDB org name (no normalising, so near-identical
// names stay separate). A facility with no org counts under "Not stated".
import type { IxDetail, IxFacility } from '../data/types'
import { sharedKeyOrder } from './compositionOrder'
import { NOT_STATED, tally, type Composition } from './metrics'

export interface SharedFac {
  fac: IxFacility
  /** Selected IXs listing this facility, in selection order. */
  ixIds: number[]
}

/** Facilities (by PeeringDB facility id) listed by 2 or more of the IXs; most-shared first. */
export function sharedFacilities(ixs: IxDetail[]): SharedFac[] {
  const byId = new Map<number, SharedFac>()
  for (const ix of ixs) {
    for (const fac of ix.facilities) {
      const s = byId.get(fac.id) ?? { fac, ixIds: [] }
      if (!s.ixIds.includes(ix.id)) s.ixIds.push(ix.id)
      byId.set(fac.id, s)
    }
  }
  return [...byId.values()]
    .filter((s) => s.ixIds.length >= 2)
    .sort((a, b) => b.ixIds.length - a.ixIds.length || a.fac.name.localeCompare(b.fac.name, 'en'))
}

export interface OperatorSplit {
  /** One composition per IX (same order as the input): its facilities by operator. */
  comps: Composition[]
  /** Shared operator order: most facilities across all IXs first, "Not stated" last. */
  order: string[]
}

/** Each IX's facilities split by stated operator. A facility listed twice counts once. */
export function facilitiesByOperator(ixs: IxDetail[]): OperatorSplit {
  const comps = ixs.map((ix) => {
    const facs = [...new Map(ix.facilities.map((f) => [f.id, f])).values()]
    return tally(
      facs.map((f) => [f.org ?? NOT_STATED]),
      false,
    )
  })
  return { comps, order: sharedKeyOrder(comps) }
}
