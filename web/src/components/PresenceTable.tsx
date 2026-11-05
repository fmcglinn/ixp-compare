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

type Filter = 'all' | 'at-all' | `only:${number}` | `missing:${number}`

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

function applyFilters(data: PresenceData[], text: string, filter: Filter, n: number): PresenceData[] {
  const q = text.trim().toLowerCase().replace(/^as(?=\d)/, '')
  let out = data
  if (q) out = out.filter((r) => String(r.asn).includes(q) || (r.name ?? '').toLowerCase().includes(q))
  if (filter === 'at-all') out = out.filter((r) => r.presentCount === n)
  else if (filter.startsWith('only:')) {
    const id = Number(filter.slice(5))
    out = out.filter((r) => r.presentCount === 1 && r.perIx.get(id))
  } else if (filter.startsWith('missing:')) {
    const id = Number(filter.slice(8))
    out = out.filter((r) => !r.perIx.get(id))
  }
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
  const [filter, setFilter] = useState<Filter>('all')
  const [sorting, setSorting] = useState<SortingState>([])
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 50 })

  const showPresent = ixs.length > 1 && (filter === 'all' || filter.startsWith('missing:'))
  const columns = useMemo(() => buildColumns(ixs, showPresent), [ixs, showPresent])
  const all = useMemo(() => toPresenceData(rows, nets), [rows, nets])
  const data = useMemo(() => applyFilters(all, text, filter, ixs.length), [all, text, filter, ixs.length])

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
        <select
          className="input"
          aria-label="Filter by presence"
          value={filter}
          onChange={(e) => {
            const next = e.target.value as Filter
            setFilter(next)
            if (next === 'at-all' || next.startsWith('only:'))
              setSorting((st) => st.filter((x) => x.id !== 'presentCount'))
            setPagination((p) => ({ ...p, pageIndex: 0 }))
          }}
        >
          <option value="all">All networks</option>
          {ixs.length > 1 && <option value="at-all">At all {ixs.length}</option>}
          {ixs.length > 1 &&
            ixs.map((ix) => (
              <option key={`o${ix.id}`} value={`only:${ix.id}`}>
                Only at {ix.name}
              </option>
            ))}
          {ixs.length > 1 &&
            ixs.map((ix) => (
              <option key={`m${ix.id}`} value={`missing:${ix.id}`}>
                Missing from {ix.name}
              </option>
            ))}
        </select>
        <span className="muted small num">{fmtInt(total)} shown</span>
      </div>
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
