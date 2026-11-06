import { useMemo, useState } from 'react'
import type { IxDetail, NetsFile } from '../data/types'
import type { CsvCell } from '../lib/csv'
import { countOf, fmtInt } from '../lib/format'
import {
  compositionBy,
  NOT_STATED,
  speedDistribution,
  speedLabel,
  statedOnly,
  type Composition,
  type CompositionField,
} from '../lib/metrics'
import { sharedKeyOrder, stackOrder, TRAFFIC_ORDER, trafficLabel, valueSlot } from '../lib/compositionOrder'
import { CsvButton, IxLink, NotStated, SectionHead } from './common'
import { GroupedBars, IxLegend, type BarGroup } from './GroupedBars'
import { useIxOrdinal } from '../lib/ixOrderContext'
import { LineChart } from './LineChart'
import { StackedMix, type MixRow, type MixSegment } from './StackedMix'

// Titles say "Members by …": every figure here is what member networks state about themselves,
// not a property of the IX.
const FIELDS: { field: CompositionField; title: string; pdb: string; noun: string; note?: string }[] = [
  { field: 't', title: 'Members by network type', pdb: 'info_types', noun: 'type' },
  { field: 'p', title: 'Members by peering policy', pdb: 'policy_general', noun: 'policy' },
  { field: 's', title: 'Members by geographic scope', pdb: 'info_scope', noun: 'scope' },
  {
    field: 'tr',
    title: 'Members by their own traffic level',
    pdb: 'info_traffic',
    noun: 'range',
    note: 'The traffic level each member states for its whole network in PeeringDB. It is not traffic at this IX: PeeringDB records it per network, not per IX.',
  },
]

export type ChartView = 'grouped' | 'stacked' | 'lines'
const VIEW_KEY = 'ixp-compare:composition-view'
const HIDE_KEY = 'ixp-compare:composition-hide-not-stated'

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Storage blocked: the choice just lasts for this page view.
  }
}

function ViewToggle({ view, onChange }: { view: ChartView; onChange: (v: ChartView) => void }) {
  const opt = (v: ChartView, text: string) => (
    <button
      type="button"
      className={view === v ? 'btn btn-small btn-active' : 'btn btn-small'}
      aria-pressed={view === v}
      onClick={() => onChange(v)}
    >
      {text}
    </button>
  )
  return (
    <div className="view-toggle" role="group" aria-label="Chart style">
      {opt('grouped', 'Grouped')}
      {opt('stacked', 'Stacked')}
      {opt('lines', 'Lines')}
    </div>
  )
}


/**
 * Segments for one IX's 100% bar. Single-valued fields split networks. Multi-valued ones (network
 * type) split listings, since one network can list several types; the hover card then gives both
 * the networks that list the value and its share of all listings at that IX.
 */
function stackSegments(field: CompositionField, c: Composition): MixSegment[] {
  const listings = c.entries.reduce((n, e) => n + e.count, 0)
  return c.entries.map((e) => {
    const seg = { key: e.key, label: keyText(field, e.key), count: e.count, pct: e.pct }
    if (!c.multiValued || listings === 0) return seg
    const share = (e.count / listings) * 100
    return {
      ...seg,
      pct: share,
      figure: `${countOf(e.count, 'network')} (${e.pct.toFixed(1)}% of networks, ${share.toFixed(1)}% of listings)`,
    }
  })
}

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
  const [view, setViewState] = useState<ChartView>(() => {
    const v = readStored(VIEW_KEY)
    return v === 'grouped' || v === 'lines' ? v : 'stacked'
  })
  const setView = (v: ChartView) => {
    setViewState(v)
    writeStored(VIEW_KEY, v)
  }
  const [hideNotStated, setHideState] = useState(() => readStored(HIDE_KEY) !== '0')
  const setHide = (b: boolean) => {
    setHideState(b)
    writeStored(HIDE_KEY, b ? '1' : '0')
  }
  // What the charts draw. The CSV and the legend's network counts always keep Not stated.
  const shown = useMemo(
    () =>
      hideNotStated
        ? data.map((f) => ({ ...f, comps: f.comps.map(statedOnly), order: f.order.filter((k) => k !== NOT_STATED) }))
        : data,
    [data, hideNotStated],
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

  // Every stated speed, never merged: the stacked bar's colour scale and hover card name each one.
  const speedGroups: BarGroup[] = speeds.all.map((s) => ({
    key: String(s),
    label: speedLabel(s),
    text: speedLabel(s),
    bars: ixs.map((ix, i) => {
      const b = speeds.dists[i].find((x) => x.speedMbps === s)
      return { ixId: ix.id, ordinal: ordOf(ix.id), name: ix.name, count: b?.count ?? 0, pct: b?.pct ?? 0 }
    }),
  }))
  const mixKeys = speeds.all.map(String)
  const mixLabels = new Map(speeds.all.map((s) => [String(s), speedLabel(s)]))
  const mixRows: MixRow[] = ixs.map((ix, i) => ({
    ixId: ix.id,
    ordinal: ordOf(ix.id),
    name: ix.name,
    segments: speeds.dists[i].map((b) => ({
      key: String(b.speedMbps),
      label: speedLabel(b.speedMbps),
      count: b.count,
      pct: b.pct,
    })),
  }))

  return (
    <section>
      <SectionHead title="Composition">
        <ViewToggle view={view} onChange={setView} />
        <CsvButton
          kind="composition"
          ixIds={ids}
          headers={['Field', 'Value', ...ixs.flatMap((ix) => [`${ix.name} count`, `${ix.name} %`])]}
          rows={csvRows}
        />
      </SectionHead>
      <p className="note">
        Member networks (distinct ASNs), by what each network states about itself in PeeringDB.
        {hideNotStated
          ? ' Networks that leave a field empty are left out, so each % is of the networks that state it.'
          : ' Empty fields count as “Not stated”.'}{' '}
        <button
          type="button"
          className="btn-link"
          aria-expanded={!hideNotStated}
          onClick={() => setHide(!hideNotStated)}
        >
          {hideNotStated ? 'Show “Not stated”' : 'Hide “Not stated”'}
        </button>
      </p>
      <IxLegend
        items={ixs.map((ix, i) => ({
          ixId: ix.id,
          ordinal: ordOf(ix.id),
          name: <IxLink id={ix.id}>{ix.name}</IxLink>,
          base: `${fmtInt(data[0]?.comps[i].base ?? 0)} networks · ${fmtInt(ix.members.length)} ports`,
        }))}
      />

      {shown.map((f) => {
        const multi = f.comps[0]?.multiValued ?? false
        const stacked = view === 'stacked'
        const lineKeys = f.order
        return (
          <div key={f.field} className="comp-field">
            <h4 title={`PeeringDB field: ${f.pdb}`}>{f.title}</h4>
            {f.note && <p className="note">{f.note}</p>}
            {multi && (
              <p className="note">
                {stacked
                  ? 'Networks can list several types, so each bar splits all types listed at that IX: a network with two types counts once in each. Hover for the share of networks.'
                  : 'Networks can list several types, so totals can exceed 100%.'}
              </p>
            )}
            {view === 'lines' ? (
              <LineChart
                keys={lineKeys}
                labels={new Map(lineKeys.map((k) => [k, keyText(f.field, k)]))}
                // Only traffic ranges are a scale; other values are unordered, so they stay dots.
                connect={(k) => f.field === 'tr' && TRAFFIC_ORDER.includes(k)}
                unit="network"
                label={`${f.title}, % of members per IX`}
                series={ixs.map((ix, i) => ({
                  ixId: ix.id,
                  ordinal: ordOf(ix.id),
                  name: ix.name,
                  points: lineKeys.map((k) => {
                    const e = f.comps[i].entries.find((x) => x.key === k)
                    return { count: e?.count ?? 0, pct: e?.pct ?? 0 }
                  }),
                }))}
              />
            ) : stacked ? (
              <StackedMix
                // Traffic is a scale, low to high; the other fields get a fixed colour per value.
                keys={f.field === 'tr' ? f.order : stackOrder(f.field, f.order)}
                labels={new Map(f.order.map((k) => [k, keyText(f.field, k)]))}
                // Not stated, and any traffic value outside PeeringDB's ranges, sits off the scale.
                neutralKeys={f.order.filter((k) => !TRAFFIC_ORDER.includes(k))}
                slotOf={f.field === 'tr' ? undefined : (k) => valueSlot(f.field, k)}
                noun={f.noun}
                legendLabel={`${f.title} colours`}
                unit={multi ? 'listing' : 'network'}
                rows={ixs.map((ix, i) => ({
                  ixId: ix.id,
                  ordinal: ordOf(ix.id),
                  name: ix.name,
                  segments: stackSegments(f.field, f.comps[i]),
                }))}
              />
            ) : (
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
            )}
          </div>
        )
      })}

      <div className="comp-field">
        <h4>Member ports by speed</h4>
        <p className="note">
          Each member port at the IX, by its speed as stated in PeeringDB. Every stated speed is shown.
        </p>
        {view === 'lines' ? (
          <LineChart
            keys={mixKeys}
            labels={mixLabels}
            connect={() => true}
            unit="port"
            label="Member ports by speed, % of ports per IX"
            series={ixs.map((ix, i) => ({
              ixId: ix.id,
              ordinal: ordOf(ix.id),
              name: ix.name,
              points: speeds.all.map((sp) => {
                const b = speeds.dists[i].find((x) => x.speedMbps === sp)
                return { count: b?.count ?? 0, pct: b?.pct ?? 0 }
              }),
            }))}
          />
        ) : view === 'stacked' ? (
          <StackedMix keys={mixKeys} labels={mixLabels} rows={mixRows} unit="port" noun="speed" legendLabel="Speed colours" />
        ) : (
          <GroupedBars groups={speedGroups} label="Member ports by speed, per IX" unit="port" />
        )}
      </div>
    </section>
  )
}
