import { useMemo, useState } from 'react'
import type { IxDetail, NetsFile } from '../data/types'
import type { CsvCell } from '../lib/csv'
import { fmtInt } from '../lib/format'
import {
  compositionBy,
  NOT_STATED,
  speedDistribution,
  speedLabel,
  splitSpeeds,
  type CompositionField,
} from '../lib/metrics'
import { sharedKeyOrder } from '../lib/compositionOrder'
import { CsvButton, IxLink, NotStated, SectionHead } from './common'
import { GroupedBars, IxLegend, type BarGroup } from './GroupedBars'
import { useIxOrdinal } from '../lib/ixOrderContext'
import { SpeedMix, type MixRow } from './SpeedMix'

const FIELDS: { field: CompositionField; title: string; pdb: string }[] = [
  { field: 't', title: 'Network type', pdb: 'info_types' },
  { field: 'p', title: 'Peering policy', pdb: 'policy_general' },
  { field: 's', title: 'Geographic scope', pdb: 'info_scope' },
  { field: 'tr', title: 'Traffic level', pdb: 'info_traffic' },
]

const MIX_MIN_PCT = 5

const keyLabel = (k: string) => (k === NOT_STATED ? <NotStated /> : k)

export function CompositionTab({ ixs, nets }: { ixs: IxDetail[]; nets: NetsFile }) {
  const ids = ixs.map((ix) => ix.id)
  const ordOf = useIxOrdinal(ixs)
  const data = useMemo(
    () =>
      FIELDS.map((f) => {
        const comps = ixs.map((ix) => compositionBy(ix, nets, f.field))
        return { ...f, comps, order: sharedKeyOrder(comps, f.field) }
      }),
    [ixs, nets],
  )
  const [allSpeeds, setAllSpeeds] = useState(false)
  const speeds = useMemo(() => {
    const dists = ixs.map(speedDistribution)
    const split = splitSpeeds(dists)
    return { dists, ...split, all: [...split.main, ...split.other].sort((a, b) => a - b) }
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

  const speedGroups: BarGroup[] = (() => {
    const bar = (s: number) =>
      ixs.map((ix, i) => {
        const b = speeds.dists[i].find((x) => x.speedMbps === s)
        return { ixId: ix.id, ordinal: ordOf(ix.id), name: ix.name, count: b?.count ?? 0, pct: b?.pct ?? 0 }
      })
    const groups: BarGroup[] = (allSpeeds ? speeds.all : speeds.main).map((s) => ({
      key: String(s),
      label: speedLabel(s),
      text: speedLabel(s),
      bars: bar(s),
    }))
    if (!allSpeeds && speeds.other.length > 0) {
      const rest = speeds.other.map(bar)
      const text = `Other (${fmtInt(speeds.other.length)} speeds)`
      groups.push({
        key: 'other',
        label: <span className="muted">{text}</span>,
        text,
        bars: ixs.map((ix, i) => ({
          ixId: ix.id,
          ordinal: ordOf(ix.id),
          name: ix.name,
          count: rest.reduce((n, r) => n + r[i].count, 0),
          pct: rest.reduce((n, r) => n + r[i].pct, 0),
        })),
      })
    }
    return groups
  })()

  // The mix bar keeps only speeds at 5%+ of ports somewhere, so its shades stay few enough to
  // tell apart; the rest are "Other". The list below has its own 1% grouping and toggle.
  const mix = splitSpeeds(speeds.dists, MIX_MIN_PCT)
  const mixKeys = [...mix.main.map(String), ...(mix.other.length > 0 ? ['other'] : [])]
  const mixLabels = new Map<string, string>([
    ...mix.main.map((s) => [String(s), speedLabel(s)] as [string, string]),
    ['other', `Other (${fmtInt(mix.other.length)} speeds)`],
  ])
  const mixRows: MixRow[] = ixs.map((ix, i) => {
    const d = speeds.dists[i]
    const rest = d.filter((b) => mix.other.includes(b.speedMbps))
    return {
      ixId: ix.id,
      ordinal: ordOf(ix.id),
      name: ix.name,
      segments: [
        ...d
          .filter((b) => mix.main.includes(b.speedMbps))
          .map((b) => ({ key: String(b.speedMbps), label: speedLabel(b.speedMbps), count: b.count, pct: b.pct })),
        {
          key: 'other',
          label: mixLabels.get('other')!,
          count: rest.reduce((n, b) => n + b.count, 0),
          pct: rest.reduce((n, b) => n + b.pct, 0),
        },
      ],
    }
  })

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
        Member networks (distinct ASNs), by what each network states about itself in PeeringDB. Empty
        fields count as “Not stated”.
      </p>
      <IxLegend
        items={ixs.map((ix, i) => ({
          ixId: ix.id,
          ordinal: ordOf(ix.id),
          name: <IxLink id={ix.id}>{ix.name}</IxLink>,
          base: `${fmtInt(data[0]?.comps[i].base ?? 0)} networks · ${fmtInt(ix.members.length)} ports`,
        }))}
      />

      {data.map((f) => (
        <div key={f.field} className="comp-field">
          <h4 title={`PeeringDB field: ${f.pdb}`}>{f.title}</h4>
          {f.comps[0]?.multiValued && (
            <p className="note">Networks can list several types, so totals can exceed 100%.</p>
          )}
          <GroupedBars
            unit="networks"
            groups={f.order.map(
              (key): BarGroup => ({
                key,
                label: keyLabel(key),
                text: key,
                bars: ixs.map((ix, i) => {
                  const e = f.comps[i].entries.find((x) => x.key === key)
                  return { ixId: ix.id, ordinal: ordOf(ix.id), name: ix.name, count: e?.count ?? 0, pct: e?.pct ?? 0 }
                }),
              }),
            )}
          />
        </div>
      ))}

      <div className="comp-field">
        <h4>Port speed</h4>
        <p className="note">
          Per port, as stated in PeeringDB.
          {speeds.other.length > 0 &&
            !allSpeeds &&
            ` Speeds under 1% of ports at every selected IX are grouped as “Other”.`}{' '}
          {speeds.other.length > 0 && (
            <button type="button" className="btn-link" aria-expanded={allSpeeds} onClick={() => setAllSpeeds(!allSpeeds)}>
              {allSpeeds ? 'Group rare speeds' : `Show all ${fmtInt(speeds.all.length)} speeds`}
            </button>
          )}
        </p>
        <SpeedMix keys={mixKeys} labels={mixLabels} rows={mixRows} />
        {mix.other.length > 0 && (
          <p className="note">The bar above groups speeds under {MIX_MIN_PCT}% of ports at every IX as “Other”.</p>
        )}
        <GroupedBars groups={speedGroups} label="Port speed by IX" unit="ports" />
      </div>
    </section>
  )
}
