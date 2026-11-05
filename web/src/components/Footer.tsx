import type { Resource } from '../data/load'
import type { MetaFile } from '../data/types'
import { fmtInt, fmtUtc } from '../lib/format'
import { ExtLink } from './common'

const PDB = <ExtLink href="https://www.peeringdb.com/">PeeringDB</ExtLink>

export function Footer({ meta }: { meta: Resource<MetaFile> }) {
  if (meta.status === 'error')
    return (
      <footer className="footer">
        <span>Data: {PDB}</span>
        <span className="error-inline">Data freshness unavailable: {meta.error}</span>
      </footer>
    )
  if (meta.status !== 'ok')
    return (
      <footer className="footer">
        <span>Data: {PDB}</span>
      </footer>
    )
  const m = meta.value
  return (
    <footer className="footer">
      <span title={`Exported ${fmtUtc(m.exported_at)}`}>
        Data: {PDB}
        {m.data_updated && <> · as of <span className="num">{fmtUtc(m.data_updated)}</span></>}
      </span>
      <span className="num">
        {fmtInt(m.counts.ix)} IXs · {fmtInt(m.counts.net)} networks · {fmtInt(m.counts.fac)} facilities
      </span>
    </footer>
  )
}
