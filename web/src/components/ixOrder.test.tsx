import { render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { useIxOrdinal } from '../lib/ixOrderContext'
import { IxOrderProvider } from './ixOrder'

function Ords({ ids }: { ids: number[] }) {
  const ordOf = useIxOrdinal(ids.map((id) => ({ id })))
  return <p>{ids.map(ordOf).join(',')}</p>
}

describe('useIxOrdinal', () => {
  test('without a provider, numbers follow the given list', () => {
    render(<Ords ids={[31, 26]} />)
    expect(screen.getByText('1,2')).toBeInTheDocument()
  })
  test('with a provider, numbers follow the selection even when an IX is missing from the list', () => {
    render(
      <IxOrderProvider ids={[26, 999, 31]}>
        <Ords ids={[26, 31]} />
      </IxOrderProvider>,
    )
    expect(screen.getByText('1,3')).toBeInTheDocument()
  })
})
