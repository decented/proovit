import { catalogue, t } from '@content/strings'
import { h, iconLabel, svgIcon } from '@ui/overlays/dom'
import type { BenchContext, Workbench } from '../contract'
import { carriage, junction, signals, token, wagon } from './cab'
import type { Station } from './missions'
import { cabOrders } from './dispatch'
import { amount, complete, controls, linesFor, operate, prepare, type Load, type Train } from './operations'
import { cabStyle, motionAllowed } from './style'
import { wheels } from './sound'

type Button = (key: string, name: string, action: number, disabled?: boolean,
  slots?: Record<string, string | number>, style?: string) => HTMLButtonElement
const undo = -1
const send = -2

/** Set the branch, prepare the load and dispatch. The points also govern
 * intermediate trips to the bridge, so a wagon cannot leave on another line. */
export function bench(ctx: BenchContext): Workbench {
  const { audio, prefs } = ctx
  const station = ctx.mission.id as Station
  const name = (id: Station) => t('railway.' + id + '.name')
  const target = name(station)
  const lines = linesFor(station)
  const sounds = wheels(prefs)
  const motion = motionAllowed(prefs)
  const el = h('div', 'ri-cab')
  if (prefs.highContrast) el.classList.add('ri-contrast')
  if (motion) el.classList.add('ri-motion')
  const board = h('div', 'ri-board')
  const track = h('div', 'ri-track')
  const points = h('div', 'ri-points')
  const sign = h('div', 'ri-sign')
  const cargo = h('div', 'ri-cargo')
  const actions = h('div', 'ri-actions')
  const readout = h('div', 'ri-readout')
  board.append(track, points)
  sign.setAttribute('role', 'status')
  readout.setAttribute('role', 'status')
  el.append(h('style', '', cabStyle), board, sign, cargo, readout, actions)

  let train = prepare(station, ctx.relation, ctx.values)
  const moves: number[] = []
  const history: Train[] = []
  let arrived = false
  let closed = false
  let previousLine: Station | undefined
  function record(action: number) {
    const next = operate(train, action)
    if (next === train) return false
    history.push(train)
    moves.push(action)
    train = next
    return true
  }
  for (const action of ctx.saved ?? []) record(action)

  function press(action: number, event: MouseEvent) {
    if (closed || arrived) return
    if (action === send) {
      if (train.line === station) ctx.answer(amount(train.load))
      return
    }
    if (action === undo) {
      const last = history.pop()
      if (!last) return
      moves.pop()
      train = last
    } else if (!record(action)) return
    ctx.change([...moves], action === undo ? 'undo' : event.detail ? 'tapToPlace' : 'keyboard')
    sounds.play(action === controls.trip)
    draw(action === controls.trip)
  }

  const button: Button = (key, name, action, disabled, slots, style = 'ri-key') => {
    const keyButton = h('button', style)
    keyButton.type = 'button'
    keyButton.dataset.control = name
    keyButton.setAttribute('aria-label', t(key, slots))
    keyButton.setAttribute('aria-disabled', String(!!disabled))
    if (disabled) keyButton.tabIndex = -1
    if (style === 'ri-key') {
      const icon = catalogue[key]?.iconId
      if (icon) keyButton.append(svgIcon(icon, 21))
      keyButton.append(h('span', '', t(key, slots)))
    }
    audio.attachHoldToHear(keyButton, key, slots)
    keyButton.addEventListener('click', event => { if (!disabled) press(action, event) })
    return keyButton
  }
  const orders = cabOrders(ctx, button)
  el.append(orders.el)
  let chosen: Train['connection']
  orders.update(train.connection)
  chosen = train.connection
  const switches = (['upper', 'lower'] as const).map(branch => {
    const id = lines[branch]
    const key = button('railway.to', id, controls[branch], false, { station: name(id) }, 'ri-switch')
    key.append(svgIcon('check', 19), h('span', '', name(id)))
    points.append(key)
    return key
  })

  function draw(trip = false) {
    const active = document.activeElement
    const restore = active instanceof HTMLButtonElement && (actions.contains(active) || cargo.contains(active))
      ? active.dataset.control : undefined
    if (arrived) orders.arrive(train.connection)
    else if (chosen !== train.connection) {
      chosen = train.connection
      orders.update(chosen)
    }
    const { line, load } = train
    const aligned = line === station
    const changedLine = previousLine !== line || arrived || !track.childElementCount
    if (changedLine || trip) track.innerHTML = junction(train, arrived, motion && (trip || arrived))
    if (changedLine) {
      previousLine = line
      const message = arrived ? 'railway.arrived' : aligned ? 'railway.route' : line ? 'railway.wrongLine' : 'railway.points'
      sign.replaceChildren(iconLabel({ key: message, slots: { station: target, line: line ? name(line) : '' }, audio }))
      for (const key of switches) key.setAttribute('aria-pressed', String(line === key.dataset.control))
    }
    const panel = drawLoad(load, ctx, button, aligned)
    cargo.replaceChildren(panel.art)
    if (!arrived) cargo.append(iconLabel({ key: panel.guide, audio, tag: 'p' }))
    readout.textContent = panel.status
    actions.replaceChildren()
    if (!arrived) {
      const dispatch = button(load.kind === 'wagon' ? 'railway.open' : 'railway.send', 'send', send, !aligned)
      dispatch.classList.add('ri-go')
      actions.append(...panel.actions, button('railway.undo', 'undo', undo, !history.length), dispatch)
    }
    if (restore) el.querySelector<HTMLButtonElement>('[data-control="' + restore + '"]')?.focus({ preventScroll: true })
  }
  draw()
  return {
    el,
    solve() {
      if (arrived || closed) return
      train = complete(train, ctx.values)
      arrived = true
      el.classList.add('ri-arrived')
      draw()
      sounds.play(true)
    },
    destroy() {
      closed = true
      sounds.close()
      el.remove()
    },
  }
}

function drawLoad(load: Load, ctx: BenchContext, button: Button, aligned: boolean) {
  const station = ctx.mission.id as Station
  const letter = (index: number) => String.fromCharCode(65 + index)
  const art = h('div', 'ri-' + load.kind)
  const actions: HTMLElement[] = []
  let guide = ''
  let status = ''
  switch (load.kind) {
    case 'rack': {
      const count = load.relation === 'count'
      const remove = load.relation === 'subtraction'
      let next = -1
      for (let i = 0; i < load.size; i++) {
        const fixed = i < load.fixed
        const marked = load.marks.includes(i)
        const present = count || fixed || (remove ? !marked : marked)
        const key = 'railway.' + (present ? ctx.mission.itemKind : 'space')
        const slot = button('railway.slot', 'rack-' + i, i, fixed || marked, { item: t(key), letter: letter(i) }, 'ri-slot')
        if (!fixed && !marked && next < 0) next = i
        if (present) slot.innerHTML = token(station)
        if (marked) slot.append(svgIcon('check', 20))
        slot.classList.toggle('ri-empty', !present)
        slot.setAttribute('aria-pressed', String(marked))
        art.append(slot)
      }
      guide = count ? 'railway.counting' : 'railway.' + station + '.loading'
      const label = count ? 'checked' : remove ? station === 'signal' ? 'lit' : 'left' :
        load.relation === 'addition' ? 'loaded' : 'added'
      status = t('railway.' + label) + ' ' + amount(load)
      actions.push(button(count ? 'railway.check' : 'railway.' + station + '.load', 'next', next, next < 0))
      break
    }
    case 'carriages': {
      load.seats.forEach((seated, i) => {
        const car = button('railway.cliff.seat', 'car-' + i, i, !load.waiting || seated >= 12,
          { letter: letter(i), amount: seated }, 'ri-car')
        car.innerHTML = carriage(seated)
        car.append(h('strong', '', letter(i) + ' · ' + seated))
        art.append(car)
      })
      actions.push(button('railway.cliff.each', 'each', controls.each,
        load.waiting < load.seats.length || load.seats.includes(12)))
      guide = 'railway.cliff.choose'
      status = t('railway.cliff.platform') + ' ' + load.waiting
      break
    }
    case 'lamps': {
      let next = -1
      for (let i = 0; i < load.rows; i++) {
        const lit = load.lit.includes(i)
        if (!lit && next < 0) next = i
        const row = button('railway.signal.light', 'row-' + i, i, lit,
          { letter: letter(i), amount: load.perRow }, 'ri-bank')
        row.innerHTML = signals(load.perRow, lit)
        row.prepend(h('strong', '', letter(i)))
        row.setAttribute('aria-pressed', String(lit))
        art.append(row)
      }
      actions.push(button('railway.signal.next', 'next', next, next < 0))
      guide = 'railway.signal.switch'
      status = t('railway.lit') + ' ' + amount(load)
      break
    }
    case 'wagon': {
      art.innerHTML = wagon(load)
      art.setAttribute('role', 'img')
      const carrying = t('railway.viaduct.carry', { amount: load.aboard, capacity: load.capacity })
      art.setAttribute('aria-label', carrying)
      const full = load.aboard === load.capacity
      const ready = !load.yard && !load.aboard
      guide = ready ? 'railway.viaduct.empty' : 'railway.viaduct.collect'
      status = t('railway.viaduct.yard') + ' ' + load.yard + ' · ' + carrying + ' · ' + t('railway.viaduct.trips') + ' ' + load.trips
      actions.push(
        button('railway.viaduct.load', 'load', controls.load, full || !load.yard),
        button('railway.viaduct.fill', 'fill', controls.fill, full || !load.yard),
        button('railway.viaduct.cross', 'trip', controls.trip, !full || !aligned),
      )
      break
    }
  }
  return { art, status, guide, actions }
}
