// The networks in the picked facilities, compared with each other, and which of them are already
// members of the selected IXs. "In a facility" means PeeringDB has a netfac for that network
// and facility.
import { useMemo } from 'react'
import type { Resource } from '../data/load'
import type { FacEntry, IxDetail, NetsFile } from '../data/types'
import type { CsvCell } from '../lib/csv'
import { facOverlap, facSlot, ixCounts, type IxCounts, type Share } from '../lib/facPeers'
import { fmtInt, fmtPct, pdbFacUrl } from '../lib/format'
import { useIxOrdinal } from '../lib/ixOrderContext'
import { presenceRowsFor } from '../lib/overlap'
import { CsvButton, ErrorBox, ExtLink, IxHead, IxLink, ScrollBox, SectionHead } from './common'
import { FacPicker } from './FacPicker'
import { PresenceTable, type AsnSet } from './PresenceTable'
import { UpsetPlot } from './UpsetPlot'

function ShareCell({ s }: { s: Share }) {
  return (
    <td className="num">
      {fmtInt(s.count)} <span className="muted">({fmtPct(s.pct)})</span>
    </td>
  )
}

const csvShare = (s: Share): CsvCell[] => [s.count, s.pct === null ? 'n/a' : s.pct.toFixed(1)]

function Comparison({ facs, ixs, nets }: { facs: FacEntry[]; ixs: IxDetail[]; nets: NetsFile | null }) {
  const ordOf = useIxOrdinal(ixs)
  const overlap = useMemo(() => facOverlap(facs), [facs])
  const rows = useMemo(() => presenceRowsFor(overlap.union, ixs), [overlap, ixs])
  const sets = useMemo<AsnSet[]>(
    () =>
      facs.map((f, i) => ({
        // Keyed by facility, so a filter tick does not carry over to a facility picked later.
        key: `fac-${f.id}`,
        label: facSlot(i),
        name: `${facSlot(i)}: ${f.name}`,
        asns: new Set(f.asns),
      })),
    [facs],
  )
  // One line per facility, then one for the networks in any of them.
  const byIx = useMemo(() => {
    const lines: { key: string; fac: FacEntry | null; counts: IxCounts }[] = facs.map((f) => ({
      key: String(f.id),
      fac: f,
      counts: ixCounts(f.asns, ixs),
    }))
    if (facs.length > 1) lines.push({ key: 'any', fac: null, counts: ixCounts(overlap.union, ixs) })
    return lines
  }, [facs, ixs, overlap])
  const anyLabel = `In any of the ${facs.length}`
  const csvKind = `facility-peers_fac-${facs.map((f) => f.id).join('-')}`

  return (
    <>
      {facs.length < 2 ? (
        <p className="note callout">
          Add another facility above to compare them. The networks in {facs[0].name} are below.
        </p>
      ) : (
        <>
          <SectionHead title="Summary" />
          <div className="cards">
            <div className="card">
              <div className="card-label">In all {facs.length}</div>
              <div className="card-value num">{fmtInt(overlap.inAll.length)}</div>
            </div>
            {facs.map((f, i) => (
              <div className="card" key={f.id}>
                <div className="card-label">
                  Only in {facSlot(i)}: {f.name}
                </div>
                <div className="card-value num">{fmtInt(overlap.onlyIn.get(f.id)?.length ?? 0)}</div>
              </div>
            ))}
          </div>

          <SectionHead title="Exact overlaps" />
          <p className="note">
            Each column counts the networks in exactly the facilities with a filled dot, and in none of
            the others, so every network is counted once.
          </p>
          <UpsetPlot
            sizeNoun="network"
            ixs={facs.map((f, i) => ({ id: f.id, ordinal: i + 1, name: f.name, members: f.asns.length, mark: facSlot(i) }))}
            sets={overlap.sets}
          />
        </>
      )}

      <SectionHead title="Already on the selected IXs">
        {ixs.length > 0 && (
          <CsvButton
            kind={`${csvKind}_by-ix`}
            ixIds={ixs.map((ix) => ix.id)}
            headers={[
              'Facility id',
              'Facility',
              'Networks',
              ...ixs.flatMap((ix) => [`${ix.name} members`, `${ix.name} % of networks`]),
              'On none',
              'On none % of networks',
            ]}
            rows={() =>
              byIx.map(({ fac, counts }) => [
                fac?.id ?? null,
                fac?.name ?? anyLabel,
                counts.total,
                ...counts.perIx.flatMap(csvShare),
                ...csvShare(counts.onNone!),
              ])
            }
          />
        )}
      </SectionHead>
      {ixs.length === 0 ? (
        <p className="note">Select one or more IXs above to see which of these networks are already members.</p>
      ) : (
        <>
          <p className="note">
            The facility's networks that are members of each IX, and that as a % of its networks. A
            network on several of the IXs counts under each.
          </p>
          <ScrollBox>
            <table className="grid fac-peers">
              <thead>
                <tr>
                  <th scope="col">Facility</th>
                  <th scope="col" className="num">
                    Networks
                  </th>
                  {ixs.map((ix) => (
                    <th key={ix.id} scope="col" className="num">
                      <IxHead name={ix.name} ordinal={ordOf(ix.id)}>
                        <IxLink id={ix.id}>{ix.name}</IxLink>
                      </IxHead>
                    </th>
                  ))}
                  <th scope="col" className="num">
                    On none of them
                  </th>
                </tr>
              </thead>
              <tbody>
                {byIx.map(({ key, fac, counts }, i) => (
                  <tr key={key}>
                    <th scope="row">
                      {fac ? (
                        <>
                          <span className="fac-slot">{facSlot(i)}</span>{' '}
                          <ExtLink href={pdbFacUrl(fac.id)}>{fac.name}</ExtLink>
                        </>
                      ) : (
                        anyLabel
                      )}
                    </th>
                    <td className="num">{fmtInt(counts.total)}</td>
                    {counts.perIx.map((s, j) => (
                      <ShareCell key={ixs[j].id} s={s} />
                    ))}
                    <ShareCell s={counts.onNone!} />
                  </tr>
                ))}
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
  /** Facility ids in the order picked: A, B, C, ... */
  selected: number[]
  onChange: (ids: number[]) => void
}) {
  const byId = useMemo(() => new Map(facs.map((f) => [f.id, f])), [facs])
  const unknown = selected.filter((id) => !byId.has(id))
  // Stable while the picked ids are, so the comparison below is not recomputed on every render.
  const key = selected.join(',')
  const picked = useMemo(
    () => (key ? key.split(',').map(Number) : []).flatMap((id) => byId.get(id) ?? []),
    [key, byId],
  )

  return (
    <section>
      <SectionHead title="Facility peers" />
      <p className="note">
        Compare the networks in any number of facilities. A network is in a facility when it lists that
        facility in PeeringDB; one that has not listed it is not shown there. Networks are matched by
        ASN only.
      </p>
      <FacPicker facs={facs} selected={selected} onChange={onChange} />
      {unknown.map((id) => (
        <ErrorBox key={id}>Facility {id} is not in the PeeringDB data. Remove it to compare the others.</ErrorBox>
      ))}

      {nets.status === 'loading' && (
        <p className="status" role="status">
          Loading network names (nets.json)…
        </p>
      )}
      {nets.status === 'error' && <ErrorBox>Network names unavailable: {nets.error}</ErrorBox>}

      {unknown.length > 0 ? null : picked.length === 0 ? (
        <p className="note callout">Search above and pick the facilities to compare.</p>
      ) : (
        <Comparison facs={picked} ixs={ixs} nets={nets.status === 'ok' ? nets.value : null} />
      )}
    </section>
  )
}
