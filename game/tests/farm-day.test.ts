import { describe, expect, it } from 'vitest'
import { farmDayForVisit, nextMorningNumber } from '@app/farmDay'
import { localDateIso } from '@core/clock'

const yesterday = new Date(2026,11,8,23,50).getTime()
const today = new Date(2026,11,9,0,10).getTime()
const later = new Date(2026,11,9,18,0).getTime()

const base = { daysCompleted:0, totalsHistory:[] as { day:number, totalMinor:number }[] }

describe('returning to a farm (N-56: the date decides the day)', () => {
  it('previews the saved day while the date is unchanged, the next one after', () => {
    const saved = {...base, dayState:{dayNumber:2, phase:'morning' as const, calendarDate:localDateIso(today)}}
    expect(farmDayForVisit(saved,later)).toBe(2)
    expect(farmDayForVisit(saved,yesterday)).toBe(2) // clock backwards: same day
    expect(farmDayForVisit(saved,new Date(2027,0,2).getTime())).toBe(3)
    expect(nextMorningNumber(saved)).toBe(3)
  })

  it('a finished day keeps its number until the date changes, then one next number', () => {
    const done = {...base, daysCompleted:7, dayState:{dayNumber:7, phase:'dayComplete' as const, calendarDate:localDateIso(today)}}
    expect(farmDayForVisit(done,later)).toBe(7)
    expect(farmDayForVisit(done,new Date(2027,1,9).getTime())).toBe(8) // a month away is still just the next day
  })

  it('reads the older numeric visitDate, and treats an undated save as a new day', () => {
    const legacy = {...base, dayState:{dayNumber:1, phase:'morning' as const, visitDate:20261209}}
    expect(farmDayForVisit(legacy,later)).toBe(1)
    expect(farmDayForVisit(legacy,new Date(2026,11,10,9).getTime())).toBe(2)
    expect(farmDayForVisit({...base, dayState:{dayNumber:1, phase:'morning' as const}},later)).toBe(2)
  })
})
