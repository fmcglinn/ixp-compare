import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { facEntry, makeFac } from '../lib/testFixtures'
import { MAX_FACS } from '../lib/urlState'
import { FacPicker } from './FacPicker'

describe('FacPicker selection limit', () => {
  const facs = [
    makeFac(1, [65001], { name: 'Alpha DC', city: 'Metro', country: 'XX' }),
    makeFac(2, [65002], { name: 'Beta Tower', city: 'Metro', country: 'XX' }),
  ].map(facEntry)
  // Ids that are not in the list: the picker shows them as "Facility <id>".
  const others = (n: number) => Array.from({ length: n }, (_, i) => 5000 + i)

  test('the last free place can still be filled', () => {
    const onChange = vi.fn()
    const selected = [1, ...others(MAX_FACS - 2)]
    render(<FacPicker facs={facs} selected={selected} onChange={onChange} />)
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.change(screen.getByLabelText('Search facilities'), { target: { value: 'beta' } })
    fireEvent.click(screen.getByRole('button', { name: /Beta Tower/ }))
    expect(onChange).toHaveBeenCalledWith([...selected, 2])
  })

  test('at the limit nothing can be added, and the picker says why', () => {
    const onChange = vi.fn()
    render(<FacPicker facs={facs} selected={[1, ...others(MAX_FACS - 1)]} onChange={onChange} />)
    expect(screen.getByRole('status')).toHaveTextContent(`${MAX_FACS} facilities selected`)
    expect(screen.getByLabelText('Search facilities')).toBeDisabled()
    // Beta Tower is in the same metro as Alpha DC, so it would be suggested below the limit.
    expect(screen.queryByRole('button', { name: /in the same metro/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Remove Alpha DC' }))
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange.mock.calls[0][0]).toHaveLength(MAX_FACS - 1)
  })
})
