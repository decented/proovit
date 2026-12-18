import { catalogue, t } from '@content/strings/index'
import { h, svgIcon } from '@ui/overlays/dom'
import type { BenchContext, Workbench } from '../contract'
import { available, control, createDevice, finish, measured, move, nextSlot, type Device } from './device'
import { updateInstruments } from './instruments'
import { stationArt } from './postcard'
import { radio } from './sound'
import { benchStyle, motionAllowed } from './style'
import { piece } from './tokens'

const rackKeys = {
  count: 'starbase.scan.total',
  'missing-part': 'starbase.part.total',
  addition: 'starbase.add.total',
  subtraction: 'starbase.take.total',
} as const

function rackAction(ctx: BenchContext): string {
  if (ctx.relation === 'count') return 'starbase.scan'
  if (ctx.relation === 'subtraction') return ctx.mission.id === 'rover' ? 'starbase.deliverRock' : 'starbase.useCell'
  return ctx.mission.id === 'habitat' ? 'starbase.addBottle' : 'starbase.loadCell'
}

function disable(button: HTMLButtonElement, inactive: boolean) {
  // Keep the focus ring in place after the last move.
  button.setAttribute('aria-disabled', String(inactive))
}

function gauge(parent: HTMLElement, key: string) {
  const value = h('strong', 'sb-number')
  const meter = h('div', 'sb-meter')
  meter.append(h('span', '', t(key)), value)
  parent.append(meter)
  return (n: number) => { value.textContent = String(n) }
}

function button(ctx: BenchContext, key: string, press: (event: MouseEvent) => void,
  style = 'sb-action', slots?: Record<string, number | string>) {
  const el = h('button', style)
  el.type = 'button'
  el.setAttribute('aria-label', t(key, slots))
  if (style === 'sb-action') el.append(svgIcon(catalogue[key]!.iconId!), h('span', '', t(key, slots)))
  ctx.audio.attachHoldToHear(el, key, slots)
  el.addEventListener('click', event => {
    if (el.getAttribute('aria-disabled') !== 'true') press(event)
  })
  return el
}

export function bench(ctx: BenchContext): Workbench {
  const id = ctx.mission.id
  const motion = motionAllowed(ctx.prefs)
  const sound = radio(ctx.prefs)
  const el = h('div', 'sb-console')
  if (ctx.prefs.highContrast) el.classList.add('sb-contrast')
  if (motion) el.classList.add('sb-motion')
  const head = h('div', 'sb-head')
  const art = h('div', 'sb-machine')
  art.innerHTML = stationArt(id, false)
  head.append(art)
  head.setAttribute('role', 'status')
  const work = h('div', 'sb-work')
  const actions = h('div', 'sb-actions')
  const footer = h('div', 'sb-actions')
  el.append(h('style', '', benchStyle), head, work, actions, footer)

  // The checkpoint contains only the player's choices. Replaying the choices
  // reconstructs undo as well as the board, including out-of-order taps.
  let state = createDevice(ctx)
  const steps: number[] = []
  const snapshots: Device[] = []
  let solved = false
  let destroyed = false
  let paint: () => void

  function record(action: number) {
    const next = move(state, action)
    if (state === next) return false
    snapshots.push(state)
    steps.push(action)
    state = next
    return true
  }
  for (const action of ctx.saved ?? []) record(action)

  function render() {
    paint()
    updateInstruments(art, id, state)
  }

  function change(event: MouseEvent, action?: number) {
    if (solved || destroyed) return
    if (action === undefined) {
      const previous = snapshots.pop()
      if (!previous) return
      steps.pop()
      state = previous
    } else if (!record(action)) return
    render()
    disable(undo, !steps.length)
    if (motion && state.kind === 'cargo' && action === control.drive && art.animate) {
      art.animate(
        [{ transform: 'translateX(0)' }, { transform: 'translateX(40%)', opacity: 0 },
          { transform: 'translateX(-28%)', opacity: 0 }, { transform: 'translateX(0)' }],
        { duration: 470, easing: 'ease-in-out' },
      )
    }
    sound.chirp(action === undefined, steps.length)
    ctx.change([...steps], action === undefined ? 'undo' : event.detail ? 'tapToPlace' : 'keyboard')
  }

  const undo = button(ctx, 'starbase.undo', event => change(event))
  undo.classList.add('sb-undo')
  disable(undo, !steps.length)
  const commit = button(ctx, 'starbase.commit.' + id, () => {
    if (!solved && !destroyed) ctx.answer(measured(state))
  })
  commit.classList.add('sb-commit')
  footer.append(undo, commit)

  function addAction(key: string, action: number) {
    const press = button(ctx, key, event => change(event, action))
    actions.append(press)
    return press
  }

  function instructions(key: string) {
    const help = h('p', 'sb-help', t(key))
    ctx.audio.attachHoldToHear(help, key)
    work.append(help)
    const grid = h('div', 'sb-grid')
    work.append(grid)
    return grid
  }

  switch (state.kind) {
    case 'rack': {
      const count = gauge(head, rackKeys[state.operation])
      const tray = h('div', 'sb-tray')
      const itemKey = 'starbase.rack.' + id
      const key = rackAction(ctx)
      const next = button(ctx, key, event => {
        if (state.kind === 'rack') change(event, nextSlot(state))
      })
      // The shortcut comes first in the tab order even on a rack of twenty.
      work.append(actions, tray)
      actions.append(next)
      const pieces = Array.from({ length: state.capacity }, (_, i) => {
        const slot = button(ctx, itemKey, event => change(event, i), 'sb-slot')
        slot.innerHTML = piece(id)
        tray.append(slot)
        return slot
      })
      paint = () => {
        if (state.kind !== 'rack') return
        const rack = state
        count(measured(rack)!)
        disable(next, nextSlot(rack) < 0)
        pieces.forEach((slot, i) => {
          const canMove = available(rack, i)
          const used = rack.slots.includes(i)
          const empty = rack.operation === 'subtraction' ? used : rack.operation !== 'count' && canMove
          slot.classList.toggle('sb-empty', empty)
          slot.classList.toggle('sb-lit', used && !empty)
          slot.setAttribute('aria-pressed', String(used))
          slot.setAttribute('aria-label', t(empty ? canMove ? key : 'starbase.rack.empty' : itemKey))
          disable(slot, !canMove)
          slot.tabIndex = canMove ? 0 : -1
        })
      }
      break
    }
    case 'banks': {
      const power = gauge(head, 'starbase.banks.status')
      const grid = instructions('starbase.banks.help')
      const switches = state.panels.map((amount, i) => {
        const name = String.fromCharCode(65 + i)
        const bank = button(ctx, 'starbase.banks.switch', event => change(event, i), 'sb-bank', { name, amount })
        const panels = h('span', 'sb-tiles')
        panels.style.gridTemplateColumns = 'repeat(' + Math.min(amount, 6) + ', minmax(0, 17px))'
        for (let j = 0; j < amount; j++) panels.append(h('span', 'sb-panel'))
        bank.append(h('span', 'sb-letter', name), panels, svgIcon('check', 19))
        grid.append(bank)
        return bank
      })
      paint = () => {
        if (state.kind !== 'banks') return
        power(measured(state)!)
        state.active.forEach((on, i) => {
          switches[i]!.setAttribute('aria-pressed', String(on))
          disable(switches[i]!, on)
        })
      }
      break
    }
    case 'domes': {
      const reserve = gauge(head, 'starbase.domes.store')
      const grid = instructions('starbase.domes.help')
      const round = addAction('starbase.domes.round', control.round)
      const valves = state.bottles.map((_, i) => {
        const name = String.fromCharCode(65 + i)
        const valve = button(ctx, 'starbase.domes.valve', event => change(event, i), 'sb-valve', { name })
        const amount = h('strong', 'sb-dome')
        valve.append(h('span', 'sb-letter', name), amount, svgIcon('plus', 20))
        grid.append(valve)
        return (bottles: number, empty: boolean) => {
          amount.textContent = String(bottles)
          valve.setAttribute('aria-label', t('starbase.domes.current', { name, amount: bottles }) + ' ' + t('starbase.domes.valve', { name }))
          valve.classList.toggle('sb-filled', bottles > 0)
          disable(valve, empty)
        }
      })
      paint = () => {
        if (state.kind !== 'domes') return
        const empty = !state.reserve
        reserve(state.reserve)
        disable(round, state.reserve < state.bottles.length)
        state.bottles.forEach((n, i) => valves[i]!(n, empty))
      }
      break
    }
    case 'cargo': {
      const depot = gauge(head, 'starbase.cargo.store')
      const trips = gauge(head, 'starbase.cargo.trips')
      const tray = h('div', 'sb-tray sb-loader')
      const status = h('div', 'sb-count')
      status.setAttribute('role', 'status')
      const help = h('p', 'sb-help', t('starbase.cargo.help'))
      ctx.audio.attachHoldToHear(help, 'starbase.cargo.help')
      work.append(help, tray, status)
      const spaces = Array.from({ length: state.capacity }, () => {
        const space = h('span', 'sb-slot')
        space.innerHTML = piece(id)
        tray.append(space)
        return space
      })
      const one = addAction('starbase.cargo.load', control.one)
      const fill = addAction('starbase.cargo.fill', control.fill)
      const drive = addAction('starbase.cargo.go', control.drive)
      paint = () => {
        if (state.kind !== 'cargo') return
        const { capacity, aboard } = state
        depot(state.depot)
        trips(state.trips)
        status.textContent = t('starbase.cargo.loadCount', { amount: aboard, capacity })
        spaces.forEach((space, i) => space.classList.toggle('sb-empty', i >= aboard))
        disable(one, aboard === capacity || !state.depot)
        disable(fill, aboard === capacity || !state.depot)
        disable(drive, aboard < capacity)
      }
      break
    }
  }
  render()

  return {
    el,
    solve() {
      if (destroyed || solved) return
      solved = true
      state = finish(state)
      paint()
      for (const element of el.querySelectorAll('button')) disable(element, true)
      art.innerHTML = stationArt(id, true)
      el.classList.add('sb-done')
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      for (const effect of art.getAnimations?.() ?? []) effect.cancel()
      sound.close()
    },
  }
}
