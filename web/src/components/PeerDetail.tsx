// A network's name that opens a panel with its presence at each selected IX: ports, combined
// speed, route-server peering and IPv6, as PeeringDB states them.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { IxDetail } from '../data/types'
import { fmtSpeed } from '../lib/format'
import type { IxPresence } from '../lib/overlap'
import { AsnLink } from './common'
import { IxSwatch } from './ixOrder'

/** Gap between the name and the panel, and the panel's margin from the window edge. */
const GAP = 4

export function PeerDetail({
  asn,
  name,
  ixs,
  ords,
  perIx,
}: {
  asn: number
  name: string
  ixs: IxDetail[]
  /** IX ordinals, in the order of `ixs`. */
  ords: number[]
  perIx: Map<number, IxPresence | null>
}) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const id = useId()

  // Placed against the window, so the table's scroll box and pinned column cannot clip it.
  useLayoutEffect(() => {
    if (!open || !button.current) return
    const b = button.current.getBoundingClientRect()
    const w = panel.current?.offsetWidth ?? 0
    const h = panel.current?.offsetHeight ?? 0
    // Below the name if it fits, else above; if neither fits, the side with more room (CSS caps
    // the height at the window, and the panel scrolls).
    const below = b.bottom + GAP
    const roomBelow = window.innerHeight - GAP - below
    const roomAbove = b.top - GAP - GAP
    const top =
      h <= roomBelow || roomBelow >= roomAbove
        ? Math.max(GAP, Math.min(below, window.innerHeight - GAP - h))
        : Math.max(GAP, b.top - GAP - h)
    setPos({ top, left: Math.max(GAP, Math.min(b.left, window.innerWidth - w - GAP)) })
  }, [open])

  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (!panel.current?.contains(t) && !button.current?.contains(t)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      close()
      button.current?.focus()
    }
    // It would drift from the name on scroll, so it closes instead.
    const onScroll = (e: Event) => {
      if (!panel.current?.contains(e.target as Node)) close()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  return (
    <>
      <button
        ref={button}
        type="button"
        className="peer-name"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        {name}
      </button>
      {open &&
        createPortal(
          <div
            ref={panel}
            id={id}
            role="dialog"
            aria-label={`${name}: IX ports`}
            className="popover peer-detail"
            style={pos ? { top: pos.top, left: pos.left } : { visibility: 'hidden' }}
          >
            <div className="peer-detail-head">
              <strong>{name}</strong> <AsnLink asn={asn} />
            </div>
            {ixs.length === 0 ? (
              <p className="note">Select one or more IXs above to see this network's ports there.</p>
            ) : (
              <table className="presence-grid">
                <thead>
                  <tr>
                    <th scope="col">IX</th>
                    <th scope="col">Ports</th>
                    <th scope="col">Speed</th>
                    <th scope="col">RS peer</th>
                    <th scope="col">IPv6</th>
                  </tr>
                </thead>
                <tbody>
                  {ixs.map((ix, i) => {
                    const p = perIx.get(ix.id)
                    return (
                      <tr key={ix.id}>
                        <th scope="row" title={ix.name}>
                          <IxSwatch ordinal={ords[i]} /> {ix.name}
                        </th>
                        {p ? (
                          <>
                            <td className="num">{p.ports}</td>
                            <td className="num">{fmtSpeed(p.totalSpeed)}</td>
                            <td>{p.rs ? 'Yes' : 'No'}</td>
                            <td>{p.v6 ? 'Yes' : 'No'}</td>
                          </>
                        ) : (
                          <td colSpan={4} className="muted">
                            Not a member
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
            {ixs.length > 0 && (
              <p className="note small">
                Speed is the ports' combined stated speed. RS peer and IPv6: on at least one port.
              </p>
            )}
          </div>,
          document.body,
        )}
    </>
  )
}
