import { useMemo, useState, type ReactNode } from 'react'
import type { FacIndexEntry, IxDetail } from '../data/types'
import { facMetroSuggestions, facSlot, ixFacSuggestions, searchFacs } from '../lib/facPeers'
import { countOf, fmtInt, pdbFacUrl } from '../lib/format'
import { reasonLabel } from '../lib/suggest'
import { MAX_FACS } from '../lib/urlState'
import { ExtLink, Stated } from './common'

/** A collapsible list of facilities to add, each with the reason it is suggested. */
function SuggestionGroup({
  label,
  rule,
  listLabel,
  items,
  onAdd,
}: {
  /** Shown after the count, e.g. "in the same metro". */
  label: string
  /** The rule, in brackets after the link. */
  rule: ReactNode
  listLabel: string
  items: { fac: FacIndexEntry; why: string }[]
  onAdd: (id: number) => void
}) {
  const [open, setOpen] = useState(false)
  if (items.length === 0) return null
  return (
    <div className="suggestions">
      <button type="button" className="btn-link small" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? '▾' : '▸'} {fmtInt(items.length)} more facilit{items.length === 1 ? 'y' : 'ies'} {label}
      </button>{' '}
      <span className="muted small">({rule})</span>
      {open && (
        <ul aria-label={listLabel}>
          {items.map(({ fac, why }) => (
            <li key={fac.id}>
              <button type="button" className="suggestion" title={why} onClick={() => onAdd(fac.id)}>
                + {fac.name} <span className="num muted">{fmtInt(fac.net_count)}</span>
              </button>
              <span className="sr-only"> ({why})</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Search every PeeringDB facility and pick the ones to compare. Each gets a letter, in the order picked. */
export function FacPicker({
  facs,
  ixs = [],
  selected,
  onChange,
}: {
  facs: FacIndexEntry[]
  /** The selected IXs: their facilities are offered as suggestions. */
  ixs?: IxDetail[]
  selected: number[]
  onChange: (ids: number[]) => void
}) {
  const [query, setQuery] = useState('')
  const metro = useMemo(
    () =>
      selected.length === 0
        ? []
        : facMetroSuggestions(facs, selected).map((s) => ({ fac: s.fac, why: s.reasons.map(reasonLabel).join(' · ') })),
    [facs, selected],
  )
  const ofIxs = useMemo(() => {
    const ixName = new Map(ixs.map((ix) => [ix.id, ix.name]))
    return ixFacSuggestions(facs, ixs, selected).map((s) => ({
      fac: s.fac,
      why: `listed by ${s.ixIds.map((id) => ixName.get(id)).join(', ')}`,
    }))
  }, [facs, ixs, selected])
  const ixNames = ixs.map((ix) => ix.name).join(', ')
  const byId = useMemo(() => new Map(facs.map((f) => [f.id, f])), [facs])
  const results = useMemo(
    () => searchFacs(facs, query).filter((f) => !selected.includes(f.id)),
    [facs, query, selected],
  )
  const full = selected.length >= MAX_FACS
  const add = (id: number) => {
    if (!full && !selected.includes(id)) onChange([...selected, id])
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
          disabled={full}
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

      {full && (
        <p className="muted small" role="status">
          {MAX_FACS} facilities selected, the most that can be compared at once. Remove one to add another.
        </p>
      )}

      {!full && query.trim() !== '' && (
        <ul className="results" aria-label="Facility search results">
          {results.length === 0 && <li className="muted">No facility matches “{query.trim()}”.</li>}
          {results.map((f) => (
            <li key={f.id}>
              <button type="button" className="result" onClick={() => add(f.id)}>
                <span className="result-name">{f.name}</span>
                <span className="muted">
                  <Stated value={f.city} />, <Stated value={f.country} /> · <Stated value={f.org} />
                </span>
                <span className="num muted">{countOf(f.net_count, 'network', 'networks')}</span>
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
                {f && <span className="num muted">{countOf(f.net_count, 'network', 'networks')}</span>}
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

      <SuggestionGroup
        label="in the same metro"
        rule="exact city + country, or a shared PeeringDB campus"
        listLabel="Facility suggestions"
        items={full ? [] : metro}
        onAdd={add}
      />
      <SuggestionGroup
        label={ixs.length === 1 ? `listed by ${ixNames}` : 'listed by the selected IXs'}
        rule={
          ixs.length === 1
            ? 'as PeeringDB lists them; an IX can span several cities'
            : `${ixNames}, as PeeringDB lists them; an IX can span several cities`
        }
        listLabel="Facilities of the selected IXs"
        items={full ? [] : ofIxs}
        onAdd={add}
      />
    </div>
  )
}
