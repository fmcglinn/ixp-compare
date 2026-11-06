import { useEffect, useRef, useState } from 'react'
import { pctAxis } from '../lib/chartScale'
import { countOf } from '../lib/format'
import { ixColor } from '../lib/ixColor'
import { IxSwatch } from './ixOrder'

export interface LinePoint {
  count: number
  pct: number
}

export interface LineSeries {
  ixId: number
  ordinal: number
  name: string
  /** One point per key, in `keys` order (0 where the IX has none). */
  points: LinePoint[]
}

const H = 200
const M = { top: 10, right: 12, bottom: 0, left: 40 }
const LABEL_W = 26
const FALLBACK_W = 720

/** Width of an element, kept current as it resizes. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(FALLBACK_W)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

/**
 * % of each IX per key, one series per IX in its own colour.
 * - `connect(key)` true: the key is a step on an ordered scale (traffic range, port speed), and
 *   consecutive connected keys are joined by a line.
 * - otherwise: an unordered value; IXs are drawn as dots side by side, never joined, so no
 *   trend is implied between unrelated values.
 * Hover (or tap) a column for every IX's figure there.
 */
export function LineChart({
  keys,
  labels,
  series,
  unit,
  connect,
  label,
}: {
  keys: string[]
  labels: Map<string, string>
  series: LineSeries[]
  /** What is counted, singular: "network" or "port". */
  unit: string
  connect: (key: string) => boolean
  label: string
}) {
  const [ref, width] = useWidth()
  const [hover, setHover] = useState<number | null>(null)
  const axis = pctAxis(Math.max(0, ...series.flatMap((s) => s.points.map((p) => p.pct))))

  // x labels sit rotated under the plot; long ones are cut, and only every k-th is shown when
  // columns are too narrow for all of them. The hover card always names the column.
  const plotW = Math.max(120, width - M.left - M.right)
  const col = plotW / Math.max(1, keys.length)
  const every = Math.max(1, Math.ceil(LABEL_W / col))
  const labelText = (k: string) => {
    const t = labels.get(k) ?? k
    return t.length > 16 ? `${t.slice(0, 15)}…` : t
  }
  const bottom = 14 + 6.2 * Math.max(...keys.map((k) => labelText(k).length)) * 0.72
  const height = M.top + H + bottom
  const x = (i: number) => M.left + col * (i + 0.5)
  const y = (pct: number) => M.top + H - (pct / axis.max) * H
  // Unordered values: IXs side by side within the column so equal values don't hide each other.
  const dodge = (si: number, k: string) =>
    connect(k) ? 0 : (si - (series.length - 1) / 2) * Math.min(7, col / (series.length + 1))

  const paths = series.map((s) => {
    let d = ''
    keys.forEach((k, i) => {
      if (!connect(k)) return
      const joined = i > 0 && connect(keys[i - 1])
      d += `${joined ? 'L' : 'M'}${x(i).toFixed(1)},${y(s.points[i].pct).toFixed(1)}`
    })
    return d
  })

  const tipLeft = hover === null ? 0 : x(hover)
  return (
    <div className="line-chart" ref={ref} onMouseLeave={() => setHover(null)}>
      <svg width={width} height={height} role="group" aria-label={label}>
        {axis.ticks.map((t) => (
          <g key={t} aria-hidden="true">
            <line className="line-grid" x1={M.left} x2={M.left + plotW} y1={y(t)} y2={y(t)} />
            <text className="line-axis" x={M.left - 6} y={y(t)} dy="0.32em" textAnchor="end">
              {Number.isInteger(t) ? t : t.toFixed(2).replace(/0$/, '')}%
            </text>
          </g>
        ))}
        {keys.map((k, i) =>
          i % every === 0 ? (
            <text
              key={k}
              className="line-axis"
              aria-hidden="true"
              transform={`translate(${x(i)},${M.top + H + 10}) rotate(-40)`}
              textAnchor="end"
              dy="0.32em"
            >
              {labelText(k)}
            </text>
          ) : null,
        )}
        {hover !== null && (
          <line className="line-cursor" x1={x(hover)} x2={x(hover)} y1={M.top} y2={M.top + H} aria-hidden="true" />
        )}
        {paths.map((d, si) =>
          d ? <path key={series[si].ixId} d={d} className="line-path" stroke={ixColor(series[si].ordinal)} /> : null,
        )}
        {series.map((s, si) =>
          keys.map((k, i) => {
            const p = s.points[i]
            // On a long scale, only the hovered column and non-zero points get a marker.
            if (connect(k) && keys.length > 20 && p.count === 0 && hover !== i) return null
            return (
              <circle
                key={`${s.ixId}-${k}`}
                className="line-dot"
                cx={x(i) + dodge(si, k)}
                cy={y(p.pct)}
                r={hover === i ? 5 : 4}
                fill={ixColor(s.ordinal)}
                role="img"
                aria-label={`${s.name}, ${labels.get(k) ?? k}: ${countOf(p.count, unit)} (${p.pct.toFixed(1)}%)`}
              />
            )
          }),
        )}
        {keys.map((k, i) => (
          <rect
            key={k}
            className="line-hit"
            x={M.left + col * i}
            y={M.top}
            width={col}
            height={H}
            onMouseEnter={() => setHover(i)}
            onClick={() => setHover(i)}
            aria-hidden="true"
          />
        ))}
      </svg>
      {hover !== null && (
        <div
          className={tipLeft > width / 2 ? 'line-tip end' : 'line-tip'}
          style={tipLeft > width / 2 ? { right: width - tipLeft + 10 } : { left: tipLeft + 10 }}
          aria-hidden="true"
        >
          <strong>{labels.get(keys[hover]) ?? keys[hover]}</strong>
          {series.map((s) => (
            <span key={s.ixId} className="line-tip-row">
              <IxSwatch ordinal={s.ordinal} />
              <span className="line-tip-name">{s.name}</span>
              <span className="num">
                {countOf(s.points[hover].count, unit)} ({s.points[hover].pct.toFixed(1)}%)
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
