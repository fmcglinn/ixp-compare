import { IxSwatch } from './ixOrder'

/**
 * Hover card for one chart mark: which IX (colour, number, full name) and the exact figures.
 * Shown by CSS on :hover of the nearest `.has-tip` ancestor; decorative for screen readers,
 * which get the same text from the mark's aria-label.
 */
export function ChartTip({
  ordinal,
  name,
  what,
  figure,
  align = 'start',
  neutral = false,
  swatch,
}: {
  ordinal: number
  name: string
  what: string
  figure: string
  align?: 'start' | 'end'
  /** Grey the IX dot when colour encodes the value, not the IX. */
  neutral?: boolean
  /** The mark's own colour, shown beside `what` when colour encodes the value. */
  swatch?: string
}) {
  return (
    <span className={align === 'end' ? 'chart-tip end' : 'chart-tip'} aria-hidden="true">
      <span className="chart-tip-ix">
        <IxSwatch ordinal={ordinal} neutral={neutral} /> {name}
      </span>
      <span>
        {swatch && <span className="mix-key" style={{ background: swatch }} />}
        {what}: <strong className="num">{figure}</strong>
      </span>
    </span>
  )
}
