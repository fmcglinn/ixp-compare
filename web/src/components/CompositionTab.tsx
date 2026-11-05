import { useMemo, type ReactNode } from 'react'
import type { IxDetail, NetsFile } from '../data/types'
import type { CsvCell } from '../lib/csv'
import { fmtInt, fmtSpeed } from '../lib/format'
import {
  compositionBy,
  NOT_STATED,
  speedDistribution,
  type CompositionField,
} from '../lib/metrics'
import { sharedKeyOrder } from '../lib/compositionOrder'
import { CsvButton, IxLink, NotStated, SectionHead } from './common'

const FIELDS: { field: CompositionField; title: string; pdb: string }[] = [
  { field: 't', title: 'Network type', pdb: 'info_types' },
  { field: 'p', title: 'Peering policy', pdb: 'policy_general' },
  { field: 's', title: 'Geographic scope', pdb: 'info_scope' },
  { field: 'tr', title: 'Traffic level', pdb: 'info_traffic' },
]

interface Bar {
  key: string
  label: ReactNode
  count: number
  pct: number
}

function BarChart({ bars }: { bars: Bar[] }) {
  return (
    <ul className="bars">
      {bars.map((b) => (
        <li key={b.key} className="bar-row">
          <span className="bar-label">{b.label}</span>
          <span className="bar-track" aria-hidden="true">
            <span className="bar-fill" style={{ width: `${Math.min(b.pct, 100)}%` }} />
          </span>
          <span className="bar-value num">
            {fmtInt(b.count)} <span className="muted">{b.pct.toFixed(1)}%</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

const keyLabel = (k: string) => (k === NOT_STATED ? <NotStated /> : k)

export function CompositionTab({ ixs, nets }: { ixs: IxDetail[]; nets: NetsFile }) {
  const ids = ixs.map((ix) => ix.id)
  const data = useMemo(
    () =>
      FIELDS.map((f) => {
        const comps = ixs.map((ix) => compositionBy(ix, nets, f.field))
        return { ...f, comps, order: sharedKeyOrder(comps, f.field) }
      }),
    [ixs, nets],
  )
  const speeds = useMemo(() => {
    const dists = ixs.map(speedDistribution)
    const all = [...new Set(dists.flatMap((d) => d.map((b) => b.speedMbps)))].sort((a, b) => a - b)
    return { dists, all }
  }, [ixs])

  const csvRows = (): CsvCell[][] => [
    ...data.flatMap((f) =>
      f.order.map((key) => [
        f.title,
        key,
        ...f.comps.flatMap((c) => {
          const e = c.entries.find((x) => x.key === key)
          return [e?.count ?? 0, e ? e.pct.toFixed(1) : '0.0']
        }),
      ]),
    ),
    ...speeds.all.map((s) => [
      'Port speed (Mbps)',
      s,
      ...speeds.dists.flatMap((d) => {
        const b = d.find((x) => x.speedMbps === s)
        return [b?.count ?? 0, b ? b.pct.toFixed(1) : '0.0']
      }),
    ]),
  ]

  return (
    <section>
      <SectionHead title="Composition">
        <CsvButton
          kind="composition"
          ixIds={ids}
          headers={['Field', 'Value', ...ixs.flatMap((ix) => [`${ix.name} count`, `${ix.name} %`])]}
          rows={csvRows}
        />
      </SectionHead>
      <p className="note">
        Member networks (distinct ASNs) split by fields that are self-reported in PeeringDB. Networks
        that leave a field empty are counted as “Not stated”.
      </p>

      {data.map((f) => (
        <div key={f.field} className="comp-field">
          <h4>
            {f.title} <span className="muted small">({f.pdb}, self-reported in PeeringDB)</span>
          </h4>
          {f.comps[0]?.multiValued && (
            <p className="note">
              A network can list several types, so the percentages can add up to more than 100%.
            </p>
          )}
          <div className="comp-grid">
            {ixs.map((ix, i) => {
              const c = f.comps[i]
              const bars = f.order.map((key) => {
                const e = c.entries.find((x) => x.key === key)
                return { key, label: keyLabel(key), count: e?.count ?? 0, pct: e?.pct ?? 0 }
              })
              return (
                <div key={ix.id} className="comp-col">
                  <div className="comp-head">
                    <IxLink id={ix.id}>{ix.name}</IxLink>{' '}
                    <span className="muted small num">n = {fmtInt(c.base)}</span>
                  </div>
                  <BarChart bars={bars} />
                </div>
              )
            })}
          </div>
        </div>
      ))}

      <div className="comp-field">
        <h4>
          Port speed distribution <span className="muted small">(per netixlan row, as stated in PeeringDB)</span>
        </h4>
        <div className="comp-grid">
          {ixs.map((ix, i) => {
            const d = speeds.dists[i]
            const bars = speeds.all.map((s) => {
              const b = d.find((x) => x.speedMbps === s)
              return { key: String(s), label: fmtSpeed(s), count: b?.count ?? 0, pct: b?.pct ?? 0 }
            })
            return (
              <div key={ix.id} className="comp-col">
                <div className="comp-head">
                  <IxLink id={ix.id}>{ix.name}</IxLink>{' '}
                  <span className="muted small num">{fmtInt(ix.members.length)} ports</span>
                </div>
                <BarChart bars={bars} />
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
