import { Fragment, type ReactNode } from 'react'
import type { IxDetail, IxLan } from '../data/types'
import type { CsvCell } from '../lib/csv'
import { fmtDate, fmtInt, fmtPct, fmtSpeed, stated } from '../lib/format'
import { ixMetrics, NOT_STATED, type IxMetrics } from '../lib/metrics'
import { CsvButton, IxLink, NotStated, SectionHead, Stated, UrlValue, IxHead, ScrollBox } from './common'
import { useIxOrdinal } from './ixOrder'
import { ixColor } from '../lib/ixColor'

interface Row {
  label: string
  /** Starts a new visual group with this heading. */
  group?: string
  /** Right-align as a number. */
  numeric?: boolean
  render: (ix: IxDetail, m: IxMetrics) => ReactNode
  csv: (ix: IxDetail, m: IxMetrics) => CsvCell
  /** Draw a bar under the value: scaled to the largest IX in the row, or to 0-100 for a %. */
  bar?: { value: (m: IxMetrics) => number | null; scale: 'row' | 'pct' }
}

/** Bar width (0-100) for each IX's value; null where there is no value to draw. */
export function barWidths(values: (number | null)[], scale: 'row' | 'pct'): (number | null)[] {
  const max = scale === 'pct' ? 100 : Math.max(0, ...values.filter((v): v is number => v !== null))
  return values.map((v) => (v === null ? null : max === 0 ? 0 : Math.min(100, (v / max) * 100)))
}

/** One value per peering LAN; "Not stated" when there are none or the value is null. */
function lanValues(ix: IxDetail, pick: (lan: IxLan) => string): string {
  return ix.ixlans.length === 0 ? NOT_STATED : ix.ixlans.map(pick).join(' / ')
}

function List({ items }: { items: string[] }) {
  if (items.length === 0) return <NotStated />
  return (
    <ul className="plain">
      {items.map((s) => (
        <li key={s}>{s}</li>
      ))}
    </ul>
  )
}

function textOrNotStated(s: string): ReactNode {
  return s === NOT_STATED ? <NotStated /> : s
}

const place = (ix: IxDetail) => `${stated(ix.city)}, ${stated(ix.country)}`

const rsAsn = (ix: IxDetail) => lanValues(ix, (l) => stated(l.rs_asn, (a) => `AS${a}`))
const medianText = (m: IxMetrics) => (m.medianPortMbps === null ? 'n/a (no ports)' : fmtSpeed(m.medianPortMbps))

const ROWS: Row[] = [
  {
    group: 'Identity',
    label: 'Name (long)',
    render: (ix) => <Stated value={ix.name_long} />,
    csv: (ix) => stated(ix.name_long),
  },
  {
    label: 'City / country',
    render: (ix) => (
      <>
        <Stated value={ix.city} />, <Stated value={ix.country} />
      </>
    ),
    csv: place,
  },
  { label: 'Region', render: (ix) => <Stated value={ix.region} />, csv: (ix) => stated(ix.region) },
  { label: 'Organisation', render: (ix) => <Stated value={ix.org} />, csv: (ix) => stated(ix.org) },
  {
    group: 'Size',
    label: 'Members (ASNs)',
    numeric: true,
    render: (_, m) => fmtInt(m.memberCount),
    csv: (_, m) => m.memberCount,
    bar: { value: (m) => m.memberCount, scale: 'row' },
  },
  {
    label: 'Ports',
    numeric: true,
    render: (_, m) => fmtInt(m.portCount),
    csv: (_, m) => m.portCount,
    bar: { value: (m) => m.portCount, scale: 'row' },
  },
  {
    label: 'Non-operational ports',
    bar: { value: (m) => m.nonOperationalPorts, scale: 'row' },
    numeric: true,
    render: (_, m) => fmtInt(m.nonOperationalPorts),
    csv: (_, m) => m.nonOperationalPorts,
  },
  {
    label: 'Facilities',
    numeric: true,
    render: (_, m) => fmtInt(m.facilityCount),
    csv: (_, m) => m.facilityCount,
    bar: { value: (m) => m.facilityCount, scale: 'row' },
  },
  {
    group: 'Capacity',
    label: 'Total capacity',
    bar: { value: (m) => m.totalCapacityMbps, scale: 'row' },
    numeric: true,
    render: (_, m) => fmtSpeed(m.totalCapacityMbps),
    csv: (_, m) => m.totalCapacityMbps,
  },
  {
    label: 'Median port',
    numeric: true,
    render: (_, m) => medianText(m),
    csv: (_, m) => m.medianPortMbps ?? 'n/a',
    bar: { value: (m) => m.medianPortMbps, scale: 'row' },
  },
  {
    group: 'Peering',
    label: '% members with IPv6',
    bar: { value: (m) => m.ipv6Pct, scale: 'pct' },
    numeric: true,
    render: (_, m) => fmtPct(m.ipv6Pct),
    csv: (_, m) => (m.ipv6Pct === null ? 'n/a' : m.ipv6Pct.toFixed(1)),
  },
  {
    label: '% members on route server',
    bar: { value: (m) => m.rsPct, scale: 'pct' },
    numeric: true,
    render: (_, m) => fmtPct(m.rsPct),
    csv: (_, m) => (m.rsPct === null ? 'n/a' : m.rsPct.toFixed(1)),
  },
  { label: 'Route server ASN', render: (ix) => textOrNotStated(rsAsn(ix)), csv: rsAsn },
  {
    group: 'Addressing',
    label: 'IPv4 prefixes',
    render: (_, m) => <List items={m.prefixesV4} />,
    csv: (_, m) => (m.prefixesV4.length ? m.prefixesV4.join(' ') : NOT_STATED),
  },
  {
    label: 'IPv6 prefixes',
    render: (_, m) => <List items={m.prefixesV6} />,
    csv: (_, m) => (m.prefixesV6.length ? m.prefixesV6.join(' ') : NOT_STATED),
  },
  { group: 'Links', label: 'Website', render: (ix) => <UrlValue url={ix.website} />, csv: (ix) => stated(ix.website) },
  { label: 'Traffic stats', render: (ix) => <UrlValue url={ix.url_stats} />, csv: (ix) => stated(ix.url_stats) },
  {
    group: 'PeeringDB record',
    label: 'Created',
    render: (ix) => <Stated value={ix.created} render={fmtDate} />,
    csv: (ix) => stated(ix.created),
  },
  { label: 'Updated', render: (ix) => <Stated value={ix.updated} render={fmtDate} />, csv: (ix) => stated(ix.updated) },
]

export function OverviewTab({ ixs }: { ixs: IxDetail[] }) {
  const ordOf = useIxOrdinal(ixs)
  const metrics = ixs.map(ixMetrics)
  const ids = ixs.map((ix) => ix.id)
  return (
    <section>
      <SectionHead title="Overview">
        <CsvButton
          kind="overview"
          ixIds={ids}
          headers={['Field', ...ixs.map((ix) => `${ix.name} (${ix.id})`)]}
          rows={() => ROWS.map((r) => [r.label, ...ixs.map((ix, i) => r.csv(ix, metrics[i]))])}
        />
      </SectionHead>
      <p className="note">
        Ports count every PeeringDB port record, operational or not. Member percentages are over
        distinct ASNs.
      </p>
      <ScrollBox>
        <table className="grid overview" style={{ minWidth: 200 + ixs.length * 180 }}>
          <thead>
            <tr>
              <th scope="col" className="sticky-col">
                Field
              </th>
              {ixs.map((ix) => (
                <th scope="col" key={ix.id}>
                  <IxHead name={ix.name} ordinal={ordOf(ix.id)}>
                    <IxLink id={ix.id}>{ix.name}</IxLink>
                  </IxHead>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <Fragment key={r.label}>
                {r.group && (
                  <tr className="group-row">
                    <th scope="colgroup" colSpan={ixs.length + 1}>
                      {r.group}
                    </th>
                  </tr>
                )}
                <tr>
                  <th scope="row" className="sticky-col">
                    {r.label}
                  </th>
                  {(() => {
                    const widths = r.bar ? barWidths(metrics.map(r.bar.value), r.bar.scale) : null
                    return ixs.map((ix, i) => (
                      <td key={ix.id} className={r.numeric ? 'num' : undefined}>
                        {r.render(ix, metrics[i])}
                        {widths && widths[i] !== null && (
                          <span className="cell-bar" aria-hidden="true">
                            <span style={{ width: `${widths[i]}%`, background: ixColor(ordOf(ix.id)) }} />
                          </span>
                        )}
                      </td>
                    ))
                  })()}
                </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
      </ScrollBox>
    </section>
  )
}
