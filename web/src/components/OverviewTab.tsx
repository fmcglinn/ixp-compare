import type { ReactNode } from 'react'
import type { IxDetail, IxLan } from '../data/types'
import type { CsvCell } from '../lib/csv'
import { fmtInt, fmtPct, fmtSpeed, stated, yesNo } from '../lib/format'
import { ixMetrics, NOT_STATED, type IxMetrics } from '../lib/metrics'
import { CsvButton, IxLink, NotStated, SectionHead, Stated, UrlValue } from './common'

interface Row {
  label: string
  /** Right-align as a number. */
  numeric?: boolean
  render: (ix: IxDetail, m: IxMetrics) => ReactNode
  csv: (ix: IxDetail, m: IxMetrics) => CsvCell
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

const protocols = (ix: IxDetail) =>
  `Unicast IPv4: ${yesNo(ix.proto_unicast)} · Multicast: ${yesNo(ix.proto_multicast)} · IPv6: ${yesNo(ix.proto_ipv6)}`

const place = (ix: IxDetail) => `${stated(ix.city)}, ${stated(ix.country)}`

const mtu = (ix: IxDetail) => lanValues(ix, (l) => stated(l.mtu))
const rsAsn = (ix: IxDetail) => lanValues(ix, (l) => stated(l.rs_asn, (a) => `AS${a}`))
const dot1q = (ix: IxDetail) => lanValues(ix, (l) => yesNo(l.dot1q_support))
const medianText = (m: IxMetrics) => (m.medianPortMbps === null ? 'n/a (no ports)' : fmtSpeed(m.medianPortMbps))

const ROWS: Row[] = [
  {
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
  { label: 'Members (ASNs)', numeric: true, render: (_, m) => fmtInt(m.memberCount), csv: (_, m) => m.memberCount },
  { label: 'Ports', numeric: true, render: (_, m) => fmtInt(m.portCount), csv: (_, m) => m.portCount },
  {
    label: 'Non-operational ports',
    numeric: true,
    render: (_, m) => fmtInt(m.nonOperationalPorts),
    csv: (_, m) => m.nonOperationalPorts,
  },
  {
    label: 'Total capacity',
    numeric: true,
    render: (_, m) => fmtSpeed(m.totalCapacityMbps),
    csv: (_, m) => m.totalCapacityMbps,
  },
  { label: 'Median port', numeric: true, render: (_, m) => medianText(m), csv: (_, m) => m.medianPortMbps ?? 'n/a' },
  {
    label: '% members with IPv6',
    numeric: true,
    render: (_, m) => fmtPct(m.ipv6Pct),
    csv: (_, m) => (m.ipv6Pct === null ? 'n/a' : m.ipv6Pct.toFixed(1)),
  },
  {
    label: '% members on route server',
    numeric: true,
    render: (_, m) => fmtPct(m.rsPct),
    csv: (_, m) => (m.rsPct === null ? 'n/a' : m.rsPct.toFixed(1)),
  },
  { label: 'Facilities', numeric: true, render: (_, m) => fmtInt(m.facilityCount), csv: (_, m) => m.facilityCount },
  {
    label: 'IPv4 prefixes',
    render: (_, m) => <List items={m.prefixesV4} />,
    csv: (_, m) => (m.prefixesV4.length ? m.prefixesV4.join(' ') : NOT_STATED),
  },
  {
    label: 'IPv6 prefixes',
    render: (_, m) => <List items={m.prefixesV6} />,
    csv: (_, m) => (m.prefixesV6.length ? m.prefixesV6.join(' ') : NOT_STATED),
  },
  { label: 'MTU', numeric: true, render: (ix) => textOrNotStated(mtu(ix)), csv: mtu },
  { label: 'Route server ASN', render: (ix) => textOrNotStated(rsAsn(ix)), csv: rsAsn },
  { label: '802.1Q support', render: (ix) => textOrNotStated(dot1q(ix)), csv: dot1q },
  {
    label: 'Service level',
    render: (ix) => <Stated value={ix.service_level} />,
    csv: (ix) => stated(ix.service_level),
  },
  { label: 'Terms', render: (ix) => <Stated value={ix.terms} />, csv: (ix) => stated(ix.terms) },
  { label: 'Media', render: (ix) => <Stated value={ix.media} />, csv: (ix) => stated(ix.media) },
  {
    label: 'Protocols',
    render: (ix) => (
      <ul className="plain">
        <li>Unicast IPv4: {yesNo(ix.proto_unicast)}</li>
        <li>Multicast: {yesNo(ix.proto_multicast)}</li>
        <li>IPv6: {yesNo(ix.proto_ipv6)}</li>
      </ul>
    ),
    csv: protocols,
  },
  { label: 'Website', render: (ix) => <UrlValue url={ix.website} />, csv: (ix) => stated(ix.website) },
  { label: 'Traffic stats', render: (ix) => <UrlValue url={ix.url_stats} />, csv: (ix) => stated(ix.url_stats) },
  { label: 'Created', numeric: true, render: (ix) => <Stated value={ix.created} />, csv: (ix) => stated(ix.created) },
  { label: 'Updated', numeric: true, render: (ix) => <Stated value={ix.updated} />, csv: (ix) => stated(ix.updated) },
]

export function OverviewTab({ ixs }: { ixs: IxDetail[] }) {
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
        Port figures count every PeeringDB netixlan row (operational or not); member ratios are over
        distinct ASNs. Values are as stated in PeeringDB.
      </p>
      <div className="table-scroll">
        <table className="grid overview">
          <thead>
            <tr>
              <th scope="col" className="sticky-col">
                Field
              </th>
              {ixs.map((ix) => (
                <th scope="col" key={ix.id}>
                  <IxLink id={ix.id}>{ix.name}</IxLink>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.label}>
                <th scope="row" className="sticky-col">
                  {r.label}
                </th>
                {ixs.map((ix, i) => (
                  <td key={ix.id} className={r.numeric ? 'num' : undefined}>
                    {r.render(ix, metrics[i])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
