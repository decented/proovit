// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { buildChores } from '@core/session/director'
import { createCareBoard } from '@ui/overlays/careBoard'

it('maps each pen and job to one cell and restores its tick from the saved day', () => {
  const onChoose = vi.fn()
  const board = createCareBoard({ onChoose, onFinishVisit: vi.fn(), onClose: vi.fn(),
    audio: { speak: vi.fn(), speakText: vi.fn(), cancel: vi.fn(), attachHoldToHear: vi.fn() } })
  const chores = buildChores(2, ['goat-pen','rabbit-run','chicken-coop','duck-pond'], ['chicken-coop','duck-pond'])
  board.update(chores)
  const table = board.el.querySelector('table')!
  expect([...table.tHead!.rows[0]!.cells].map(c => c.textContent)).toEqual(['Animals','Feed','Water','Clean','Eggs'])
  expect(table.tBodies[0]!.rows).toHaveLength(4)
  expect(table.querySelectorAll('td button')).toHaveLength(14)
  for (const row of table.tBodies[0]!.rows) {
    expect(row.cells).toHaveLength(5)
    expect(row.cells[0]!.tagName).toBe('TH')
  }
  const water = table.querySelector<HTMLButtonElement>('[aria-label="Fresh water at the rabbit run"]')!
  water.click()
  expect(onChoose).toHaveBeenCalledExactlyOnceWith('water', 'rabbit-run')
  board.update(chores.map(c => c.choreId === 'water' && c.habitat === 'rabbit-run' ? {...c,status:'done'} : c))
  const tick = board.el.querySelector('[aria-label="Fresh water at the rabbit run, done"]')!
  expect(tick.closest('tr')!.rowIndex).toBe(water.closest('tr')!.rowIndex)
  expect(tick.closest('td')!.cellIndex).toBe(water.closest('td')!.cellIndex)
  expect(board.el.querySelector('[aria-label="Fresh water at the goat pen"]')?.tagName).toBe('BUTTON')
  expect(board.el.querySelectorAll('[aria-label="No job here today"]')).toHaveLength(2)
  board.update([chores[0]!])
  expect(board.el.querySelectorAll('tbody tr')).toHaveLength(1)
  expect(board.el.querySelectorAll('td button')).toHaveLength(1)
  board.destroy()
})
