import { useMemo, useState } from 'react'
import type { FacEntry } from '../data/types'
import { facSlot, searchFacs } from '../lib/facPeers'
import { countOf, pdbFacUrl } from '../lib/format'
import { ExtLink, Stated } from './common'

/** Search every PeeringDB facility and pick the ones to compare. Each gets a letter, in the order picked. */
export function FacPicker({
  facs,
  selected,
  onChange,
}: {
  facs: FacEntry[]
  selected: number[]
  onChange: (ids: number[]) => void
}) {
  const [query, setQuery] = useState('')
  const byId = useMemo(() => new Map(facs.map((f) => [f.id, f])), [facs])
  const results = useMemo(
    () => searchFacs(facs, query).filter((f) => !selected.includes(f.id)),
    [facs, query, selected],
  )
  const add = (id: number) => {
    if (!selected.includes(id)) onChange([...selected, id])
    setQuery('')
  }

  return (
    <div className="picker" role="group" aria-label="Facility picker">
      <div className="picker-row">
        <input
          type="search"
          className="input picker-search"
          placeholder="Search facility by name, city, country or operator…"
          aria-label="Search facilities"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) add(results[0].id)
            else if (e.key === 'Escape') setQuery('')
          }}
        />
        {selected.length > 0 && (
          <button type="button" className="btn btn-small" onClick={() => onChange([])}>
            Clear facilities
          </button>
        )}
      </div>

      {query.trim() !== '' && (
        <ul className="results" aria-label="Facility search results">
          {results.length === 0 && <li className="muted">No facility matches “{query.trim()}”.</li>}
          {results.map((f) => (
            <li key={f.id}>
              <button type="button" className="result" onClick={() => add(f.id)}>
                <span className="result-name">{f.name}</span>
                <span className="muted">
                  <Stated value={f.city} />, <Stated value={f.country} /> · <Stated value={f.org} />
                </span>
                <span className="num muted">{countOf(f.asns.length, 'network', 'networks')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected.length > 0 && (
        <ul className="chips" aria-label="Selected facilities">
          {selected.map((id, i) => {
            const f = byId.get(id)
            const name = f?.name ?? `Facility ${id}`
            return (
              <li key={id} className="chip">
                <span className="fac-slot">{facSlot(i)}</span>
                {f ? <ExtLink href={pdbFacUrl(id)}>{name}</ExtLink> : <span>{name}</span>}
                {f && <span className="num muted">{countOf(f.asns.length, 'network', 'networks')}</span>}
                <button
                  type="button"
                  className="chip-x"
                  aria-label={`Remove ${name}`}
                  onClick={() => onChange(selected.filter((x) => x !== id))}
                >
                  ×
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
