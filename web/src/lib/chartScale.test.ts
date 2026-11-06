import { describe, expect, test } from 'vitest'
import { pctAxis } from './chartScale'

describe('pctAxis', () => {
  test('rounds the top up to a tidy step, about four gridlines', () => {
    expect(pctAxis(62.3)).toEqual({ max: 80, ticks: [0, 20, 40, 60, 80] })
    expect(pctAxis(33)).toEqual({ max: 40, ticks: [0, 10, 20, 30, 40] })
    expect(pctAxis(7.2)).toEqual({ max: 8, ticks: [0, 2, 4, 6, 8] })
  })
  test('never passes 100%, and an empty chart still has an axis', () => {
    expect(pctAxis(99)).toEqual({ max: 100, ticks: [0, 25, 50, 75, 100] })
    expect(pctAxis(0)).toEqual({ max: 1, ticks: [0, 0.25, 0.5, 0.75, 1] })
  })
})
