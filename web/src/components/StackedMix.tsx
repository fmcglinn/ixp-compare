import { rampStep } from '../lib/chartScale'
import { countOf } from '../lib/format'
import { ChartTip } from './ChartTip'
import { IxSwatch } from './ixOrder'

export interface MixSegment {
  key: string
  label: string
  count: number
  pct: number
  /** Hover and screen-reader figure, when "count unit (pct%)" is not the whole story. */
  figure?: string
}

export interface MixRow {
  ixId: number
  ordinal: number
  name: string
  segments: MixSegment[]
}

const fill = (step: number | null) => (step === null ? 'var(--mix-other)' : `var(--sq-${step})`)
/** Shade for the i-th of n speeds. Up to 9 speeds use the ramp's own steps; past that, each
 *  speed gets its own blend between the lightest and darkest step, so no two share a shade. */
const shade = (i: number, n: number) =>
  n <= 9 ? fill(rampStep(i, n)) : `color-mix(in oklab, var(--sq-9) ${Math.round((i / (n - 1)) * 100)}%, var(--sq-1))`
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
 * One 100% bar per IX, split over an ordered scale (port speed, traffic range). `keys` is the
 * shared order, low to high, with any `neutralKeys` ("Other", "Not stated") last. Colour encodes
 * the key, light to dark, so the same key has the same shade on every IX; neutral keys are grey.
 */
export function StackedMix({
  keys,
  labels,
  rows,
  unit,
  noun,
  legendLabel,
  neutralKeys = ['other'],
  scaleNote,
}: {
  keys: string[]
  labels: Map<string, string>
  rows: MixRow[]
  /** What is counted, singular: "port" or "network". */
  unit: string
  /** What a key is, for the hover hint: "speed" or "range". */
  noun: string
  legendLabel: string
  neutralKeys?: string[]
  /** What light to dark means, when the keys are not a scale (shown only without a legend). */
  scaleNote?: string
}) {
  const isNeutral = (k: string) => neutralKeys.includes(k)
  const speedKeys = keys.filter((k) => !isNeutral(k))
  const stepOf = (k: string) => (isNeutral(k) ? null : rampStep(speedKeys.indexOf(k), speedKeys.length))
  const fillOf = (k: string) => (isNeutral(k) ? fill(null) : shade(speedKeys.indexOf(k), speedKeys.length))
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
                const figure = seg.figure ?? `${countOf(seg.count, unit)} (${seg.pct.toFixed(1)}%)`
                const desc = `${r.name}, ${seg.label}: ${figure}`
                return (
                  <span
                    key={seg.key}
                    className="mix-seg has-tip"
                    style={{ flexGrow: seg.pct, background: fillOf(seg.key), color: ink(step) }}
                    aria-label={desc}
                    role="img"
                  >
                    <span className="mix-seg-label">{seg.pct >= 8 ? `${Math.round(seg.pct)}%` : ''}</span>
                    <ChartTip
                      ordinal={r.ordinal}
                      name={r.name}
                      what={seg.label}
                      figure={figure}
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
      {speedKeys.length <= 9 ? (
        <ul className="mix-legend" aria-label={legendLabel}>
          {keys.map((k) => (
            <li key={k}>
              <span className="mix-key" style={{ background: fillOf(k) }} />
              {labels.get(k) ?? k}
            </li>
          ))}
        </ul>
      ) : (
        // Too many keys for shades to be told apart: the hover card and the list below name them.
        <p className="note">
          {scaleNote ?? `Light to dark: ${labels.get(speedKeys[0])} to ${labels.get(speedKeys[speedKeys.length - 1])}.`} Hover a segment
          for its {noun}.
          {keys.some(isNeutral) && ` Grey: ${keys.filter(isNeutral).map((k) => labels.get(k) ?? k).join(', ')}.`}
        </p>
      )}
    </div>
  )
}
