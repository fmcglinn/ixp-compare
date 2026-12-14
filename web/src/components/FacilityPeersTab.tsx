// The networks in the picked facilities, compared with each other, and which of them are not yet
// members of the selected IXs. "In a facility" means PeeringDB has a netfac for that network
// and facility.
import { useMemo, useRef, useState } from 'react'
import type { DetailsState } from '../data/load'
import type { FacDetail, FacIndexEntry, IxDetail, Networks } from '../data/types'
import type { CsvCell } from '../lib/csv'
import { facOverlap, facSlot, ixGaps, type IxGaps, type Share } from '../lib/facPeers'
import { fmtInt, fmtPct, pdbFacUrl } from '../lib/format'
import { useIxOrdinal } from '../lib/ixOrderContext'
import { ixFilterKey, NO_PRESENCE_FILTER, presenceRowsFor, setFilterKey, type PresenceFilter } from '../lib/overlap'
import { CsvButton, ErrorBox, ExtLink, IxHead, IxLink, Loading, ScrollBox, SectionHead } from './common'
import { FacPicker } from './FacPicker'
import { MAX_FACS } from '../lib/urlState'
import { PresenceTable, type AsnSet } from './PresenceTable'
import { UpsetPlot } from './UpsetPlot'

/** A count that lists its networks in the table below when pressed. */
function GapCell({
  s,
  label,
  pressed,
  onPress,
}: {
  s: Share
  /** What the count is of, for the button's accessible name and tooltip. */
  label: string
  pressed: boolean
  onPress: () => void
}) {
  return (
    <td className={pressed ? 'num gap-on' : 'num'}>
      <button
        type="button"
        className="btn-link num"
        aria-pressed={pressed}
        aria-label={`${fmtInt(s.count)}: ${label}`}
        title={pressed ? 'Listed below. Select again to show every network.' : `List them below: ${label}`}
        onClick={onPress}
      >
        {fmtInt(s.count)}
      </button>{' '}
      <span className="muted">({fmtPct(s.pct)})</span>
    </td>
  )
}

const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((k) => b.has(k))

/** The key of a facility's column in the network table, and so of its filter row. */
const facSetKey = (f: FacDetail) => `fac-${f.id}`

const csvShare = (s: Share): CsvCell[] => [s.count, s.pct === null ? 'n/a' : s.pct.toFixed(1)]

function Comparison({ facs, ixs, nets }: { facs: FacDetail[]; ixs: IxDetail[]; nets: Networks }) {
  const ordOf = useIxOrdinal(ixs)
  const overlap = useMemo(() => facOverlap(facs), [facs])
  const rows = useMemo(() => presenceRowsFor(overlap.union, ixs), [overlap, ixs])
  const sets = useMemo<AsnSet[]>(
    () =>
      facs.map((f, i) => ({
        // Keyed by facility, so a filter tick does not carry over to a facility picked later.
        key: facSetKey(f),
        label: f.name,
        name: f.name,
        mark: facSlot(i),
        asns: new Set(f.asns),
      })),
    [facs],
  )
  // One line per facility, then one for the networks in any of them.
  const byIx = useMemo(() => {
    const lines: { key: string; fac: FacDetail | null; gaps: IxGaps }[] = facs.map((f) => ({
      key: String(f.id),
      fac: f,
      gaps: ixGaps(f.asns, ixs),
    }))
    if (facs.length > 1) lines.push({ key: 'any', fac: null, gaps: ixGaps(overlap.union, ixs) })
    return lines
  }, [facs, ixs, overlap])

  // The network table's filter is held here, so a count in the IX table can set it.
  const [filter, setFilter] = useState<PresenceFilter>(NO_PRESENCE_FILTER)
  const listRef = useRef<HTMLDivElement>(null)
  /** The filter for "in this facility (any of them when null), and at none of these IXs". */
  const gapFilter = (fac: FacDetail | null, ixIds: number[]): PresenceFilter => ({
    at: new Set(fac ? [setFilterKey(facSetKey(fac))] : []),
    notAt: new Set(ixIds.map(ixFilterKey)),
  })
  const isShown = (f: PresenceFilter) => sameSet(f.at, filter.at) && sameSet(f.notAt, filter.notAt)
  const press = (f: PresenceFilter) => {
    if (isShown(f)) return setFilter(NO_PRESENCE_FILTER)
    setFilter(f)
    listRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }
  const allIxIds = ixs.map((ix) => ix.id)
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
              <div className="card-label">{anyLabel}</div>
              <div className="card-value num">{fmtInt(overlap.union.length)}</div>
            </div>
            <div className="card">
              <div className="card-label">In all {facs.length}</div>
              <div className="card-value num">{fmtInt(overlap.inAll.length)}</div>
            </div>
            {facs.map((f, i) => (
              <div className="card" key={f.id}>
                <div className="card-label">
                  Only in <span className="fac-slot">{facSlot(i)}</span>
                </div>
                <div className="card-sub" title={f.name}>
                  {f.name}
                </div>
                <div className="card-value num">{fmtInt(overlap.onlyIn.get(f.id)?.length ?? 0)}</div>
              </div>
            ))}
          </div>

          <SectionHead title="Exact overlaps" />
          <p className="note">
            Each column counts the networks in exactly the facilities with a filled square, and in none of
            the others, so every network is counted once.
          </p>
          <UpsetPlot
            sizeNoun="network"
            ixs={facs.map((f, i) => ({ id: f.id, ordinal: i + 1, name: f.name, members: f.asns.length, mark: facSlot(i) }))}
            sets={overlap.sets}
          />
        </>
      )}

      <SectionHead title="Not at the selected IXs">
        {ixs.length > 0 && (
          <CsvButton
            kind={`${csvKind}_not-at-ix`}
            ixIds={allIxIds}
            headers={[
              'Facility id',
              'Facility',
              'Networks',
              ...ixs.flatMap((ix) => [`Not at ${ix.name}`, `Not at ${ix.name} % of networks`]),
              'Not at any of them',
              'Not at any of them % of networks',
            ]}
            rows={() =>
              byIx.map(({ fac, gaps }) => [
                fac?.id ?? null,
                fac?.name ?? anyLabel,
                gaps.total,
                ...gaps.notAt.flatMap(csvShare),
                ...csvShare(gaps.notAtAny!),
              ])
            }
          />
        )}
      </SectionHead>
      {ixs.length === 0 ? (
        <p className="note">
          Select one or more IXs above to see which networks in each facility are not members.
        </p>
      ) : (
        <>
          <p className="note">
            How many of each facility's networks are not members of each IX, and what share of the
            facility's networks that is. Select a count to list those networks below.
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
                        Not at <IxLink id={ix.id}>{ix.name}</IxLink>
                      </IxHead>
                    </th>
                  ))}
                  {ixs.length > 1 && (
                    <th scope="col" className="num">
                      Not at any of them
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {byIx.map(({ key, fac, gaps }, i) => {
                  const where = fac ? `in ${fac.name}` : `in any of the ${facs.length} facilities`
                  return (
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
                      <td className="num">{fmtInt(gaps.total)}</td>
                      {gaps.notAt.map((s, j) => {
                        const f = gapFilter(fac, [ixs[j].id])
                        return (
                          <GapCell
                            key={ixs[j].id}
                            s={s}
                            label={`networks ${where} that are not at ${ixs[j].name}`}
                            pressed={isShown(f)}
                            onPress={() => press(f)}
                          />
                        )
                      })}
                      {ixs.length > 1 && (
                        <GapCell
                          s={gaps.notAtAny!}
                          label={`networks ${where} that are at none of the selected IXs`}
                          pressed={isShown(gapFilter(fac, allIxIds))}
                          onPress={() => press(gapFilter(fac, allIxIds))}
                        />
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </ScrollBox>
        </>
      )}

      <div ref={listRef} className="scroll-target">
        <PresenceTable
          ixs={ixs}
          rows={rows}
          nets={nets}
          sets={sets}
          title={`Networks (${fmtInt(rows.length)} distinct ASNs)`}
          csvKind={csvKind}
          setNoun="Facility"
          setNounPlural="Facilities"
          filter={filter}
          onFilterChange={setFilter}
          netDetails={false}
          ixCells="panel"
        />
      </div>
    </>
  )
}

export function FacilityPeersTab({
  ixs,
  nets,
  facs,
  details,
  selected,
  onChange,
}: {
  ixs: IxDetail[]
  /** Network info for the ASNs in the picked facilities. */
  nets: Networks
  /** Every facility, for search and suggestions. */
  facs: FacIndexEntry[]
  /** The picked facilities with their networks, in the order picked. */
  details: DetailsState<FacDetail>
  /** Facility ids in the order picked: A, B, C, ... */
  selected: number[]
  onChange: (ids: number[]) => void
}) {
  const known = useMemo(() => new Set(facs.map((f) => f.id)), [facs])
  const unknown = selected.filter((id) => !known.has(id))
  // A facility missing from the index has no file either; it is reported once, as unknown.
  const failed = details.errors.filter((e) => known.has(e.id))
  const picked = details.items
  // A facility's letter is its place in the picked list. The loaded ones can be compared while
  // the rest load only if none of them comes after one still loading, or its letter would change.
  const inOrder = picked.every((f, i) => f.id === selected[i])

  return (
    <section>
      <SectionHead title="Facility peers" />
      <p className="note">
        Compare the networks in up to {MAX_FACS} facilities. A network is in a facility when it lists that
        facility in PeeringDB; one that has not listed it is not shown there. Networks are matched by
        ASN only.
      </p>
      <FacPicker facs={facs} ixs={ixs} selected={selected} onChange={onChange} />
      {unknown.map((id) => (
        <ErrorBox key={id}>Facility {id} is not in the PeeringDB data. Remove it to compare the others.</ErrorBox>
      ))}

      {failed.map((e) => (
        <ErrorBox key={e.id}>
          Facility {e.id}: {e.error}
        </ErrorBox>
      ))}

      {/* Each facility's letter is its place in the picked list, so compare only with all of them. */}
      {unknown.length > 0 || failed.length > 0 ? null : selected.length === 0 ? (
        <p className="note callout">Search above and pick the facilities to compare.</p>
      ) : picked.length === 0 || !inOrder ? (
        <Loading what={`facility data (${details.loading.join(', ')})`} />
      ) : (
        // The comparison stays in place while a facility added to it loads, so its filter, sort
        // and search are kept.
        <>
          {details.loading.length > 0 && <Loading what={`facility data (${details.loading.join(', ')})`} />}
          <Comparison facs={picked} ixs={ixs} nets={nets} />
        </>
      )}
    </section>
  )
}
