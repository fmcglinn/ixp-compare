import type { Resource } from '../data/load'
import type { MetaFile } from '../data/types'
import { fmtInt } from '../lib/format'
import { ExtLink, NotStated } from './common'

export function Footer({ meta }: { meta: Resource<MetaFile> }) {
  return (
    <footer className="footer">
      {meta.status === 'ok' ? (
        <>
          <span>
            Data: <ExtLink href="https://www.peeringdb.com/">PeeringDB</ExtLink>, synced{' '}
            <span className="num">{meta.value.data_updated ?? <NotStated />}</span>, exported{' '}
            <span className="num">{meta.value.exported_at}</span>.
          </span>{' '}
          <span className="muted num">
            {fmtInt(meta.value.counts.ix)} IXs · {fmtInt(meta.value.counts.net)} networks ·{' '}
            {fmtInt(meta.value.counts.netixlan)} IX connections · {fmtInt(meta.value.counts.fac)} facilities
          </span>
        </>
      ) : meta.status === 'error' ? (
        <span className="error-inline">Data freshness unavailable: {meta.error}</span>
      ) : (
        <span className="muted">
          Data: <ExtLink href="https://www.peeringdb.com/">PeeringDB</ExtLink>
        </span>
      )}
    </footer>
  )
}
