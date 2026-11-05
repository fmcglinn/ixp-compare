import type { ReactNode } from 'react'
import { countOf, fmtInt } from '../lib/format'
import { ixColor } from '../lib/ixColor'
import { ChartTip } from './ChartTip'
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

/** One row group per value, one bar per IX inside it, all on one scale: the longest bar is the
 *  largest share in the chart, so small differences stay visible. The % is always printed. */
export function GroupedBars({
  groups,
  label,
  unit,
  unitPlural,
}: {
  groups: BarGroup[]
  label?: string
  /** What is counted, singular, for the hover card: "network" or "port". */
  unit: string
  /** Plural of `unit` when it is not just unit + "s". */
  unitPlural?: string
}) {
  const max = Math.max(0, ...groups.flatMap((g) => g.bars.map((b) => b.pct)))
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
                <li key={b.ixId} className="gbar-row has-tip" aria-label={desc}>
                  <ChartTip
                    ordinal={b.ordinal}
                    name={b.name}
                    what={g.text}
                    figure={`${countOf(b.count, unit, unitPlural)} (${b.pct.toFixed(1)}%)`}
                  />
                  <IxSwatch ordinal={b.ordinal} />
                  <span className="bar-track" aria-hidden="true">
                    <span
                      className="bar-fill"
                      style={{ width: `${max === 0 ? 0 : (b.pct / max) * 100}%`, background: ixColor(b.ordinal) }}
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
