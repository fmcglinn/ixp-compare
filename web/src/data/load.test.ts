import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { clearDataCache, loadFac, loadFacIndex, loadIndex, loadIx, loadMembership, loadMeta, loadNetBucket } from './load'

const facEntry = (id: number, net_count: number) => ({
  id,
  name: `Fac ${id}`,
  city: 'Manila',
  country: 'PH',
  campus_id: null,
  campus: null,
  org: 'Org',
  net_count,
})
const facIndex = JSON.stringify([facEntry(5, 2), facEntry(6, 0)])

beforeEach(() => {
  clearDataCache()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => new Response(url.endsWith('/fac/index.json') ? facIndex : '{}', { status: 200 })),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const fetched = () => vi.mocked(fetch).mock.calls.map((c) => String(c[0]))

describe('data paths', () => {
  test('every file is under data/v1/', async () => {
    await Promise.all([loadIndex(), loadMeta(), loadIx(26), loadFacIndex(), loadFac(5), loadMembership()])
    expect(fetched()).toEqual([
      '/data/v1/ix/index.json',
      '/data/v1/meta.json',
      '/data/v1/ix/26.json',
      '/data/v1/fac/index.json',
      '/data/v1/net/membership.json',
      // asked for once the index says the facility has networks
      '/data/v1/fac/5.json',
    ])
  })

  test('a facility with no networks has no file: its record is built from the index entry', async () => {
    await expect(loadFac(6)).resolves.toEqual({
      id: 6,
      name: 'Fac 6',
      city: 'Manila',
      country: 'PH',
      campus_id: null,
      campus: null,
      org: 'Org',
      asns: [],
      networks: {},
    })
    expect(fetched()).toEqual(['/data/v1/fac/index.json'])
  })

  test('a facility id the index does not have is still asked for, so its absence is reported', async () => {
    await loadFac(9)
    expect(fetched()).toEqual(['/data/v1/fac/index.json', '/data/v1/fac/9.json'])
  })

  test('a network is looked up in the bucket numbered ASN modulo 256', async () => {
    await Promise.all([1, 255, 256, 65001, 4200000010].map(loadNetBucket))
    expect(fetched()).toEqual([
      '/data/v1/net/bucket/1.json',
      '/data/v1/net/bucket/255.json',
      '/data/v1/net/bucket/0.json',
      '/data/v1/net/bucket/233.json',
      '/data/v1/net/bucket/10.json',
    ])
  })

  test('ASNs in the same bucket share one request', async () => {
    await Promise.all([1, 257, 513].map(loadNetBucket))
    expect(fetched()).toEqual(['/data/v1/net/bucket/1.json'])
  })

  test('a failed request is forgotten, so it can be retried', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response('nope', { status: 500 }))
    await expect(loadNetBucket(7)).rejects.toThrow('Could not load /data/v1/net/bucket/7.json: HTTP 500')
    await expect(loadNetBucket(7)).resolves.toEqual({})
    expect(fetched()).toEqual(['/data/v1/net/bucket/7.json', '/data/v1/net/bucket/7.json'])
  })
})
