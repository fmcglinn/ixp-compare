import { render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import App from './App'
import { clearDataCache } from './data/load'
import { fmtLocal } from './lib/format'
import { makeFac, makeIx, port } from './lib/testFixtures'
import { entry } from './test/indexFixtures'

const files: Record<string, unknown> = {
  '/data/index.json': [
    entry(26, { name: 'AMS-IX', city: 'Amsterdam', country: 'NL', net_count: 2 }),
    entry(31, { name: 'DE-CIX Frankfurt', city: 'Frankfurt', country: 'DE', net_count: 2 }),
  ],
  '/data/meta.json': {
    exported_at: '2026-11-05T07:23:19+00:00',
    data_updated: '2026-11-05 07:12:34',
    counts: { ix: 2, net: 3, netixlan: 4, fac: 0, netfac: 0 },
  },
  '/data/ix/26.json': makeIx(26, [port(1), port(2)], { name: 'AMS-IX' }),
  '/data/ix/31.json': makeIx(31, [port(2), port(3)], { name: 'DE-CIX Frankfurt' }),
  '/data/facs.json': [makeFac(5, [1, 2], { name: 'Fac Five' }), makeFac(7, [2, 9], { name: 'Fac Seven' })],
}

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
    // Normalised: invalid/duplicate ids dropped, ASN canonicalised; nets.json is not fetched here.
    await waitFor(() => expect(window.location.search).toBe('?ix=31,26&asn=65001&tab=facilities'))
    expect(vi.mocked(fetch).mock.calls.map((c) => c[0])).not.toContain('/data/nets.json')
  })

  test('restores the facilities in order, and the Facility peers tab works with no IX selected', async () => {
    window.history.replaceState(null, '', '/?fac=7,5,7,x&tab=facpeers')
    render(<App />)

    const chips = await screen.findByRole('list', { name: 'Selected facilities' })
    expect(within(chips).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('Fac Seven'),
      expect.stringContaining('Fac Five'),
    ])
    expect(screen.getByText('In all 2').closest('.card')).toHaveTextContent(/1$/)
    await waitFor(() => expect(window.location.search).toBe('?fac=7,5&tab=facpeers'))
  })

  test('facs.json is fetched only on the Facility peers tab', async () => {
    window.history.replaceState(null, '', '/?ix=26&fac=7,5&tab=overlap')
    render(<App />)
    await screen.findByRole('heading', { name: /^Members/ })
    expect(vi.mocked(fetch).mock.calls.map((c) => c[0])).not.toContain('/data/facs.json')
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
    expect(await screen.findByText(/IX 999: Could not load \/data\/ix\/999.json: HTTP 404/)).toBeInTheDocument()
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
