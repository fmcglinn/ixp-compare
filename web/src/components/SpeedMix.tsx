import { rampStep } from '../lib/chartScale'
import { fmtInt } from '../lib/format'
import { ChartTip } from './ChartTip'
import { IxSwatch } from './ixOrder'

export interface MixSegment {
  key: string
  label: string
  count: number
  pct: number
}

export interface MixRow {
  ixId: number
  ordinal: number
  name: string
  segments: MixSegment[]
}

const OTHER = 'other'
const fill = (step: number | null) => (step === null ? 'var(--mix-other)' : `var(--sq-${step})`)
/** Label ink per step, set per theme in index.css so each label clears 4.5:1 on its fill. */
const ink = (step: number | null) => (step === null ? 'var(--mix-other-ink)' : `var(--sq-ink-${step})`)

/** Non-empty segments in `keys` order, each with the % of the bar before it. */
function orderedSegments(keys: string[], segments: MixSegment[]): { seg: MixSegment; start: number }[] {
  const present = keys
    .map((k) => segments.find((s) => s.key === k))
    .filter((s): s is MixSegment => s !== undefined && s.count > 0)
  const starts = present.map((_, i) => present.slice(0, i).reduce((n, s) => n + s.pct, 0))
  return present.map((seg, i) => ({ seg, start: starts[i] }))
}

/**
 * One 100% bar per IX, split by port speed. `keys` is the shared speed order (ascending), with
 * "other" last; colour encodes the speed, so the same speed has the same shade on every IX.
 */
export function SpeedMix({ keys, labels, rows }: { keys: string[]; labels: Map<string, string>; rows: MixRow[] }) {
  const speedKeys = keys.filter((k) => k !== OTHER)
  const stepOf = (k: string) => (k === OTHER ? null : rampStep(speedKeys.indexOf(k), speedKeys.length))
  return (
    <div className="mix">
      <ul className="mix-rows">
        {rows.map((r) => (
          <li key={r.ixId} className="mix-row">
            <span className="mix-name" title={r.name}>
              <IxSwatch ordinal={r.ordinal} /> {r.name}
            </span>
            <span className="mix-bar">
              {orderedSegments(keys, r.segments).map(({ seg, start }) => {
                const step = stepOf(seg.key)
                const desc = `${r.name}, ${seg.label}: ${fmtInt(seg.count)} ports (${seg.pct.toFixed(1)}%)`
                return (
                  <span
                    key={seg.key}
                    className="mix-seg has-tip"
                    style={{ flexGrow: seg.pct, background: fill(step), color: ink(step) }}
                    aria-label={desc}
                    role="img"
                  >
                    <span className="mix-seg-label">{seg.pct >= 8 ? `${Math.round(seg.pct)}%` : ''}</span>
                    <ChartTip
                      ordinal={r.ordinal}
                      name={r.name}
                      what={seg.label}
                      figure={`${fmtInt(seg.count)} ports (${seg.pct.toFixed(1)}%)`}
                      // Segments in the right half open their card leftwards so it stays on screen.
                      align={start + seg.pct / 2 > 50 ? 'end' : 'start'}
                    />
                  </span>
                )
              })}
            </span>
          </li>
        ))}
      </ul>
      <ul className="mix-legend" aria-label="Speed colours">
        {keys.map((k) => (
          <li key={k}>
            <span className="mix-key" style={{ background: fill(stepOf(k)) }} />
            {labels.get(k) ?? k}
          </li>
        ))}
      </ul>
    </div>
  )
}
