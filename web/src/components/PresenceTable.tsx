// Union of members across the selected IXs, matched by ASN only.
// TanStack Table v9: sorting + client pagination. Text / presence filters are applied to the
// data before it reaches the table, so the table only sorts and pages.
import { useMemo, useState } from 'react'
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
import { AsnLink, CsvButton, NotStated, SectionHead } from './common'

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

/** Presence filter: a row must be a member at every IX in `at` and at none in `notAt`. */
export interface PresenceFilter {
  at: ReadonlySet<number>
  notAt: ReadonlySet<number>
}

const helper = createColumnHelper<typeof features, PresenceData>()

function presenceText(p: IxPresence): string {
  return `${p.ports}× · ${fmtSpeed(p.totalSpeed)}`
}

/** `showPresent`: the "Present" column is shown only when its value can vary between rows. */
function buildColumns(ixs: IxDetail[], showPresent: boolean): ColumnDef<typeof features, PresenceData, any>[] {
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
      meta: { numeric: true },
    }),
    helper.accessor((r) => r.name ?? '', {
      id: 'name',
      header: 'Name',
      sortFn: 'text',
      cell: (c) => (c.row.original.name === null ? <span className="muted">Loading…</span> : c.getValue()),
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
    ...ixs.map((ix) =>
      helper.accessor((r) => r.perIx.get(ix.id)?.totalSpeed, {
        id: `ix-${ix.id}`,
        header: ix.name,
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

const sortMark = { asc: ' ▲', desc: ' ▼' } as const

export function PresenceTable({
  ixs,
  rows,
  nets,
}: {
  ixs: IxDetail[]
  rows: PresenceRow[]
  nets: NetsFile | null
}) {
  const [text, setText] = useState('')
  const [atSel, setAtSel] = useState<ReadonlySet<number>>(new Set())
  const [notAtSel, setNotAtSel] = useState<ReadonlySet<number>>(new Set())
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
  const columns = useMemo(() => buildColumns(ixs, showPresent), [ixs, showPresent])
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
    setAtSel(at)
    setNotAtSel(notAt)
    if (at.size + notAt.size >= ixs.length) setSorting((st) => st.filter((x) => x.id !== 'presentCount'))
    setPagination((p) => ({ ...p, pageIndex: 0 }))
  }
  const clearPresence = () => {
    setAtSel(new Set())
    setNotAtSel(new Set())
    setPagination((p) => ({ ...p, pageIndex: 0 }))
  }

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
        <span className="muted small num">{fmtInt(total)} shown</span>
      </div>
      {ixs.length > 1 && (
        <fieldset className="presence-filter">
          <legend className="sr-only">Filter by presence</legend>
          {(
            [
              ['at', 'Member at', filter.at],
              ['notAt', 'Not at', filter.notAt],
            ] as const
          ).map(([which, label, sel]) => (
            <div key={which} className="presence-line" role="group" aria-label={label}>
              <span className="presence-label muted small">{label}</span>
              {ixs.map((ix) => (
                <label key={ix.id} className="check">
                  <input
                    type="checkbox"
                    aria-label={`${label} ${ix.name}`}
                    checked={sel.has(ix.id)}
                    onChange={(e) => toggle(which, ix.id, e.target.checked)}
                  />
                  {ix.name}
                </label>
              ))}
              {which === 'notAt' && (filter.at.size > 0 || filter.notAt.size > 0) && (
                <button type="button" className="btn-link small" onClick={clearPresence}>
                  Clear
                </button>
              )}
            </div>
          ))}
        </fieldset>
      )}
      <p className="note">
        Per-IX cells: number of ports × their combined speed. Type and policy are as each network
        states in PeeringDB.
      </p>
      <div className="table-scroll">
        <table className="grid">
          <thead>
            {table.getHeaderGroups().map((g) => (
              <tr key={g.id}>
                {g.headers.map((h) => {
                  const sorted = h.column.getIsSorted()
                  const numeric = (h.column.columnDef.meta as { numeric?: boolean } | undefined)?.numeric
                  return (
                    <th
                      key={h.id}
                      scope="col"
                      className={numeric ? 'num' : undefined}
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
                  const numeric = (cell.column.columnDef.meta as { numeric?: boolean } | undefined)?.numeric
                  return (
                    <td key={cell.id} className={numeric ? 'num' : undefined}>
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
      </div>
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
