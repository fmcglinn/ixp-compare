import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { CsvCell } from '../lib/csv'
import { csvFilename, exportCsv, pdbAsnUrl, pdbIxUrl, safeHref } from '../lib/format'
import { NOT_STATED } from '../lib/metrics'
import { IxSwatch } from './ixOrder'

/**
 * Horizontal scroller for wide tables. Shows a fade on the right edge while more columns are
 * hidden that way (macOS hides scrollbars, so the cut-off is otherwise the only clue).
 */
export function ScrollBox({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [moreRight, setMoreRight] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const update = () => setMoreRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1)
    el.addEventListener('scroll', update, { passive: true })
    const ro = new ResizeObserver(update) // also fires once on observe
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    return () => {
      el.removeEventListener('scroll', update)
      ro.disconnect()
    }
  }, [])
  return (
    <div className={`scroll-wrap${moreRight ? ' more-right' : ''}`}>
      <div ref={ref} className={`table-scroll${className ? ` ${className}` : ''}`}>
        {children}
      </div>
    </div>
  )
}

/** IX name in a column header: capped width, full name on hover, colour + number when known. */
export function IxHead({ children, name, ordinal }: { children: ReactNode; name: string; ordinal?: number }) {
  return (
    <span className="ix-head-wrap">
      {ordinal !== undefined && <IxSwatch ordinal={ordinal} />}
      <span className="ix-head" title={name}>
        {children}
      </span>
    </span>
  )
}

export function NotStated() {
  return <span className="not-stated">{NOT_STATED}</span>
}

/** Renders `value` via `render`, or "Not stated" when it is null/undefined/empty. */
export function Stated<T>({
  value,
  render,
}: {
  value: T | null | undefined
  render?: (v: T) => ReactNode
}) {
  if (value === null || value === undefined || value === '') return <NotStated />
  return <>{render ? render(value) : String(value)}</>
}

export function ExtLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

/** A PeeringDB-supplied URL: linked when safeHref allows it, shown as text otherwise, "Not stated" when null. */
export function UrlValue({ url }: { url: string | null }) {
  if (!url) return <NotStated />
  const href = safeHref(url)
  return href ? <ExtLink href={href}>{url}</ExtLink> : <span>{url}</span>
}

export function AsnLink({ asn }: { asn: number }) {
  return (
    <ExtLink href={pdbAsnUrl(asn)}>
      <span className="num">AS{asn}</span>
    </ExtLink>
  )
}

export function IxLink({ id, children }: { id: number; children?: ReactNode }) {
  return <ExtLink href={pdbIxUrl(id)}>{children ?? `IX ${id}`}</ExtLink>
}

export function CsvButton({
  kind,
  ixIds,
  headers,
  rows,
  label = 'CSV',
}: {
  kind: string
  ixIds: number[]
  headers: string[]
  /** Built lazily on click so large tables cost nothing until exported. */
  rows: () => CsvCell[][]
  label?: string
}) {
  return (
    <button
      type="button"
      className="btn btn-small"
      onClick={() => exportCsv(csvFilename(kind, ixIds), headers, rows())}
      title={`Download ${kind} as CSV`}
    >
      ⤓ {label}
    </button>
  )
}

export function SelfReported() {
  return <span className="note">Self-reported in PeeringDB.</span>
}

export function Loading({ what }: { what: string }) {
  return (
    <p className="status" role="status">
      Loading {what}…
    </p>
  )
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <div className="error" role="alert">
      {children}
    </div>
  )
}

export function SectionHead({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="section-head">
      <h3>{title}</h3>
      <div className="section-tools">{children}</div>
    </div>
  )
}
