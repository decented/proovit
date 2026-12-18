import { at, star } from './creatures'
import { range } from './spell'

const ink = '#422d5e'

function art(viewBox: string, contents: string) {
  return `<svg aria-hidden="true" focusable="false" viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg">${contents}</svg>`
}

const plum = `<path fill="#7bd788" stroke="${ink}" stroke-width="2" d="M0-7Q0-20 15-17Q11-6 0-7"/>
  <path fill="#8d47a9" stroke="${ink}" stroke-width="2" d="M0-7C-18-15-19 15 0 15S17-14 0-7"/>
  <path fill="#ea81ba" d="M-10 3Q-11-7-3-6Q3-5-10 3"/>`

const petal = `<path d="M0 16Q-25-1-12-13Q-6-18 0-12Q8-18 14-11Q22 0 0 16" fill="#fc9cb6" stroke="${ink}" stroke-width="2"/>
  <path d="M-10-8Q-8-11-5-10M0 12V5" stroke="#ffdfbb" fill="none" stroke-width="3" stroke-linecap="round"/>`

const ember = `<path fill="#fa7251" stroke="${ink}" stroke-width="2" d="M-12 8Q-18 3-9-8L-7-3Q0-10-1-18Q21 1 11 11Q0 22-12 8"/>
  <path fill="#ffd463" d="M0 14Q-11 11 1-6Q12 9 0 14"/>`

export const token = {
  hatchery: art('-20 -20 40 40', ember),
  grove: art('-20 -20 40 40', petal),
  roost: art('-20 -20 40 40', plum),
  alchemy: '',
}

export const bud = art('-40 -40 80 80', `<path fill="#328d80" d="M0 38Q-33 31-30 9Q-13 5 0 29Q14 3 30 9Q31 31 0 38"/>
  <path fill="#c94c87" stroke="${ink}" stroke-width="3" d="M0 19Q-23 10-11-24L-6-17L1-35L7-17L15-22Q23 13 0 19"/>
  <path fill="#ff94ae" d="M-11-8Q-9 16 0 16Q11 9 12-14L3-3L0-14L-4-6Z"/>`)

export function bloom(n: number) {
  const petals = range(n).map(i => `
    <g transform="rotate(${i * (360 / n)})">
      <ellipse cy="-23" rx="${n > 8 ? 5 : n > 5 ? 8 : 10}" ry="14" fill="#ff98b9" stroke="${ink}" stroke-width="1.8"/>
      <path d="M0-28V-34" stroke="#fff2c8" stroke-width="3" stroke-linecap="round"/>
    </g>`).join('')
  return art('-40 -40 80 80', petals + `<circle r="11" fill="#ffb13e" stroke="${ink}" stroke-width="2"/>${star(0, 0, 8)}`)
}

/** Empty sockets have a dashed outline, placed petals have a bright vein. */
export function loom(size: number, placed: number) {
  const ring = range(size).map(i => `
    <g transform="rotate(${i * 360 / size}) translate(0 -51)">
      ${i < placed ? at(0, 0, .8, petal) : '<ellipse rx="10" ry="14" fill="#342150" stroke="#f9d8aa" stroke-width="2" stroke-dasharray="4 3"/>'}
    </g>`).join('')
  return art('-76 -76 152 152', `
    <circle r="71" fill="#382453" stroke="#ffdd94" stroke-width="3"/>
    <circle r="51" fill="none" stroke="#e69580" stroke-width="2"/>
    ${ring}
    <g fill="none" stroke="${placed === size ? '#85feda' : '#ceafef'}" stroke-width="3">
      <path d="M0-25Q2-3 25 0Q2 3 0 25Q-2 3-25 0Q-2-3 0-25Z"/>
      <path d="M-18-18L-12-12M18-18L12-12M-18 18L-12 12M18 18L12 12"/>
      <circle r="32"/>
    </g>${star(0, 0, placed === size ? 16 : 8)}`)
}

/** Visible drops stay discrete, including in a mix of sun and rain. */
function drops(colours: readonly string[], top: number) {
  return colours.map((colour, i) => at((i % 5 - 2) * 15, top - Math.floor(i / 5) * 14, .9, `
    <path fill="${colour}" stroke="${ink}" stroke-width="1.3" d="M0-8C-17 10 17 10 0-8"/>
    <circle cx="-2" cy="0" r="1.4" fill="white"/>`)).join('')
}

export const sun = '#ffbe40'
export const rain = '#27ced2'

export function flask(n: number, colour: string) {
  return art('-56 -108 112 114', `
    <path fill="#e7ffff" fill-opacity=".91" stroke="${ink}" stroke-width="4"
      d="M-20-92H20V-71Q60-37 43-10Q31 5-31-1Q-61-16-38-53L-20-71Z"/>
    <path d="M-42-28Q-47-15-33-7Q36 3 43-17L43-28L33-47L-31-47Z" fill="${colour}" opacity="${n ? .28 : 0}"/>
    <rect x="-25" y="-101" width="50" height="13" rx="6.5" fill="${colour}" stroke="${ink}" stroke-width="4"/>
    <path d="M-10-78V-70L-24-55" fill="none" stroke="white" stroke-width="6" stroke-linecap="round"/>
    ${drops(Array<string>(n).fill(colour), -16)}
  `)
}

export function cauldron(colours: readonly string[]) {
  return art('-68 -92 136 108', `
    <g fill="#50397c" stroke="${ink}" stroke-width="4">
      <path d="M-55-62Q-73 8-22 5L-15-4H15L22 5Q73 8 55-62Z"/>
      <path fill="#ecdafa" d="M-51-65V-28Q-47-4-26-4H26Q46-4 51-28V-65Z"/>
      <rect x="-61" y="-75" width="122" height="14" rx="7" fill="#9a74c2"/>
    </g>
    <path d="M-51-68H51" stroke="#ffdea3" stroke-width="4" stroke-linecap="round"/>
    ${drops(colours, -14)}
  `)
}

/** A basket grows in rows of four so the child can compare each share. */
export function basket(n: number) {
  const fruit = range(n).map(i => at(16 * (i % 4) - 24, -10 - Math.floor(i / 4) * 17, .55, plum)).join('')
  return art('-45 -66 90 76', `
    <path fill="#fff1d1" stroke="${ink}" stroke-width="3" d="M-37-54Q-40-45-31 2H31Q40-45 37-54Z"/>
    <path fill="#ffc47e" stroke="${ink}" stroke-width="2" d="M-40-58H40V-52H-40ZM-33-1H33V6H-33Z"/>
    ${fruit}
  `)
}
