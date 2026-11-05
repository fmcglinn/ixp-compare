import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { makeIx, net, port } from '../lib/testFixtures'
import { heat } from '../lib/chartScale'
import { OverlapTab } from './OverlapTab'

const a = makeIx(1, [port(65001), port(65002)])
const b = makeIx(2, [port(65001), port(65003)])
const nets = { status: 'ok' as const, value: { '65001': net([1, 2]), '65002': net([1]), '65003': net([2]) } }

describe('heat', () => {
  test('shade scales with the row %, capped at 60% ink; none for n/a', () => {
    expect(heat(0)?.background).toBe('color-mix(in oklab, var(--seq) 0%, var(--bg))')
    expect(heat(50)?.background).toBe('color-mix(in oklab, var(--seq) 30%, var(--bg))')
    expect(heat(100)?.background).toBe('color-mix(in oklab, var(--seq) 60%, var(--bg))')
    expect(heat(null)).toBeUndefined()
  })
})

describe('OverlapTab', () => {
  test('diagonal shows the member count, not a 100% overlap', () => {
    render(<OverlapTab ixs={[a, b]} nets={nets} />)
    expect(screen.getAllByText('2 members')).toHaveLength(2)
    expect(screen.queryByText('(100.0%)')).toBeNull()
    expect(screen.getAllByText('(50.0%)')).toHaveLength(2)
  })

  test('Present column only shows when it can differ between rows', () => {
    render(<OverlapTab ixs={[a, b]} nets={nets} />)
    const present = () => screen.queryByRole('columnheader', { name: /Present/ })
    expect(present()).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Filter by IX/ }))
    fireEvent.click(screen.getByLabelText('Member at IX1'))
    expect(present()).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Member at IX2'))
    expect(present()).toBeNull()
  })

  test('presence checkboxes combine: member at some IXs, not at others', () => {
    const c = makeIx(3, [port(65001), port(65002), port(65004)])
    render(<OverlapTab ixs={[a, b, c]} nets={nets} />)
    const shown = () => screen.getByText(/shown$/).textContent
    expect(shown()).toBe('4 shown')
    expect(screen.queryByLabelText('Member at IX1')).toBeNull() // menu starts closed
    fireEvent.click(screen.getByRole('button', { name: 'Filter by IX ▾' }))
    fireEvent.click(screen.getByLabelText('Member at IX1'))
    fireEvent.click(screen.getByLabelText('Member at IX3'))
    expect(shown()).toBe('2 shown') // 65001, 65002
    fireEvent.click(screen.getByLabelText('Not at IX2'))
    expect(shown()).toBe('1 shown') // 65002
    expect(screen.getByRole('link', { name: 'AS65002' })).toBeInTheDocument()
    // ticking "Member at" for an IX clears its "Not at"
    fireEvent.click(screen.getByLabelText('Member at IX2'))
    expect(screen.getByLabelText('Not at IX2')).not.toBeChecked()
    expect(shown()).toBe('1 shown') // 65001
    // closing the menu keeps the filter and shows it in a summary line
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByLabelText('Member at IX1')).toBeNull()
    expect(screen.getByRole('button', { name: 'Filter by IX (3) ▾' })).toBeInTheDocument()
    expect(screen.getByText(/^Member at/)).toHaveTextContent('Member at IX1, IX2, IX3')
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(shown()).toBe('4 shown')
  })

  test('clicking an UpSet column filters the member table to exactly that combination', () => {
    const c = makeIx(3, [port(65001), port(65002), port(65004)])
    render(<OverlapTab ixs={[a, b, c]} nets={nets} />)
    const shown = () => screen.getByText(/shown$/).textContent
    // 65001: all three · 65002: IX1+IX3 · 65003: IX2 · 65004: IX3
    const col = screen.getByRole('button', { name: 'IX1 + IX3 only: 1 network' })
    fireEvent.click(col)
    expect(col).toHaveAttribute('aria-pressed', 'true')
    expect(shown()).toBe('1 shown')
    expect(screen.getByRole('link', { name: 'AS65002' })).toBeInTheDocument()
    expect(screen.getByText(/^Member at/)).toHaveTextContent('Member at IX1, IX3')
    // clicking it again clears the filter
    fireEvent.click(col)
    expect(col).toHaveAttribute('aria-pressed', 'false')
    expect(shown()).toBe('4 shown')
    expect(screen.getByRole('button', { name: 'All 3: 1 network' })).toBeInTheDocument()
  })
})
