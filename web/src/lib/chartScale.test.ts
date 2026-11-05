import { describe, expect, test } from 'vitest'
import { rampStep } from './chartScale'

describe('rampStep', () => {
  test('spreads speeds from lightest (1) to darkest (9)', () => {
    expect([0, 1, 2].map((i) => rampStep(i, 3))).toEqual([1, 5, 9])
  })
  test('a single speed sits mid-ramp', () => {
    expect(rampStep(0, 1)).toBe(5)
  })
})
