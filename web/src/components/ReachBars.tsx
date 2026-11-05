import { countOf, fmtInt } from '../lib/format'
import { ChartTip } from './ChartTip'
import { IxSwatch } from './ixOrder'

export interface ReachRow {
  ixId: number
  ordinal: number
  name: string
  /** Members you meet nowhere today. */
  newReach: number
  /** Members you already meet at one of your current IXs. */
  shared: number
}

/**
 * One bar per IX, split into new reach and already shared, on a common scale (the IX with the
 * most of both fills the track), so both the size of each IX and what it adds compare directly.
 */
export function ReachBars({ rows }: { rows: ReachRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.newReach + r.shared))
  const seg = (r: ReachRow, kind: 'new' | 'shared') => {
    const n = kind === 'new' ? r.newReach : r.shared
    if (n === 0) return null
    const what = kind === 'new' ? 'New reach' : 'Already shared'
    const desc = `${r.name}, ${what}: ${countOf(n, 'network')}`
    return (
      <span
        className={`reach-seg ${kind} has-tip`}
        style={{ width: `${(n / max) * 100}%` }}
        role="img"
        aria-label={desc}
      >
        <ChartTip ordinal={r.ordinal} name={r.name} what={what} figure={countOf(n, 'network')} />
      </span>
    )
  }
  return (
    <div className="reach-chart">
      <ul className="reach-rows">
        {rows.map((r) => (
          <li key={r.ixId} className="reach-row">
            <span className="mix-name" title={r.name}>
              <IxSwatch ordinal={r.ordinal} /> {r.name}
            </span>
            <span className="reach-bar">
              {seg(r, 'new')}
              {seg(r, 'shared')}
            </span>
            <span className="bar-value num">
              {fmtInt(r.newReach)} <span className="muted">new</span>
            </span>
          </li>
        ))}
      </ul>
      <ul className="mix-legend" aria-label="Bar colours">
        <li>
          <span className="mix-key reach-key new" /> New reach
        </li>
        <li>
          <span className="mix-key reach-key shared" /> Already shared
        </li>
      </ul>
    </div>
  )
}
