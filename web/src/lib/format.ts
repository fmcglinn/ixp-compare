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

/** Only http(s) URLs become links; anything else is shown as text. */
export function safeHref(url: string | null): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null
  } catch {
    return null
  }
}

export const pdbAsnUrl = (asn: number) => `https://www.peeringdb.com/asn/${asn}`
export const pdbIxUrl = (id: number) => `https://www.peeringdb.com/ix/${id}`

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
