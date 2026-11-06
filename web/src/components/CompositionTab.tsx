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
import { sharedKeyOrder, TRAFFIC_ORDER, trafficLabel } from '../lib/compositionOrder'
import { CsvButton, IxLink, NotStated, SectionHead } from './common'
import { GroupedBars, IxLegend, type BarGroup } from './GroupedBars'
import { useIxOrdinal } from '../lib/ixOrderContext'
import { StackedMix, type MixRow } from './StackedMix'

const FIELDS: { field: CompositionField; title: string; pdb: string }[] = [
  { field: 't', title: 'Network type', pdb: 'info_types' },
  { field: 'p', title: 'Peering policy', pdb: 'policy_general' },
  { field: 's', title: 'Geographic scope', pdb: 'info_scope' },
  { field: 'tr', title: 'Traffic level', pdb: 'info_traffic' },
]

/** Speeds under this % of ports at every selected IX are grouped as "Other" until expanded. */
const RARE_SPEED_PCT = 5

/** Display text for a value: traffic ranges get spaced units; every other value is shown as stated. */
const keyText = (field: CompositionField, k: string) => (field === 'tr' ? trafficLabel(k) : k)
const keyLabel = (field: CompositionField, k: string) => (k === NOT_STATED ? <NotStated /> : keyText(field, k))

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
    const split = splitSpeeds(dists, RARE_SPEED_PCT)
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

  // The mix bar and the list below follow the same grouping and the same "Show all" toggle.
  const shownSpeeds = allSpeeds ? speeds.all : speeds.main
  const grouped = !allSpeeds && speeds.other.length > 0
  const otherLabel = `Other (${fmtInt(speeds.other.length)} speeds)`
  const mixKeys = [...shownSpeeds.map(String), ...(grouped ? ['other'] : [])]
  const mixLabels = new Map<string, string>([
    ...shownSpeeds.map((s) => [String(s), speedLabel(s)] as [string, string]),
    ['other', otherLabel],
  ])
  const mixRows: MixRow[] = ixs.map((ix, i) => {
    const d = speeds.dists[i]
    const rest = grouped ? d.filter((b) => speeds.other.includes(b.speedMbps)) : []
    return {
      ixId: ix.id,
      ordinal: ordOf(ix.id),
      name: ix.name,
      segments: [
        ...d
          .filter((b) => shownSpeeds.includes(b.speedMbps))
          .map((b) => ({ key: String(b.speedMbps), label: speedLabel(b.speedMbps), count: b.count, pct: b.pct })),
        {
          key: 'other',
          label: otherLabel,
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
          {f.field === 'tr' && (
            <StackedMix
              keys={f.order}
              labels={new Map(f.order.map((k) => [k, keyText(f.field, k)]))}
              // Not stated, and any value outside PeeringDB's ranges, has no place on the scale.
              neutralKeys={f.order.filter((k) => !TRAFFIC_ORDER.includes(k))}
              unit="network"
              noun="range"
              legendLabel="Traffic colours"
              rows={ixs.map((ix, i) => ({
                ixId: ix.id,
                ordinal: ordOf(ix.id),
                name: ix.name,
                segments: f.comps[i].entries.map((e) => ({
                  key: e.key,
                  label: keyText(f.field, e.key),
                  count: e.count,
                  pct: e.pct,
                })),
              }))}
            />
          )}
          {f.comps[0]?.multiValued && (
            <p className="note">Networks can list several types, so totals can exceed 100%.</p>
          )}
          <GroupedBars
            unit="network"
            groups={f.order.map(
              (key): BarGroup => ({
                key,
                label: keyLabel(f.field, key),
                text: keyText(f.field, key),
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
            ` Speeds under ${RARE_SPEED_PCT}% of ports at every selected IX are grouped as “Other”.`}{' '}
          {speeds.other.length > 0 && (
            <button type="button" className="btn-link" aria-expanded={allSpeeds} onClick={() => setAllSpeeds(!allSpeeds)}>
              {allSpeeds ? 'Group rare speeds' : `Show all ${fmtInt(speeds.all.length)} speeds`}
            </button>
          )}
        </p>
        <StackedMix keys={mixKeys} labels={mixLabels} rows={mixRows} unit="port" noun="speed" legendLabel="Speed colours" />
        <GroupedBars groups={speedGroups} label="Port speed by IX" unit="port" />
      </div>
    </section>
  )
}
