// Fetching the static JSON export under data/v1/. ix/index.json and meta.json are loaded at start.
// Everything else is fetched only for what is on screen: ix/<id>.json per selected IX, and
// fac/index.json, fac/<id>.json, net/membership.json and net/bucket/<n>.json only on the tabs that
// use them. Each request is cached as a promise; a failed request is evicted so it can be retried.
import { useEffect, useMemo, useState } from 'react'
import type { FacDetail, FacIndexEntry, IxDetail, IxIndexEntry, Membership, MetaFile, NetBucket } from './types'

export class FetchError extends Error {
  readonly url: string
  constructor(url: string, detail: string) {
    super(`Could not load ${url}: ${detail}`)
    this.url = url
  }
}

const dataUrl = (path: string) => `${import.meta.env.BASE_URL}data/v1/${path}`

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

/** Every network is in exactly one bucket file: the one numbered ASN modulo 256. */
export const NET_BUCKETS = 256

export const loadIndex = () => cached<IxIndexEntry[]>('ix/index.json')
export const loadMeta = () => cached<MetaFile>('meta.json')
export const loadIx = (id: number) => cached<IxDetail>(`ix/${id}.json`)
export const loadFacIndex = () => cached<FacIndexEntry[]>('fac/index.json')
/**
 * One facility with its networks. A facility no network lists has no file of its own: its index
 * entry, with a net_count of 0, is all there is, so its record is built from that. The index is
 * cached, and the tab that shows facilities needs it before it can show anything.
 */
export async function loadFac(id: number): Promise<FacDetail> {
  const entry = (await loadFacIndex()).find((f) => f.id === id)
  if (entry?.net_count !== 0) return cached<FacDetail>(`fac/${id}.json`)
  const { id: facId, name, city, country, campus_id, campus, org } = entry
  return { id: facId, name, city, country, campus_id, campus, org, asns: [], networks: {} }
}
export const loadMembership = () => cached<Membership>('net/membership.json')
/** The bucket that holds `asn`'s network record, if PeeringDB has one. */
export const loadNetBucket = (asn: number) => cached<NetBucket>(`net/bucket/${asn % NET_BUCKETS}.json`)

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

export interface DetailsState<T> {
  /** What has loaded, in the order of the requested ids (missing ones skipped). */
  items: T[]
  loading: number[]
  errors: { id: number; error: string }[]
}

/**
 * Load one record per id with `load` (cached); results keep the order of `ids`. `load` must be
 * stable between renders, such as one of the loaders above.
 */
export function useDetails<T>(ids: number[], load: (id: number) => Promise<T>): DetailsState<T> {
  const [results, setResults] = useState<Map<number, Resource<T>>>(new Map())
  const key = ids.join(',')
  useEffect(() => {
    let live = true
    for (const id of key ? key.split(',').map(Number) : []) {
      load(id).then(
        (value) => live && setResults((m) => new Map(m).set(id, { status: 'ok', value })),
        (e: unknown) =>
          live && setResults((m) => new Map(m).set(id, { status: 'error', error: errorText(e) })),
      )
    }
    return () => {
      live = false
    }
  }, [key, load])
  // Memoised on the id list and results so consumers get stable arrays between renders.
  return useMemo(() => {
    const items: T[] = []
    const loading: number[] = []
    const errors: { id: number; error: string }[] = []
    for (const id of key ? key.split(',').map(Number) : []) {
      const r = results.get(id)
      if (r?.status === 'ok') items.push(r.value)
      else if (r?.status === 'error') errors.push({ id, error: r.error })
      else loading.push(id)
    }
    return { items, loading, errors }
  }, [key, results])
}

/** ix/<id>.json for each IX id. */
export const useIxDetails = (ids: number[]) => useDetails(ids, loadIx)

/** Each facility with its networks: fac/<id>.json, or the index entry for one with no networks. */
export const useFacDetails = (ids: number[]) => useDetails(ids, loadFac)
