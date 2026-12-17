import type { AudioPromptService } from '@core/ports'
import type { VisitorTurnPlan } from '@core/types'
import { t } from '@content/strings/index'
import { button, h, iconLabel, overlay } from './dom'
import type { pettingPortrait } from '@world/pettingPortrait'

interface Options {
  species?: 'guinea-pig' | 'rabbit'
  plan: VisitorTurnPlan
  animals: readonly {animalId:string; name:string}[]
  portrait(index:number): ReturnType<typeof pettingPortrait>
  audio: AudioPromptService
  reducedMotion: boolean
  save(plan: VisitorTurnPlan): void
  close(): void
}

export function createVisitorTurns(opts: Options) {
  const species = opts.species ?? 'guinea-pig'
  const {root, body} = overlay({titleKey:species === 'rabbit' ? 'turns.rabbitAction' : 'turns.action', audio:opts.audio, onExit:opts.close})
  const animals = opts.plan.ids.map(id => opts.animals.find(a => a.animalId === id)!)
  let plan = opts.plan
  const count = animals.length
  const each = plan.total / count
  let timer = 0
  let strokeTimer = 0
  let timetableOpen = false
  const update = (changes: Partial<VisitorTurnPlan>) => { plan = {...plan,...changes}; opts.save(plan) }
  const clearTimers = () => { clearInterval(timer); clearInterval(strokeTimer) }
  const slots = {count,total:plan.total, animal:t('animal.species.'+species).toLowerCase(), animals:t('animal.species.'+species+'.plural')}
  const names = animals.map(a => a.name)
  const timetable = (minutes: number) => {
    const list = h('ol','la-turns-list')
    for (const [index,name] of names.entries()) {
      const li = h('li',undefined,plan.planned ? t('turns.period',{name,start:index*minutes,end:(index+1)*minutes})
        : t('turns.slot',{name,minutes}))
      if (plan.planned && index < Math.floor(plan.elapsed / each)) li.prepend('✓ ')
      list.append(li)
    }
    return list
  }

  function showTurn() {
    clearTimers()
    body.replaceChildren()
    const turn = Math.floor(plan.elapsed / each)
    if (turn >= count) {
      body.append(iconLabel({key:'turns.finished',slots,tag:'p',audio:opts.audio}),timetable(each),
        button({key:'common.action.back',onPress:opts.close,audio:opts.audio}))
      return
    }
    const portrait = opts.portrait(turn)
    const frame = h('div','la-pet-surface')
    frame.append(portrait.el)
    const title = iconLabel({key:'turns.holding',slots:{turn:turn+1,count,name:names[turn]!},tag:'h3',audio:opts.audio})
    title.tabIndex = -1
    const clock = h('p')
    const time = () => { clock.textContent = t('turns.clock',{left:each - plan.elapsed % each,each}) }
    const advance = (minutes:number) => {
      update({elapsed:Math.min(plan.total,plan.elapsed + minutes)})
      if (Math.floor(plan.elapsed / each) !== turn) showTurn()
      else time()
    }
    const next = button({key:'turns.finishTurn',audio:opts.audio,onPress:() => advance(each - plan.elapsed % each)})
    if (turn === 0) body.append(iconLabel({key:'turns.right',slots:{...slots,each},audio:opts.audio,tag:'p'}))
    const pause = button({key:plan.paused ? 'turns.resume' : 'turns.pause',audio:opts.audio,onPress:() => {
      update({paused:!plan.paused})
      showTurn()
    }})
    const schedule = h('details')
    schedule.open = timetableOpen
    schedule.append(h('summary', undefined, t('turns.timetable')),timetable(each))
    schedule.addEventListener('toggle', () => { if (schedule.isConnected) timetableOpen = schedule.open })
    body.append(title,frame,clock,pause,next,schedule)
    time()
    if (root.isConnected) title.focus()
    timer = window.setInterval(() => {
      if (!plan.paused && !document.hidden && root.isConnected) advance(1)
    }, 2000)
    portrait.draw(true, .5)
    if (!opts.reducedMotion) {
      let beat = 0
      // The sculpted picture costs about 40 ms to draw, so the stroke is drawn
      // a little less often, at the same pace.
      strokeTimer = window.setInterval(() => {
        if (!plan.paused && !document.hidden && root.isConnected) portrait.draw(true, .5 + .5 * Math.sin(++beat * 1.17))
      }, 400)
    }
  }

  function ask() {
    const question = iconLabel({key:'turns.question',slots,tag:'p',audio:opts.audio})
    const form = h('form','la-turns-form')
    const label = h('label','la-pet-picker',t('turns.minutes'))
    const answer = h('input')
    answer.type = 'text'; answer.inputMode = 'numeric'; answer.autocomplete = 'off'
    label.append(answer)
    const check = h('button','la-btn la-btn--primary',t('turns.check'))
    check.type = 'submit'
    form.append(label,check)
    const status = h('p')
    status.setAttribute('role','status')
    const allocations = h('div')
    const explain = () => {
      if (plan.misses) status.textContent = t(plan.misses > 1 ? 'turns.help' : 'turns.again',slots)
      if (plan.shared) allocations.replaceChildren(
        h('p',undefined,t('turns.allocated',{used:count*plan.shared,total:plan.total})),timetable(plan.shared))
    }
    const share = button({key:'turns.share',audio:opts.audio,onPress:() => {
      if (plan.shared >= each) return
      update({shared:plan.shared + 1})
      answer.value = String(plan.shared)
      share.disabled = plan.shared >= each
      explain()
    }})
    share.disabled = plan.shared >= each
    if (plan.shared) answer.value = String(plan.shared)
    form.addEventListener('submit',e => {
      e.preventDefault()
      if (!/^\d+$/.test(answer.value.trim()) || Number(answer.value) !== each) {
        update({misses:plan.misses+1})
        explain(); answer.focus(); answer.select()
        return
      }
      update({planned:true})
      showTurn()
    })
    const preview = h('div','la-pet-surface')
    preview.append(opts.portrait(0).el)
    body.append(question,form,status,share,allocations,preview)
    explain()
  }
  if (plan.planned) showTurn(); else ask()
  return {el:root, destroy() { clearTimers(); root.remove() }}
}
