// RFC 4180 CSV: CRLF between records, fields quoted when they contain a comma,
// double quote, CR or LF, with embedded quotes doubled. Null/undefined is an empty cell.
// By default values are written as-is, so exported data stays faithful. The opt-in
// `escapeFormulas` option guards against spreadsheet formula injection (CWE-1236): a string
// cell starting with = + - @ TAB or CR gets a leading apostrophe. Numbers and booleans are
// never altered, since their string forms cannot carry a formula.

export type CsvCell = string | number | boolean | null | undefined

export interface CsvOptions {
  /** Prepend a UTF-8 byte order mark so Excel detects the encoding. */
  bom?: boolean
  /** Prefix string cells that start with = + - @ \t or \r with "'" so spreadsheets
   *  treat them as text, not formulas. */
  escapeFormulas?: boolean
}

const FORMULA_START = /^[=+\-@\t\r]/

export function escapeFormula(cell: CsvCell): CsvCell {
  return typeof cell === 'string' && FORMULA_START.test(cell) ? `'${cell}` : cell
}

export function csvField(cell: CsvCell): string {
  if (cell === null || cell === undefined) return ''
  const s = String(cell)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(headers: string[], rows: CsvCell[][], options: CsvOptions = {}): string {
  const prep = options.escapeFormulas ? escapeFormula : (c: CsvCell) => c
  const lines = [headers, ...rows].map((r) => r.map((c) => csvField(prep(c))).join(','))
  return (options.bom ? '﻿' : '') + lines.join('\r\n')
}

/** Browser-only: trigger a download of `csv` as `filename`. */
export function downloadCsv(filename: string, csv: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  try {
    a.click()
  } finally {
    a.remove()
    // Deferred: revoking in the same tick as click() can cancel the download in some browsers.
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}
