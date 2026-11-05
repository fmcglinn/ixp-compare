import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { makeIx, net, port } from '../lib/testFixtures'
import { OverlapTab } from './OverlapTab'

const a = makeIx(1, [port(65001), port(65002)])
const b = makeIx(2, [port(65001), port(65003)])
const nets = { status: 'ok' as const, value: { '65001': net([1, 2]), '65002': net([1]), '65003': net([2]) } }

describe('OverlapTab', () => {
  test('diagonal shows the member count, not a 100% overlap', () => {
    render(<OverlapTab ixs={[a, b]} nets={nets} />)
    expect(screen.getAllByText('2 members')).toHaveLength(2)
    expect(screen.queryByText('(100.0%)')).toBeNull()
    expect(screen.getAllByText('(50.0%)')).toHaveLength(2)
  })

  test('Present column only shows when it can differ between rows', () => {
    render(<OverlapTab ixs={[a, b]} nets={nets} />)
    expect(screen.getByRole('columnheader', { name: /Present/ })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Filter by presence'), { target: { value: 'at-all' } })
    expect(screen.queryByRole('columnheader', { name: /Present/ })).toBeNull()
    fireEvent.change(screen.getByLabelText('Filter by presence'), { target: { value: 'missing:1' } })
    expect(screen.getByRole('columnheader', { name: /Present/ })).toBeInTheDocument()
  })
})
