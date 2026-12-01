import { fireEvent, render, screen, within } from '@testing-library/react'
import type { IxFacility } from '../data/types'
import { describe, expect, test, vi } from 'vitest'
import { makeFac, makeIx, net, port } from '../lib/testFixtures'
import { FacilityPeersTab } from './FacilityPeersTab'

// Facility 1: AS65001, AS65002, AS65003     Facility 2: AS65003, AS65004     Facility 4: AS65003, AS65005
// IX 1: AS65001, AS65003                    IX 2: AS65004
const facs = [
  makeFac(1, [65001, 65002, 65003], { name: 'Alpha DC', city: 'Metro', country: 'XX', org: 'Alpha Ltd' }),
  makeFac(2, [65003, 65004], { name: 'Beta Tower', city: 'Metro', country: 'XX' }),
  makeFac(3, [], { name: 'Gamma Hall' }),
  makeFac(4, [65003, 65005], { name: 'Delta Yard', city: 'Metro', country: 'XX' }),
]
const ix1 = makeIx(1, [port(65001), port(65003)])
const ix2 = makeIx(2, [port(65004)])
const nets = {
  status: 'ok' as const,
  value: {
    '65001': net([1], { n: 'Net One' }),
    '65002': net([], { n: 'Net Two' }),
    '65003': net([1], { n: 'Net Three' }),
    '65004': net([2], { n: 'Net Four' }),
    '65005': net([], { n: 'Net Five' }),
  },
}

const show = (selected: number[], ixs = [ix1, ix2], onChange = vi.fn()) => {
  render(<FacilityPeersTab ixs={ixs} nets={nets} facs={facs} selected={selected} onChange={onChange} />)
  return onChange
}
const card = (label: string) =>
  [...document.querySelectorAll('.card-label')].find((l) => l.textContent === label)!.closest('.card')!
const rowOf = (name: string | RegExp) => screen.getByRole('rowheader', { name }).closest('tr')!
/** A cell's text as a screen reader gets it: a facility cell's letter badge is hidden from it. */
const spoken = (el: Element) => {
  const copy = el.cloneNode(true) as Element
  copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove())
  return copy.textContent
}
const cells = (tr: Element) => within(tr as HTMLElement).getAllByRole('cell').map(spoken)
const shown = () => screen.getByText(/shown$/).textContent

describe('FacilityPeersTab', () => {
  test('two facilities: in both, and only in each', () => {
    show([1, 2])
    expect(card('In any of the 2')).toHaveTextContent(/4$/)
    expect(card('In all 2')).toHaveTextContent(/1$/)
    expect(card('Only in A')).toHaveTextContent(/Alpha DC2$/)
    expect(card('Only in B')).toHaveTextContent(/Beta Tower1$/)
    expect(screen.getByRole('heading', { name: 'Networks (4 distinct ASNs)' })).toBeInTheDocument()
  })

  test('three facilities: every exact combination counts each network once', () => {
    show([1, 2, 4])
    expect(card('In all 3')).toHaveTextContent(/1$/)
    expect(card('Only in A')).toHaveTextContent(/Alpha DC2$/)
    expect(card('Only in C')).toHaveTextContent(/Delta Yard1$/)
    // 65001, 65002: Alpha · 65003: all · 65004: Beta · 65005: Delta
    for (const label of ['Alpha DC only: 2 networks', 'All 3: 1 network', 'Beta Tower only: 1 network', 'Delta Yard only: 1 network'])
      expect(screen.getByRole('img', { name: label })).toBeInTheDocument()
    expect(screen.getAllByRole('img')).toHaveLength(4)
    expect(screen.getByRole('heading', { name: 'Networks (5 distinct ASNs)' })).toBeInTheDocument()
  })

  test('each facility keeps its own row: its networks not at each selected IX, and at none', () => {
    show([1, 2])
    expect(screen.getAllByRole('columnheader').slice(0, 5).map((h) => h.textContent)).toEqual([
      'Facility', 'Networks', '1Not at IX1', '2Not at IX2', 'Not at any of them',
    ])
    // networks, not at IX1, not at IX2, not at any
    expect(cells(rowOf(/Alpha DC/))).toEqual(['3', '1 (33.3%)', '3 (100.0%)', '1 (33.3%)'])
    expect(cells(rowOf(/Beta Tower/))).toEqual(['2', '1 (50.0%)', '1 (50.0%)', '0 (0.0%)'])
    // a network in both facilities counts once here
    expect(cells(rowOf('In any of the 2'))).toEqual(['4', '2 (50.0%)', '3 (75.0%)', '1 (25.0%)'])
  })

  test('with one IX the network table still says who is on it', () => {
    show([1, 2], [ix1])
    const row = screen.getByRole('link', { name: 'AS65004' }).closest('tr')!
    expect(cells(row)).toEqual(['AS65004', 'Net Four', 'No', 'Yes', '0/1'])
  })

  test('with one IX there is no separate "not at any" column', () => {
    show([1, 2], [ix1])
    expect(screen.queryByRole('columnheader', { name: 'Not at any of them' })).toBeNull()
    expect(cells(rowOf(/Alpha DC/))).toEqual(['3', '1 (33.3%)'])
  })

  test('selecting a count lists exactly those networks below; selecting it again shows them all', () => {
    show([1, 2])
    const count = screen.getByRole('button', { name: '1: networks in Beta Tower that are not at IX1' })
    expect(count).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(count)
    expect(count).toHaveAttribute('aria-pressed', 'true')
    expect(shown()).toBe('1 shown')
    expect(screen.getByRole('link', { name: 'AS65004' })).toBeInTheDocument()
    expect(document.querySelector('.presence-summary')).toHaveTextContent('In Beta Tower · not at IX1')
    // another count replaces the first
    fireEvent.click(screen.getByRole('button', { name: '3: networks in Alpha DC that are not at IX2' }))
    expect(count).toHaveAttribute('aria-pressed', 'false')
    expect(shown()).toBe('3 shown')
    fireEvent.click(screen.getByRole('button', { name: '3: networks in Alpha DC that are not at IX2' }))
    expect(shown()).toBe('4 shown')
  })

  test('the "any facility" and "not at any" counts list across facilities and IXs', () => {
    show([1, 2])
    fireEvent.click(screen.getByRole('button', { name: '3: networks in any of the 2 facilities that are not at IX2' }))
    expect(shown()).toBe('3 shown') // 65001, 65002, 65003
    fireEvent.click(screen.getByRole('button', { name: '1: networks in Alpha DC that are at none of the selected IXs' }))
    expect(shown()).toBe('1 shown')
    expect(screen.getByRole('link', { name: 'AS65002' })).toBeInTheDocument()
    // the filter menus show the same ticks, each counting its own, and can change them
    fireEvent.click(screen.getByRole('button', { name: 'Filter by facility (1) ▾' }))
    expect(screen.getByLabelText('In Alpha DC')).toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: 'Filter by IX (2) ▾' }))
    expect(screen.getByLabelText('Not at IX1')).toBeChecked()
    fireEvent.click(screen.getByLabelText('Not at IX1'))
    // now: in Alpha DC and not at IX2, which has none of its three networks
    expect(shown()).toBe('3 shown')
  })

  test('lists a network that is on none of the selected IXs', () => {
    show([1, 2])
    const row = screen.getByRole('link', { name: 'AS65002' }).closest('tr')!
    // ASN, name, in Alpha DC, in Beta Tower, on IXs
    expect(cells(row)).toEqual(['AS65002', 'Net Two', 'Yes', 'No', '0/2'])
  })

  test('no IX columns: the table counts IXs, and the name opens the ports at each IX', () => {
    show([1, 2], [ix1, makeIx(2, [port(65004), port(65001, { speed: 100000, rs: true, v6: '2001:db8::1' }), port(65001)])])
    const row = screen.getByRole('link', { name: 'AS65001' }).closest('tr')!
    expect(cells(row)).toEqual(['AS65001', 'Net One', 'Yes', 'No', '2/2'])

    fireEvent.click(screen.getByRole('button', { name: 'Net One' }))
    const panel = screen.getByRole('dialog', { name: 'Net One: IX ports' })
    const line = (ix: string) =>
      within(within(panel).getByRole('rowheader', { name: new RegExp(ix) }).closest('tr')!).getAllByRole('cell').map((c) => c.textContent)
    expect(line('IX1')).toEqual(['1', '10 Gbps', 'No', 'No'])
    expect(line('IX2')).toEqual(['2', '110 Gbps', 'Yes', 'Yes'])
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Net Two' }))
    const two = screen.getByRole('dialog', { name: 'Net Two: IX ports' })
    expect(within(two).getAllByText('Not a member')).toHaveLength(2)
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test('a name near the bottom of the window opens its panel above the name', () => {
    // jsdom has no layout: put the name 20px from the bottom of a 600px window, the panel 200px tall.
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(200)
    show([1, 2])
    const name = screen.getByRole('button', { name: 'Net One' })
    vi.spyOn(name, 'getBoundingClientRect').mockReturnValue({ top: 560, bottom: 580, left: 10 } as DOMRect)
    fireEvent.click(name)
    expect(screen.getByRole('dialog', { name: 'Net One: IX ports' }).style.top).toBe('356px')
    vi.restoreAllMocks()
  })

  test('the network table heads its facility columns with their names, and has no type or policy', () => {
    show([1, 2])
    const table = screen.getByRole('heading', { name: /^Networks/ }).closest('section')!.querySelector('table')!
    const heads = within(table).getAllByRole('columnheader').map((h) => h.textContent)
    expect(heads).toEqual(['ASN', 'Name', 'AAlpha DC', 'BBeta Tower', 'At IXs'])
    expect(within(table).getByText('Alpha DC')).toHaveAttribute('title', 'Alpha DC')
    expect(screen.queryByText(/Type and policy/)).toBeNull()
  })

  test('filters on facility and IX together', () => {
    show([1, 2])
    expect(shown()).toBe('4 shown')
    // facilities and IXs have a menu each, and only their own rows
    fireEvent.click(screen.getByRole('button', { name: 'Filter by facility ▾' }))
    const facMenu = screen.getByRole('group', { name: 'Filter by facility' })
    expect(within(facMenu).getAllByRole('rowheader').map((r) => r.textContent)).toEqual(['All', 'A Alpha DC', 'B Beta Tower'])
    fireEvent.click(screen.getByLabelText('In Alpha DC'))
    expect(shown()).toBe('3 shown')
    fireEvent.click(screen.getByLabelText('Not in Beta Tower'))
    expect(shown()).toBe('2 shown') // 65001, 65002
    fireEvent.click(screen.getByRole('button', { name: 'Filter by IX ▾' }))
    const ixMenu = screen.getByRole('group', { name: 'Filter by IX' })
    expect(within(ixMenu).getAllByRole('rowheader').map((r) => r.textContent)).toEqual(['All', 'IX1', 'IX2'])
    fireEvent.click(screen.getByLabelText('Not at IX1'))
    expect(shown()).toBe('1 shown')
    expect(screen.getByRole('link', { name: 'AS65002' })).toBeInTheDocument()
    // Clear in the IX menu leaves the facility ticks alone
    fireEvent.click(within(ixMenu).getByRole('button', { name: 'Clear' }))
    expect(shown()).toBe('2 shown')
    expect(screen.getByRole('button', { name: 'Filter by facility (2) ▾' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Filter by IX ▾' })).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Not at IX1'))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(document.querySelector('.presence-summary')).toHaveTextContent('In Alpha DC · not in Beta Tower · not at IX1')
  })

  test('"All" ticks a whole column of its own menu, and shows when only some are ticked', () => {
    show([1, 2, 4])
    fireEvent.click(screen.getByRole('button', { name: 'Filter by IX ▾' }))
    const notAtAll = screen.getByLabelText('All IXs: Not at')
    fireEvent.click(notAtAll)
    expect(screen.getByLabelText('Not at IX1')).toBeChecked()
    expect(screen.getByLabelText('Not at IX2')).toBeChecked()
    expect(shown()).toBe('2 shown') // 65002, 65005: on neither IX
    expect(screen.getByRole('button', { name: 'Filter by IX (2) ▾' })).toBeInTheDocument()
    // "Member at" for all replaces "Not at"
    fireEvent.click(screen.getByLabelText('All IXs: Member at'))
    expect(screen.getByLabelText('Not at IX1')).not.toBeChecked()
    expect(notAtAll).not.toBeChecked()
    expect(shown()).toBe('0 shown')
    // one unticked: "All" shows as partly ticked
    fireEvent.click(screen.getByLabelText('Member at IX2'))
    const atAll = screen.getByLabelText('All IXs: Member at') as HTMLInputElement
    expect(atAll.indeterminate).toBe(true)
    expect(atAll).toHaveAttribute('aria-checked', 'mixed')
    fireEvent.click(atAll) // ticks the rest
    expect(screen.getByLabelText('Member at IX2')).toBeChecked()
    fireEvent.click(atAll) // and unticks all
    expect(shown()).toBe('5 shown')

    // the facility menu's "All" covers only facilities
    fireEvent.click(screen.getByRole('button', { name: 'Filter by facility ▾' }))
    fireEvent.click(screen.getByLabelText('All facilities: In'))
    expect(shown()).toBe('1 shown') // 65003, in all three
    expect(screen.getByRole('button', { name: 'Filter by facility (3) ▾' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Filter by IX ▾' })).toBeInTheDocument()
  })

  test('the IX menu shows with a single IX; the facility menu needs two facilities', () => {
    show([1], [ix1])
    expect(screen.getByRole('button', { name: 'Filter by IX ▾' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Filter by facility/ })).toBeNull()
  })

  test('with no IX selected the comparison still shows, and the IX table gives a hint instead', () => {
    show([1, 2], [])
    expect(card('In all 2')).toHaveTextContent(/1$/)
    expect(screen.getByText(/Select one or more IXs above/)).toBeInTheDocument()
    expect(screen.queryByRole('rowheader', { name: 'In any of the 2' })).toBeNull()
    expect(shown()).toBe('4 shown')
  })

  test('one facility: its networks against the IXs, with nothing to compare yet', () => {
    show([2])
    expect(screen.getByText(/Add another facility above to compare them/)).toBeInTheDocument()
    expect(screen.queryByText('In all 1')).toBeNull()
    expect(cells(rowOf(/Beta Tower/))).toEqual(['2', '1 (50.0%)', '1 (50.0%)', '0 (0.0%)'])
    expect(screen.queryByRole('rowheader', { name: /In any of/ })).toBeNull()
    expect(shown()).toBe('2 shown')
  })

  test('a facility no network lists compares as empty', () => {
    show([1, 3])
    expect(card('In all 2')).toHaveTextContent(/0$/)
    expect(card('Only in A')).toHaveTextContent(/Alpha DC3$/)
    expect(card('Only in B')).toHaveTextContent(/Gamma Hall0$/)
    expect(cells(rowOf(/Gamma Hall/))).toEqual(['0', '0 (n/a)', '0 (n/a)', '0 (n/a)'])
  })

  test('asks for facilities when none is picked', () => {
    show([])
    expect(screen.getByText('Search above and pick the facilities to compare.')).toBeInTheDocument()
  })

  test('search adds a facility after the ones picked, and leaves those out of the results', () => {
    const onChange = show([1, 2])
    fireEvent.change(screen.getByLabelText('Search facilities'), { target: { value: 'metro' } })
    const results = screen.getByRole('list', { name: 'Facility search results' })
    expect(within(results).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringMatching(/^Delta Yard.*2 networks$/),
    ])
    fireEvent.click(within(results).getByRole('button'))
    expect(onChange).toHaveBeenCalledWith([1, 2, 4])
  })

  test('suggests other facilities in the same metro and adds one when chosen', () => {
    const onChange = show([1])
    // Beta Tower and Delta Yard share Alpha DC's exact city and country; Gamma Hall has none
    fireEvent.click(screen.getByRole('button', { name: /2 more facilities in the same metro/ }))
    const list = screen.getByRole('list', { name: 'Facility suggestions' })
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringMatching(/^\+ Beta Tower.*\(same city: Metro, XX\)$/),
      expect.stringMatching(/^\+ Delta Yard.*\(same city: Metro, XX\)$/),
    ])
    fireEvent.click(within(list).getByRole('button', { name: /Delta Yard/ }))
    expect(onChange).toHaveBeenCalledWith([1, 4])
  })

  test("suggests the selected IXs' facilities, naming the IXs that list each", () => {
    const listed = (id: number): IxFacility => {
      const { asns: _, ...fac } = facs[id - 1]
      return fac
    }
    const a = makeIx(1, [port(65001)], { name: 'IX One', facilities: [listed(1), listed(3)] })
    const b = makeIx(2, [port(65004)], { name: 'IX Two', facilities: [listed(1), listed(3), listed(4)] })
    const onChange = show([1], [a, b])
    fireEvent.click(screen.getByRole('button', { name: /2 more facilities listed by the selected IXs/ }))
    expect(screen.getByText(/IX One, IX Two, as PeeringDB lists them/)).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Facilities of the selected IXs' })
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringMatching(/^\+ Gamma Hall.*\(listed by IX One, IX Two\)$/),
      expect.stringMatching(/^\+ Delta Yard.*\(listed by IX Two\)$/),
    ])
    fireEvent.click(within(list).getByRole('button', { name: /Gamma Hall/ }))
    expect(onChange).toHaveBeenCalledWith([1, 3])
  })

  test("with no facility picked yet, the IXs' facilities are offered to start from", () => {
    const { asns: _, ...beta } = facs[1]
    const a = makeIx(1, [], { name: 'IX One', facilities: [beta] })
    show([], [a])
    expect(screen.getByRole('button', { name: /1 more facility listed by IX One/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /same metro/ })).toBeNull()
  })

  test('chips carry the letters in the order picked, and are removable', () => {
    const onChange = show([4, 1, 2])
    const chips = screen.getByRole('list', { name: 'Selected facilities' })
    expect(within(chips).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringMatching(/^ADelta Yard2 networks/),
      expect.stringMatching(/^BAlpha DC3 networks/),
      expect.stringMatching(/^CBeta Tower2 networks/),
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Remove Alpha DC' }))
    expect(onChange).toHaveBeenCalledWith([4, 2])
    fireEvent.click(screen.getByRole('button', { name: 'Clear facilities' }))
    expect(onChange).toHaveBeenCalledWith([])
  })

  test('an id that is not in the data is reported, not ignored', () => {
    show([1, 999, 2])
    expect(screen.getByRole('alert')).toHaveTextContent('Facility 999 is not in the PeeringDB data')
    // no comparison until it is removed: the letters on the chips would not match the columns
    expect(screen.queryByText('In all 2')).toBeNull()
  })
})
