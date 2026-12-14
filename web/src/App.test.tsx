import { render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import App from './App'
import { clearDataCache } from './data/load'
import { fmtLocal } from './lib/format'
import { facEntry, makeFac, makeIx, net, netRecord, port } from './lib/testFixtures'
import { entry } from './test/indexFixtures'

const fac5 = makeFac(5, [1, 2], { name: 'Fac Five', networks: { '1': net({ name: 'Net One' }) } })
const fac7 = makeFac(7, [2, 9], { name: 'Fac Seven' })

const files: Record<string, unknown> = {
  '/data/v1/ix/index.json': [
    entry(26, { name: 'AMS-IX', city: 'Amsterdam', country: 'NL', net_count: 2 }),
    entry(31, { name: 'DE-CIX Frankfurt', city: 'Frankfurt', country: 'DE', net_count: 2 }),
  ],
  '/data/v1/meta.json': {
    format_version: 1,
    exported_at: '2026-11-05T07:23:19+00:00',
    data_updated: '2026-11-05 07:12:34',
    counts: { ix: 2, net: 3, netixlan: 4, fac: 0, netfac: 0 },
  },
  '/data/v1/ix/26.json': makeIx(26, [port(1), port(2)], {
    name: 'AMS-IX',
    networks: { '1': net({ name: 'Net One' }), '2': net({ name: 'Net Two' }) },
  }),
  '/data/v1/ix/31.json': makeIx(31, [port(2), port(3)], {
    name: 'DE-CIX Frankfurt',
    networks: { '2': net({ name: 'Net Two' }) },
  }),
  '/data/v1/fac/index.json': [fac5, fac7].map(facEntry),
  '/data/v1/fac/5.json': fac5,
  '/data/v1/fac/7.json': fac7,
  '/data/v1/net/membership.json': { '1': [26], '2': [26, 31], '3': [31] },
  // AS1 and AS257 share bucket 1; AS258 has a network record but is on no IX.
  '/data/v1/net/bucket/1.json': { '1': netRecord([26], { name: 'Net One' }) },
  '/data/v1/net/bucket/2.json': { '258': netRecord([], { name: 'Net Lone' }) },
}

const fetched = () => vi.mocked(fetch).mock.calls.map((c) => String(c[0]))

beforeEach(() => {
  clearDataCache()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url in files
        ? new Response(JSON.stringify(files[url]), { status: 200 })
        : new Response('nope', { status: 404 }),
    ),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

describe('App URL state', () => {
  test('restores ix order and tab from the query string, and keeps the URL in sync', async () => {
    window.history.replaceState(null, '', '/?ix=31,26,31,bogus&tab=facilities&asn=AS65001')
    render(<App />)

    const chips = await screen.findByRole('list', { name: 'Selected IXs' })
    expect(within(chips).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('DE-CIX Frankfurt'),
      expect.stringContaining('AMS-IX'),
    ])
    expect(screen.getByRole('tab', { name: 'Facilities' })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByRole('heading', { name: 'Facilities' })).toBeInTheDocument()
    // Normalised: invalid/duplicate ids dropped, ASN canonicalised; no network file is fetched here.
    await waitFor(() => expect(window.location.search).toBe('?ix=31,26&asn=65001&tab=facilities'))
    expect(fetched().filter((u) => u.includes('/net/'))).toEqual([])
  })

  test('restores the facilities in order, and the Facility peers tab works with no IX selected', async () => {
    window.history.replaceState(null, '', '/?fac=7,5,7,x&tab=facpeers')
    render(<App />)

    const chips = await screen.findByRole('list', { name: 'Selected facilities' })
    expect(within(chips).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('Fac Seven'),
      expect.stringContaining('Fac Five'),
    ])
    expect(await screen.findByText('In all 2')).toBeInTheDocument()
    expect(screen.getByText('In all 2').closest('.card')).toHaveTextContent(/1$/)
    await waitFor(() => expect(window.location.search).toBe('?fac=7,5&tab=facpeers'))
    // network names come from the facility files themselves
    expect(screen.getByRole('button', { name: 'Net One' })).toBeInTheDocument()
    expect(fetched().filter((u) => u.includes('/fac/')).sort()).toEqual([
      '/data/v1/fac/5.json',
      '/data/v1/fac/7.json',
      '/data/v1/fac/index.json',
    ])
    expect(fetched().filter((u) => u.includes('/net/'))).toEqual([])
  })

  test('a facility file that fails to load is shown, not hidden', async () => {
    window.history.replaceState(null, '', '/?fac=5,8&tab=facpeers')
    files['/data/v1/fac/index.json'] = [fac5, fac7, makeFac(8, [9], { name: 'Fac Eight' })].map(facEntry)
    try {
      render(<App />)
      expect(await screen.findByText(/Facility 8: Could not load \/data\/v1\/fac\/8.json: HTTP 404/)).toBeInTheDocument()
      expect(screen.queryByText(/^In all/)).toBeNull()
    } finally {
      files['/data/v1/fac/index.json'] = [fac5, fac7].map(facEntry)
    }
  })

  test('a facility with no networks is compared from its index entry, with no request for a file', async () => {
    window.history.replaceState(null, '', '/?fac=5,8&tab=facpeers')
    files['/data/v1/fac/index.json'] = [fac5, fac7, makeFac(8, [], { name: 'Fac Eight' })].map(facEntry)
    try {
      render(<App />)
      // The comparison is drawn, which needs both facilities loaded.
      expect(await screen.findByText(/^In all 2/)).toBeInTheDocument()
      const chips = screen.getByRole('list', { name: 'Selected facilities' })
      expect(within(chips).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
        expect.stringContaining('Fac Five'),
        expect.stringContaining('Fac Eight'),
      ])
      expect(screen.queryByRole('alert')).toBeNull()
      expect(fetched().filter((u) => u.includes('/fac/')).sort()).toEqual([
        '/data/v1/fac/5.json',
        '/data/v1/fac/index.json',
      ])
    } finally {
      files['/data/v1/fac/index.json'] = [fac5, fac7].map(facEntry)
    }
  })

  test('the Overlap tab names networks from the IX files alone', async () => {
    window.history.replaceState(null, '', '/?ix=26,31&tab=overlap')
    render(<App />)
    expect(await screen.findByRole('cell', { name: 'Net One' })).toBeInTheDocument()
    expect(screen.getAllByRole('cell', { name: 'Net Two' })).toHaveLength(1)
    // AS3 is on DE-CIX but its IX file has no network info for it
    const as3 = screen.getByRole('link', { name: 'AS3' }).closest('tr')!
    expect(within(as3).getAllByRole('cell')[1]).toHaveTextContent('Not stated')
    expect(fetched().sort()).toEqual([
      '/data/v1/ix/26.json',
      '/data/v1/ix/31.json',
      '/data/v1/ix/index.json',
      '/data/v1/meta.json',
    ])
  })

  test('the Composition tab needs only the IX files', async () => {
    window.history.replaceState(null, '', '/?ix=26&tab=composition')
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Composition' })).toBeInTheDocument()
    expect(fetched().filter((u) => u.includes('/net/') || u.includes('/fac/'))).toEqual([])
  })

  test('My ASN loads the membership map, and only the bucket of the ASN entered', async () => {
    window.history.replaceState(null, '', '/?ix=31&asn=1&tab=asn')
    render(<App />)
    expect(await screen.findByText('Net One')).toBeInTheDocument()
    expect(screen.getByText('Net One').closest('p')).toHaveTextContent('on 1 IX today, reaching 1 networks there')
    expect(fetched().filter((u) => u.includes('/net/')).sort()).toEqual([
      '/data/v1/net/bucket/1.json',
      '/data/v1/net/membership.json',
    ])
  })

  test('My ASN: a known network on no IX is not reported as unknown', async () => {
    window.history.replaceState(null, '', '/?ix=31&asn=258&tab=asn')
    render(<App />)
    expect(await screen.findByText('Net Lone')).toBeInTheDocument()
    expect(screen.queryByText(/is not in the PeeringDB network export/)).toBeNull()
  })

  test('My ASN: an ASN its bucket does not hold is unknown', async () => {
    window.history.replaceState(null, '', '/?ix=31&asn=257&tab=asn')
    render(<App />)
    expect(await screen.findByText(/AS257 is not in the PeeringDB network export/)).toBeInTheDocument()
  })

  test('My ASN fetches no network file until an ASN is entered', async () => {
    window.history.replaceState(null, '', '/?ix=31&tab=asn')
    render(<App />)
    expect(await screen.findByLabelText('Your ASN')).toBeInTheDocument()
    expect(fetched().filter((u) => u.includes('/net/'))).toEqual(['/data/v1/net/membership.json'])
  })

  test('facility files are fetched only on the Facility peers tab', async () => {
    window.history.replaceState(null, '', '/?ix=26&fac=7,5&tab=overlap')
    render(<App />)
    await screen.findByRole('heading', { name: /^Members/ })
    expect(fetched().filter((u) => u.includes('/fac/'))).toEqual([])
    // the facilities stay in the URL while another tab is open
    expect(window.location.search).toBe('?ix=26&fac=7,5&tab=overlap')
  })

  test('unknown tab falls back to overview', async () => {
    window.history.replaceState(null, '', '/?ix=26&tab=nope')
    render(<App />)
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
    await waitFor(() => expect(window.location.search).toBe('?ix=26'))
  })

  test('a failed IX fetch is shown, not hidden', async () => {
    window.history.replaceState(null, '', '/?ix=999')
    render(<App />)
    expect(await screen.findByText(/IX 999: Could not load \/data\/v1\/ix\/999.json: HTTP 404/)).toBeInTheDocument()
  })

  test('footer shows data freshness and counts', async () => {
    render(<App />)
    const freshness = await screen.findByText(/as of/)
    // The visible time is in the viewer's zone, so compare against the same formatter; UTC is on hover.
    const local = fmtLocal('2026-11-05 07:12:34')
    expect(freshness.closest('span[title]')).toHaveTextContent(`Data: PeeringDB · as of ${local}`)
    const time = freshness.closest('span[title]')!.querySelector('time')!
    expect(time).toHaveAttribute('title', '5 Nov 2026, 07:12 UTC')
    expect(time).toHaveAttribute('dateTime', '2026-11-05T07:12:34.000Z')
    expect(freshness.closest('span[title]')).toHaveAttribute('title', 'Exported 5 Nov 2026, 07:23 UTC')
    expect(screen.getByText('2 IXs · 3 networks · 0 facilities')).toBeInTheDocument()
  })

  test('the title links back to the index, with no state in the URL', async () => {
    render(<App />)
    const heading = await screen.findByRole('heading', { level: 1 })
    expect(within(heading).getByRole('link', { name: 'IXP Compare' })).toHaveAttribute('href', '/')
  })

  test('footer links to the source on GitHub, as the licence requires', async () => {
    render(<App />)
    expect(await screen.findByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/fmcglinn/ixp-compare',
    )
  })
})
