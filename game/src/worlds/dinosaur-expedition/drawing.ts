import { t } from '@content/strings/index'
import { h } from '@ui/overlays/dom'
import type { Survey } from './fieldwork'

type Shape = 'square' | 'triangle'

export function marker(shape: Shape) {
  const tag = h('span', 'dx-marker dx-' + shape)
  tag.setAttribute('aria-hidden', 'true')
  return tag
}

/** An illustration on a grid, in arbitrary tile units. The size of the
 * original animal and the real length of its bone are deliberately unknown. */
export function drawing(work: Survey) {
  const board = h('div', 'dx-board')
  board.setAttribute('aria-hidden', 'true')
  const pct = (units: number) => units / work.length * 100 + '%'
  const sheet = h('div', 'dx-sheet')
  const goals = h('div', 'dx-goals')
  const ruler = h('div', 'dx-rule')
  const cells = h('div', 'dx-units')
  const specimen = h('div', 'dx-bone')
  const length = work.end - work.origin
  goals.classList.toggle('dx-touching', work.end - work.start <= 1)
  specimen.style.left = pct(work.origin)
  specimen.style.width = pct(length)
  specimen.innerHTML = `<svg viewBox="0 0 218 68" preserveAspectRatio="none" focusable="false">
    <path vector-effect="non-scaling-stroke" d="M2 17C-1 6 17-2 28 4Q42 8 45 17Q50 24 106 24Q157 25 172 17C181 14 185 1 197 2C216 3 224 17 208 30Q203 36 212 44C222 56 204 71 189 63Q180 60 174 51Q161 41 111 42Q59 42 48 50C36 67 22 70 10 63C-4 54 2 44 10 37C19 27 7 26 2 17Z" fill="#ffdf98" stroke="#633925" stroke-width="2"/>
    <path d="M5 48C10 58 30 57 43 41C59 35 82 37 110 36C153 36 167 37 178 43Q199 63 211 47C216 54 201 66 191 60Q185 58 176 49Q159 40 113 40Q66 39 46 48C34 68 3 67 5 48Z" fill="#c78446"/>
    <path d="M9 17Q6 10 19 8Q30 8 39 23Q51 30 108 28Q169 30 183 15Q195 3 207 12Q197 9 186 18Q173 32 128 32Q51 34 37 26Q21 6 9 17Z" fill="#fff9d6"/>
    <path vector-effect="non-scaling-stroke" d="M23 41L36 35M37 33L29 25M184 37L197 32M74 27L79 32 76 35 80 41" stroke="#96623d" stroke-width="1.2" stroke-linecap="round" fill="none"/>
  </svg>`
  sheet.append(specimen)
  if (work.start > work.origin) {
    const stripes = h('span', 'dx-stripes')
    stripes.style.left = pct(work.origin)
    stripes.style.width = pct(work.start - work.origin)
    sheet.append(stripes)
  }
  for (let i = 0; i < work.length; i++) {
    const inside = i >= work.origin && i < work.end
    const cell = h('span', inside ? 'dx-unit' : '')
    if (inside && i < work.start) cell.classList.add('dx-striped')
    cells.append(cell)
  }
  const cursors = (['square', 'triangle'] as const).map((shape, i) => {
    const fixed = h('span', 'dx-projection')
    fixed.append(marker(shape))
    fixed.style.setProperty('--dx-pos', String((i ? work.end : work.start) / work.length))
    const movable = h('span', 'dx-cursor')
    movable.append(marker(shape))
    goals.append(fixed)
    ruler.append(movable)
    return movable
  })
  const tape = h('span', 'dx-scale')
  // A separate mark on the ruler shows the moving zero. The scale is
  // re-based each time the start changes.
  const zero = h('b', 'dx-zero', '0')
  ruler.append(tape, zero)
  sheet.append(cells)
  board.append(sheet, goals, ruler)

  function place(left: number, right: number) {
    ruler.classList.toggle('dx-touching', right - left <= 1)
    for (const node of [cursors[0]!, zero, tape]) node.style.setProperty('--dx-pos', String(left / work.length))
    cursors[1]!.style.setProperty('--dx-pos', String(right / work.length))
    tape.style.setProperty('--dx-width', String((right - left) / work.length))
    tape.style.setProperty('--dx-unit', 100 / Math.max(1, right - left) + '%')
    board.classList.toggle('dx-aligned', left === work.start && right === work.end)
  }
  return { board, place }
}

export function instruction(work: Survey, left: number, right: number) {
  if (left !== work.start) return left > work.start ? 'dino.survey.squareLeft' : 'dino.survey.squareRight'
  if (right !== work.end) return right > work.end ? 'dino.survey.triangleLeft' : 'dino.survey.triangleRight'
  return 'dino.survey.ready'
}

export function describeJaw(square: boolean, current: number, target: number) {
  if (current === target) return t('dino.survey.match')
  const key = square ? 'dino.survey.square' : 'dino.survey.triangle'
  return t(key + (current < target ? 'Right' : 'Left'))
}
