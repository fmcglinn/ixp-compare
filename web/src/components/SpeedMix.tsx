import { fmtInt } from '../lib/format'
import { IxSwatch } from './ixOrder'

/** Sequential steps defined in index.css as --sq-1 (lightest) .. --sq-9 (darkest). */
const STEPS = 9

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

/** Step for the i-th of n ordered speeds: spread across the ramp, slower = lighter. */
export function rampStep(i: number, n: number): number {
  if (n <= 1) return Math.ceil(STEPS / 2)
  return 1 + Math.round((i * (STEPS - 1)) / (n - 1))
}

const OTHER = 'other'
const fill = (step: number | null) => (step === null ? 'var(--mix-other)' : `var(--sq-${step})`)
/** Label ink per step, set per theme in index.css so each label clears 4.5:1 on its fill. */
const ink = (step: number | null) => (step === null ? 'var(--mix-other-ink)' : `var(--sq-ink-${step})`)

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
              {keys.map((k) => {
                const seg = r.segments.find((s) => s.key === k)
                if (!seg || seg.count === 0) return null
                const step = stepOf(k)
                const desc = `${r.name}, ${seg.label}: ${fmtInt(seg.count)} ports (${seg.pct.toFixed(1)}%)`
                return (
                  <span
                    key={k}
                    className="mix-seg"
                    style={{ flexGrow: seg.pct, background: fill(step), color: ink(step) }}
                    title={desc}
                    aria-label={desc}
                    role="img"
                  >
                    {seg.pct >= 8 ? `${Math.round(seg.pct)}%` : ''}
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
