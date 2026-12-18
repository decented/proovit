import { t } from '@content/strings/index'
import { h, svgIcon } from '@ui/overlays/dom'
import type { BenchContext, PlacementMode } from '../contract'
import { describeJaw, drawing, instruction, marker } from './drawing'
import { evidence, evidenceKind, jaws, labIndex, position, type Classification, type Survey } from './fieldwork'
import type { Fossil } from './fossils'

interface Kit {
  area: HTMLElement
  tools: HTMLElement
  name: HTMLElement
  steps: readonly number[]
  audio: BenchContext['audio']
  button(key: string, act: (mode: PlacementMode) => void, custom?: string): HTMLButtonElement
  lock(tool: HTMLButtonElement, locked: boolean): void
  labelledImage(fossil: Fossil): HTMLElement
  live(): boolean
  preview(next?: number): void
  change(choice: number, how: PlacementMode): void
}

function caption(kit: Kit, key: string) {
  const words = h('span', '', t(key))
  kit.audio.attachHoldToHear(words, key)
  return words
}

export function classificationBench(job: Classification, kit: Kit) {
  kit.name.textContent = t('dino.lab.sorted')
  const queue = h('div', 'dx-samples')
  const current = h('strong', 'dx-identify')
  current.setAttribute('role', 'status')
  const clue = h('span', 'dx-lab-clue')
  clue.setAttribute('role', 'status')
  kit.area.append(queue, current, clue)
  const finds = Array.from({ length: job.size }, (_, i) => {
    const [find, group] = evidence[labIndex(job, i)]!
    return { find, group, icon: kit.labelledImage(find) }
  })
  kit.tools.classList.add('dx-cases')
  const trays = evidenceKind.map((category, i) => {
    const key = 'dino.lab.' + category
    const choice = kit.button(key, how => kit.change(i, how), 'dx-case')
    const label = key + 'Label'
    choice.setAttribute('aria-label', t(key) + '. ' + t(label))
    const shelf = h('span', 'dx-case-shelf')
    choice.append(h('strong', '', t(key)), h('span', '', t(label)), shelf)
    kit.tools.append(choice)
    return { choice, shelf }
  })
  return (steps: readonly number[], mismatch: boolean) => {
    const index = job.sorted + steps.length
    // Move the specimen itself into its new tray. Duplicating the current
    // drawing in a separate prompt would make a count ambiguous.
    for (const [i, { icon, group }] of finds.entries()) {
      icon.classList.toggle('dx-under-lens', i === index)
      if (i < index) trays[group]!.shelf.append(icon)
      else queue.append(icon)
    }
    const active = finds[index]
    if (active) {
      current.replaceChildren(caption(kit, 'dino.find.' + active.find), caption(kit, 'dino.lab.choose'))
    } else current.replaceChildren(caption(kit, 'dino.lab.done'))
    clue.replaceChildren()
    if (mismatch && active) clue.append(caption(kit, 'dino.lab.note.' + active.find))
    for (const { choice } of trays) kit.lock(choice, !active)
  }
}

export function surveyBench(job: Survey, kit: Kit) {
  kit.name.textContent = t('dino.survey.tiles')
  const { board, place } = drawing(job)
  const help = h('strong', 'dx-lab-clue')
  help.setAttribute('role', 'status')
  kit.area.append(board, help)
  const controls = (['square', 'triangle'] as const).map((shape, i) => {
    const square = i === 0
    const group = h('div', 'dx-adjust')
    const label = square ? 'dino.survey.start' : 'dino.survey.end'
    const line = h('strong', 'dx-legend')
    line.append(marker(shape), caption(kit, label))
    const input = h('input', 'dx-tape')
    input.type = 'range'
    input.min = '0'
    input.max = String(job.length)
    input.step = '1'
    input.style.setProperty('--dx-step', 100 / job.length + '%')
    input.setAttribute('aria-label', t(label))
    const pair = (n: number) => {
      const { left, right } = jaws(job, kit.steps)
      return square ? position(Math.min(n, right), right) : position(left, Math.max(n, left))
    }
    let mode: PlacementMode = 'drag'
    input.addEventListener('keydown', () => { mode = 'keyboard' })
    input.addEventListener('pointerdown', () => { mode = 'drag' })
    input.addEventListener('input', () => {
      if (kit.live()) kit.preview(pair(input.valueAsNumber))
    })
    input.addEventListener('change', () => {
      const next = pair(input.valueAsNumber)
      if (kit.live() && next !== kit.steps.at(-1)) kit.change(next, mode)
    })
    input.addEventListener('pointercancel', () => {
      if (kit.live()) kit.preview()
    })
    function arrow(direction: 'Left' | 'Right') {
      const offset = direction === 'Left' ? -1 : 1
      const control = kit.button('dino.survey.' + shape + direction, how => {
        kit.change(pair(input.valueAsNumber + offset), how)
      }, 'dx-shift')
      control.append(svgIcon(offset < 0 ? 'arrow-left' : 'arrow-right'))
      return control
    }
    const back = arrow('Left')
    const forward = arrow('Right')
    group.append(line, back, input, forward)
    kit.area.append(group)
    return (left: number, right: number) => {
      const current = square ? left : right
      if (input.valueAsNumber !== current) input.value = String(current)
      input.setAttribute('aria-valuetext', describeJaw(square, current, square ? job.start : job.end))
      input.disabled = !kit.live()
      kit.lock(back, current === (square ? 0 : left))
      kit.lock(forward, current === (square ? right : job.length))
    }
  })

  return (steps: readonly number[], mismatch: boolean) => {
    const { left, right } = jaws(job, steps)
    place(left, right)
    for (const draw of controls) draw(left, right)
    help.replaceChildren()
    if (mismatch || (left === job.start && right === job.end)) help.append(caption(kit, instruction(job, left, right)))
  }
}
