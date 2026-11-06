import { render, screen, within } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { makeIx, port } from '../lib/testFixtures'
import { barWidths } from '../lib/chartScale'
import { OverviewTab } from './OverviewTab'

function rowCells(label: string): HTMLElement[] {
  const th = screen.getByRole('rowheader', { name: label })
  return within(th.closest('tr')!).getAllByRole('cell')
}

describe('OverviewTab', () => {
  test('null PeeringDB values render as "Not stated", never blank', () => {
    const ix = makeIx(7, [port(65001)]) // every optional field null, no ixlans/prefixes
    render(<OverviewTab ixs={[ix]} />)
    for (const label of [
      'Name (long)',
      'Region',
      'Organisation',
      'IPv4 prefixes',
      'Route server ASN',
      'Website',
      'IX traffic stats',
      'Created',
      'Updated',
    ]) {
      expect(rowCells(label)[0]).toHaveTextContent(/^Not stated$/)
    }
    expect(rowCells('City / country')[0]).toHaveTextContent('Not stated, Not stated')
    for (const td of screen.getAllByRole('cell')) expect(td.textContent?.trim()).not.toBe('')
  })

  test('null inside a stated peering LAN is still "Not stated"; stated values pass through', () => {
    const ix = makeIx(8, [port(65001, { speed: 100000 })], {
      name_long: 'Long name',
      created: '2010-07-29 00:00:00',
      website: 'https://example.net/',
      ixlans: [
        {
          id: 1,
          name: null,
          mtu: 9000,
          dot1q_support: false,
          rs_asn: 64500,
          arp_sponge: null,
          ixf_ixp_member_list_url_visible: null,
        },
      ],
    })
    render(<OverviewTab ixs={[ix]} />)
    expect(rowCells('Route server ASN')[0]).toHaveTextContent('AS64500')
    const link = within(rowCells('Website')[0]).getByRole('link')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(link).toHaveAttribute('target', '_blank')
    expect(rowCells('Total member port capacity')[0]).toHaveTextContent('100 Gbps')
    expect(rowCells('Created')[0]).toHaveTextContent(/^2010-07-29$/)
    for (const g of ['Identity', 'Size', 'Capacity', 'Peering', 'Addressing', 'Links', 'PeeringDB record'])
      expect(screen.getByRole('columnheader', { name: g })).toBeInTheDocument()
  })

  test('hidden fields are not shown', () => {
    render(<OverviewTab ixs={[makeIx(9, [port(65001)])]} />)
    for (const label of ['MTU', '802.1Q support', 'Service level', 'Terms', 'Media', 'Protocols']) {
      expect(screen.queryByRole('rowheader', { name: label })).toBeNull()
    }
  })
})

describe('barWidths', () => {
  test('row scale: largest IX fills the bar, others in proportion, null stays null', () => {
    expect(barWidths([50, 100, null, 0], 'row')).toEqual([50, 100, null, 0])
  })
  test('row of zeros draws empty bars rather than dividing by zero', () => {
    expect(barWidths([0, 0], 'row')).toEqual([0, 0])
  })
  test('pct scale is fixed 0-100, not relative to the largest', () => {
    expect(barWidths([40, 80], 'pct')).toEqual([40, 80])
  })
})
