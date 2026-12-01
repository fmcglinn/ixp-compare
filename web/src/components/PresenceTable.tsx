// Networks against the selected IXs, matched by ASN only. The rows are the caller's: the
// union of the IXs' members on the Overlap tab, the networks of the picked facilities on Facility peers.
// TanStack Table v9: sorting + client pagination. Text / presence filters are applied to the
// data before it reaches the table, so the table only sorts and pages.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  createColumnHelper,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_text,
  tableFeatures,
  useTable,
  type ColumnDef,
  type PaginationState,
  type SortingState,
} from '@tanstack/react-table'
import type { IxDetail, NetsFile } from '../data/types'
import type { CsvCell } from '../lib/csv'
import { fmtInt, fmtSpeed } from '../lib/format'
import { fieldKeys, NOT_STATED } from '../lib/metrics'
import type { IxPresence, PresenceRow } from '../lib/overlap'
import { AsnLink, CsvButton, IxHead, NotStated, ScrollBox, SectionHead } from './common'
import { PeerDetail } from './PeerDetail'
import { useIxOrdinal } from '../lib/ixOrderContext'
import { ixFilterKey, NO_PRESENCE_FILTER, setFilterKey, type PresenceFilter } from '../lib/overlap'

const features = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { text: sortFn_text },
})

export interface PresenceData {
  asn: number
  /** null while nets.json is loading. */
  name: string | null
  type: string | null
  policy: string | null
  presentCount: number
  perIx: Map<number, IxPresence | null>
}


/** A named set of ASNs shown as its own yes/no column, such as the networks in one facility. */
export interface AsnSet {
  /** Unique among the sets given. */
  key: string
  /** Short column heading. */
  label: string
  /** Full name, for the heading's tooltip, the filter menu and the CSV heading. */
  name: string
  /** A short mark, such as a facility's letter, shown before the label and the name. */
  mark?: string
  asns: ReadonlySet<number>
}

const NO_SETS: AsnSet[] = []

/** Something rows can be filtered on: an extra ASN set or a selected IX. */
interface Target {
  key: string
  name: string
  mark?: string
  kind: 'set' | 'ix'
  has: (r: PresenceData) => boolean
}

const helper = createColumnHelper<typeof features, PresenceData>()

function presenceText(p: IxPresence): string {
  return `${p.ports}× · ${fmtSpeed(p.totalSpeed)}`
}

/**
 * Where a network's IX presence is shown: 'ports' gives each IX a column with the network's
 * ports and their speed; 'panel' has no IX columns, and the details open from the network's name.
 */
export type IxCellMode = 'ports' | 'panel'

/**
 * `showPresent`: the "Present" column is shown only when its value can vary between rows.
 * `netDetails`: the Type and Policy columns.
 */
function buildColumns(
  ixs: IxDetail[],
  ords: number[],
  showPresent: boolean,
  sets: AsnSet[],
  netDetails: boolean,
  ixCells: IxCellMode,
): ColumnDef<typeof features, PresenceData, any>[] {
  const present = helper.accessor('presentCount', {
    // Next to set columns, "Present" alone would not say it counts IXs.
    header: sets.length > 0 ? 'At IXs' : 'Present',
    sortDescFirst: true,
    cell: (c) => `${c.getValue()}/${ixs.length}`,
    meta: { numeric: true },
  })
  return [
    helper.accessor('asn', {
      header: 'ASN',
      cell: (c) => <AsnLink asn={c.getValue()} />,
      meta: { numeric: true, pin: 'pin-asn' },
    }),
    helper.accessor((r) => r.name ?? '', {
      id: 'name',
      header: 'Name',
      sortFn: 'text',
      cell: (c) => {
        const r = c.row.original
        if (r.name === null) return <span className="muted">Loading…</span>
        return ixCells === 'panel' ? (
          <PeerDetail asn={r.asn} name={r.name} ixs={ixs} ords={ords} perIx={r.perIx} />
        ) : (
          r.name
        )
      },
      meta: { pin: 'pin-name' },
    }),
    ...sets.map((set) =>
      helper.accessor((r) => (set.asns.has(r.asn) ? 1 : 0), {
        id: `set-${set.key}`,
        // Capped width like an IX heading; the full name is on hover.
        header: () => (
          <span className="ix-head-wrap">
            {set.mark !== undefined && <span className="fac-slot">{set.mark}</span>}
            <span className="ix-head" title={set.name}>
              {set.label}
            </span>
          </span>
        ),
        sortDescFirst: true,
        cell: (c) => (
          <>
            {set.mark !== undefined ? (
              // The facility's square badge, with a tick when the network is in it and a cross when not.
              <span className={c.getValue() ? 'fac-slot' : 'fac-slot empty'} aria-hidden="true">
                {c.getValue() ? '✓' : '✕'}
              </span>
            ) : (
              <span className={c.getValue() ? 'ix-dot set-dot' : 'ix-dot empty'} />
            )}
            <span className="sr-only">{c.getValue() ? 'Yes' : 'No'}</span>
          </>
        ),
        meta: { dot: true },
      }),
    ),
    ...(netDetails
      ? [
          helper.accessor((r) => r.type ?? '', {
            id: 'type',
            header: 'Type',
            sortFn: 'text',
            cell: (c) => cellText(c.row.original.type),
          }),
          helper.accessor((r) => r.policy ?? '', {
            id: 'policy',
            header: 'Policy',
            sortFn: 'text',
            cell: (c) => cellText(c.row.original.policy),
          }),
        ]
      : []),
    ...(showPresent ? [present] : []),
    ...(ixCells === 'panel' ? [] : ixs).map((ix, i) =>
      helper.accessor((r) => r.perIx.get(ix.id)?.totalSpeed, {
        id: `ix-${ix.id}`,
        header: () => (
          <IxHead name={ix.name} ordinal={ords[i]}>
            {ix.name}
          </IxHead>
        ),
        sortUndefined: 'last',
        sortDescFirst: true,
        cell: (c) => {
          const p = c.row.original.perIx.get(ix.id)
          return p ? presenceText(p) : <span className="muted">—</span>
        },
        meta: { numeric: true },
      }),
    ),
  ]
}

function cellText(v: string | null) {
  if (v === null) return <span className="muted">Loading…</span>
  return v === NOT_STATED ? <NotStated /> : v
}

function toPresenceData(rows: PresenceRow[], nets: NetsFile | null): PresenceData[] {
  return rows.map((r) => {
    const info = nets?.[String(r.asn)]
    return {
      asn: r.asn,
      name: nets ? (info?.n ?? NOT_STATED) : null,
      type: nets ? fieldKeys(info, 't').join(', ') : null,
      policy: nets ? fieldKeys(info, 'p')[0] : null,
      presentCount: r.presentCount,
      perIx: r.perIx,
    }
  })
}

function applyFilters(data: PresenceData[], text: string, f: PresenceFilter, targets: Target[]): PresenceData[] {
  const q = text.trim().toLowerCase().replace(/^as(?=\d)/, '')
  let out = data
  if (q) out = out.filter((r) => String(r.asn).includes(q) || (r.name ?? '').toLowerCase().includes(q))
  const at = targets.filter((t) => f.at.has(t.key))
  const notAt = targets.filter((t) => f.notAt.has(t.key))
  if (at.length || notAt.length)
    out = out.filter((r) => at.every((t) => t.has(r)) && notAt.every((t) => !t.has(r)))
  return out
}

/** Checkbox wording. An IX has members; a set (a facility) just has networks in it. */
const tickLabel = (t: Target, which: 'at' | 'notAt') =>
  t.kind === 'ix' ? (which === 'at' ? 'Member at' : 'Not at') : which === 'at' ? 'In' : 'Not in'

/** A checkbox that can also show "some ticked", which has no HTML attribute. */
function TriCheckbox({
  checked,
  mixed,
  label,
  onChange,
}: {
  checked: boolean
  mixed: boolean
  label: string
  onChange: (checked: boolean) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = mixed
  }, [mixed])
  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label={label}
      aria-checked={mixed ? 'mixed' : checked}
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
    />
  )
}

/** One menu per kind of target: the IXs, or the extra sets. Its count and Clear cover only its own. */
function PresenceFilterMenu({
  menuId,
  targets,
  label,
  noun,
  nounPlural,
  filter,
  onToggle,
  onSetAll,
  onClear,
}: {
  menuId: string
  targets: Target[]
  label: string
  /** Heading of the first column: what each row is. */
  noun: string
  nounPlural: string
  filter: PresenceFilter
  onToggle: (which: 'at' | 'notAt', key: string, checked: boolean) => void
  /** Tick (or untick) one column for every row of this menu. */
  onSetAll: (which: 'at' | 'notAt', keys: string[], checked: boolean) => void
  onClear: (keys: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  const active = targets.filter((t) => filter.at.has(t.key) || filter.notAt.has(t.key)).length
  const kind = targets[0]?.kind ?? 'ix'
  const colLabel = (which: 'at' | 'notAt') =>
    kind === 'ix' ? (which === 'at' ? 'Member at' : 'Not at') : which === 'at' ? 'In' : 'Not in'
  const keys = targets.map((t) => t.key)
  const tickedIn = (which: 'at' | 'notAt') => keys.filter((k) => filter[which].has(k)).length
  return (
    <div className="popover-wrap" ref={ref}>
      <button
        type="button"
        className={`btn${active ? ' btn-active' : ''}`}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen(!open)}
      >
        {label}{active ? ` (${active})` : ''} ▾
      </button>
      {open && (
        <div id={menuId} className="popover" role="group" aria-label={label}>
          <table className="presence-grid">
            <thead>
              <tr>
                <th scope="col">{noun}</th>
                <th scope="col">{colLabel('at')}</th>
                <th scope="col">{colLabel('notAt')}</th>
              </tr>
            </thead>
            <tbody>
              <tr className="presence-all">
                <th scope="row">All</th>
                {(['at', 'notAt'] as const).map((which) => {
                  const n = tickedIn(which)
                  return (
                    <td key={which}>
                      <TriCheckbox
                        label={`All ${nounPlural}: ${colLabel(which)}`}
                        checked={n === keys.length}
                        mixed={n > 0 && n < keys.length}
                        onChange={(checked) => onSetAll(which, keys, checked)}
                      />
                    </td>
                  )
                })}
              </tr>
              {targets.map((t) => (
                <tr key={t.key}>
                  <th scope="row" title={t.name}>
                    {t.mark !== undefined && <><span className="fac-slot">{t.mark}</span> </>}
                    {t.name}
                  </th>
                  {(['at', 'notAt'] as const).map((which) => (
                    <td key={which}>
                      <input
                        type="checkbox"
                        aria-label={`${tickLabel(t, which)} ${t.name}`}
                        checked={filter[which].has(t.key)}
                        onChange={(e) => onToggle(which, t.key, e.target.checked)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="popover-foot">
            <button
              type="button"
              className="btn-link small"
              onClick={() => onClear(targets.map((t) => t.key))}
              disabled={!active}
            >
              Clear
            </button>
            <button type="button" className="btn btn-small" onClick={() => setOpen(false)}>
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Keeps the active presence filter visible while the menu is closed. */
function PresenceSummary({
  targets,
  filter,
  onClear,
}: {
  targets: Target[]
  filter: PresenceFilter
  onClear: () => void
}) {
  if (!filter.at.size && !filter.notAt.size) return null
  // Worded per kind, as the menus are: a network is in a facility, and a member at an IX.
  const words = { set: { at: 'in', notAt: 'not in' }, ix: { at: 'member at', notAt: 'not at' } } as const
  const parts = (['at', 'notAt'] as const).flatMap((which) =>
    (['set', 'ix'] as const).flatMap((kind) => {
      const ts = targets.filter((t) => t.kind === kind && filter[which].has(t.key))
      return ts.length ? [{ key: `${which}-${kind}`, words: words[kind][which], names: ts.map((t) => t.name).join(', ') }] : []
    }),
  )
  return (
    <p className="small presence-summary">
      {parts.map((p, i) => (
        <span key={p.key}>
          {i > 0 && ' · '}
          {i === 0 ? p.words[0].toUpperCase() + p.words.slice(1) : p.words} <strong>{p.names}</strong>
        </span>
      ))}{' '}
      <button type="button" className="btn-link small" onClick={onClear}>
        Clear
      </button>
    </p>
  )
}

interface ColMeta {
  numeric?: boolean
  /** A yes/no dot column. */
  dot?: boolean
  /** Sticky-left class: ASN and Name stay in view while the IX columns scroll (see index.css). */
  pin?: 'pin-asn' | 'pin-name'
}

function cellClass(meta: unknown): string | undefined {
  const m = (meta ?? {}) as ColMeta
  return [m.numeric && 'num', m.dot && 'dot-col', m.pin].filter(Boolean).join(' ') || undefined
}

const sortMark = { asc: ' ▲', desc: ' ▼' } as const

export function PresenceTable({
  ixs,
  rows,
  nets,
  sets = NO_SETS,
  title,
  csvKind = 'presence',
  setNoun = 'Set',
  setNounPlural = `${setNoun}s`,
  filter: givenFilter,
  onFilterChange,
  netDetails = true,
  ixCells = 'ports',
}: {
  ixs: IxDetail[]
  rows: PresenceRow[]
  nets: NetsFile | null
  /** Extra yes/no columns, also offered in the filter menu and written to the CSV. */
  sets?: AsnSet[]
  /** Section heading. Defaults to the member count. */
  title?: ReactNode
  csvKind?: string
  /** What each extra set is, as the heading of its filter menu ("Filter by <noun>"). */
  setNoun?: string
  setNounPlural?: string
  /** Give both to set the presence filter from outside the table; otherwise it keeps its own. */
  filter?: PresenceFilter
  onFilterChange?: (f: PresenceFilter) => void
  /** Show each network's stated type and policy, in the table and the CSV. */
  netDetails?: boolean
  ixCells?: IxCellMode
}) {
  const [ownSel, setOwnSel] = useState<PresenceFilter>(NO_PRESENCE_FILTER)
  const sel = givenFilter ?? ownSel
  const onSelChange = onFilterChange ?? setOwnSel
  const [text, setText] = useState('')
  const { at: atSel, notAt: notAtSel } = sel
  const [sorting, setSorting] = useState<SortingState>([])
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 50 })

  const targets = useMemo<Target[]>(
    () => [
      ...sets.map((s): Target => ({ key: setFilterKey(s.key), name: s.name, mark: s.mark, kind: 'set', has: (r) => s.asns.has(r.asn) })),
      ...ixs.map((ix): Target => ({ key: ixFilterKey(ix.id), name: ix.name, kind: 'ix', has: (r) => !!r.perIx.get(ix.id) })),
    ],
    [sets, ixs],
  )
  // Ignore ticks for IXs (or sets) that have since been removed.
  const filter = useMemo<PresenceFilter>(() => {
    const keys = new Set(targets.map((t) => t.key))
    return {
      at: new Set([...atSel].filter((k) => keys.has(k))),
      notAt: new Set([...notAtSel].filter((k) => keys.has(k))),
    }
  }, [targets, atSel, notAtSel])
  // "Present" is constant once every IX is ticked one way or the other.
  const ixTicked = targets.filter((t) => t.kind === 'ix' && (filter.at.has(t.key) || filter.notAt.has(t.key))).length
  // Without IX columns it is the table's only IX figure, so it shows from one IX on.
  const showPresent = ixs.length > (ixCells === 'panel' ? 0 : 1) && ixTicked < ixs.length
  const ordOf = useIxOrdinal(ixs)
  const ordKey = ixs.map((ix) => ordOf(ix.id)).join(',')
  const columns = useMemo(
    () => buildColumns(ixs, ordKey ? ordKey.split(',').map(Number) : [], showPresent, sets, netDetails, ixCells),
    [ixs, ordKey, showPresent, sets, netDetails, ixCells],
  )
  // Whenever the filter changes (menu or Clear): back to page 1, and drop a
  // "Present" sort once that column is hidden. Adjusted during render, not in an effect.
  const selKey = `${[...filter.at].join(',')}|${[...filter.notAt].join(',')}`
  const [seenSel, setSeenSel] = useState(selKey)
  if (seenSel !== selKey) {
    setSeenSel(selKey)
    setPagination((p) => ({ ...p, pageIndex: 0 }))
    if (!showPresent) setSorting((st) => st.filter((x) => x.id !== 'presentCount'))
  }
  const all = useMemo(() => toPresenceData(rows, nets), [rows, nets])
  const data = useMemo(() => applyFilters(all, text, filter, targets), [all, text, filter, targets])

  const toggle = (which: 'at' | 'notAt', id: string, checked: boolean) => {
    const at = new Set(filter.at)
    const notAt = new Set(filter.notAt)
    const [mine, other] = which === 'at' ? [at, notAt] : [notAt, at]
    if (checked) {
      mine.add(id)
      other.delete(id) // "at" and "not at" the same IX or set can't both hold
    } else mine.delete(id)
    onSelChange({ at, notAt })
  }
  const clearPresence = () => onSelChange(NO_PRESENCE_FILTER)
  const setAll = (which: 'at' | 'notAt', keys: string[], checked: boolean) => {
    const at = new Set(filter.at)
    const notAt = new Set(filter.notAt)
    const [mine, other] = which === 'at' ? [at, notAt] : [notAt, at]
    for (const k of keys) {
      if (checked) {
        mine.add(k)
        other.delete(k)
      } else mine.delete(k)
    }
    onSelChange({ at, notAt })
  }
  const clearKeys = (keys: string[]) => {
    const drop = new Set(keys)
    onSelChange({
      at: new Set([...filter.at].filter((k) => !drop.has(k))),
      notAt: new Set([...filter.notAt].filter((k) => !drop.has(k))),
    })
  }
  const setTargets = targets.filter((t) => t.kind === 'set')
  const ixTargets = targets.filter((t) => t.kind === 'ix')

  const table = useTable({
    features,
    columns,
    data,
    state: { sorting, pagination },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    getRowId: (r) => String(r.asn),
  })

  const ids = ixs.map((ix) => ix.id)
  const csvRows = (): CsvCell[][] =>
    table.getPrePaginatedRowModel().rows.map(({ original: r }) => [
      r.asn,
      r.name,
      ...(netDetails ? [r.type, r.policy] : []),
      ...sets.map((s) => (s.asns.has(r.asn) ? 'yes' : 'no')),
      r.presentCount,
      ...ixs.flatMap((ix) => {
        const p = r.perIx.get(ix.id)
        return p ? [p.ports, p.totalSpeed] : [0, null]
      }),
    ])

  const pageCount = table.getPageCount()
  const total = data.length

  return (
    <section>
      <SectionHead title={title ?? `Members (${fmtInt(rows.length)} distinct ASNs)`}>
        <CsvButton
          kind={csvKind}
          ixIds={ids}
          headers={[
            'ASN',
            'Name',
            ...(netDetails ? ['Type', 'Policy'] : []),
            ...sets.map((s) => s.name),
            'Present count',
            ...ixs.flatMap((ix) => [`${ix.name} ports`, `${ix.name} total Mbps`]),
          ]}
          rows={csvRows}
          label="CSV (filtered)"
        />
      </SectionHead>
      <div className="filters">
        <input
          type="search"
          className="input"
          placeholder="Filter by ASN or name…"
          aria-label={`Filter ${sets.length > 0 ? 'networks' : 'members'} by ASN or name`}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setPagination((p) => ({ ...p, pageIndex: 0 }))
          }}
        />
        {setTargets.length > 1 && (
          <PresenceFilterMenu
            menuId="presence-filter-sets"
            targets={setTargets}
            label={`Filter by ${setNoun.toLowerCase()}`}
            noun={setNoun}
            nounPlural={setNounPlural.toLowerCase()}
            filter={filter}
            onToggle={toggle}
            onSetAll={setAll}
            onClear={clearKeys}
          />
        )}
        {/* Every row is a member when the rows are one IX's members, so one IX alone has nothing to filter. */}
        {ixTargets.length > (sets.length > 0 ? 0 : 1) && (
          <PresenceFilterMenu
            menuId="presence-filter-ixs"
            targets={ixTargets}
            label="Filter by IX"
            noun="IX"
            nounPlural="IXs"
            filter={filter}
            onToggle={toggle}
            onSetAll={setAll}
            onClear={clearKeys}
          />
        )}
        <span className="muted small num">{fmtInt(total)} shown</span>
      </div>
      {targets.length > 1 && <PresenceSummary targets={targets} filter={filter} onClear={clearPresence} />}
      <p className="note">
        {ixs.length > 0 &&
          (ixCells === 'panel'
            ? "Select a network's name for its ports at each IX. "
            : 'Per-IX cells: number of ports × their combined speed. ')}
        {netDetails && 'Type and policy are as each network states in PeeringDB.'}
      </p>
      <ScrollBox>
        <table className="grid members">
          <thead>
            {table.getHeaderGroups().map((g) => (
              <tr key={g.id}>
                {g.headers.map((h) => {
                  const sorted = h.column.getIsSorted()
                  const cls = cellClass(h.column.columnDef.meta)
                  return (
                    <th
                      key={h.id}
                      scope="col"
                      className={cls}
                      aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'}
                    >
                      <button type="button" className="th-sort" onClick={h.column.getToggleSortingHandler()}>
                        <table.FlexRender header={h} />
                        {sorted ? sortMark[sorted] : ''}
                      </button>
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id}>
                {row.getAllCells().map((cell) => {
                  const cls = cellClass(cell.column.columnDef.meta)
                  const pinnedName = cell.column.id === 'name' ? cell.row.original.name ?? undefined : undefined
                  return (
                    <td key={cell.id} className={cls} title={pinnedName}>
                      <table.FlexRender cell={cell} />
                    </td>
                  )
                })}
              </tr>
            ))}
            {total === 0 && (
              <tr>
                <td colSpan={columns.length} className="muted">
                  No networks match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </ScrollBox>
      <div className="pager">
        <button type="button" className="btn btn-small" onClick={() => table.firstPage()} disabled={!table.getCanPreviousPage()}>
          «
        </button>
        <button type="button" className="btn btn-small" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>
          ‹ Prev
        </button>
        <span className="num small">
          Page {pagination.pageIndex + 1} of {Math.max(pageCount, 1)}
        </span>
        <button type="button" className="btn btn-small" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>
          Next ›
        </button>
        <button type="button" className="btn btn-small" onClick={() => table.lastPage()} disabled={!table.getCanNextPage()}>
          »
        </button>
        <select
          className="input"
          aria-label="Rows per page"
          value={pagination.pageSize}
          onChange={(e) => table.setPageSize(Number(e.target.value))}
        >
          {[25, 50, 100, 250].map((n) => (
            <option key={n} value={n}>
              {n} / page
            </option>
          ))}
        </select>
      </div>
    </section>
  )
}
