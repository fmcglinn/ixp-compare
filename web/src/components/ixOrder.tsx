import type { ReactNode } from 'react'
import { ixColor } from '../lib/ixColor'
import { IxOrderContext } from '../lib/ixOrderContext'

export function IxOrderProvider({ ids, children }: { ids: readonly number[]; children: ReactNode }) {
  return <IxOrderContext.Provider value={ids}>{children}</IxOrderContext.Provider>
}

/** Coloured dot plus the IX's number. The number keeps identity readable without colour.
 *  `neutral` greys the dot, for charts where colour means something other than the IX. */
export function IxSwatch({ ordinal, neutral = false }: { ordinal: number; neutral?: boolean }) {
  return (
    <span className="ix-swatch num" aria-hidden="true">
      <span className="ix-dot" style={{ background: neutral ? 'var(--muted)' : ixColor(ordinal) }} />
      {ordinal}
    </span>
  )
}
