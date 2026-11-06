// Small pure helpers that turn values into chart geometry and colour.
import type { CSSProperties } from 'react'

/** Cell shading for a row-% overlap. Capped at 60% ink so the number on top stays readable. */
export function heat(pct: number | null): CSSProperties | undefined {
  if (pct === null) return undefined
  const mix = Math.round(Math.min(Math.max(pct, 0), 100) * 0.6)
  return { background: `color-mix(in oklab, var(--seq) ${mix}%, var(--bg))` }
}

/** Bar width (0-100) for each IX's value; null where there is no value to draw. */
export function barWidths(values: (number | null)[], scale: 'row' | 'pct'): (number | null)[] {
  const max = scale === 'pct' ? 100 : Math.max(0, ...values.filter((v): v is number => v !== null))
  return values.map((v) => (v === null ? null : max === 0 ? 0 : Math.min(100, (v / max) * 100)))
}

const STEPS = [0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25]

/** Y axis for a % chart: the smallest tidy step that fits `maxPct` in four gridlines, capped at 100. */
export function pctAxis(maxPct: number): { max: number; ticks: number[] } {
  const step = STEPS.find((s) => s * 4 >= Math.min(maxPct, 100)) ?? 25
  const n = Math.max(1, Math.ceil(Math.min(maxPct, 100) / step))
  const top = maxPct <= 0 ? 4 : n
  return { max: step * top, ticks: Array.from({ length: top + 1 }, (_, i) => i * step) }
}
