import { catalogue, t } from '@content/strings/index'
import { h, svgIcon } from '@ui/overlays/dom'
import type { BenchContext, Workbench } from '../contract'
import { portrait } from './creatures'
import { chimes } from './chimes'
import { illustration } from './journal'
import { missions, stage } from './missions'
import { basket, bloom, bud, cauldron, flask, loom, rain, sun, token } from './objects'
import { livingStyle } from './sanctuary'
import { onRing, range, restore, spell, thread } from './spell'
import { benchStyle, motionAllowed } from './style'

function available(button: HTMLButtonElement, active: boolean) {
  // Keep keyboard focus on the last object touched.
  button.setAttribute('aria-disabled', String(!active))
}

export function bench(ctx: BenchContext): Workbench {
  const { relation, values: v } = ctx
  const id = missions.find(m => m.id === ctx.mission.id)!.id
  const rule = spell(id, relation, v)
  const visits = ctx.progress.visits[id] ?? 0
  const friend = t('dragon.' + id + '.friend')
  const animated = motionAllowed(ctx.prefs)
  const life = new AbortController()
  const sound = chimes(ctx.prefs)
  const el = h('div', 'da-spell')
  if (animated) el.classList.add('da-living')
  if (ctx.prefs.highContrast) el.classList.add('da-contrast')
  const head = h('div', 'da-headline')
  const companion = h('div', 'da-companion')
  const gauges = h('div', 'da-gauges')
  gauges.setAttribute('role', 'status')
  const work = h('div', 'da-work')
  const tools = h('div', 'da-tools')
  head.append(companion, gauges)
  el.append(h('style', '', benchStyle + (animated ? livingStyle : '')), head, work, tools)
  let state = restore(rule, ctx.saved)
  let solved = false
  const updates: (() => void)[] = []

  function control(key: string, press: (event: MouseEvent) => void, cls = 'da-action', slots?: Record<string, number>) {
    const button = h('button', cls)
    button.type = 'button'
    const title = t(key, slots)
    button.setAttribute('aria-label', title)
    if (cls === 'da-action') button.append(svgIcon(catalogue[key]!.iconId!, 21), h('span', '', title))
    ctx.audio.attachHoldToHear(button, key, slots)
    button.addEventListener('click', event => {
      if (!solved && button.getAttribute('aria-disabled') !== 'true') press(event)
    }, { signal: life.signal })
    return button
  }

  function meter(key: string, read: () => number) {
    const item = h('div', 'da-meter')
    const value = h('strong')
    item.append(h('span', '', t(key)), value)
    gauges.append(item)
    updates.push(() => { value.textContent = String(read()) })
  }

  function paint() {
    for (const update of updates) update()
  }

  function play(event: MouseEvent, move: number) {
    if (!state.left.includes(move)) return
    state = restore(rule, [...state.actions, move])
    sound.touch(state.actions.length - 1)
    paint()
    ctx.change([...state.actions], event.detail ? 'tapToPlace' : 'keyboard')
  }

  function next(key: string, slots?: Record<string, number>) {
    const button = control(key, event => play(event, state.left[0]!), 'da-action', slots)
    tools.append(button)
    updates.push(() => available(button, state.left.length > 0))
  }

  const undo = control('dragon.undo', () => {
    state = restore(rule, state.actions.slice(0, -1))
    paint()
    ctx.change([...state.actions], 'undo')
  })
  const commit = control('dragon.' + id + '.commit', () => ctx.answer(rule.measure(state.actions)))
  commit.classList.add('da-commit')
  tools.append(undo)
  updates.push(() => {
    available(undo, state.actions.length > 0)
    available(commit, rule.ring ? measured() > 0 && !onRing(state.actions)
      : state.actions.length > 0 || !rule.solution.length)
  })

  const measured = () => rule.measure(state.actions)
  const size = relation === 'missing-part' ? v.capacity! : v.total!
  const wreath = id !== 'alchemy' && (relation === 'count' || relation === 'missing-part') && size <= 10
  const portraitArt = portrait(id, visits)
  if (!wreath) companion.innerHTML = portraitArt
  companion.append(h('strong', '', friend))

  if (id === 'alchemy') {
    const lab = h('div', 'da-lab')
    const pot = h('div', 'da-pot')
    const take = relation === 'subtraction'
    const mix = relation === 'addition'
    meter('dragon.pot', measured)
    if (take) meter('dragon.given', () => state.actions.length)
    const pour = (key: string, source: number, colour: string) => {
      const tap = control(key, event => play(event, source), 'da-vial')
      const bottle = h('span')
      tap.append(bottle, h('span', '', t(key)))
      updates.push(() => {
        const left = state.left.filter(i => i === source).length
        bottle.innerHTML = flask(take ? state.actions.length : left, colour)
        available(tap, left > 0)
      })
      return tap
    }
    if (!take) lab.append(pour(mix ? 'dragon.sun' : 'dragon.pour', 0, mix ? sun : rain))
    lab.append(pot)
    if (take || mix) lab.append(pour(take ? 'dragon.decant' : 'dragon.rain', take ? 0 : 1, rain))
    updates.push(() => {
      const colours = take ? Array<string>(measured()).fill(rain)
        : state.actions.map(source => mix && source === 0 ? sun : rain)
      pot.innerHTML = cauldron(colours)
    })
    work.append(lab)
  } else if (relation === 'count' || relation === 'missing-part') {
    const part = relation === 'missing-part'
    meter(part ? 'dragon.embers' : 'dragon.counted', measured)
    next('dragon.' + id + '.next')
    const ring = h('div', wreath ? 'da-wreath' : 'da-grid')
    if (wreath) ring.innerHTML = portraitArt
    for (const i of range(size)) {
      const fixed = part && i < v.have!
      const key = fixed ? 'dragon.lit' : 'dragon.' + id + '.mark'
      const item = control(key, event => play(event, i), 'da-unit', { index: i + 1 })
      item.innerHTML = token[id]
      if (fixed) {
        item.classList.add('da-fixed')
        item.tabIndex = -1
      }
      if (wreath) {
        const angle = i * Math.PI * 2 / size
        item.style.left = (50 + 39 * Math.sin(angle)) + '%'
        item.style.top = (50 - 39 * Math.cos(angle)) + '%'
      }
      updates.push(() => {
        const chosen = state.actions.includes(i)
        available(item, !fixed && !chosen)
        item.classList.toggle('da-empty', part && !fixed && !chosen)
        item.classList.toggle('da-selected', chosen)
        if (!fixed) item.setAttribute('aria-pressed', String(chosen))
      })
      ring.append(item)
    }
    work.append(ring)
  } else {
    const garden = h('div', 'da-garden')
    if (relation === 'equal-sharing') {
      meter('dragon.left', () => v.total! - measured() * v.groups!)
      meter('dragon.each', measured)
      next('dragon.hang')
      updates.push(() => {
        garden.innerHTML = range(v.groups!).map(() => '<div class="da-basket">' + basket(measured()) + '</div>').join('')
      })
    } else if (relation === 'equal-groups') {
      meter('dragon.petals', measured)
      next('dragon.open')
      const flower = bloom(v.perGroup!)
      for (const i of range(v.groups!)) {
        const seed = control('dragon.bud', event => play(event, i), 'da-seed', { index: i + 1 })
        garden.append(seed)
        updates.push(() => {
          const open = state.actions.includes(i)
          available(seed, !open)
          if (seed.getAttribute('aria-pressed') !== String(open)) seed.innerHTML = open ? flower : bud
          seed.setAttribute('aria-pressed', String(open))
        })
      }
    } else {
      const remaining = () => v.total! - measured() * v.perGroup! - onRing(state.actions)
      meter('dragon.unused', remaining)
      meter('dragon.blooms', measured)
      const loomArea = h('div', 'da-loom')
      const ring = h('div')
      const status = h('strong')
      status.setAttribute('role', 'status')
      const steps = h('div', 'da-thread')
      for (const [name, n] of Object.entries(thread)) {
        if (n === thread.three && v.perGroup! < 3) continue
        const button = control('dragon.thread.' + name, event => play(event, n))
        button.dataset.thread = String(n)
        steps.append(button)
        updates.push(() => available(button, state.left.includes(n)))
      }
      loomArea.append(ring, steps)
      work.append(loomArea, status)
      const flower = bloom(v.perGroup!)
      updates.push(() => {
        const n = onRing(state.actions)
        const done = !remaining() && !n
        ring.innerHTML = loom(v.perGroup!, done ? v.perGroup! : n)
        status.textContent = t(done ? 'dragon.thread.done'
          : n === v.perGroup ? 'dragon.thread.full' : 'dragon.thread.status', { n, size: v.perGroup! })
        loomArea.hidden = done && solved
        garden.innerHTML = ('<div class="da-basket">' + flower + '</div>').repeat(measured())
      })
    }
    work.append(garden)
  }
  tools.append(commit)
  paint()
  return {
    el,
    solve() {
      if (solved || life.signal.aborted) return
      solved = true
      state = restore(rule, rule.solution)
      paint()
      companion.remove()
      tools.remove()
      if (wreath) work.querySelector('.da-wreath>svg')?.remove()
      const reveal = h('div', 'da-reveal')
      const key = visits >= 3 && visits < 7 ? 'dragon.journal.discover'
        : ['dragon.discovered', 'dragon.unfurled', 'dragon.flying', 'dragon.restored'][stage(visits)]!
      reveal.setAttribute('role', 'status')
      const flowers = rule.ring ? measured() : relation === 'equal-groups' ? v.groups! : 0
      if (flowers || visits >= 3) {
        reveal.classList.add('da-window')
        reveal.innerHTML = illustration(id, visits + 1, flowers)
      } else reveal.innerHTML = portrait(id, visits + 1)
      reveal.append(h('span', '', t(key, { name: friend })))
      if (flowers) reveal.append(h('span', '', t('dragon.journal.fern', { flowers })))
      el.prepend(reveal)
      el.classList.add('da-solved')
      work.inert = true
    },
    destroy() {
      life.abort()
      sound.close()
      el.remove()
    },
  }
}
