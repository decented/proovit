import { catalogue, t } from '@content/strings/index'
import { hotelBandSize } from '@content/strings/en-GB/monster-hotel'
import { h, svgIcon } from '@ui/overlays/dom'
import type { BenchContext, PlacementMode, Workbench } from '../contract'
import { cameo, player, tour } from './band'
import { animation } from './hotel'
import { cake, place, portrait, repeat } from './hosts'
import { missions, story } from './missions'
import { balloon, bed, partyTable, plate, svg, towel } from './props'
import { checkIn, cook, finish, measured, order, perform, seating } from './service'
import { benchStyle, motionAllowed } from './style'

function enable(button: HTMLButtonElement, active: boolean) {
  button.setAttribute('aria-disabled', String(!active))
}

function pan(n: number) {
  return svg('-60 -81 150 105', `
    <path d="M-49-7H39L86-17L89-8L39 4Q-5 40-49-7" fill="#216371" stroke="#4c2d3b" stroke-width="4"/>
    ${repeat(n, i => place(-5, -10 - 5*i, cake))}`)
}

export function bench(ctx: BenchContext): Workbench {
  const { relation, values } = ctx
  const id = missions.find(m => m.id === ctx.mission.id)!.id
  const visits = ctx.progress.visits[id] ?? 0
  let state = order(id, relation, values)
  const history: number[] = []
  const before: typeof state[] = []
  const life = new AbortController()
  let done = false
  const animated = motionAllowed(ctx.prefs)
  const el = h('div', 'mh-service')
  el.classList.toggle('mh-motion', animated)
  el.classList.toggle('mh-contrast', ctx.prefs.highContrast)
  const head = h('div', 'mh-counter')
  const host = h('div', 'mh-face')
  host.innerHTML = portrait(id, visits)
  const speech = h('div', 'mh-speech')
  speech.setAttribute('role', 'status')
  head.append(host, speech)
  const readings = h('div', 'mh-readings')
  readings.setAttribute('role', 'status')
  const work = h('div', 'mh-work')
  const tools = h('div', 'mh-tools')
  const guest = h('div', 'mh-visitor')
  guest.setAttribute('role', 'status')
  const { next } = tour(ctx.progress)
  function introduce() {
    const name = t(player(visits, 'name'))
    const voice = player(visits, done ? id : 'intro')
    const speech = h('div')
    const line = h('q', '', t(voice))
    ctx.audio.attachHoldToHear(line, voice)
    speech.append(h('strong', '', name + '  '), line)
    if (done && visits < hotelBandSize && next.length === 1 && next[0]?.id === id) {
      const news = h('p', '', t('hotel.roof.onStage', { name }))
      ctx.audio.attachHoldToHear(news, 'hotel.roof.onStage', { name })
      speech.append(news)
    }
    guest.innerHTML = cameo(visits, done)
    guest.append(speech)
  }
  introduce()
  el.append(h('style', '', benchStyle + (animated ? animation : '')), head, guest, readings, work, tools)
  let line = ''
  function say(reply?: string) {
    const key = story(id, done ? 'note' : 'request', visits)
    if (line === key + reply) return
    line = key + reply
    speech.replaceChildren(h('strong', '', t(`hotel.${id}.host`)))
    for (const k of [key, reply]) {
      if (!k) continue
      const text = h('p', '', t(k))
      ctx.audio.attachHoldToHear(text, k)
      speech.append(text)
    }
  }

  function button(key: string, action: (event: MouseEvent) => void, item?: number) {
    const b = h('button', 'mh-button')
    b.type = 'button'
    const slots = item === undefined ? undefined : { n: item + 1 }
    const label = t(key, slots)
    b.setAttribute('aria-label', label)
    if (item === undefined) b.append(svgIcon(catalogue[key]!.iconId!, 22), h('span', '', label))
    else b.classList.add('mh-object')
    ctx.audio.attachHoldToHear(b, key, slots)
    b.addEventListener('click', event => {
      if (!done && b.getAttribute('aria-disabled') !== 'true') action(event)
    }, { signal: life.signal })
    return b
  }

  function meter(key: string) {
    const meter = h('div', 'mh-reading')
    const value = h('strong')
    meter.append(h('span', '', t(key)), value)
    readings.append(meter)
    return (amount: number | null) => {
      meter.hidden = amount === null
      if (amount !== null) value.textContent = String(amount)
    }
  }

  function record(n: number) {
    const next = perform(state, n)
    if (state === next) return false
    before.push(state)
    history.push(n)
    state = next
    return true
  }
  for (const n of ctx.saved ?? []) record(n)

  let render: () => void
  function moved(mode: PlacementMode) {
    refresh()
    ctx.change([...history], mode)
    if (animated && host.animate) {
      host.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-5px)' },
        { transform: 'translateY(0)' }], { duration: 220 })
    }
  }
  function play(event: MouseEvent, n: number) {
    if (record(n)) moved(event.detail ? 'tapToPlace' : 'keyboard')
  }
  function control(key: string, n: number) {
    return button(key, event => play(event, n))
  }
  const undo = button('hotel.undo', () => {
    const last = before.pop()
    if (!last) return
    state = last
    history.pop()
    moved('undo')
  })
  const commit = button(`hotel.${id}.commit`, () => ctx.answer(measured(state)))
  commit.classList.add('mh-main')
  tools.append(undo, commit)

  switch (state.kind) {
    case 'beds':
    case 'tie': {
      const bedroom = state.kind === 'beds'
      const mark = meter(bedroom ? relation === 'count' ? 'hotel.guests' : 'hotel.arrivals' : 'hotel.counted')
      const rooms = h('div', 'mh-row')
      const quiet = control('hotel.quiet', checkIn.quiet)
      const bouncy = control('hotel.bouncy', checkIn.bouncy)
      if (bedroom) {
        rooms.append(quiet, bouncy)
        work.append(rooms)
      }
      const choices = h('div', 'mh-row')
      const grid = h('div', 'mh-row')
      work.append(choices, grid)
      const amount = state.kind === 'beds' ? state.beds : state.balloons
      const fixed = state.kind === 'beds' ? state.before : 0
      const pieces = Array.from({ length: amount }, (_, i) => {
        const tile = button(bedroom ? 'hotel.bed' : 'hotel.balloon', event => play(event, i), i)
        if (i < fixed) tile.tabIndex = -1
        grid.append(tile)
        return tile
      })
      const firstOpen = () => {
        const current = state
        return current.kind === 'beds' || current.kind === 'tie'
          ? pieces.findIndex((_, i) => i >= fixed && !current.marked.includes(i)) : -1
      }
      const next = (key: string) => button(key, e => play(e, firstOpen()))
      const greet = next('hotel.checkIn'), tuck = next('hotel.tuck'), jump = next('hotel.jump'), tie = next('hotel.tie')
      if (bedroom) choices.append(greet, tuck, jump)
      else choices.append(tie)
      render = () => {
        const s = state
        if (s.kind !== 'beds' && s.kind !== 'tie') return
        const wing = s.kind === 'beds' ? s.wing : null
        const choosing = bedroom && !wing
        const hadFocus = rooms.contains(document.activeElement)
        rooms.hidden = !choosing
        choices.hidden = grid.hidden = choosing
        mark(choosing ? null : s.marked.length)
        say(choosing ? 'hotel.choice' : wing ? `hotel.${wing}.${done ? 'done' : 'reply'}` : undefined)
        if (choosing) return
        grid.classList.toggle('mh-hop', wing === 'bouncy')
        const primary = !bedroom ? tie : relation !== 'count' ? greet : wing === 'quiet' ? tuck : jump
        for (const b of [greet, tuck, jump, tie]) b.hidden = b !== primary || done
        enable(primary, firstOpen() >= 0)
        if (hadFocus && !done) primary.focus({ preventScroll: true })
        pieces.forEach((piece, i) => {
          const placed = s.marked.includes(i)
          const empty = relation === 'missing-part' && i >= fixed && !placed
          const display = [placed, empty, wing].join('/')
          if (piece.dataset.state === display) return
          piece.dataset.state = display
          enable(piece, !placed && i >= fixed)
          piece.classList.toggle('mh-empty', empty)
          piece.setAttribute('aria-pressed', String(placed))
          piece.innerHTML = bedroom
            ? bed(i + visits, !empty, wing === 'quiet' && (placed || i < fixed))
            : svg('-37 -68 74 94', '<path d="M0 0L0 25" stroke="#422340" stroke-width="2"/>' + balloon(i + visits))
        })
      }
      break
    }
    case 'pan': {
      const sharing = state.tables > 0
      const tray = sharing ? meter('hotel.tray') : null
      const loaded = meter(sharing ? 'hotel.pan' : 'hotel.flipped')
      const served = sharing ? meter('hotel.perTable') : null
      const stove = h('div', 'mh-pans')
      const controls = h('div', 'mh-row')
      const flip = control('hotel.flip', cook.flip)
      const batch = control('hotel.batch', cook.batch)
      const serve = control('hotel.serve', cook.serve)
      controls.append(flip)
      if (sharing) controls.append(batch, serve)
      const tables = h('div', 'mh-table')
      work.append(stove, controls)
      if (sharing) work.append(tables)
      render = () => {
        if (state.kind !== 'pan') return
        const s = state
        const ready = sharing && s.pan === s.tables
        const full = !s.tray && !s.pan
        const reply = full ? 'hotel.fed' : ready ? 'hotel.panReady' : s.served ? 'hotel.served' : 'hotel.panStart'
        say(!sharing || done ? undefined : reply)
        tray?.(s.tray)
        loaded(s.pan)
        served?.(s.served)
        controls.hidden = done
        enable(flip, s.tray > 0 && !ready)
        enable(batch, s.tray > 0 && !ready)
        enable(serve, ready)
        stove.innerHTML = (sharing ? '' : plate(s.tray)) + pan(s.pan)
        tables.innerHTML = plate(s.served).repeat(s.tables)
      }
      break
    }
    case 'rail': {
      const sent = meter(state.send === null ? 'hotel.folded' : 'hotel.sent')
      const left = state.send === null ? null : meter('hotel.railLeft')
      const towels = h('div', 'mh-towels')
      const rail = h('input', 'mh-slider')
      rail.type = 'range'
      rail.min = '0'
      rail.max = String(state.size)
      rail.step = '1'
      rail.setAttribute('aria-label', t('hotel.rail'))
      let dragging = false
      rail.addEventListener('pointerdown', () => { dragging = true }, { signal: life.signal })
      rail.addEventListener('keydown', () => { dragging = false }, { signal: life.signal })
      rail.addEventListener('input', () => {
        if (!done && record(Number(rail.value))) moved(dragging ? 'drag' : 'keyboard')
      }, { signal: life.signal })
      const next = button('hotel.pull', e => { if (state.kind === 'rail') play(e, state.moved + 1) })
      work.append(towels, rail, next)
      render = () => {
        if (state.kind !== 'rail') return
        const s = state
        say()
        sent(s.moved)
        left?.(s.size - s.moved)
        towels.innerHTML = repeat(s.size, i => towel(i < (values.a ?? s.size), i < s.moved))
        rail.value = String(s.moved)
        rail.hidden = next.hidden = done
        enable(next, s.moved < s.size)
      }
      break
    }
    case 'pump': {
      const supply = meter('hotel.perTable')
      const count = meter('hotel.balloons')
      const table = h('div', 'mh-table')
      const next = control('hotel.pump', 0)
      work.append(table, next)
      render = () => {
        if (state.kind !== 'pump') return
        const s = state
        say()
        supply(s.perTable)
        count(measured(s))
        table.innerHTML = partyTable(s.perTable).repeat(s.tables)
        enable(next, perform(s, 0) !== s)
        next.hidden = done
      }
      break
    }
    case 'arrange': {
      const supply = meter('hotel.bag')
      const count = meter('hotel.tables')
      const tables = h('div', 'mh-row mh-party')
      const options = h('div', 'mh-row')
      const open = control('hotel.arrange', seating.open)
      const round = control('hotel.round', seating.round)
      const reset = control('hotel.reset', seating.reset)
      const chairs = Array.from({ length: 12 }, (_, i) => {
        const chair = button('hotel.table', e => play(e, i + 1), i)
        chair.classList.remove('mh-object')
        const image = h('div')
        const label = h('span')
        chair.append(image, label)
        tables.append(chair)
        return { chair, image, label }
      })
      options.append(open, round, reset)
      work.append(options, tables)
      render = () => {
        if (state.kind !== 'arrange') return
        const s = state
        const complete = s.tables.filter(k => k === s.perTable).length
        supply(s.bag)
        count(complete)
        say(!s.tables.length ? 'hotel.pickTables' : s.bag
          ? complete === s.tables.length ? 'hotel.moreTables' : 'hotel.tieHere'
          : complete === s.tables.length ? 'hotel.ready' : 'hotel.spread')
        enable(open, perform(s, seating.open) !== s)
        enable(round, perform(s, seating.round) !== s)
        enable(reset, !!s.tables.length)
        options.hidden = done
        for (const [i, { chair, image, label }] of chairs.entries()) {
          const n = s.tables[i]
          chair.hidden = n === undefined
          if (n === undefined) continue
          const full = n === s.perTable
          chair.classList.toggle('mh-full', full)
          const slots = { n: i + 1, count: n, size: s.perTable }
          chair.setAttribute('aria-label', t('hotel.tableSize', slots))
          label.textContent = t('hotel.place', slots)
          if (image.dataset.balloons !== String(n)) {
            image.innerHTML = partyTable(n, full ? i : undefined)
            image.dataset.balloons = String(n)
          }
          enable(chair, !full && !!s.bag)
        }
      }
      break
    }
  }

  function refresh() {
    render()
    enable(undo, history.length > 0)
    if (state.kind === 'pan' && state.tables) enable(commit, state.pan === 0 && state.served > 0)
    else if (state.kind === 'beds') enable(commit, !!state.wing && (state.marked.length > 0 || state.before === state.beds))
    else if (state.kind === 'arrange') enable(commit, !!state.tables.length)
    else enable(commit, history.length > 0)
  }
  refresh()
  return {
    el,
    solve() {
      if (done || life.signal.aborted) return
      done = true
      state = finish(state)
      introduce()
      host.innerHTML = portrait(id, visits + 1, true)
      tools.hidden = true
      refresh()
      work.inert = true
    },
    destroy() {
      life.abort()
      el.remove()
    },
  }
}
