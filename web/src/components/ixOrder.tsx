import type { ReactNode } from 'react'
import { ixColor } from '../lib/ixColor'
import { IxOrderContext } from '../lib/ixOrderContext'

export function IxOrderProvider({ ids, children }: { ids: readonly number[]; children: ReactNode }) {
  return <IxOrderContext.Provider value={ids}>{children}</IxOrderContext.Provider>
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
