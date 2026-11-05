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

/** Sequential steps defined in index.css as --sq-1 (lightest) .. --sq-9 (darkest). */
const STEPS = 9

/** Step for the i-th of n ordered speeds: spread across the ramp, slower = lighter. */
export function rampStep(i: number, n: number): number {
  if (n <= 1) return Math.ceil(STEPS / 2)
  return 1 + Math.round((i * (STEPS - 1)) / (n - 1))
}

