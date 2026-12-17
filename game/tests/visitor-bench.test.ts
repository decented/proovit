// @vitest-environment jsdom
import {expect, it, vi} from 'vitest'
import {createVisitorTurns} from '@ui/overlays/visitorTurns'
import type {VisitorTurnPlan} from '@core/types'
import type {pettingPortrait} from '@world/pettingPortrait'

it('checks equal visitor turns, pauses farm time, resumes, and gives each guinea pig a turn', () => {
  vi.useFakeTimers()
  const animals = ['Pebble','Button','Pumpkin','Maple','Bean','Daisy'].map((name, i) => ({name,animalId:'pig-'+i}))
  let plan: VisitorTurnPlan = {ids:animals.map(a=>a.animalId),total:30,planned:false,elapsed:0,misses:0,shared:0}
  const portrait = () => ({el:document.createElementNS('http://www.w3.org/2000/svg','svg'),draw:vi.fn()} as unknown as ReturnType<typeof pettingPortrait>)
  const open = () => {
    const view = createVisitorTurns({plan, animals, portrait,save:next=>{plan=next},close:vi.fn(),reducedMotion:true,
      audio:{speak:vi.fn(),speakText:vi.fn(),cancel:vi.fn(),attachHoldToHear:vi.fn()}})
    document.body.append(view.el)
    return view
  }
  const press = (label:string) => [...document.querySelectorAll('button')].find(b=>b.textContent===label)!.click()
  let view = open()
  try {
    const input = view.el.querySelector('input')!
    input.value = '6'
    press('Check'); press('Check')
    expect(plan.misses).toBe(2)
    expect(view.el.textContent).toContain('Keep going until you have shared all 30 minutes.')
    for(let i=0;i<5;i++) press('Give each pair one more minute')
    expect(input.value).toBe('5')
    press('Check')
    expect(view.el.textContent).toContain('That’s right. 30 ÷ 6 is 5 minutes each.')
    expect(view.el.textContent).toContain('Daisy · 25–30 min')
    vi.advanceTimersByTime(2000)
    expect(plan.elapsed).toBe(1)
    press('Pause turns')
    vi.advanceTimersByTime(8000)
    expect(plan.elapsed).toBe(1)
    view.destroy()
    vi.advanceTimersByTime(10000)
    view = open()
    press('Resume turns')
    for(const a of animals) {
      expect(view.el.querySelector('h3')?.textContent).toContain(a.name)
      press('Finish this turn')
    }
    expect(plan.elapsed).toBe(30)
    expect(view.el.textContent).toContain('All 6 guinea pigs had a turn')
    vi.advanceTimersByTime(60000)
    expect(plan.elapsed).toBe(30)
  } finally {view.destroy();vi.useRealTimers()}
})
