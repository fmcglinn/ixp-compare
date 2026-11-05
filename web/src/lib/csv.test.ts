import { afterEach, describe, expect, test, vi } from 'vitest'
import { downloadCsv, toCsv } from './csv'

describe('toCsv', () => {
  test('plain cells, CRLF between records', () => {
    expect(toCsv(['a', 'b'], [[1, 'x'], [2, 'y']])).toBe('a,b\r\n1,x\r\n2,y')
  })

  test('quotes fields with commas, quotes and newlines; doubles quotes', () => {
    expect(toCsv(['h'], [['a,b'], ['say "hi"'], ['line1\nline2'], ['cr\r']])).toBe(
      'h\r\n"a,b"\r\n"say ""hi"""\r\n"line1\nline2"\r\n"cr\r"',
    )
  })

  test('null and undefined become empty cells; booleans and numbers are stringified', () => {
    expect(toCsv(['a', 'b', 'c', 'd'], [[null, undefined, true, 0]])).toBe('a,b,c,d\r\n,,true,0')
  })

  test('headers are quoted too', () => {
    expect(toCsv(['Name, long'], [])).toBe('"Name, long"')
  })

  test('optional UTF-8 BOM for Excel', () => {
    expect(toCsv(['a'], [['é']], { bom: true })).toBe('﻿a\r\né')
    expect(toCsv(['a'], [])).not.toMatch(/^﻿/)
  })

  test('escapeFormulas is opt-in and prefixes = + - @ TAB CR string cells with an apostrophe', () => {
    const rows = [['=SUM(A1)'], ['+1'], ['-2'], ['@cmd'], ['\tx'], ['\rx'], ['safe'], ['a=b'], [-5], [null]]
    expect(toCsv(['h'], rows)).toBe('h\r\n=SUM(A1)\r\n+1\r\n-2\r\n@cmd\r\n\tx\r\n"\rx"\r\nsafe\r\na=b\r\n-5\r\n')
    expect(toCsv(['h'], rows, { escapeFormulas: true })).toBe(
      "h\r\n'=SUM(A1)\r\n'+1\r\n'-2\r\n'@cmd\r\n'\tx\r\n\"'\rx\"\r\nsafe\r\na=b\r\n-5\r\n",
    )
  })

  test('escapeFormulas escapes before quoting', () => {
    expect(toCsv(['h'], [['=1,2']], { escapeFormulas: true })).toBe(`h\r\n"'=1,2"`)
  })
})

describe('downloadCsv', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  test('clicks a temporary link with the filename and revokes the object URL', () => {
    const create = vi.fn(() => 'blob:test')
    const revoke = vi.fn()
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    vi.useFakeTimers()
    downloadCsv('out.csv', 'a,b')

    expect(create).toHaveBeenCalledOnce()
    const blob = (create.mock.calls[0] as unknown as [Blob])[0]
    expect(blob.type).toBe('text/csv;charset=utf-8')
    const a = click.mock.contexts[0] as HTMLAnchorElement
    expect(a.download).toBe('out.csv')
    expect(a.href).toBe('blob:test')
    expect(a.isConnected).toBe(false)
    expect(revoke).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(revoke).toHaveBeenCalledWith('blob:test')
  })
})
