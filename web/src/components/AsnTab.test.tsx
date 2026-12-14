import { render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { makeIx, net, netRecord, port } from '../lib/testFixtures'
import { AsnTab } from './AsnTab'

// AS65001 is on IX1 only. IX2 adds AS65003, whom AS65001 meets nowhere today.
const a = makeIx(1, [port(65001), port(65002)])
const b = makeIx(2, [port(65002), port(65003)])
const membership = { '65001': [1], '65002': [1, 2], '65003': [2] }
const nets = { '65001': net(), '65002': net(), '65003': net() }
const me = { status: 'ok' as const, value: netRecord([1], { name: 'Me' }) }
const show = (record: Parameters<typeof AsnTab>[0]['record'] = me, asn: number | null = 65001) =>
  render(<AsnTab ixs={[a, b]} nets={nets} membership={membership} record={record} asn={asn} onAsnChange={() => {}} />)

describe('AsnTab', () => {
  test('lists new reach only for IXs that add networks; CSV sits in the section header', () => {
    show()
    expect(screen.queryByRole('button', { name: /New reach at IX1/ })).toBeNull()
    expect(screen.getByRole('button', { name: /New reach at IX2 \(1\)/ })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /CSV/ })).toHaveLength(2)
  })

  test('reach chart splits each IX into new reach and already shared networks', () => {
    show()
    expect(screen.getByRole('img', { name: 'IX1, Already shared: 1 network' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /IX1, New reach/ })).toBeNull()
    expect(screen.getByRole('img', { name: 'IX2, New reach: 1 network' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'IX2, Already shared: 1 network' })).toBeInTheDocument()
    // policy bars: AS65003 states no policy, so it is IX2's whole new reach under "Not stated"
    expect(screen.getByLabelText('IX2, Not stated: 1 (100.0%)')).toBeInTheDocument()
  })

  test('names the network from its own record', () => {
    show()
    expect(screen.getByText('Me')).toBeInTheDocument()
  })

  test('an ASN with no network record is reported as unknown', () => {
    show({ status: 'ok', value: null }, 64512)
    expect(screen.getByRole('alert')).toHaveTextContent('AS64512 is not in the PeeringDB network export')
  })

  test('a network on no IX is known: it is named, with nothing reached today', () => {
    show({ status: 'ok', value: netRecord([], { name: 'Lone' }) }, 64999)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('Lone').closest('p')).toHaveTextContent('on 0 IXs today, reaching 0 networks there')
  })

  test('says so while the record loads, and when it fails', () => {
    const { unmount } = show({ status: 'loading' })
    expect(screen.getByRole('status')).toHaveTextContent('Loading the network record for AS65001')
    unmount()
    show({ status: 'error', error: 'Could not load /data/v1/net/bucket/233.json: HTTP 500' })
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load /data/v1/net/bucket/233.json: HTTP 500')
  })

  test('asks for an ASN when none is entered', () => {
    show({ status: 'idle' }, null)
    expect(screen.getByText(/Enter your ASN/)).toBeInTheDocument()
  })
})
