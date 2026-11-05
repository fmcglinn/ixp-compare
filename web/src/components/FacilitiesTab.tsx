import { useMemo, useState } from 'react'
import type { IxDetail, IxFacility } from '../data/types'
import type { CsvCell } from '../lib/csv'
import { facilitiesByOperator, sharedFacilities } from '../lib/facilities'
import { countOf, fmtInt, stated } from '../lib/format'
import { ixColor } from '../lib/ixColor'
import { useIxOrdinal } from '../lib/ixOrderContext'
import { NOT_STATED } from '../lib/metrics'
import { CsvButton, IxHead, IxLink, NotStated, ScrollBox, SectionHead, Stated } from './common'
import { GroupedBars, IxLegend, type BarGroup } from './GroupedBars'
import { IxSwatch } from './ixOrder'

/** Operators shown before "Show all"; "Not stated" is always kept as the last row. */
const TOP_OPERATORS = 10

function FacCells({ fac }: { fac: IxFacility }) {
  return (
    <>
      <td>
        <a href={`https://www.peeringdb.com/fac/${fac.id}`} target="_blank" rel="noopener noreferrer">
          {fac.name}
        </a>
      </td>
      <td>
        <Stated value={fac.city} />, <Stated value={fac.country} />
      </td>
      <td>
        <Stated value={fac.campus} />
      </td>
      <td>
        <Stated value={fac.org} />
      </td>
    </>
  )
}

const sortFacs = (facs: IxFacility[]) => [...facs].sort((a, b) => a.name.localeCompare(b.name, 'en'))

export function FacilitiesTab({ ixs }: { ixs: IxDetail[] }) {
  const ids = ixs.map((ix) => ix.id)
  const ordOf = useIxOrdinal(ixs)
  const shared = useMemo(() => sharedFacilities(ixs), [ixs])
  const ops = useMemo(() => facilitiesByOperator(ixs), [ixs])
  const [allOps, setAllOps] = useState(false)
  const sharedIds = new Map(shared.map((s) => [s.fac.id, s.ixIds]))
  const name = new Map(ixs.map((ix) => [ix.id, ix.name]))

  const named = ops.order.filter((k) => k !== NOT_STATED)
  const shownOps = [
    ...(allOps ? named : named.slice(0, TOP_OPERATORS)),
    ...(ops.order.includes(NOT_STATED) ? [NOT_STATED] : []),
  ]
  const opGroups = shownOps.map(
    (key): BarGroup => ({
      key,
      label: key === NOT_STATED ? <NotStated /> : key,
      text: key,
      bars: ixs.map((ix, i) => {
        const e = ops.comps[i].entries.find((x) => x.key === key)
        return { ixId: ix.id, ordinal: ordOf(ix.id), name: ix.name, count: e?.count ?? 0, pct: e?.pct ?? 0 }
      }),
    }),
  )

  const csvRows = (): CsvCell[][] =>
    ixs.flatMap((ix) =>
      sortFacs(ix.facilities).map((f) => [
        ix.id,
        ix.name,
        f.id,
        f.name,
        stated(f.city),
        stated(f.country),
        stated(f.campus),
        stated(f.org),
        (sharedIds.get(f.id) ?? []).filter((id) => id !== ix.id).map((id) => name.get(id)).join('; '),
      ]),
    )

  return (
    <section>
      <SectionHead title="Facilities">
        <CsvButton
          kind="facilities"
          ixIds={ids}
          headers={['IX id', 'IX', 'Facility id', 'Facility', 'City', 'Country', 'Campus', 'Operator', 'Also at']}
          rows={csvRows}
        />
      </SectionHead>
      <IxLegend
        items={ixs.map((ix, i) => ({
          ixId: ix.id,
          ordinal: ordOf(ix.id),
          name: <IxLink id={ix.id}>{ix.name}</IxLink>,
          base: countOf(ops.comps[i].base, 'facility', 'facilities'),
        }))}
      />

      <div className="comp-field">
        <h4>By operator</h4>
        <p className="note">
          Operator as stated in PeeringDB, matched by exact name. Each bar is that IX's share of its own
          facilities.{' '}
          {named.length > TOP_OPERATORS && (
            <button type="button" className="btn-link" aria-expanded={allOps} onClick={() => setAllOps(!allOps)}>
              {allOps ? `Show the top ${TOP_OPERATORS}` : `Show all ${fmtInt(named.length)} operators`}
            </button>
          )}
        </p>
        <GroupedBars groups={opGroups} label="Facilities by operator" unit="facility" unitPlural="facilities" />
      </div>

      <h4>Shared by 2 or more selected IXs</h4>
      {ixs.length < 2 ? (
        <p className="note">Select 2 or more IXs to see shared facilities.</p>
      ) : shared.length === 0 ? (
        <p className="note">No facility (by PeeringDB facility id) is listed by more than one selected IX.</p>
      ) : (
        <ScrollBox>
          <table className="grid fac fac-shared">
            <thead>
              <tr>
                <th scope="col">Facility</th>
                <th scope="col">City / country</th>
                <th scope="col">Campus</th>
                <th scope="col">Operator</th>
                {ixs.map((ix) => (
                  <th key={ix.id} scope="col" className="dot-col">
                    <IxHead name={ix.name} ordinal={ordOf(ix.id)}>
                      <span className="sr-only">{ix.name}</span>
                    </IxHead>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shared.map((s) => (
                <tr key={s.fac.id}>
                  <FacCells fac={s.fac} />
                  {ixs.map((ix) => {
                    const at = s.ixIds.includes(ix.id)
                    return (
                      <td key={ix.id} className="dot-col" title={`${ix.name}: ${at ? 'listed' : 'not listed'}`}>
                        {at ? (
                          <span className="ix-dot" style={{ background: ixColor(ordOf(ix.id)) }} />
                        ) : (
                          <span className="ix-dot empty" />
                        )}
                        <span className="sr-only">{at ? 'Listed' : 'Not listed'}</span>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollBox>
      )}

      {ixs.map((ix) => (
        <div key={ix.id}>
          <h4 className="ix-heading">
            <IxSwatch ordinal={ordOf(ix.id)} /> <IxLink id={ix.id}>{ix.name}</IxLink>{' '}
            <span className="muted small num">{countOf(ix.facilities.length, 'facility', 'facilities')}</span>
          </h4>
          {ix.facilities.length === 0 ? (
            <p className="note">No facilities listed in PeeringDB.</p>
          ) : (
            <ScrollBox>
              <table className="grid fac">
                <thead>
                  <tr>
                    <th scope="col">Facility</th>
                    <th scope="col">City / country</th>
                    <th scope="col">Campus</th>
                    <th scope="col">Operator</th>
                  </tr>
                </thead>
                <tbody>
                  {sortFacs(ix.facilities).map((f) => (
                    <tr key={f.id} className={sharedIds.has(f.id) ? 'shared' : undefined}>
                      <FacCells fac={f} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollBox>
          )}
        </div>
      ))}
    </section>
  )
}
