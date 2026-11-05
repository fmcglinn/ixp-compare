import { useMemo, useState } from 'react'
import type { IxIndexEntry } from '../data/types'
import { fmtInt } from '../lib/format'
import { metroSuggestions, reasonLabel, searchIndex } from '../lib/suggest'
import { NotStated } from './common'

const SUGGEST_SHOWN = 12

function Place({ ix }: { ix: IxIndexEntry }) {
  return (
    <span className="muted">
      {ix.city ?? <NotStated />}, {ix.country ?? <NotStated />}
    </span>
  )
}

export function IxPicker({
  index,
  selected,
  onChange,
}: {
  index: IxIndexEntry[]
  selected: number[]
  onChange: (ids: number[]) => void
}) {
  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(false)
  const byId = useMemo(() => new Map(index.map((e) => [e.id, e])), [index])
  const results = useMemo(
    () => searchIndex(index, query).filter((e) => !selected.includes(e.id)),
    [index, query, selected],
  )
  const suggestions = useMemo(() => metroSuggestions(index, selected), [index, selected])
  const shown = showAll ? suggestions : suggestions.slice(0, SUGGEST_SHOWN)

  const add = (id: number) => {
    if (!selected.includes(id)) onChange([...selected, id])
  }
  const remove = (id: number) => onChange(selected.filter((x) => x !== id))

  return (
    <section className="picker" aria-label="IX picker">
      <div className="picker-row">
        <input
          type="search"
          className="input picker-search"
          placeholder="Search IX by name, city or country…"
          aria-label="Search IXs"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) {
              add(results[0].id)
              setQuery('')
            } else if (e.key === 'Escape') setQuery('')
          }}
        />
        {selected.length > 0 && (
          <button type="button" className="btn btn-small" onClick={() => onChange([])}>
            Clear all
          </button>
        )}
      </div>

      {query.trim() !== '' && (
        <ul className="results" aria-label="Search results">
          {results.length === 0 && <li className="muted">No IX matches “{query.trim()}”.</li>}
          {results.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                className="result"
                onClick={() => {
                  add(e.id)
                  setQuery('')
                }}
              >
                <span className="result-name">{e.name}</span>
                <Place ix={e} />
                <span className="num muted">{fmtInt(e.net_count)} members</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected.length > 0 && (
        <ul className="chips" aria-label="Selected IXs">
          {selected.map((id, i) => {
            const e = byId.get(id)
            return (
              <li key={id} className="chip">
                <span className="chip-ord num">{i + 1}</span>
                <span>{e?.name ?? `IX ${id}`}</span>
                {e && <span className="num muted">{fmtInt(e.net_count)}</span>}
                <button
                  type="button"
                  className="chip-x"
                  aria-label={`Remove ${e?.name ?? `IX ${id}`}`}
                  onClick={() => remove(id)}
                >
                  ×
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {selected.length > 0 && suggestions.length > 0 && (
        <div className="suggestions">
          <div className="muted small">
            Same metro (exact city + country, or a shared PeeringDB campus):
          </div>
          <ul aria-label="Suggestions">
            {shown.map((s) => (
              <li key={s.ix.id}>
                <button type="button" className="suggestion" onClick={() => add(s.ix.id)}>
                  + {s.ix.name} <span className="num muted">{fmtInt(s.ix.net_count)}</span>
                </button>{' '}
                <span className="reason">{s.reasons.map(reasonLabel).join(' · ')}</span>
              </li>
            ))}
          </ul>
          {suggestions.length > SUGGEST_SHOWN && (
            <button type="button" className="btn-link small" onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Show fewer' : `Show all ${suggestions.length}`}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
