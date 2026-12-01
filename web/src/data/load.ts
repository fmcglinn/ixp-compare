// Fetching the static JSON export. index.json and meta.json are loaded at start;
// ix/<id>.json on demand; nets.json (~4 MB) and facs.json (~1 MB) only when a tab needs them.
// Each request is cached as a promise; a failed request is evicted so it can be retried.
import { useEffect, useMemo, useState } from 'react'
import type { FacsFile, IxDetail, IxIndexEntry, MetaFile, NetsFile } from './types'

export class FetchError extends Error {
  readonly url: string
  constructor(url: string, detail: string) {
    super(`Could not load ${url}: ${detail}`)
    this.url = url
  }
}

const dataUrl = (path: string) => `${import.meta.env.BASE_URL}data/${path}`

async function fetchJson<T>(path: string): Promise<T> {
  const url = dataUrl(path)
  let res: Response
  try {
    res = await fetch(url)
  } catch (e) {
    throw new FetchError(url, e instanceof Error ? e.message : String(e))
  }
  if (!res.ok) throw new FetchError(url, `HTTP ${res.status}`)
  try {
    return (await res.json()) as T
  } catch (e) {
    throw new FetchError(url, `invalid JSON (${e instanceof Error ? e.message : String(e)})`)
  }
}

const cache = new Map<string, Promise<unknown>>()

function cached<T>(path: string): Promise<T> {
  let p = cache.get(path) as Promise<T> | undefined
  if (!p) {
    p = fetchJson<T>(path)
    p.catch(() => cache.delete(path))
    cache.set(path, p)
  }
  return p
}

export const loadIndex = () => cached<IxIndexEntry[]>('index.json')
export const loadMeta = () => cached<MetaFile>('meta.json')
export const loadNets = () => cached<NetsFile>('nets.json')
export const loadFacs = () => cached<FacsFile>('facs.json')
export const loadIx = (id: number) => cached<IxDetail>(`ix/${id}.json`)

/** Test hook: forget every cached request. */
export function clearDataCache(): void {
  cache.clear()
}

export type Resource<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ok'; value: T }
  | { status: 'error'; error: string }

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Run `load` when `enabled`; keeps the last value once loaded. */
export function useResource<T>(load: () => Promise<T>, enabled = true): Resource<T> {
  const [state, setState] = useState<Resource<T>>({ status: enabled ? 'loading' : 'idle' })
  const active = enabled && state.status !== 'ok'
  useEffect(() => {
    if (!active) return
    let live = true
    setState({ status: 'loading' })
    load().then(
      (value) => live && setState({ status: 'ok', value }),
      (e: unknown) => live && setState({ status: 'error', error: errorText(e) }),
    )
    return () => {
      live = false
    }
  }, [active, load])
  return state
}

export interface IxDetailsState {
  /** Loaded details, in the order of the requested ids (missing ones skipped). */
  ixs: IxDetail[]
  loading: number[]
  errors: { id: number; error: string }[]
}

/** Fetch ix/<id>.json for each id (cached); results keep the order of `ids`. */
export function useIxDetails(ids: number[]): IxDetailsState {
  const [results, setResults] = useState<Map<number, Resource<IxDetail>>>(new Map())
  const key = ids.join(',')
  useEffect(() => {
    let live = true
    for (const id of key ? key.split(',').map(Number) : []) {
      loadIx(id).then(
        (value) => live && setResults((m) => new Map(m).set(id, { status: 'ok', value })),
        (e: unknown) =>
          live && setResults((m) => new Map(m).set(id, { status: 'error', error: errorText(e) })),
      )
    }
    return () => {
      live = false
    }
  }, [key])
  // Memoised on the id list and results so consumers get stable arrays between renders.
  return useMemo(() => {
    const ixs: IxDetail[] = []
    const loading: number[] = []
    const errors: { id: number; error: string }[] = []
    for (const id of key ? key.split(',').map(Number) : []) {
      const r = results.get(id)
      if (r?.status === 'ok') ixs.push(r.value)
      else if (r?.status === 'error') errors.push({ id, error: r.error })
      else loading.push(id)
    }
    return { ixs, loading, errors }
  }, [key, results])
}
