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

/** Steps of the ordered scale in index.css: --oq-1 (low) .. --oq-9 (high). */
const STEPS = 9
const GREY = { fill: 'var(--mix-other)', ink: 'var(--mix-other-ink)' }

interface Paint {
  fill: string
  ink: string
}

/** Colour for the i-th of n ordered keys. Up to 9 keys take spread-out steps of the scale; past
 *  that, each key gets its own blend between its two nearest steps, so no two share a colour. */
function orderedPaint(i: number, n: number): Paint {
  const pos = n <= 1 ? (STEPS - 1) / 2 : (i * (STEPS - 1)) / (n - 1)
  const near = Math.round(pos) + 1
  const ink = `var(--oq-ink-${near})`
  if (n <= STEPS || Number.isInteger(pos)) return { fill: `var(--oq-${near})`, ink }
  const lo = Math.floor(pos)
  const t = Math.round((pos - lo) * 100)
  return { fill: `color-mix(in oklab, var(--oq-${lo + 2}) ${t}%, var(--oq-${lo + 1}))`, ink }
}

/** Non-empty segments in `keys` order, each with the % of the bar before it. */
function orderedSegments(keys: string[], segments: MixSegment[]): { seg: MixSegment; start: number }[] {
  const present = keys
    .map((k) => segments.find((s) => s.key === k))
    .filter((s): s is MixSegment => s !== undefined && s.count > 0)
  const starts = present.map((_, i) => present.slice(0, i).reduce((n, s) => n + s.pct, 0))
  return present.map((seg, i) => ({ seg, start: starts[i] }))
}

/**
 * One 100% bar per IX, split by value, the same colour for a value on every IX.
 * - `slotOf` given: an unordered field. Each value has a fixed categorical hue (slot 1-8, the
 *   palette also used for IXs, so the IX dots here turn grey); null = grey.
 * - otherwise: an ordered scale (port speed, traffic), coloured low to high along a multi-hue
 *   scale in `keys` order; `neutralKeys` ("Other", "Not stated") are grey.
 * `keys` is the segment order, grey keys last.
 */
export function StackedMix({
  keys,
  labels,
  rows,
  unit,
  noun,
  legendLabel,
  neutralKeys = ['other'],
  slotOf,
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
  slotOf?: (key: string) => number | null
}) {
  const scaleKeys = slotOf ? [] : keys.filter((k) => !neutralKeys.includes(k))
  const paint = (k: string): Paint => {
    if (slotOf) {
      const slot = slotOf(k)
      return slot === null ? GREY : { fill: `var(--ix-${slot})`, ink: `var(--cat-ink-${slot})` }
    }
    const i = scaleKeys.indexOf(k)
    return i === -1 ? GREY : orderedPaint(i, scaleKeys.length)
  }
  const isGrey = (k: string) => paint(k) === GREY
  const legend = slotOf !== undefined || scaleKeys.length <= STEPS

  return (
    <div className="mix">
      <ul className="mix-rows">
        {rows.map((r) => (
          <li key={r.ixId} className="mix-row">
            <span className="mix-name" title={r.name}>
              <IxSwatch ordinal={r.ordinal} neutral /> {r.name}
            </span>
            <span className="mix-bar">
              {orderedSegments(keys, r.segments).map(({ seg, start }) => {
                const { fill, ink } = paint(seg.key)
                const figure = seg.figure ?? `${countOf(seg.count, unit)} (${seg.pct.toFixed(1)}%)`
                return (
                  <span
                    key={seg.key}
                    className="mix-seg has-tip"
                    style={{ flexGrow: seg.pct, background: fill, color: ink }}
                    aria-label={`${r.name}, ${seg.label}: ${figure}`}
                    role="img"
                  >
                    <span className="mix-seg-label">{seg.pct >= 8 ? `${Math.round(seg.pct)}%` : ''}</span>
                    <ChartTip
                      ordinal={r.ordinal}
                      name={r.name}
                      what={seg.label}
                      figure={figure}
                      neutral
                      swatch={fill}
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
      {legend ? (
        <ul className="mix-legend" aria-label={legendLabel}>
          {keys.map((k) => (
            <li key={k}>
              <span className="mix-key" style={{ background: paint(k).fill }} />
              {labels.get(k) ?? k}
            </li>
          ))}
        </ul>
      ) : (
        // Too many steps to name each one: a strip with one cell per step, low to high, labelled at
        // both ends. The hover card on each segment names it.
        <div className="mix-legend">
          <span className="mix-scale" role="img" aria-label={`${legendLabel}: ${labels.get(scaleKeys[0])} (yellow) to ${labels.get(scaleKeys[scaleKeys.length - 1])} (purple)`}>
            <span className="mix-scale-bar" aria-hidden="true">
              {scaleKeys.map((k) => (
                <span key={k} style={{ background: paint(k).fill }} title={labels.get(k) ?? k} />
              ))}
            </span>
            <span className="mix-scale-ends" aria-hidden="true">
              <span>{labels.get(scaleKeys[0])}</span>
              <span>{labels.get(scaleKeys[scaleKeys.length - 1])}</span>
            </span>
          </span>
          {keys.filter(isGrey).map((k) => (
            <span key={k} className="mix-legend-item">
              <span className="mix-key" style={{ background: GREY.fill }} />
              {labels.get(k) ?? k}
            </span>
          ))}
          <span className="muted small">Hover a segment for its {noun}.</span>
        </div>
      )}
    </div>
  )
}
