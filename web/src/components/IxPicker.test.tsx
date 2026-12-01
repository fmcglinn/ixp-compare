import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { frankfurtIndex } from '../test/indexFixtures'
import { MAX_IXS } from '../lib/urlState'
import { IxPicker } from './IxPicker'

describe('IxPicker suggestions', () => {
  test('suggest only exact city+country or shared campus, labelled, never near-miss cities', () => {
    render(<IxPicker index={frankfurtIndex} selected={[31]} onChange={() => {}} />)
    expect(screen.queryByRole('list', { name: 'Suggestions' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /3 more IXs in the same metro/ }))
    const list = screen.getByRole('list', { name: 'Suggestions' })
    const items = within(list).getAllByRole('listitem')
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringMatching(/^\+ NL-ix.*\(shared campus\)$/),
      expect.stringMatching(/^\+ Equinix Frankfurt.*\(same city: Frankfurt, DE · shared campus\)$/),
      expect.stringMatching(/^\+ KleyReX.*\(same city: Frankfurt, DE\)$/),
    ])
    expect(within(list).queryByText(/LOCIX/)).toBeNull()
    expect(within(list).queryByText(/Lowercase IX/)).toBeNull()
  })

  test('clicking a suggestion appends it in selection order', () => {
    const onChange = vi.fn()
    render(<IxPicker index={frankfurtIndex} selected={[31]} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: /more IXs in the same metro/ }))
    fireEvent.click(screen.getByRole('button', { name: /KleyReX/ }))
    expect(onChange).toHaveBeenCalledWith([31, 123])
  })

  test('search is substring and shows member counts; chips are removable', () => {
    const onChange = vi.fn()
    render(<IxPicker index={frankfurtIndex} selected={[31, 26]} onChange={onChange} />)
    fireEvent.change(screen.getByLabelText('Search IXs'), { target: { value: 'am main' } })
    const results = screen.getByRole('list', { name: 'Search results' })
    expect(within(results).getByText('LOCIX FRANKFURT')).toBeInTheDocument()
    expect(within(results).getByText('120 members')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remove DE-CIX Frankfurt' }))
    expect(onChange).toHaveBeenCalledWith([26])
  })
})

describe('IxPicker selection limit', () => {
  // Ids that are not in the index: the picker shows them as "IX <id>".
  const others = (n: number) => Array.from({ length: n }, (_, i) => 5000 + i)

  test('the last free place can still be filled', () => {
    const onChange = vi.fn()
    const selected = [31, ...others(MAX_IXS - 2)]
    render(<IxPicker index={frankfurtIndex} selected={selected} onChange={onChange} />)
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.change(screen.getByLabelText('Search IXs'), { target: { value: 'kley' } })
    fireEvent.click(screen.getByRole('button', { name: /KleyReX/ }))
    expect(onChange).toHaveBeenCalledWith([...selected, 123])
  })

  test('at the limit nothing can be added, and the picker says why', () => {
    const onChange = vi.fn()
    render(<IxPicker index={frankfurtIndex} selected={[31, ...others(MAX_IXS - 1)]} onChange={onChange} />)
    expect(screen.getByRole('status')).toHaveTextContent(`${MAX_IXS} IXs selected`)
    expect(screen.getByLabelText('Search IXs')).toBeDisabled()
    expect(screen.queryByRole('button', { name: /in the same metro/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Remove DE-CIX Frankfurt' }))
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange.mock.calls[0][0]).toHaveLength(MAX_IXS - 1)
  })
})
