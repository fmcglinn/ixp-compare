import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { makeIx, port } from '../lib/testFixtures'
import { CompositionTab } from './CompositionTab'

// 200 ports: 198 at 1000, 1 at 1024 (0.5%), 1 at 2048 (0.5%).
const ports = [
  ...Array.from({ length: 198 }, (_, i) => port(64500 + i, { speed: 1000 })),
  port(65000, { speed: 1024 }),
  port(65001, { speed: 2048 }),
]

describe('CompositionTab port speed', () => {
  test('rare speeds are grouped as Other until expanded; exact speeds are never merged', () => {
    render(<CompositionTab ixs={[makeIx(1, ports)]} nets={{}} />)
    expect(screen.getByText('1 Gbps')).toBeInTheDocument()
    expect(screen.getByText('Other (2 speeds)')).toBeInTheDocument()
    expect(screen.queryByText('1,024 Mbps')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Show all 3 speeds' }))
    expect(screen.getByText('1,024 Mbps')).toBeInTheDocument()
    expect(screen.getByText('2,048 Mbps')).toBeInTheDocument()
    expect(screen.getAllByText('1 Gbps')).toHaveLength(1)
    expect(screen.queryByText(/^Other/)).toBeNull()
  })
})
