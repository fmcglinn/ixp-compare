import type { ReactNode } from 'react'
import { fmtInt } from '../lib/format'
import { ixColor } from '../lib/ixColor'
import { IxSwatch } from './ixOrder'

export interface GroupedBar {
  ixId: number
  ordinal: number
  name: string
  count: number
  /** % (0-100) of that IX's base. */
  pct: number
}

export interface BarGroup {
  key: string
  label: ReactNode
  /** Plain-text label for hover and screen readers. */
  text: string
  bars: GroupedBar[]
}

/** One row group per value, one bar per IX inside it, all on the same 0-100% scale. */
export function GroupedBars({ groups, label }: { groups: BarGroup[]; label?: string }) {
  return (
    <ul className="gbars" aria-label={label}>
      {groups.map((g) => (
        <li key={g.key} className="gbar-group">
          <div className="gbar-label" title={g.text}>
            {g.label}
          </div>
          <ul className="gbar-bars">
            {g.bars.map((b) => {
              const desc = `${b.name}, ${g.text}: ${fmtInt(b.count)} (${b.pct.toFixed(1)}%)`
              return (
                <li key={b.ixId} className="gbar-row" title={desc} aria-label={desc}>
                  <IxSwatch ordinal={b.ordinal} />
                  <span className="bar-track" aria-hidden="true">
                    <span
                      className="bar-fill"
                      style={{ width: `${Math.min(b.pct, 100)}%`, background: ixColor(b.ordinal) }}
                    />
                  </span>
                  <span className="bar-value num" aria-hidden="true">
                    {fmtInt(b.count)} <span className="muted">{b.pct.toFixed(1)}%</span>
                  </span>
                </li>
              )
            })}
          </ul>
        </li>
      ))}
    </ul>
  )
}

/** Which colour is which IX, with the base each percentage is taken over. */
export function IxLegend({ items }: { items: { ixId: number; ordinal: number; name: ReactNode; base: ReactNode }[] }) {
  return (
    <ul className="ix-legend">
      {items.map((it) => (
        <li key={it.ixId}>
          <IxSwatch ordinal={it.ordinal} /> {it.name} <span className="muted small num">{it.base}</span>
        </li>
      ))}
    </ul>
  )
}
