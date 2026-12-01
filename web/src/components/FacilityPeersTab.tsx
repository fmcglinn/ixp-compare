// The networks in two facilities, side by side, and which of them are already members of the
// selected IXs. "In a facility" means PeeringDB has a netfac for that network and facility.
import { useMemo } from 'react'
import type { Resource } from '../data/load'
import type { FacEntry, IxDetail, NetsFile } from '../data/types'
import type { CsvCell } from '../lib/csv'
import { FAC_BUCKETS, facPeerSplit, facSlot, type BucketCount, type FacBucket } from '../lib/facPeers'
import { fmtInt, fmtPct } from '../lib/format'
import { useIxOrdinal } from '../lib/ixOrderContext'
import { presenceRowsFor } from '../lib/overlap'
import { MAX_FACS } from '../lib/urlState'
import { CsvButton, ErrorBox, IxHead, IxLink, ScrollBox, SectionHead } from './common'
import { FacPicker } from './FacPicker'
import { PresenceTable, type AsnSet } from './PresenceTable'

const bucketLabel = (bucket: FacBucket, a: FacEntry, b: FacEntry) =>
  bucket === 'aOnly' ? `Only in A: ${a.name}` : bucket === 'bOnly' ? `Only in B: ${b.name}` : 'In both'

const shortLabel: Record<FacBucket, string> = { aOnly: 'Only in A', both: 'In both', bOnly: 'Only in B' }

function CountCell({ c }: { c: BucketCount }) {
  return (
    <td className="num">
      {fmtInt(c.count)} <span className="muted">({fmtPct(c.pct)})</span>
    </td>
  )
}

function Comparison({
  a,
  b,
  ixs,
  nets,
}: {
  a: FacEntry
  b: FacEntry
  ixs: IxDetail[]
  nets: NetsFile | null
}) {
  const ordOf = useIxOrdinal(ixs)
  const split = useMemo(() => facPeerSplit(a, b, ixs), [a, b, ixs])
  const rows = useMemo(() => presenceRowsFor([...a.asns, ...b.asns], ixs), [a, b, ixs])
  const sets = useMemo<AsnSet[]>(
    () =>
      [a, b].map((f, i) => ({
        // Keyed by facility, so a filter tick does not carry over to a facility picked later.
        key: `fac-${f.id}`,
        label: facSlot(i),
        name: `${facSlot(i)}: ${f.name}`,
        asns: new Set(f.asns),
      })),
    [a, b],
  )
  const ixName = new Map(ixs.map((ix) => [ix.id, ix.name]))
  const csvKind = `facility-peers_fac-${a.id}-${b.id}`

  const csvCounts = (label: string, counts: Record<FacBucket, BucketCount>): CsvCell[] => [
    label,
    ...FAC_BUCKETS.flatMap((k) => [counts[k].count, counts[k].pct === null ? 'n/a' : counts[k].pct.toFixed(1)]),
  ]

  return (
    <>
      <div className="cards">
        {FAC_BUCKETS.map((k) => (
          <div className="card" key={k}>
            <div className="card-label">{bucketLabel(k, a, b)}</div>
            <div className="card-value num">{fmtInt(split.asns[k].length)}</div>
          </div>
        ))}
      </div>

      <SectionHead title="Already on the selected IXs">
        {split.onNone && (
          <CsvButton
            kind={`${csvKind}_by-ix`}
            ixIds={ixs.map((ix) => ix.id)}
            headers={['IX', ...FAC_BUCKETS.flatMap((k) => [`${shortLabel[k]} count`, `${shortLabel[k]} % of bucket`])]}
            rows={() => [
              ...split.perIx.map((x) => csvCounts(`${ixName.get(x.ixId)} (${x.ixId})`, x.counts)),
              csvCounts('On none of the selected IXs', split.onNone!),
            ]}
          />
        )}
      </SectionHead>
      {split.onNone === null ? (
        <p className="note">Select one or more IXs above to see which of these networks are already members.</p>
      ) : (
        <>
          <p className="note">
            Networks in each group that are members of the IX, and that as a % of the group. A network
            on several of the IXs counts in each of their rows.
          </p>
          <ScrollBox>
            <table className="grid fac-peers">
              <thead>
                <tr>
                  <th scope="col">IX</th>
                  {FAC_BUCKETS.map((k) => (
                    <th key={k} scope="col" className="num">
                      {shortLabel[k]} <span className="muted">({fmtInt(split.asns[k].length)})</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {split.perIx.map((x) => (
                  <tr key={x.ixId}>
                    <th scope="row">
                      <IxHead name={ixName.get(x.ixId) ?? `IX ${x.ixId}`} ordinal={ordOf(x.ixId)}>
                        <IxLink id={x.ixId}>{ixName.get(x.ixId)}</IxLink>
                      </IxHead>
                    </th>
                    {FAC_BUCKETS.map((k) => (
                      <CountCell key={k} c={x.counts[k]} />
                    ))}
                  </tr>
                ))}
                <tr>
                  <th scope="row">On none of the selected IXs</th>
                  {FAC_BUCKETS.map((k) => (
                    <CountCell key={k} c={split.onNone![k]} />
                  ))}
                </tr>
              </tbody>
            </table>
          </ScrollBox>
        </>
      )}

      <PresenceTable
        ixs={ixs}
        rows={rows}
        nets={nets}
        sets={sets}
        title={`Networks (${fmtInt(rows.length)} distinct ASNs)`}
        csvKind={csvKind}
        filterLabel="Filter by facility or IX"
      />
    </>
  )
}

export function FacilityPeersTab({
  ixs,
  nets,
  facs,
  selected,
  onChange,
}: {
  ixs: IxDetail[]
  nets: Resource<NetsFile>
  facs: FacEntry[]
  /** Up to two facility ids: A, then B. */
  selected: number[]
  onChange: (ids: number[]) => void
}) {
  const byId = useMemo(() => new Map(facs.map((f) => [f.id, f])), [facs])
  const unknown = selected.filter((id) => !byId.has(id))
  const [a, b] = selected.map((id) => byId.get(id))

  return (
    <section>
      <SectionHead title="Facility peers" />
      <p className="note">
        Compare the networks in two facilities. A network is in a facility when it lists that facility
        in PeeringDB; one that has not listed it is not shown there. Networks are matched by ASN only.
      </p>
      <FacPicker facs={facs} selected={selected} onChange={onChange} />
      {unknown.map((id) => (
        <ErrorBox key={id}>Facility {id} is not in the PeeringDB data. Remove it and pick another.</ErrorBox>
      ))}

      {nets.status === 'loading' && (
        <p className="status" role="status">
          Loading network names (nets.json)…
        </p>
      )}
      {nets.status === 'error' && <ErrorBox>Network names unavailable: {nets.error}</ErrorBox>}

      {a && b ? (
        <Comparison a={a} b={b} ixs={ixs} nets={nets.status === 'ok' ? nets.value : null} />
      ) : (
        unknown.length === 0 && (
          <p className="note callout">
            {selected.length === 0
              ? `Search above and pick ${MAX_FACS} facilities to compare.`
              : 'Pick a second facility to compare.'}
          </p>
        )
      )}
    </section>
  )
}
