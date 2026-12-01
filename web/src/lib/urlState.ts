// URL query state: ?ix=26,31,87&fac=1,34&asn=1234&tab=overlap
// Invalid ix and fac ids are ignored; ids are deduped keeping first-seen order.
// ix keeps the first MAX_IXS ids; any further ids are dropped.
// fac holds the facilities being compared, in the order picked (A, B, C, ...); it keeps the
// first MAX_FACS ids in the same way.
// tab is passed through as given (the UI decides which tabs exist).

export interface UrlState {
  ix: number[]
  fac: number[]
  asn: number | null
  tab: string | null
}

const MAX_ASN = 4294967295
/**
 * The most IXs that can be compared at once. Each one is a file to fetch and a column to draw,
 * and the overlap matrix has a cell for every pair, so a link naming hundreds would freeze the
 * tab. In December 2026 the city with the most IXs in PeeringDB had 25.
 */
export const MAX_IXS = 50
/**
 * The most facilities that can be compared at once. The comparison itself is quick, but each
 * facility is a chip, a card and a table column to draw, so a link naming thousands would make
 * the tab crawl.
 */
export const MAX_FACS = 50

function positiveInt(raw: string, max = Number.MAX_SAFE_INTEGER): number | null {
  if (!/^\d+$/.test(raw)) return null
  const n = Number(raw)
  return n >= 1 && n <= max ? n : null
}

export function parseIxList(values: string[]): number[] {
  const out: number[] = []
  const seen = new Set<number>()
  for (const part of values.flatMap((v) => v.split(','))) {
    const id = positiveInt(part.trim())
    if (id !== null && !seen.has(id)) {
      seen.add(id)
      out.push(id)
    }
  }
  return out
}

/** Accepts "1234" or "AS1234" (any case). */
export function parseAsn(raw: string | null): number | null {
  if (raw === null) return null
  return positiveInt(raw.trim().replace(/^as/i, ''), MAX_ASN)
}

export function parseUrlState(search: string): UrlState {
  const params = new URLSearchParams(search)
  return {
    ix: parseIxList(params.getAll('ix')).slice(0, MAX_IXS),
    fac: parseIxList(params.getAll('fac')).slice(0, MAX_FACS),
    asn: parseAsn(params.get('asn')),
    tab: params.get('tab') || null,
  }
}

/** Returns "?..." or "" when there is nothing to encode. */
export function serializeUrlState(state: UrlState): string {
  const parts: string[] = []
  if (state.ix.length > 0) parts.push(`ix=${state.ix.join(',')}`)
  if (state.fac.length > 0) parts.push(`fac=${state.fac.join(',')}`)
  if (state.asn !== null) parts.push(`asn=${state.asn}`)
  if (state.tab) parts.push(`tab=${encodeURIComponent(state.tab)}`)
  return parts.length > 0 ? `?${parts.join('&')}` : ''
}
