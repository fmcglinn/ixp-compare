// Union of members across the selected IXs, matched by ASN only.
// TanStack Table v9: sorting + client pagination. Text / presence filters are applied to the
// data before it reaches the table, so the table only sorts and pages.
import { useEffect, useMemo, useRef, useState } from 'react'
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
import { useIxOrdinal } from '../lib/ixOrderContext'
import { NO_PRESENCE_FILTER, type PresenceFilter } from '../lib/overlap'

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


const helper = createColumnHelper<typeof features, PresenceData>()

function presenceText(p: IxPresence): string {
  return `${p.ports}× · ${fmtSpeed(p.totalSpeed)}`
}

/** `showPresent`: the "Present" column is shown only when its value can vary between rows. */
function buildColumns(ixs: IxDetail[], ords: number[], showPresent: boolean): ColumnDef<typeof features, PresenceData, any>[] {
  const present = helper.accessor('presentCount', {
    header: 'Present',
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
      cell: (c) => (c.row.original.name === null ? <span className="muted">Loading…</span> : c.getValue()),
      meta: { pin: 'pin-name' },
    }),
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
    ...(showPresent ? [present] : []),
    ...ixs.map((ix, i) =>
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

function applyFilters(data: PresenceData[], text: string, f: PresenceFilter): PresenceData[] {
  const q = text.trim().toLowerCase().replace(/^as(?=\d)/, '')
  let out = data
  if (q) out = out.filter((r) => String(r.asn).includes(q) || (r.name ?? '').toLowerCase().includes(q))
  if (f.at.size || f.notAt.size)
    out = out.filter(
      (r) => [...f.at].every((id) => r.perIx.get(id)) && [...f.notAt].every((id) => !r.perIx.get(id)),
    )
  return out
}

function PresenceFilterMenu({
  ixs,
  filter,
  onToggle,
  onClear,
}: {
  ixs: IxDetail[]
  filter: PresenceFilter
  onToggle: (which: 'at' | 'notAt', id: number, checked: boolean) => void
  onClear: () => void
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
  const active = filter.at.size + filter.notAt.size
  return (
    <div className="popover-wrap" ref={ref}>
      <button
        type="button"
        className={`btn${active ? ' btn-active' : ''}`}
        aria-expanded={open}
        aria-controls="presence-filter"
        onClick={() => setOpen(!open)}
      >
        Filter by IX{active ? ` (${active})` : ''} ▾
      </button>
      {open && (
        <div id="presence-filter" className="popover" role="group" aria-label="Filter by presence">
          <table className="presence-grid">
            <thead>
              <tr>
                <th scope="col">IX</th>
                <th scope="col">Member at</th>
                <th scope="col">Not at</th>
              </tr>
            </thead>
            <tbody>
              {ixs.map((ix) => (
                <tr key={ix.id}>
                  <th scope="row">{ix.name}</th>
                  {(['at', 'notAt'] as const).map((which) => (
                    <td key={which}>
                      <input
                        type="checkbox"
                        aria-label={`${which === 'at' ? 'Member at' : 'Not at'} ${ix.name}`}
                        checked={filter[which].has(ix.id)}
                        onChange={(e) => onToggle(which, ix.id, e.target.checked)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="popover-foot">
            <button type="button" className="btn-link small" onClick={onClear} disabled={!active}>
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

/** Keeps the active IX filter visible while the menu is closed. */
function PresenceSummary({
  ixs,
  filter,
  onClear,
}: {
  ixs: IxDetail[]
  filter: PresenceFilter
  onClear: () => void
}) {
  if (!filter.at.size && !filter.notAt.size) return null
  const names = (set: ReadonlySet<number>) =>
    ixs.filter((ix) => set.has(ix.id)).map((ix) => ix.name).join(', ')
  return (
    <p className="small presence-summary">
      {filter.at.size > 0 && (
        <>
          Member at <strong>{names(filter.at)}</strong>
        </>
      )}
      {filter.at.size > 0 && filter.notAt.size > 0 && ' · '}
      {filter.notAt.size > 0 && (
        <>
          not at <strong>{names(filter.notAt)}</strong>
        </>
      )}{' '}
      <button type="button" className="btn-link small" onClick={onClear}>
        Clear
      </button>
    </p>
  )
}

interface ColMeta {
  numeric?: boolean
  /** Sticky-left class: ASN and Name stay in view while the IX columns scroll (see index.css). */
  pin?: 'pin-asn' | 'pin-name'
}

function cellClass(meta: unknown): string | undefined {
  const m = (meta ?? {}) as ColMeta
  return [m.numeric && 'num', m.pin].filter(Boolean).join(' ') || undefined
}

const sortMark = { asc: ' ▲', desc: ' ▼' } as const

/** The presence filter is controlled by the parent, so other views (the UpSet plot) can set it. */
export function PresenceTable({
  ixs,
  rows,
  nets,
  sel,
  onSelChange,
}: {
  ixs: IxDetail[]
  rows: PresenceRow[]
  nets: NetsFile | null
  sel: PresenceFilter
  onSelChange: (sel: PresenceFilter) => void
}) {
  const [text, setText] = useState('')
  const { at: atSel, notAt: notAtSel } = sel
  const [sorting, setSorting] = useState<SortingState>([])
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 50 })

  // Ignore ticks for IXs that have since been removed from the selection.
  const filter = useMemo<PresenceFilter>(() => {
    const ids = new Set(ixs.map((ix) => ix.id))
    return {
      at: new Set([...atSel].filter((id) => ids.has(id))),
      notAt: new Set([...notAtSel].filter((id) => ids.has(id))),
    }
  }, [ixs, atSel, notAtSel])
  // "Present" is constant once every IX is ticked one way or the other.
  const showPresent = ixs.length > 1 && filter.at.size + filter.notAt.size < ixs.length
  const ordOf = useIxOrdinal(ixs)
  const ordKey = ixs.map((ix) => ordOf(ix.id)).join(',')
  const columns = useMemo(
    () => buildColumns(ixs, ordKey.split(',').map(Number), showPresent),
    [ixs, ordKey, showPresent],
  )
  // Whoever changed the filter (menu, Clear, or the UpSet plot): back to page 1, and drop a
  // "Present" sort once that column is hidden. Adjusted during render, not in an effect.
  const selKey = `${[...filter.at].join(',')}|${[...filter.notAt].join(',')}`
  const [seenSel, setSeenSel] = useState(selKey)
  if (seenSel !== selKey) {
    setSeenSel(selKey)
    setPagination((p) => ({ ...p, pageIndex: 0 }))
    if (!showPresent) setSorting((st) => st.filter((x) => x.id !== 'presentCount'))
  }
  const all = useMemo(() => toPresenceData(rows, nets), [rows, nets])
  const data = useMemo(() => applyFilters(all, text, filter), [all, text, filter])

  const toggle = (which: 'at' | 'notAt', id: number, checked: boolean) => {
    const at = new Set(filter.at)
    const notAt = new Set(filter.notAt)
    const [mine, other] = which === 'at' ? [at, notAt] : [notAt, at]
    if (checked) {
      mine.add(id)
      other.delete(id) // "member at" and "not at" the same IX can't both hold
    } else mine.delete(id)
    onSelChange({ at, notAt })
  }
  const clearPresence = () => onSelChange(NO_PRESENCE_FILTER)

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
      r.type,
      r.policy,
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
      <SectionHead title={`Members (${fmtInt(rows.length)} distinct ASNs)`}>
        <CsvButton
          kind="presence"
          ixIds={ids}
          headers={[
            'ASN',
            'Name',
            'Type',
            'Policy',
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
          aria-label="Filter members by ASN or name"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setPagination((p) => ({ ...p, pageIndex: 0 }))
          }}
        />
        {ixs.length > 1 && (
          <PresenceFilterMenu ixs={ixs} filter={filter} onToggle={toggle} onClear={clearPresence} />
        )}
        <span className="muted small num">{fmtInt(total)} shown</span>
      </div>
      {ixs.length > 1 && <PresenceSummary ixs={ixs} filter={filter} onClear={clearPresence} />}
      <p className="note">
        Per-IX cells: number of ports × their combined speed. Type and policy are as each network
        states in PeeringDB.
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
