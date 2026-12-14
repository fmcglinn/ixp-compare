import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, test } from 'vitest'
import { makeIx, net, port } from '../lib/testFixtures'
import { CompositionTab } from './CompositionTab'

beforeEach(() => localStorage.clear())

const stacked = () => fireEvent.click(screen.getByRole('button', { name: 'Stacked' }))
const grouped = () => fireEvent.click(screen.getByRole('button', { name: 'Grouped' }))
const showNotStated = () => fireEvent.click(screen.getByRole('button', { name: 'Show “Not stated”' }))

// 200 ports: 198 at 1000, 1 at 1024 (0.5%), 1 at 2048 (0.5%).
const ports = [
  ...Array.from({ length: 198 }, (_, i) => port(64500 + i, { speed: 1000 })),
  port(65000, { speed: 1024 }),
  port(65001, { speed: 2048 }),
]

describe('CompositionTab port speed', () => {
  test('every stated speed has its own bars, rare ones included; exact speeds are never merged', () => {
    render(<CompositionTab ixs={[makeIx(1, ports)]} nets={{}} />)
    grouped()
    const list = within(screen.getByRole('list', { name: 'Member ports by speed, per IX' }))
    expect(list.getAllByText('1 Gbps')).toHaveLength(1)
    expect(list.getByText('1,024 Mbps')).toBeInTheDocument()
    expect(list.getByText('2,048 Mbps')).toBeInTheDocument()
    expect(list.queryByText(/^Other/)).toBeNull()
    expect(screen.queryByRole('button', { name: /Show all|Group rare/ })).toBeNull()
  })

  test('the stacked bar has a segment for every speed, with no Other', () => {
    render(<CompositionTab ixs={[makeIx(1, ports)]} nets={{}} />)
    const seg = (name: string) => screen.queryByRole('img', { name })
    expect(seg('IX1, 1 Gbps: 198 ports (99.0%)')).toBeInTheDocument()
    expect(seg('IX1, 1,024 Mbps: 1 port (0.5%)')).toBeInTheDocument()
    expect(seg('IX1, 2,048 Mbps: 1 port (0.5%)')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /Other/ })).toBeNull()
  })
})

describe('CompositionTab grouped bars', () => {
  test('each value has one bar per IX, labelled with IX, count and share of that IX', () => {
    const a = makeIx(1, [port(65001), port(65002)])
    const b = makeIx(2, [port(65001), port(65003), port(65004), port(65005)])
    const nets = {
      '65001': net({ policy_general: 'Open' }),
      '65002': net({ policy_general: 'Selective' }),
      '65003': net({ policy_general: 'Open' }),
      '65004': net({ policy_general: 'Open' }),
      '65005': net(),
    }
    render(<CompositionTab ixs={[a, b]} nets={nets} />)
    grouped()
    showNotStated()
    expect(screen.getByLabelText('IX1, Open: 1 (50.0%)')).toBeInTheDocument()
    expect(screen.getByLabelText('IX2, Open: 3 (75.0%)')).toBeInTheDocument()
    // a value missing at one IX still gets a zero bar there, so rows line up
    expect(screen.getByLabelText('IX2, Selective: 0 (0.0%)')).toBeInTheDocument()
    expect(screen.getByLabelText('IX2, Not stated: 1 (25.0%)')).toBeInTheDocument()
  })
})

describe('CompositionTab traffic level', () => {
  const ix = makeIx(1, [port(1), port(2), port(3)])
  const nets = {
    1: net({ info_traffic: '100-1000Mbps' }),
    2: net({ info_traffic: '100-1000Mbps' }),
    3: net({ info_traffic: null }),
  }

  test('ranges read with spaced units in the bars and the stacked bar', () => {
    render(<CompositionTab ixs={[ix]} nets={nets} />)
    grouped()
    showNotStated()
    expect(screen.getByText('100 Mbps – 1 Gbps')).toBeInTheDocument()
    expect(screen.queryByText('100-1000Mbps')).toBeNull()
    stacked()
    expect(screen.getByRole('img', { name: 'IX1, 100 Mbps – 1 Gbps: 2 networks (66.7%)' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'IX1, Not stated: 1 network (33.3%)' })).toBeInTheDocument()
  })
})

describe('CompositionTab chart style toggle', () => {
  const ix = makeIx(1, [port(1), port(2)])
  const nets = {
    1: net({ info_types: ['NSP', 'Content'], policy_general: 'Open' }),
    2: net({ info_types: ['NSP'], policy_general: 'Selective' }),
  }

  test('Stacked is the default: a 100% bar per IX for every field, network type by listings', () => {
    render(<CompositionTab ixs={[ix]} nets={nets} />)
    expect(screen.getByRole('button', { name: 'Stacked' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('img', { name: 'IX1, Open: 1 network (50.0%)' })).toBeInTheDocument()
    expect(screen.queryByLabelText('IX1, Open: 1 (50.0%)')).toBeNull()
    // 3 type listings from 2 networks: NSP is listed by both networks, Content by one
    expect(
      screen.getByRole('img', { name: 'IX1, NSP: 2 networks (100.0% of networks, 66.7% of listings)' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: 'IX1, Content: 1 network (50.0% of networks, 33.3% of listings)' }),
    ).toBeInTheDocument()

    grouped()
    expect(screen.getByLabelText('IX1, Open: 1 (50.0%)')).toBeInTheDocument()
    expect(screen.getByLabelText('IX1, NSP: 2 (100.0%)')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'IX1, Open: 1 network (50.0%)' })).toBeNull()
  })

  test('the choice is remembered for the next visit', () => {
    const { unmount } = render(<CompositionTab ixs={[ix]} nets={nets} />)
    grouped()
    unmount()
    render(<CompositionTab ixs={[ix]} nets={nets} />)
    expect(screen.getByRole('button', { name: 'Grouped' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('CompositionTab hide Not stated', () => {
  const ix = makeIx(1, [port(1), port(2), port(3), port(4)])
  const nets = {
    1: net({ policy_general: 'Open' }),
    2: net({ policy_general: 'Open' }),
    3: net({ policy_general: 'Selective' }),
    4: net(),
  }

  test('hidden by default: each % is over the networks that state the field', () => {
    render(<CompositionTab ixs={[ix]} nets={nets} />)
    expect(screen.getByRole('img', { name: 'IX1, Open: 2 networks (66.7%)' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /Not stated/ })).toBeNull()
    expect(screen.getByText(/each % is of the networks that state it/)).toBeInTheDocument()
    grouped()
    expect(screen.getByLabelText('IX1, Open: 2 (66.7%)')).toBeInTheDocument()
    expect(screen.queryByLabelText(/^IX1, Not stated/)).toBeNull()
  })

  test('Show brings Not stated back on the full base, Hide removes it again', () => {
    render(<CompositionTab ixs={[ix]} nets={nets} />)
    showNotStated()
    expect(screen.getByRole('img', { name: 'IX1, Open: 2 networks (50.0%)' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'IX1, Not stated: 1 network (25.0%)' })).toBeInTheDocument()
    const hide = screen.getByRole('button', { name: 'Hide “Not stated”' })
    expect(hide).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(hide)
    expect(screen.queryByRole('img', { name: /Not stated/ })).toBeNull()
  })
})

describe('CompositionTab line mode', () => {
  const lines = () => fireEvent.click(screen.getByRole('button', { name: 'Lines' }))

  test('one point per IX per value; traffic is joined by lines, unordered fields are dots only', () => {
    const a = makeIx(1, [port(1), port(2)])
    const b = makeIx(2, [port(1), port(3)])
    const nets = {
      1: net({ policy_general: 'Open', info_traffic: '1-5Gbps' }),
      2: net({ policy_general: 'Selective', info_traffic: '5-10Gbps' }),
      3: net({ policy_general: 'Open', info_traffic: '1-5Gbps' }),
    }
    const { container } = render(<CompositionTab ixs={[a, b]} nets={nets} />)
    lines()
    expect(screen.getByRole('button', { name: 'Lines' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('img', { name: 'IX1, Open: 1 network (50.0%)' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'IX2, Open: 2 networks (100.0%)' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'IX2, 5–10 Gbps: 0 networks (0.0%)' })).toBeInTheDocument()
    const groups = (name: string) => screen.getByRole('group', { name })
    expect(groups('Members by peering policy, % of members per IX').querySelectorAll('path')).toHaveLength(0)
    expect(groups('Members by their own traffic level, % of members per IX').querySelectorAll('path')).toHaveLength(2)
    expect(container.querySelector('.line-tip')).toBeNull()
  })

  test('hovering a column lists every IX there', () => {
    render(<CompositionTab ixs={[makeIx(1, ports)]} nets={{}} />)
    lines()
    const chart = screen.getByRole('group', { name: 'Member ports by speed, % of ports per IX' })
    fireEvent.mouseEnter(chart.querySelectorAll('rect.line-hit')[0])
    expect(screen.getByText('198 ports (99.0%)')).toBeInTheDocument()
  })
})
