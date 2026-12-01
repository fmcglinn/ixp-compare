import type { Resource } from '../data/load'
import type { MetaFile } from '../data/types'
import { fmtInt, fmtLocal, fmtUtc, parseUtc } from '../lib/format'
import { ExtLink } from './common'

const PDB = <ExtLink href="https://www.peeringdb.com/">PeeringDB</ExtLink>

// AGPL-3.0 section 13: a site running this code must offer its source to visitors.
// If you run a modified copy, point this at your own source.
const SOURCE_URL = 'https://github.com/fmcglinn/ixp-compare'
const SOURCE = (
  <span>
    <ExtLink href={SOURCE_URL}>GitHub</ExtLink> · AGPL-3.0
  </span>
)

export function Footer({ meta }: { meta: Resource<MetaFile> }) {
  if (meta.status === 'error')
    return (
      <footer className="footer">
        <span>Data: {PDB}</span>
        <span className="error-inline">Data freshness unavailable: {meta.error}</span>
        {SOURCE}
      </footer>
    )
  if (meta.status !== 'ok')
    return (
      <footer className="footer">
        <span>Data: {PDB}</span>
        {SOURCE}
      </footer>
    )
  const m = meta.value
  return (
    <footer className="footer">
      <span title={`Exported ${fmtUtc(m.exported_at)}`}>
        Data: {PDB}
        {m.data_updated && (
          <>
            {' '}
            · as of{' '}
            <time
              className="num"
              dateTime={parseUtc(m.data_updated)?.toISOString()}
              title={fmtUtc(m.data_updated)}
            >
              {fmtLocal(m.data_updated)}
            </time>
          </>
        )}
      </span>
      <span className="num">
        {fmtInt(m.counts.ix)} IXs · {fmtInt(m.counts.net)} networks · {fmtInt(m.counts.fac)} facilities
      </span>
      {SOURCE}
    </footer>
  )
}
