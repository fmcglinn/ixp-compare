// Display helpers. A null PeeringDB value is always "Not stated", never blank or guessed.
import { NOT_STATED, formatMbps } from './metrics'
import { downloadCsv, toCsv, type CsvCell } from './csv'

export const fmtInt = (n: number) => n.toLocaleString('en')

/** Percent with one decimal. A null ratio (zero denominator) has nothing to measure. */
export const fmtPct = (p: number | null) => (p === null ? 'n/a' : `${p.toFixed(1)}%`)

export const fmtSpeed = formatMbps

export function stated<T>(v: T | null | undefined, f: (x: T) => string = String): string {
  return v === null || v === undefined || v === '' ? NOT_STATED : f(v)
}

export const yesNo = (b: boolean | null) => stated(b, (x) => (x ? 'Yes' : 'No'))

/**
 * Only http(s) URLs become links; anything else is shown as text. So is a URL with a login part
 * (user@ or user:password@ before the host): the link text is the string as PeeringDB gives it,
 * and https://www.example.org@other.example/ reads as one site and opens the other.
 */
export function safeHref(url: string | null): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    if (u.username || u.password) return null
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null
  } catch {
    return null
  }
}

export const pdbAsnUrl = (asn: number) => `https://www.peeringdb.com/asn/${asn}`
export const pdbIxUrl = (id: number) => `https://www.peeringdb.com/ix/${id}`
export const pdbFacUrl = (id: number) => `https://www.peeringdb.com/fac/${id}`

export function today(): string {
  return new Date().toISOString().slice(0, 10)
}

export function csvFilename(kind: string, ixIds: number[]): string {
  const ids = ixIds.length > 0 ? `_ix-${ixIds.join('-')}` : ''
  return `ixp-compare_${kind}${ids}_${today()}.csv`
}

/** The UI's single CSV path: BOM for Excel, formula-injection escaping on. */
export function exportCsv(filename: string, headers: string[], rows: CsvCell[][]): void {
  downloadCsv(filename, toCsv(headers, rows, { bom: true, escapeFormulas: true }))
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * "2026-11-05 07:12:34" or ISO "2026-11-05T07:12:34+00:00" (PeeringDB and the exporter both
 * write UTC) -> "5 Nov 2026, 07:12 UTC". Anything else is returned unchanged.
 */
export function fmtUtc(s: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s)
  if (!m) return s
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}, ${m[4]}:${m[5]} UTC`
}

/** Parse a UTC timestamp in either shape `fmtUtc` accepts. The offset-less PeeringDB form is UTC, never local. */
export function parseUtc(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(s)
  if (!m) return null
  const [y, mo, d, h, mi, sec] = m.slice(1).map((x) => Number(x ?? 0))
  return new Date(Date.UTC(y, mo - 1, d, h, mi, sec))
}

/**
 * A UTC timestamp in the viewer's locale and timezone, e.g. "5 Nov 2026, 8:12 pm NZDT".
 * `locale` and `timeZone` default to the browser's; they are parameters only for tests.
 * Anything unparseable is returned unchanged.
 */
export function fmtLocal(s: string, opts: { locale?: string; timeZone?: string } = {}): string {
  const d = parseUtc(s)
  if (!d) return s
  return new Intl.DateTimeFormat(opts.locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
    timeZone: opts.timeZone,
  }).format(d)
}

/** The date part of a PeeringDB timestamp ("2010-07-29 00:00:00" -> "2010-07-29"). */
export const fmtDate = (s: string) => (/^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : s)

/** "1 port", "2 ports", "3 facilities": count with a plural-aware noun. */
export function countOf(n: number, noun: string, plural = `${noun}s`): string {
  return `${fmtInt(n)} ${n === 1 ? noun : plural}`
}
