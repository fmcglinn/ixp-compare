import { useState } from 'react'
import { fmtInt } from '../lib/format'
import { ixColor } from '../lib/ixColor'
import type { Intersection } from '../lib/overlap'
import { IxSwatch } from './ixOrder'

const BAR_H = 120
const ROW_H = 22
const TOP = 15

const networks = (n: number) => `${fmtInt(n)} ${n === 1 ? 'network' : 'networks'}`

export interface UpsetIx {
  id: number
  ordinal: number
  name: string
  members: number
}

/**
 * UpSet plot: one column per exact intersection (bar = networks on exactly those IXs, dots below
 * = which IXs). Clicking a column selects it; `selected` is the column's IX ids when it is active.
 */
export function UpsetPlot({
  ixs,
  sets,
  selected,
  onSelect,
}: {
  ixs: UpsetIx[]
  sets: Intersection[]
  selected: number[] | null
  onSelect: (ixIds: number[] | null) => void
}) {
  const [showAll, setShowAll] = useState(false)
  const shown = showAll ? sets : sets.slice(0, TOP)
  const maxCount = Math.max(1, ...sets.map((s) => s.count))
  const maxMembers = Math.max(1, ...ixs.map((ix) => ix.members))
  const selKey = selected?.join(',') ?? null
  const label = (ids: number[]) => {
    const names = ixs.filter((ix) => ids.includes(ix.id)).map((ix) => ix.name)
    return ids.length === ixs.length ? `All ${ixs.length}` : `${names.join(' + ')} only`
  }

  return (
    <div className="upset">
      <div className="upset-scroll">
        <div className="upset-sets" style={{ paddingTop: BAR_H }}>
          {ixs.map((ix) => (
            <div key={ix.id} className="upset-set" style={{ height: ROW_H }} title={`${ix.name}: ${fmtInt(ix.members)} members`}>
              <span className="upset-size num">{fmtInt(ix.members)}</span>
              <span className="upset-size-bar">
                <span style={{ width: `${(ix.members / maxMembers) * 100}%`, background: ixColor(ix.ordinal) }} />
              </span>
              <IxSwatch ordinal={ix.ordinal} />
              <span className="upset-name">{ix.name}</span>
            </div>
          ))}
        </div>
        <ul className="upset-cols" aria-label="Exact overlaps">
          {shown.map((s) => {
            const key = s.ixIds.join(',')
            const active = key === selKey
            const rows = ixs.map((ix) => s.ixIds.includes(ix.id))
            const first = rows.indexOf(true)
            const last = rows.lastIndexOf(true)
            const h = Math.max(2, Math.round((s.count / maxCount) * (BAR_H - 18)))
            return (
              <li key={key}>
                <button
                  type="button"
                  className={active ? 'upset-col active' : 'upset-col'}
                  aria-pressed={active}
                  aria-label={`${label(s.ixIds)}: ${networks(s.count)}`}
                  title={`${label(s.ixIds)}: ${networks(s.count)}. Click to list them below.`}
                  onClick={() => onSelect(active ? null : s.ixIds)}
                >
                  <span className="upset-bar-area" style={{ height: BAR_H }}>
                    <span className="upset-count num">{fmtInt(s.count)}</span>
                    <span className="upset-bar" style={{ height: h }} />
                  </span>
                  {last > first && (
                    <span
                      className="upset-link"
                      style={{ top: BAR_H + first * ROW_H + ROW_H / 2, height: (last - first) * ROW_H }}
                    />
                  )}
                  {ixs.map((ix, i) => (
                    <span key={ix.id} className="upset-cell" style={{ height: ROW_H }}>
                      <span
                        className={rows[i] ? 'upset-dot on' : 'upset-dot'}
                        style={rows[i] ? { background: ixColor(ix.ordinal) } : undefined}
                      />
                    </span>
                  ))}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      {sets.length > TOP && (
        <button type="button" className="btn-link small" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          {showAll ? `Show the top ${TOP}` : `Show all ${fmtInt(sets.length)} combinations`}
        </button>
      )}
    </div>
  )
}
