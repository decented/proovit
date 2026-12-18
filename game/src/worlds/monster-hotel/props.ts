import { accents, cake, edge, place, repeat, stroke } from './hosts'

export function svg(box: string, content: string) {
  return `<svg aria-hidden="true" focusable="false" viewBox="${box}">${content}</svg>`
}

export function balloon(i: number) {
  return `<g class="mh-float"><path d="M-3 1L-7 8H7L3 1" fill="#ffe790" ${stroke}/>
    <ellipse cy="-31" rx="27" ry="32" fill="${accents[i % accents.length]}" ${stroke}/>
    <path d="M-17-35Q-15-50-4-53" fill="none" stroke="#fff9d7" stroke-width="6" stroke-linecap="round"/>
  </g>`
}

export function sock(i: number) {
  return `<path fill="${accents[i % accents.length]}" d="M-11 0H11V28L26 34Q34 44 24 49L-6 43Q-13 42-11 33Z" ${stroke}/>
    <path d="M-10 12H10M-11 21H10M19 33L14 45" stroke="#fff8d4" stroke-width="6"/>`
}

export const key = `<path fill="#ffdd68" ${stroke} fill-rule="evenodd"
  d="M-5 8a13 13 0 1 1 10 0V20H14V29H5V37H-5ZM-5-4a5 5 0 1 0 10 0a5 5 0 1 0-10 0"/>`

export const bell = `<g stroke="#683049" stroke-width="4" fill="#ffbe52">
  <path d="M0-43V-61"/><ellipse cy="-61" rx="11" ry="5"/>
  <path d="M-45-5Q-44-49 0-49Q41-49 45-5Z"/>
  <rect x="-51" y="-11" width="102" height="13" rx="6" fill="#c65a40"/>
  <path d="M-30-20Q-26-34-15-35" fill="none" stroke="#fff0ae" stroke-width="8" stroke-linecap="round"/>
</g>`

export function guest(i: number, sleepy: boolean) {
  const eyes = sleepy ? 'M-21-22Q-15-13-9-22M8-22Q14-13 20-22'
    : 'M-13-24V-19M13-24V-19'
  return `<g class="mh-guest">
    <path fill="${accents[i % accents.length]}" ${stroke}
      d="M-34-9Q-43-23-30-35Q-40-57-28-55L-17-45Q0-52 17-45Q30-66 35-55L30-33Q40-23 32-7Q25 3 0 3Q-29 3-34-9"/>
    <path fill="none" stroke="${edge}" stroke-width="4.5" stroke-linecap="round" d="${eyes}M-6-12Q0-6 6-12"/>
  </g>`
}

export function bed(i: number, occupied: boolean, quiet: boolean) {
  return svg('-48 -57 96 96', `<rect x="-45" y="-16" width="90" height="38" rx="14" fill="#fff6db" ${stroke}/>
    ${occupied ? guest(i, quiet) : ''}
    <path d="M-44 9Q0-2 44 9V35H-44Z" fill="${quiet ? '#5da5ab' : '#e96b5a'}" ${stroke}/>
    <path d="M-38 16H38" fill="none" stroke="#fff1b6" stroke-width="5" stroke-dasharray="9 7"/>`)
}

export function towel(stripes: boolean, folded: boolean) {
  return svg('0 0 40 72', `<g transform="translate(0 ${folded ? 56 : 3})">
    <rect x="2" y="0" width="36" height="${folded ? 13 : 66}" rx="5" fill="${stripes ? '#71d6c6' : '#ff847c'}" ${stroke}/>
    ${folded ? '<path d="M12 7H35" stroke="white" stroke-width="3"/>' : stripes
      ? '<path d="M4 11H36M4 26H36M4 41H36M4 56H36" stroke="#fcf8bf" stroke-width="6"/>'
      : repeat(6, i => `<circle cx="${i % 2 ? 26 : 14}" cy="${8 + i * 10}" r="4" fill="#fffedf"/>`)}
  </g>`)
}

export function plate(n: number) {
  return svg('-44 -82 88 98', `<ellipse rx="41" ry="10" fill="#a9e3e3" ${stroke}/>
    ${repeat(n, i => place(0, -4 - 6 * i, cake))}`)
}

export function partyTable(amount: number, visitor?: number) {
  const arches = repeat(amount, i => {
    const x = (i % 4 - 1.5) * 22, y = -17 - Math.floor(i / 4) * 29
    return `<path d="M0 0L${x} ${y}" stroke="${edge}" fill="none"/>${place(x, y, balloon(i), .36)}`
  })
  return svg('-52 -105 104 139', `${arches}${visitor === undefined ? '' : place(0, 4, guest(visitor, false), .52)}
    <path d="M-39 0H39L48 20Q24 7 0 20Q-24 7-48 20Z" fill="#f17c82" ${stroke}/>
    <path d="M-35 18V33M35 18V33" stroke="${edge}" stroke-width="6"/>`)
}
