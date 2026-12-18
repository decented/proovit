import type { Station } from './missions'
import { links, linkBit, stationBit, stops, type Network } from './network'

type Point = readonly [number, number]
type Bend = readonly [Point, Point]

/** Coordinates at the four platforms, independent of the map buttons.
 * A new line first uses the central junctions. Completing that leg creates
 * a permanent shortcut around the coast for later services. */
const platform: Record<Station, Point> = {
  cliff: [214, 144], viaduct: [748, 145], harbour: [214, 319], signal: [756, 319],
}
const junction: Record<Station, number> = { cliff: 320, harbour: 320, signal: 640, viaduct: 640 }
const spur: Record<Station, Bend> = {
  cliff: [[250, 240], [300, 144]], harbour: [[250, 240], [300, 319]],
  viaduct: [[726, 240], [662, 145]], signal: [[712, 240], [671, 319]],
}
const coast: readonly Bend[] = [
  [[348, 105], [596, 92]], [[885, 148], [884, 291]],
  [[614, 357], [358, 354]], [[118, 267], [142, 182]],
]

export function branch(id: Station): string {
  const [a, b] = spur[id]
  return `M${junction[id]} 240C${a} ${b} ${platform[id]}H${junction[id] === 320 ? 106 : 865}`
}

export function travel(from: Station, to: Station, rails: number): string {
  const start = `M${platform[from]}`
  if (rails & linkBit(from, to)) {
    const i = links.findIndex(pair => pair.includes(from) && pair.includes(to))
    const [a, b] = coast[i]!
    const corners = links[i]![0] === from ? `${a} ${b}` : `${b} ${a}`
    return `${start}C${corners} ${platform[to]}`
  }
  const [a, b] = spur[from]
  const [c, d] = spur[to]
  return `${start}C${b} ${a} ${junction[from]} 240H${junction[to]}C${c} ${d} ${platform[to]}`
}

export function scenicRails(network: Network, rails: (d: string, active: boolean) => string) {
  return links.map(([a, b], i) => network.rails & (1 << i)
    ? `<g data-link="${a}-${b}">${rails(travel(a, b, network.rails), true)}</g>` : '').join('')
}

/** Completed orders change the towns at their destination. */
export function landmarks(built: number) {
  const here = (id: Station, picture: string) => built & stationBit(id)
    ? `<g data-delivery="${id}">${picture}</g>` : ''
  return here('viaduct', `
    <g transform="translate(651 76)">
      <rect width="32" height="42" rx="5" fill="#c23222" stroke="#612419" stroke-width="3"/>
      <path d="M-2 3V-4H34V3Z" fill="#e8543c" stroke="#612419" stroke-width="2"/>
      <path stroke="#431513" stroke-width="5" d="M4 10H28"/>
      <path d="M5 18H27V33H5Z" fill="#fff8cc"/><path d="M5 18L16 28L27 18" stroke="#9a4a1f" stroke-width="2" fill="none"/>
    </g>`) +
    here('harbour', `
      <path d="M68 270L115 224L147 269M115 224V314M93 312L115 242L135 312Z" fill="none" stroke="#244554" stroke-width="8"/>
      <path d="M94 308L128 287L105 272L122 261L115 242L96 312H135" fill="none" stroke="#ffbb3d" stroke-width="5"/>
      <path d="M44 286H80V309H44Z" fill="#536a7f"/><path d="M46 288H78M46 306H78" stroke="#bfe9fc" stroke-width="4"/>`) +
    here('signal', `
      <path d="M695 292V233H759V292" fill="#bdf3ed" stroke="#254556" stroke-width="5"/>
      <path d="M685 238L701 219H750L768 238Z" fill="#e66b34" stroke="#582e1a" stroke-width="3"/>
      ${[701, 721, 741].map((x, i) => `<rect x="${x}" y="270" width="13" height="23" rx="4" fill="#${['11507f','814475','166650'][i]}"/>
        <circle cx="${x + 6}" cy="265" r="7" fill="${i === 1 ? '#e7ac65' : '#975d35'}"/>`).join('')}`) +
    here('cliff', `
      <path d="M69 62Q123 137 195 83" fill="none" stroke="#364435" stroke-width="3"/>
      ${[[81,75],[99,90],[118,98],[139,101],[159,99],[180,93]].map(([x,y]) =>
        `<circle cx="${x}" cy="${y}" r="10" fill="#ffe981" opacity=".54"/><circle cx="${x}" cy="${y}" r="5" fill="#fffabb" stroke="#986217" stroke-width="2"/>`).join('')}`)
}

export function serviceTrain(network: Network, motion: boolean, engine: string) {
  const { order } = network
  if (!order) return ''
  const route = stops(order)
  const here = route[order.stage]
  const next = route[order.stage + 1]
  const line = next && travel(here, next, network.rails)
  const previous = route[order.stage - 1]
  const journey = previous && motion ? travel(previous, here, network.rails) : undefined
  const [x, y] = platform[here]
  const facesRight = previous ? x > platform[previous][0] : x < 480
  return `
    ${line ? `<g data-leg="${here}-${next}" fill="none">
      <path d="${line}" stroke="#123449" stroke-width="12" stroke-linecap="round"/>
      <path d="${line}" stroke="#90f5fa" stroke-width="7" stroke-dasharray="13 6"/>
    </g>` : ''}
    <g data-engine="${here}" transform="${journey ? '' : 'translate(' + x + ' ' + y + ')'}">
      ${journey ? `<animateMotion dur="2.4s" path="${journey}" fill="freeze" calcMode="paced"/>` : ''}
      <g transform="scale(${facesRight ? 0.86 : -0.86} .86)">
        <ellipse cy="-2" rx="57" ry="10" fill="#0e2645" opacity=".28"/>
        ${engine}
      </g>
    </g>`
}
