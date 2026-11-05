import { useMemo, type CSSProperties } from 'react'
import type { IxDetail, NetsFile } from '../data/types'
import type { Resource } from '../data/load'
import { fmtInt, fmtPct } from '../lib/format'
import { computeOverlap } from '../lib/overlap'
import { CsvButton, ErrorBox, IxLink, SectionHead, IxHead, ScrollBox } from './common'
import { PresenceTable } from './PresenceTable'
import { useIxOrdinal } from './ixOrder'

/** Cell shading for a row-% overlap. Capped at 60% ink so the number on top stays readable. */
export function heat(pct: number | null): CSSProperties | undefined {
  if (pct === null) return undefined
  const mix = Math.round(Math.min(Math.max(pct, 0), 100) * 0.6)
  return { background: `color-mix(in oklab, var(--seq) ${mix}%, var(--bg))` }
}

export function OverlapTab({ ixs, nets }: { ixs: IxDetail[]; nets: Resource<NetsFile> }) {
  const overlap = useMemo(() => computeOverlap(ixs), [ixs])
  const ordOf = useIxOrdinal(ixs)
  const netsValue = nets.status === 'ok' ? nets.value : null
  const ids = overlap.ixIds
  const byId = new Map(ixs.map((ix) => [ix.id, ix]))
  const name = (id: number) => byId.get(id)?.name ?? `IX ${id}`
  const { counts, pctOfRow } = overlap.pairwise

  return (
    <section>
      {nets.status === 'loading' && (
        <p className="status" role="status">
          Loading network names (nets.json)…
        </p>
      )}
      {nets.status === 'error' && <ErrorBox>Network names unavailable: {nets.error}</ErrorBox>}

      {ids.length < 2 ? (
        <p className="note callout">
          Overlap needs 2 or more IXs. Add another IX above to compare memberships; the member list of{' '}
          {name(ids[0])} is below.
        </p>
      ) : (
        <>
          <SectionHead title="Summary" />
          <p className="note">Networks are matched across IXs by ASN only.</p>
          <div className="cards">
            <div className="card">
              <div className="card-label">At all {ids.length}</div>
              <div className="card-value num">{fmtInt(overlap.atAll.length)}</div>
            </div>
            {ids.map((id) => (
              <div className="card" key={id}>
                <div className="card-label">Only at {name(id)}</div>
                <div className="card-value num">{fmtInt(overlap.onlyAt.get(id)?.length ?? 0)}</div>
              </div>
            ))}
          </div>

          <SectionHead title="Pairwise overlap">
            <CsvButton
              kind="matrix"
              ixIds={ids}
              headers={['IX', ...ids.flatMap((id) => [`${name(id)} count`, `${name(id)} % of row`])]}
              rows={() =>
                ids.map((id, i) => [
                  `${name(id)} (${id})`,
                  ...ids.flatMap((_, j) => [counts[i][j], pctOfRow[i][j] === null ? 'n/a' : pctOfRow[i][j]!.toFixed(1)]),
                ])
              }
            />
          </SectionHead>
          <p className="note">
            Networks on both the row IX and the column IX, and that as a % of the row IX's members.
            Darker shading means a larger share of the row IX's members.
          </p>
          <ScrollBox>
            <table className="grid matrix">
              <thead>
                <tr>
                  <th scope="col" className="sticky-col">
                    Row ∩ column
                  </th>
                  {ids.map((id) => (
                    <th key={id} scope="col" className="num">
                      <IxHead name={name(id)} ordinal={ordOf(id)}>
                        <IxLink id={id}>{name(id)}</IxLink>
                      </IxHead>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ids.map((id, i) => (
                  <tr key={id}>
                    <th scope="row" className="sticky-col">
                      <IxHead name={name(id)} ordinal={ordOf(id)}>
                        <IxLink id={id}>{name(id)}</IxLink>
                      </IxHead>
                    </th>
                    {ids.map((col, j) =>
                      i === j ? (
                        <td key={col} className="num diag muted" title={`${name(id)} members`}>
                          {fmtInt(counts[i][j])} members
                        </td>
                      ) : (
                        <td key={col} className="num heat" style={heat(pctOfRow[i][j])}>
                          {fmtInt(counts[i][j])} <span className="muted">({fmtPct(pctOfRow[i][j])})</span>
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollBox>
        </>
      )}

      <PresenceTable ixs={ixs} rows={overlap.presenceRows} nets={netsValue} />
    </section>
  )
}
