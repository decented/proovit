import { t } from '@content/strings'
import { h, iconLabel, svgIcon } from '@ui/overlays/dom'
import type { BenchContext, SceneContext } from '../contract'
import { loadedCar, token } from './cab'
import { missions, type Station } from './missions'
import { capacity, destination, dispatch, duty, exchanges, linkBit, networkOf, nextStop, stops, timetable, type Order } from './network'
import { controls, type Connection } from './operations'

type Audio = SceneContext['audio']
const stationName = (id: Station) => t('railway.' + id + '.name')
const serviceName = (id: Station) => t('railway.service.' + id)
const viaSlots = (via: Station) => ({ station: stationName(via), places: capacity[via] })

function caption(audio: Audio, key: string, slots?: Record<string, number | string>) {
  return iconLabel({ key: 'railway.service.' + key, slots, audio, tag: 'p' })
}

function schedule(audio: Audio, order: Order) {
  const trip = timetable(order.quantity, order.via)
  return caption(audio, trip.trains === 1 ? 'train' : trip.spare ? 'part' : 'full', trip)
}

function cargo(order: Order) {
  const ticket = h('span', 'ri-freight')
  const picture = h('span')
  picture.innerHTML = token(order.from)
  const kind = missions.find(m => m.id === order.from)!.itemKind
  ticket.append(picture, h('span', '', t('railway.service.' + kind)), h('b', '', String(order.quantity)))
  return ticket
}

const progress = (audio: Audio, order: Order) => caption(audio,
  order.stage === 0 ? 'ready' : order.stage === 1 ? 'changed' : 'delivered',
  { station: stationName(stops(order)[order.stage]) })

/** After the first job both routes are possible. Once the load changes
 * trains, the ticket keeps just the chosen service. Draw on demand so a
 * large multiplication never adds hundreds of pieces to a closed map. */
function coachView(order: Order, audio: Audio) {
  const details = h('details', 'ri-coaches')
  const summary = h('summary')
  const compare = order.stage === 0
  summary.append(iconLabel({ key: compare ? 'railway.service.compare' : 'railway.service.inside', audio }))
  details.append(summary)
  function line(run: Order) {
    const group = h('div', 'ri-service')
    group.dataset.via = run.via
    const carriages = h('div', 'ri-trains')
    const { places, trains, final } = timetable(run.quantity, run.via)
    carriages.style.setProperty('--capacity', String(places))
    carriages.innerHTML = Array.from({ length: trains }, (_, i) =>
      loadedCar(run.from, places, i === trains - 1 ? final : places)).join('')
    group.append(h('strong', '', stationName(run.via)), schedule(audio, run), carriages)
    return group
  }
  details.addEventListener('toggle', () => {
    if (!details.open || details.childElementCount > 1) return
    const lines = h('div', 'ri-lines')
    lines.append(line(order))
    if (compare) {
      const { ridge, shore } = exchanges(order.from)
      const via = order.via === ridge ? shore : ridge
      lines.append(line({ ...order, via }))
      details.append(lines, caption(audio, 'switch', { station: stationName(via) }))
    } else details.append(lines)
  })
  return details
}

/** A visible, untimed schedule. Only completed work provides quantities
 * here. The child can still pick any other job from the map or list. */
export function timetableBoard(ctx: SceneContext): HTMLElement {
  const { order } = networkOf(ctx.progress)
  const board = h('section', 'ri-timetable')
  board.setAttribute('aria-label', t('railway.service.name'))
  if (!order) {
    board.classList.add('ri-welcome')
    board.append(svgIcon('compass', 25), caption(ctx.audio, 'intro'))
    return board
  }
  const trip = h('div', 'ri-itinerary')
  const title = h('div', 'ri-manifest')
  title.append(h('strong', '', serviceName(order.from)), cargo(order))
  board.append(title, trip)
  const next = nextStop(order)
  stops(order).forEach((id, index) => {
    const stop = h('span', 'ri-station')
    if (index) trip.append(svgIcon('arrow-right', 20))
    stop.dataset.reached = String(index <= order.stage)
    if (id === next) stop.setAttribute('aria-current', 'step')
    if (index <= order.stage) stop.append(svgIcon('check', 18))
    stop.append(h('span', '', stationName(id)))
    trip.append(stop)
  })
  const times = h('div', 'ri-times')
  times.append(progress(ctx.audio, order), schedule(ctx.audio, order))
  board.append(times)
  if (next) {
    const button = h('button', 'ri-depart')
    button.type = 'button'
    button.dataset.connection = next
    button.append(iconLabel({ key: 'railway.service.next', slots: { station: stationName(next) }, audio: ctx.audio }))
    button.addEventListener('click', () => ctx.open(next))
    board.append(button)
  }
  board.append(coachView(order, ctx.audio))
  return board
}

type Choose = (key: string, name: string, action: number, disabled: boolean,
  slots?: Record<string, string | number>) => HTMLButtonElement

/** The optional connection controls use the same reversible move log as
 * loading. Their capacities are known; the train count is revealed only
 * after the job, never from unsolved numbers or partial loads. */
export function cabOrders(ctx: BenchContext, choose: Choose) {
  const station = ctx.mission.id as Station
  const before = networkOf(ctx.progress)
  const order = before.order
  const role = duty(order, station)
  const el = h('aside', 'ri-orders')
  const { audio } = ctx
  const status = h('div', 'ri-order-status')
  status.setAttribute('role', 'status')
  const keys = h('div', 'ri-connections')
  const choices = new Map<Connection | undefined, HTMLButtonElement>()
  function option(id: Connection | undefined, label: string, via?: Station) {
    const button = choose('railway.service.' + label, id ?? 'auto', controls[id ?? 'auto'], false, via && viaSlots(via))
    choices.set(id, button)
    keys.append(button)
  }

  const routes = exchanges(station)
  if (role === 'collect') {
    const details = h('details')
    const summary = h('summary')
    summary.append(iconLabel({ key: 'railway.service.choice', audio }))
    option(undefined, 'auto')
    option('ridge', 'via', routes.ridge)
    option('shore', 'via', routes.shore)
    details.append(summary, caption(audio, 'fit'), keys)
    el.append(status, details)
  } else if (order) {
    el.append(h('strong', '', serviceName(order.from)), status)
    if (role === 'alternate') {
      option(undefined, 'keep')
      option('here', 'reroute')
      el.append(keys)
    }
  }

  function update(choice?: Connection) {
    for (const [id, button] of choices) button.setAttribute('aria-pressed', String(id === choice))
    if (role === 'collect') {
      const route = choice === 'ridge' || choice === 'shore'
        ? t('railway.service.via', viaSlots(routes[choice])) : t('railway.service.auto')
      status.replaceChildren(caption(audio, 'collect', { order: serviceName(station), route }))
    } else if (order) {
      const action = role === 'alternate' && choice === 'here' ? 'here' : role
      const stop = action === 'deliver' ? order.from : action === 'local' || action === 'alternate'
        ? nextStop(order)! : destination[order.from]
      status.replaceChildren(caption(audio, action, { station: stationName(stop) }))
    }
  }

  function arrive(choice?: Connection) {
    const after = dispatch(before, ctx, choice)
    const run = after.order
    if (!run) { el.replaceChildren(caption(audio, 'clear')); return }
    if (after === before) {
      el.replaceChildren(caption(audio, 'local', { station: stationName(nextStop(run)!) }))
      return
    }
    el.replaceChildren(cargo(run), progress(audio, run), schedule(audio, run))
    const [start, exchange, finish] = stops(run)
    const from = run.stage === 1 ? start : exchange
    const to = run.stage === 1 ? exchange : finish
    if (run.stage && !(before.rails & linkBit(from, to))) {
      el.append(caption(audio, 'line', { from: stationName(from), to: stationName(to) }))
    }
  }
  return { el, update, arrive }
}
