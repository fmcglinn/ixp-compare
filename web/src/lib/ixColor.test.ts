import { describe, expect, test } from 'vitest'
import { ixColor, ixSlot } from './ixColor'

describe('ixSlot', () => {
  test('1..8 map to their own slot', () => {
    expect([1, 2, 8].map(ixSlot)).toEqual([1, 2, 8])
  })
  test('past 8, zero, negatives and fractions have no slot', () => {
    expect([9, 20, 0, -1, 1.5].map(ixSlot)).toEqual([null, null, null, null, null])
  })
  test('ixColor uses the slot token, grey without one', () => {
    expect(ixColor(3)).toBe('var(--ix-3)')
    expect(ixColor(9)).toBe('var(--muted)')
  })
})
