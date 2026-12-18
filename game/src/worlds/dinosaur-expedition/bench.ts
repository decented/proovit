import { catalogue, t } from '@content/strings/index'
import { h, svgIcon } from '@ui/overlays/dom'
import type { BenchContext, PlacementMode, Workbench } from '../contract'
import { accepts, boneShapes, castShapes, complete, digShape, jaws, plan, read, shapeAt } from './fieldwork'
import { sample, sauropod, type Fossil } from './fossils'
import { classificationBench, surveyBench } from './laboratory'
import { scope } from './postcard'
import { allowMotion, fieldStyle } from './style'

function lock(button: HTMLButtonElement, locked: boolean) {
  button.setAttribute('aria-disabled', String(locked))
}

function labelledImage(find: Fossil) {
  const image = h('span', 'dx-piece')
  image.innerHTML = sample(find)
  image.setAttribute('role', 'img')
  image.setAttribute('aria-label', t('dino.find.' + find))
  return image
}

/** Mount a single board. Keep controls mounted when their labels change so
 * the active key or pointer stays with the tool the child is using. */
export function bench(ctx: BenchContext): Workbench {
  const job = plan(ctx)
  const steps: number[] = []
  for (const action of ctx.saved ?? []) if (accepts(job, steps, action)) steps.push(action)
  let finished = false
  let stopped = false
  const el = h('div', 'dx-field')
  if (allowMotion(ctx.prefs)) el.classList.add('dx-motion')
  if (ctx.prefs.highContrast) el.classList.add('dx-contrast')
  const area = h('div', 'dx-work')
  const tools = h('div', 'dx-tools')
  const panel = h('div', 'dx-meter')
  const name = h('strong')
  const value = h('strong', 'dx-amount')
  panel.setAttribute('role', 'status')
  panel.append(name, value)
  let paint: (choices: readonly number[], mismatch: boolean) => void

  function button(key: string, act: (mode: PlacementMode) => void, custom = '') {
    const tool = h('button', custom || 'dx-tool')
    tool.type = 'button'
    tool.setAttribute('aria-label', t(key))
    if (!custom) tool.append(svgIcon(catalogue[key]!.iconId!), h('span', '', t(key)))
    ctx.audio.attachHoldToHear(tool, key)
    tool.addEventListener('click', event => {
      if (!stopped && !finished && tool.getAttribute('aria-disabled') !== 'true') act(event.detail ? 'tapToPlace' : 'keyboard')
    })
    return tool
  }

  function show(choices: readonly number[], mismatch = false) {
    value.textContent = String(read(job, choices))
    paint(choices, mismatch)
    lock(undo, !steps.length)
  }

  function change(action: number, mode: PlacementMode) {
    if (stopped || finished) return
    if (!accepts(job, steps, action)) {
      show(steps, true)
      return
    }
    steps.push(action)
    show(steps)
    ctx.change([...steps], mode)
  }

  const undo = button('dino.undo', () => {
    if (!steps.length) return
    steps.pop()
    show(steps)
    ctx.change([...steps], 'undo')
  })
  const commit = button('dino.' + ctx.mission.id + '.commit', () => {
    // The same span at a different point on the page does not measure the
    // drawing. Give a positioning cue before asking for a maths judgement.
    if (job.kind === 'survey' && jaws(job, steps).left !== job.start) show(steps, true)
    else ctx.answer(read(job, steps))
  })
  commit.classList.add('dx-commit')
  const footer = h('div', 'dx-tools')
  footer.append(undo, commit)
  el.append(h('style', '', fieldStyle), area, tools, panel, footer)

  switch (job.kind) {
    case 'lab':
    case 'survey': {
      const kit = {
        area, tools, name, button, change, lock, steps, audio: ctx.audio, labelledImage,
        live: () => !finished && !stopped,
        preview: (next?: number) => show(next === undefined ? steps : [...steps, next]),
      }
      paint = job.kind === 'lab' ? classificationBench(job, kit) : surveyBench(job, kit)
      break
    }
    case 'dig': {
      const packing = job.pack !== undefined
      name.textContent = t(packing ? 'dino.dig.left' : 'dino.dig.found')
      const rows = h('div', 'dx-pit')
      const cells = Array.from({ length: job.size }, (_, i) => {
        const slot = button('dino.dig.item', mode => change(i, mode), 'dx-stone')
        slot.innerHTML = sample(digShape(i))
        if (i % 3 === 2) slot.querySelector('path')?.setAttribute('transform', 'rotate(17 32 32)')
        rows.append(slot)
        return slot
      })
      const next = button(packing ? 'dino.dig.pack' : 'dino.dig.brush', mode => {
        change(cells.findIndex((_, i) => accepts(job, steps, i)), mode)
      })
      // A single repeating control is also available for switch and key users.
      area.append(tools, rows)
      tools.append(next)
      paint = choices => {
        cells.forEach((cell, i) => {
          const selected = choices.includes(i)
          const unavailable = selected || i < job.clean
          cell.classList.toggle('dx-dust', !packing && !unavailable)
          cell.classList.toggle('dx-packed', packing && selected)
          cell.classList.toggle('dx-brushed', !packing && selected)
          cell.setAttribute('aria-pressed', String(selected))
          cell.tabIndex = unavailable ? -1 : 0
          lock(cell, unavailable)
        })
        lock(next, choices.length + job.clean >= job.size)
      }
      break
    }
    case 'trail': {
      name.textContent = t(job.more ? 'dino.trail.more' : 'dino.trail.total')
      const sand = h('div', 'dx-sand')
      const tiles = Array.from({ length: job.length }, (_, i) => {
        const tile = h('span', 'dx-tile')
        if (i < job.end) {
          const print = labelledImage('print')
          print.querySelector('path')!.setAttribute('transform', i % 2 ? 'rotate(49 32 32)' : 'rotate(32 32 32)')
          tile.append(print)
        }
        if (i === job.end - 1) tile.classList.add('dx-flag')
        if (i < job.start) tile.classList.add('dx-initial')
        sand.append(tile)
        return tile
      })
      const tape = h('input', 'dx-tape')
      tape.type = 'range'
      tape.min = String(job.start)
      tape.max = String(job.length)
      tape.step = '1'
      tape.style.setProperty('--dx-step', 100 / Math.max(1, job.length - job.start) + '%')
      tape.setAttribute('aria-label', t('dino.trail.slide'))
      const label = h('span', 'dx-hint', t('dino.trail.slide'))
      ctx.audio.attachHoldToHear(label, 'dino.trail.slide')
      let mode: PlacementMode = 'drag'
      tape.addEventListener('keydown', () => { mode = 'keyboard' })
      tape.addEventListener('pointerdown', () => { mode = 'drag' })
      // A full sweep is a single reversible movement. Preview each tile as
      // the thumb crosses it, and commit only on release or a key step.
      tape.addEventListener('input', () => {
        if (!stopped && !finished) show([...steps, tape.valueAsNumber])
      })
      tape.addEventListener('change', () => change(tape.valueAsNumber, mode))
      tape.addEventListener('pointercancel', () => {
        if (!finished && !stopped) show(steps)
      })
      const back = button('dino.trail.back', how => change(tape.valueAsNumber - 1, how))
      const forward = button('dino.trail.forward', how => change(tape.valueAsNumber + 1, how))
      tools.append(back, forward)
      area.append(sand, label, tape)
      paint = choices => {
        const n = choices.at(-1) ?? job.start
        if (tape.valueAsNumber !== n) tape.value = String(n)
        tiles.forEach((tile, i) => tile.classList.toggle('dx-measured', i < n))
        lock(back, n === job.start)
        lock(forward, n === job.length)
        tape.disabled = finished
      }
      break
    }
    case 'skeleton':
    case 'sort': {
      const skeleton = job.kind === 'skeleton'
      const shapes = skeleton ? boneShapes : castShapes
      const count = skeleton ? job.sets : job.size
      const unknownSets = skeleton && job.unknownSets
      name.textContent = t(skeleton ? unknownSets ? 'dino.skeleton.sets' : 'dino.skeleton.bones' : 'dino.gallery.sorted')
      const frame = h('div', 'dx-frame')
      const pieces = h('div', 'dx-pieces')
      const message = h('div', 'dx-hint')
      message.setAttribute('role', 'status')
      const remaining = h('strong', 'dx-reserve')
      let reveal: SVGRectElement | null = null
      if (skeleton) {
        frame.innerHTML = scope(`<svg viewBox="0 0 508 259" aria-hidden="true" focusable="false">
          <defs><g id=":cast" transform="translate(7 5)">${sauropod()}</g>
          <clipPath id=":fit"><rect width="0" height="259"/></clipPath></defs>
          <path d="M66 242H463" stroke="#d09150" stroke-width="8" stroke-linecap="round"/>
          <use href="#:cast" opacity=".25"/>
          <g clip-path="url(#:fit)"><use href="#:cast"/></g>
        </svg>`)
        reveal = frame.querySelector('clipPath rect')
        area.append(frame)
      }
      const slots = Array.from({ length: count }, (_, i) => {
        const slot = h('span', skeleton && job.bones > 1 ? 'dx-batch' : 'dx-single')
        const shape = shapes[shapeAt(job, i)]!
        if (skeleton && job.bones > 1) {
          slot.setAttribute('role', 'img')
          slot.setAttribute('aria-label', t('dino.skeleton.set', { amount: job.bones, shape: t('dino.find.' + shape) }))
          slot.style.gridTemplateColumns = 'repeat(' + Math.min(6, job.bones) + ', 1fr)'
          for (let j = 0; j < job.bones; j++) slot.insertAdjacentHTML('beforeend', sample(shape))
        } else slot.append(labelledImage(shape))
        if (!unknownSets) pieces.append(slot)
        return slot
      })
      if (unknownSets) area.append(remaining)
      area.append(pieces, message)
      const options = shapes.map((shape, i) => {
        const key = skeleton ? 'dino.find.' + shape : i ? 'dino.gallery.print' : 'dino.gallery.bone'
        const option = button(key, mode => change(i, mode), 'dx-shape')
        option.innerHTML = sample(shape)
        option.append(h('span', '', t(key)))
        tools.append(option)
        return option
      })
      paint = (choices, mismatch) => {
        const n = choices.length
        if (reveal) reveal.setAttribute('width', String(508 * n / count))
        if (unknownSets) {
          remaining.textContent = t('dino.skeleton.left', { amount: (count - n) * job.bones })
          pieces.replaceChildren(...slots.slice(0, n))
        }
        slots.forEach((slot, i) => {
          slot.classList.toggle('dx-fitted', i < n)
          slot.classList.toggle('dx-current', i === n)
        })
        message.replaceChildren()
        if (n === count) message.textContent = t('dino.skeleton.finished')
        else {
          const key = skeleton ? mismatch ? 'dino.skeleton.other' : 'dino.skeleton.match'
            : mismatch ? 'dino.gallery.other' : 'dino.gallery.sort'
          message.append(h('span', '', t(key)), labelledImage(shapes[shapeAt(job, n)]!))
        }
        for (const option of options) lock(option, n >= count)
      }
      break
    }
    case 'display': {
      name.textContent = t(job.sharing ? 'dino.gallery.perTray' : 'dino.gallery.trays')
      const shelves = h('div', 'dx-shelves')
      const remaining = h('strong', 'dx-reserve')
      const stock = h('div', 'dx-stock')
      stock.setAttribute('aria-hidden', 'true')
      if (job.trays * job.casts > 40) stock.classList.add('dx-many')
      const batch = job.sharing ? job.trays : job.casts
      const loose = Array.from({ length: job.trays * job.casts }, (_, i) => {
        const cast = h('span')
        cast.innerHTML = sample(castShapes[(Math.floor(i / batch) + i % batch) % 2]!)
        return cast
      })
      const trays = Array.from({ length: job.trays }, (_, i) => {
        const tray = h('div', 'dx-display')
        tray.setAttribute('role', 'img')
        tray.style.gridTemplateColumns = 'repeat(' + Math.min(6, job.casts) + ', minmax(0, 24px))'
        const copies = Array.from({ length: job.casts }, (_, j) => {
          const token = h('span')
          token.innerHTML = sample(castShapes[(i + j) % 2]!)
          tray.append(token)
          return token
        })
        return { tray, copies }
      })
      const place = button(job.sharing ? 'dino.gallery.row' : 'dino.gallery.fill', mode => change(0, mode))
      tools.append(place)
      area.append(remaining, stock, shelves)
      paint = choices => {
        const n = choices.length
        const held = job.sharing ? n : job.casts
        const showing = job.sharing ? job.trays : n
        const amount = job.casts * job.trays - showing * held
        remaining.textContent = t('dino.gallery.remaining', { amount })
        stock.replaceChildren(...loose.slice(n * batch))
        const visible = trays.slice(0, showing).map(({ tray, copies }, i) => {
          tray.setAttribute('aria-label', t('dino.gallery.tray', { name: i + 1, amount: held }))
          // Do not reveal the equal share as a number of empty sockets.
          tray.replaceChildren(...copies.slice(0, held))
          return tray
        })
        shelves.replaceChildren(...visible)
        lock(place, n === (job.sharing ? job.casts : job.trays))
      }
      break
    }
  }

  show(steps)
  return {
    el,
    solve() {
      if (finished || stopped) return
      finished = true
      show(complete(job, steps))
      el.classList.add('dx-finished')
      el.querySelectorAll('button').forEach(control => lock(control, true))
    },
    destroy() { stopped = true },
  }
}
