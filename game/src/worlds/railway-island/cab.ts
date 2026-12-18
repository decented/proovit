import { at, engine, rails, repeat } from './art'
import type { Station } from './missions'
import type { Train, Wagon } from './operations'
import { linesFor } from './operations'

const svg = (width: number, height: number, scene: string) =>
  `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${scene}</svg>`

/** Each destination is a working branch of the same two junctions seen on the island. */
export function junction(train: Train, arrived: boolean, moving: boolean) {
  const { upper, lower } = linesFor(train.station)
  const y = train.line === upper ? 25 : 95
  const branch = (end: number) => `M127 60C173 60 162 ${end} 207 ${end}H312`
  const drive = `M65 59H127C173 59 162 ${y - 1} 207 ${y - 1}H262`
  const atEnd = arrived && !moving
  return svg(312, 120, `
    ${repeat(7, i => `<path d="M0 ${i * 20}H312" stroke="#285568" stroke-width="1"/>`)}
    ${rails(branch(25), train.line === upper)}
    ${rails(branch(95), train.line === lower)}
    ${rails('M0 60H128', !!train.line)}
    <path d="M122 60H144L181 ${train.line ? y : 60}" fill="none" stroke="#142e3a" stroke-width="10" stroke-linecap="round"/>
    <path d="M122 60H144L181 ${train.line ? y : 60}" fill="none" stroke="#ffc44e" stroke-width="5" stroke-linecap="round"/>
    <circle cx="123" cy="60" r="7" fill="#fff2c9" stroke="#183747" stroke-width="3"/>
    <g>${moving ? `<animateMotion path="${drive}" dur="${arrived ? '1.2s' : '1.5s'}" fill="freeze" calcMode="linear"
       keyPoints="${arrived ? '0;1' : '0;1;1;0'}" keyTimes="${arrived ? '0;1' : '0;.44;.56;1'}"/>` : ''}
       ${at(moving ? 0 : atEnd ? 262 : 65, moving ? 0 : atEnd ? y - 1 : 59, arrived || moving ? .38 : .73, engine())}
    </g>
    ${[upper, lower].map((id, i) => `<circle cx="299" cy="${i ? 95 : 25}" r="11" fill="${id === train.line ? '#8ff5b7' : '#b3ccd5'}" stroke="#071d27" stroke-width="4"/>
       ${id === train.line ? `<path transform="translate(299 ${i ? 95 : 25})" d="M-5-1L-1 4L6-5" fill="none" stroke="#0f4b38" stroke-width="3"/>` : ''}`).join('')}`)
}

const item: Record<Station, string> = {
  harbour: `<path d="M4 13L21 4L38 13V32L21 40L4 32Z" fill="#ddb361" stroke="#834c28" stroke-width="2"/>
    <path d="M5 13L21 6L37 13L21 21Z" fill="#ffdf86"/>
    <path d="M21 21L37 14V31L21 39Z" fill="#bc692e"/>
    <path d="M12 35V17L29 9M12 9L29 17V35" stroke="#fbf2cd" stroke-width="4" fill="none"/>`,
  cliff: `<path d="M5 38Q5 23 21 23Q37 23 37 38Z" fill="#216187"/>
    <path d="M13 25L21 37L29 25Z" fill="#ffbd39"/>
    <circle cx="21" cy="17" r="10" fill="#d89459" stroke="#753c2d" stroke-width="1.5"/>
    <circle cx="17" cy="17" r="1.5" fill="#22333f"/><circle cx="25" cy="17" r="1.5" fill="#22333f"/>
    <path d="M8 14Q11 2 21 2Q31 2 34 14Z" fill="#c24f2d"/><path d="M6 13H36" stroke="#853324" stroke-width="4"/>`,
  viaduct: `<path fill="#4c7488" stroke="#2e4558" stroke-width="1.5" d="M2 22L25 6H40V12H35V19H40V24L16 40H2V34H6V28H2Z"/>
    <path fill="#99becc" d="M3 22L26 7H38L16 22ZM16 34L35 20H39L16 36Z"/>
    <path fill="#283f52" d="M2 22H16V28H11V34H16V40H2V34H6V28H2Z"/>`,
  signal: `<rect x="7" y="2" width="28" height="38" rx="10" fill="#263d4b"/><circle cx="21" cy="20" r="10" fill="#ffd649"/>
    <path d="M16 20L21 15" stroke="white" stroke-width="3" stroke-linecap="round"/><rect x="12" y="32" width="18" height="4" rx="2" fill="#698792"/>`,
}

export function token(station: Station) {
  return svg(42, 42, item[station])
}

export function carriage(seated: number) {
  return svg(128, 62, `
    <rect x="1" y="4" width="126" height="47" rx="8" fill="#c94b32"/>
    <rect x="2" y="1" width="124" height="6" rx="3" fill="#284855"/>
    ${repeat(12, i => at(7 + 19 * (i % 6), 10 + Math.floor(i / 6) * 18, 1, `
      <rect width="16" height="16" rx="3" fill="${i < seated ? '#ffe5a1' : '#273c50'}"/>
      ${i < seated ? '<circle cx="8" cy="6" r="4" fill="#83442e"/><path d="M2 16Q3 7 8 10Q14 7 14 16Z" fill="#16516c"/>' : ''}`))}
    <path stroke="#263f4d" stroke-width="5" d="M0 50H128"/>
    ${repeat(4, i => `<circle cx="${[15, 29, 99, 113][i]}" cy="55" r="6" fill="#122a37"/>`)}`)
}

export function signals(tiles: number, lit: boolean) {
  return svg(tiles * 22, 23, repeat(tiles, i => at(i * 22 + 11, 11, 1,
    `<circle r="9" fill="${lit ? '#ffda6d' : '#516773'}" stroke="#0c2535" stroke-width="2"/>
    ${lit ? '<path d="M-5 1L-1 4L5-4" fill="none" stroke="#62401e" stroke-width="3"/>' : ''}`)))
}

export function wagon(load: Wagon) {
  return loadedCar('viaduct', load.capacity, load.aboard)
}

/** One departure. Empty places stay visible on the last train. */
export function loadedCar(station: Station, places: number, aboard: number) {
  const length = places * 40
  return svg(length + 24, 73, `
    <rect x="5" y="3" width="${length + 14}" height="46" rx="5" fill="#173949"/>
    ${repeat(places, i => at(14 + i * 40, 7, .9, `<g data-occupied="${i < aboard}">${i < aboard ? item[station] :
      '<rect x="3" y="3" width="36" height="36" rx="6" fill="none" stroke="#a0bbc5" stroke-width="2" stroke-dasharray="4 4"/>'}</g>`))}
    <rect x="1" y="46" width="${length + 22}" height="12" rx="4" fill="#c04a2d"/>
    ${repeat(4, i => `<circle r="8" cx="${[13, 32, length - 8, length + 11][i]}" cy="62" fill="#203a4d"/>`)}`)
}
