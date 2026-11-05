import { render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { makeIx, net, port } from '../lib/testFixtures'
import { AsnTab } from './AsnTab'

// AS65001 is on IX1 only. IX2 adds AS65003, whom AS65001 meets nowhere today.
const a = makeIx(1, [port(65001), port(65002)])
const b = makeIx(2, [port(65002), port(65003)])
const nets = { '65001': net([1]), '65002': net([1, 2]), '65003': net([2]) }

describe('AsnTab', () => {
  test('lists new reach only for IXs that add networks; CSV sits in the section header', () => {
    render(<AsnTab ixs={[a, b]} nets={nets} asn={65001} onAsnChange={() => {}} />)
    expect(screen.queryByRole('button', { name: /New reach at IX1/ })).toBeNull()
    expect(screen.getByRole('button', { name: /New reach at IX2 \(1\)/ })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /CSV/ })).toHaveLength(2)
  })

  test('reach chart splits each IX into new reach and already shared networks', () => {
    render(<AsnTab ixs={[a, b]} nets={nets} asn={65001} onAsnChange={() => {}} />)
    expect(screen.getByRole('img', { name: 'IX1, Already shared: 1 network' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /IX1, New reach/ })).toBeNull()
    expect(screen.getByRole('img', { name: 'IX2, New reach: 1 network' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'IX2, Already shared: 1 network' })).toBeInTheDocument()
    // policy bars: AS65003 states no policy, so it is IX2's whole new reach under "Not stated"
    expect(screen.getByLabelText('IX2, Not stated: 1 (100.0%)')).toBeInTheDocument()
  })
})
