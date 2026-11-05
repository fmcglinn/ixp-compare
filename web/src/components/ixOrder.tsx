import { createContext, useContext, type ReactNode } from 'react'
import { ixColor } from '../lib/ixColor'

/** The selected IX ids in picker order. Colours and numbers follow this, not the loaded list,
 *  so an IX that failed to load does not shift the others' colours. */
const IxOrderContext = createContext<readonly number[] | null>(null)

export function IxOrderProvider({ ids, children }: { ids: readonly number[]; children: ReactNode }) {
  return <IxOrderContext.Provider value={ids}>{children}</IxOrderContext.Provider>
}

/** id -> 1-based ordinal. Without a provider (tests), falls back to the order of `fallback`. */
export function useIxOrdinal(fallback: readonly { id: number }[] = []): (id: number) => number {
  const ids = useContext(IxOrderContext) ?? fallback.map((x) => x.id)
  return (id) => {
    const i = ids.indexOf(id)
    return i === -1 ? ids.length + 1 : i + 1
  }
}

/** Coloured dot plus the IX's number. The number keeps identity readable without colour. */
export function IxSwatch({ ordinal }: { ordinal: number }) {
  return (
    <span className="ix-swatch num" aria-hidden="true">
      <span className="ix-dot" style={{ background: ixColor(ordinal) }} />
      {ordinal}
    </span>
  )
}
