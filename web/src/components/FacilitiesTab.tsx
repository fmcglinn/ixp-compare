import { useMemo } from 'react'
import type { IxDetail, IxFacility } from '../data/types'
import type { CsvCell } from '../lib/csv'
import { fmtInt, stated } from '../lib/format'
import { CsvButton, IxLink, SectionHead, Stated } from './common'

interface SharedFac {
  fac: IxFacility
  ixIds: number[]
}

/** Facilities (matched by PeeringDB facility id) present at 2 or more of the IXs. */
function sharedFacilities(ixs: IxDetail[]): SharedFac[] {
  const byId = new Map<number, SharedFac>()
  for (const ix of ixs) {
    for (const fac of ix.facilities) {
      const s = byId.get(fac.id) ?? { fac, ixIds: [] }
      if (!s.ixIds.includes(ix.id)) s.ixIds.push(ix.id)
      byId.set(fac.id, s)
    }
  }
  return [...byId.values()]
    .filter((s) => s.ixIds.length >= 2)
    .sort((a, b) => b.ixIds.length - a.ixIds.length || a.fac.name.localeCompare(b.fac.name, 'en'))
}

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
  const shared = useMemo(() => sharedFacilities(ixs), [ixs])
  const sharedIds = new Map(shared.map((s) => [s.fac.id, s.ixIds]))
  const name = new Map(ixs.map((ix) => [ix.id, ix.name]))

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

      <h4>Shared by 2 or more selected IXs</h4>
      {ixs.length < 2 ? (
        <p className="note">Select 2 or more IXs to see shared facilities.</p>
      ) : shared.length === 0 ? (
        <p className="note">No facility (by PeeringDB facility id) is listed by more than one selected IX.</p>
      ) : (
        <div className="table-scroll">
          <table className="grid fac">
            <thead>
              <tr>
                <th scope="col">Facility</th>
                <th scope="col">City / country</th>
                <th scope="col">Campus</th>
                <th scope="col">Operator</th>
                <th scope="col">Shared by</th>
              </tr>
            </thead>
            <tbody>
              {shared.map((s) => (
                <tr key={s.fac.id}>
                  <FacCells fac={s.fac} />
                  <td>{s.ixIds.map((id) => name.get(id)).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {ixs.map((ix) => (
        <div key={ix.id}>
          <h4>
            <IxLink id={ix.id}>{ix.name}</IxLink>{' '}
            <span className="muted small num">{fmtInt(ix.facilities.length)} facilities</span>
          </h4>
          {ix.facilities.length === 0 ? (
            <p className="note">No facilities listed in PeeringDB.</p>
          ) : (
            <div className="table-scroll">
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
            </div>
          )}
        </div>
      ))}
    </section>
  )
}
