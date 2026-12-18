import { stations, type Station } from './missions'
import { branch, landmarks, scenicRails, serviceTrain } from './tracks'
import type { Network } from './network'

export const repeat = (n: number, draw: (i: number) => string) => Array.from({ length: n }, (_, i) => draw(i)).join('')
export const at = (x: number, y: number, scale: number, art: string) =>
  `<g transform="translate(${x} ${y}) scale(${scale})">${art}</g>`

export function rails(path: string, active = false) {
  return `<g fill="none"><path d="${path}" stroke="#8c6b57" stroke-width="18" opacity=".57"/>
  <path d="${path}" stroke="#604836" stroke-width="17" stroke-dasharray="3 6"/>
  <path d="${path}" stroke="#334756" stroke-width="12"/>
  <path d="${path}" stroke="${active ? '#ffe98e' : '#e5d4a7'}" stroke-width="8"/>
  <path d="${path}" stroke="${active ? '#96511e' : '#716251'}" stroke-width="5" stroke-dasharray="3 6"/></g>`
}

/** Side view of a tank engine, facing right. Rail height is y = 0. */
export function engine() {
  return `
  <path fill="#172f3d" d="M-54-44H-10V-7H-54ZM21-34V-57H15V-63H39V-57H34V-34Z"/>
  <rect x="-54" y="-52" width="39" height="42" rx="3" fill="#b93224"/>
  <path fill="#f96635" d="M-54-52H-17V-48H-54Z"/>
  <rect x="-60" y="-58" width="51" height="8" rx="3" fill="#243d47"/>
  <rect x="-46" y="-44" width="23" height="17" rx="2" fill="#ffdb80"/>
  <path stroke="#743d31" stroke-width="3" d="M-36-44V-27"/>
  <rect x="-21" y="-40" width="66" height="30" rx="13" fill="#ce3c20"/>
  <rect x="-17" y="-38" width="54" height="8" rx="4" fill="#fd7740"/>
  <path stroke="#ffce60" stroke-width="4" d="M-10-39V-13M19-39V-13"/>
  <rect x="35" y="-41" width="12" height="30" rx="5" fill="#223847"/>
  <rect x="43" y="-35" width="10" height="13" rx="3" fill="#fff6b7" stroke="#513b2d" stroke-width="2"/>
  <path fill="#173443" d="M-59-18H53V-10H-59Z"/>
  <path fill="#af3628" d="M44-15H55L60-3H46Z"/>
  ${repeat(3, i => at(-38 + 29 * i, -10, 1, '<circle r="12" fill="#1b3743"/><circle r="8" fill="#bd412a"/><circle r="3.5" fill="#ffd570"/>'))}
  <path stroke="#ffeeaa" stroke-width="3" stroke-linecap="round" d="M-38-9H20"/>`
}

function cottage(roof: string) {
  return `<ellipse rx="30" ry="8" cx="3" fill="#4f774b" opacity=".48"/>
  <path fill="#efbb7b" d="M-23 0V-22H22V0Z"/><path fill="#fff0bb" d="M-24 0V-20L-11-36L3-20V0Z"/>
  <path fill="${roof}" d="M-29-20L-13-40H13L28-20H-2L-13-34L-23-20Z"/>
  <path fill="#476371" d="M-16 0V-15H-8V0ZM7-14H17V-6H7Z"/>
  <path fill="#ffe4a4" d="M-4-35V-46H3V-35Z"/>`
}

function trees(x: number, y: number, quantity: number, scale = 1) {
  return at(x, y, scale, repeat(quantity, i => at((i % 5) * 18 + (i % 3) * 4, Math.floor(i / 5) * 16 + ((i * 7) % 9),
    0.74 + (i % 4) * 0.09, `<ellipse rx="15" ry="5" fill="#42764f" opacity=".6"/>
    <path fill="#604637" d="M-2 0V-17H2V0Z"/>
    <path fill="${i % 2 ? '#206452' : '#287756'}" d="M-13-6L-6-19H-10L0-41L10-19H6L13-6Z"/>
    <path fill="#6aab52" d="M-11-8L-5-20H-9L0-40L-2-22L2-22L-5-8Z"/>`)))
}

function lighthouse(live: boolean) {
  return `<ellipse rx="34" ry="9" fill="#617748"/>
  ${live ? '<path d="M2-82L113-103V-56Z" fill="#fff4ae" opacity=".59"/>' : ''}
  <path d="M-22 0L-11-75H11L22 0Z" fill="#fff2d5"/>
  <path d="M-19-18H19L16-33H-16ZM-14-49H14L12-64H-12Z" fill="#de5231"/>
  <path d="M-20-73H20V-66H-20ZM-15-74V-92H15V-74Z" fill="#255065"/>
  <path d="M-11-77V-89H11V-77Z" fill="${live ? '#ffe27b' : '#83c9d0'}"/>
  <path d="M-19-91L0-105L19-91Z" fill="#ba3929"/>
  <path d="M-5 0V-11A5 5 0 0 1 5-11V0Z" fill="#275169"/>`
}

function ferry(loaded: boolean) {
  return `<ellipse cx="-2" cy="4" rx="52" ry="8" fill="#0c697a" opacity=".6"/>
  <path d="M-44-22H3V-49H14V-22H28V0H-44Z" fill="#fff3ce"/>
  <path fill="#254656" d="M0-50H17V-42H0ZM-38-19H-29V-11H-38ZM-24-19H-15V-11H-24ZM-10-19H-1V-11H-10Z"/>
  <path stroke="#cc4230" stroke-width="4" d="M-47-24H18"/>
  <path d="M-54-9L52-15L37 5H-45Z" fill="#bd3b28"/>
  <path d="M-50-4H45L36 5H-45Z" fill="#1a4153"/>
  ${loaded ? '<path d="M19-30H31V-14H19ZM33-24H45V-14H33Z" fill="#fab656" stroke="#955a30" stroke-width="2"/>' : ''}
  <path stroke="#d5fff3" stroke-width="3" d="M-61 9H28M-70 13H-35"/>`
}

function signalHouse(live: boolean) {
  return `<path d="M-35 0V-58H35V0Z" fill="#a5523b"/>
  <path d="M-37-24V-53H37V-24Z" fill="#ffda90"/>
  <path fill="#254555" d="M-44-52L-24-71H26L44-52Z"/>
  ${repeat(5, i => `<rect x="${-33 + i * 14}" y="-47" width="10" height="16" fill="${live ? '#fff4a0' : '#4990a1'}"/>`)}
  <path d="M-42-24H42M-39-28H39" stroke="#2a4d56" stroke-width="3"/>
  <path d="M-7 0V-18H7V0Z" fill="#1c4752"/>
  <path stroke="#213a46" stroke-width="5" d="M49 0V-67"/>
  <rect x="41" y="-77" width="16" height="32" rx="8" fill="#1b3743"/>
  <circle cx="49" cy="${live ? -54 : -69}" r="5" fill="${live ? '#7ff9ac' : '#ffc26a'}"/>`
}

function viaduct(live: boolean) {
  return `<path d="M0 0V54H12V33A14 14 0 0 1 40 33V54H51V33A14 14 0 0 1 79 33V54H90V33A14 14 0 0 1 118 33V54H130V0Z" fill="#835442"/>
  <path d="M-4-3V50H8V28A14 14 0 0 1 36 28V50H47V28A14 14 0 0 1 75 28V50H86V28A14 14 0 0 1 114 28V50H126V-3Z" fill="#e5a869"/>
  <path stroke="#77503b" stroke-width="5" d="M-6 5H130"/>
  ${live ? '<path stroke="#273f48" stroke-width="5" d="M-6-11H130M-6 0H130"/><path stroke="#526873" stroke-width="12" stroke-dasharray="3 8" d="M-6-6H130"/>' : '<path stroke="#bc4129" stroke-width="8" stroke-dasharray="10 9" d="M-4 1H128"/>'}`
}

const coast = 'M43 157Q25 89 115 68Q188 0 267 53Q336 86 388 50Q468 2 548 55Q602 94 673 54Q770 6 819 70Q967 80 905 200Q883 240 902 284Q937 343 836 372Q757 405 652 368Q600 345 520 382Q451 416 371 374Q304 356 220 380Q91 411 95 324Q113 274 64 246Q11 220 43 157Z'
export function railwayPostcard(completed = 0, motion = false, visits: Readonly<Record<string, number>> = {},
  lastMission?: string, network?: Network) {
  const done = (station: Station) => (visits[station] ?? 0) > 0
  const route = stations.filter(done)
  const last = route.find(id => id === lastMission) ?? route[(completed - 1) % route.length]
  const journey = last && 'M480 240L' + branch(last).slice(1)
  const live = completed > 0
  return `<svg viewBox="0 0 960 432" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <rect width="960" height="432" fill="#268da1"/>
  <path fill="#35a3ae" d="M0 13Q113 28 172 0H960V395Q743 367 574 432H223Q173 418 0 403Z"/>
  ${repeat(95, i => `<path d="M${i * 79 % 960} ${i * 151 % 432}h${9 + (i * 13) % 27}" stroke="#a9e4d8" opacity=".61" stroke-linecap="round" stroke-width="${2 + i % 2}"/>`)}
  <path d="${coast}" transform="translate(0 9)" fill="#934c36" stroke="#65c9c0" stroke-width="28"/>
  <path d="${coast}" transform="translate(0 9)" fill="#a45f3e" stroke="#e4fff0" stroke-width="14"/>
  <path d="${coast}" fill="#a6c95d" stroke="#f5d48a" stroke-width="16"/>
  <path fill="#77af5a" d="M65 175Q109 118 218 124Q279 136 323 109Q416 54 535 98Q615 122 692 83L787 100L730 230Q627 198 559 216Q468 251 348 218Q265 192 138 224Z"/>
  <path fill="#568e60" d="M282 129L354 30L413 115L465 26L547 129L599 55L665 132Z"/>
  <path fill="#3a7161" d="M353 30L413 115L401 125ZM464 26L547 129H490ZM598 55L665 132H628Z"/>
  <path fill="#e8edc9" d="M315 84L354 30L383 71L359 62L345 82L341 69ZM426 81L465 26L509 80L481 66L471 81L455 58Z"/>
  <path d="M424 112Q454 149 410 189T459 297Q560 354 467 451" fill="none" stroke="#53b7b7" stroke-width="31"/>
  <path d="M425 115Q454 149 410 189T459 297Q560 354 480 424" fill="none" stroke="#b9e5c5" stroke-width="4"/>
  <path fill="#36a4af" stroke="#f4d486" stroke-width="6" d="M751 77Q823 118 835 188Q840 217 791 217Q749 214 731 184Q720 132 751 77Z"/>
  <path fill="#eee66f" d="M322 289L404 307L376 356L295 338ZM546 290L626 278L660 335L568 353Z"/>
  <g stroke="#dca749" stroke-width="6">${repeat(6, i => `<path d="M${309 + i * 13} ${335 + i * 3}l22-40M${574 + i * 13} ${347 - i * 3}l-24-51"/>`)}</g>
  ${trees(80, 220, 12)}${trees(302, 139, 11)}${trees(501, 148, 12)}${trees(632, 110, 6)}
  ${trees(794, 239, 8)}${trees(362, 289, 4, .75)}${trees(548, 280, 7, .72)}
  ${network ? scenicRails(network, rails) : ''}
  ${at(172, 126, 1, cottage('#c75127'))}${at(213, 129, .66, cottage('#8c422b'))}
  ${at(343, 199, .82, cottage('#964436'))}${at(589, 187, 1, cottage('#2a5e74'))}
  ${at(124, 129, .98, lighthouse(done('cliff')))}
  ${at(734, 152, 1, viaduct(done('viaduct')))}
  ${at(790, 305, 1.04, signalHouse(done('signal')))}
  <path fill="#ae723e" stroke="#78442f" stroke-width="3" d="M143 306H201V393H143Z"/>
  <path stroke="#e2ae68" stroke-width="4" stroke-dasharray="7 5" d="M144 348H200M144 363H200M144 379H200"/>
  ${at(done('harbour') ? 65 : 88, 371, .95, ferry(done('harbour')))}
  <path d="M114 315V230L62 270M114 230L145 272M114 230V220M62 270H145" stroke="#8c532e" stroke-width="8" fill="none"/>
  <path d="M62 269V292" stroke="#293b42" stroke-width="3"/>
  <rect x="50" y="290" width="25" height="19" fill="#f9bf59" stroke="#98551f" stroke-width="2"/>
  ${at(198, 298, .79, cottage('#086884'))}
  <rect x="380" y="220" width="90" height="44" rx="6" fill="#ab7348"/>
  ${rails('M320 240H640', live)}
  ${stations.map(id => rails(branch(id), done(id))).join('')}
  ${at(485, 222, 1.5, cottage('#b83422'))}
  ${at(638, 225, .68, cottage('#a63a26'))}
  <path d="M318 237V216M640 237V216" stroke="#253e45" stroke-width="5"/>
  ${[318, 640].map((x, i) => `<circle cx="${x}" cy="214" r="9" fill="${(i ? done('viaduct') || done('signal') : done('cliff') || done('harbour')) ? '#54d18a' : '#ffce61'}" stroke="#213f49" stroke-width="4"/>`).join('')}
  ${repeat(Math.min(4, visits.harbour ?? 0), i => `<rect x="${146 + i * 13}" y="336" width="12" height="12" fill="#f5bc5a" stroke="#99452d" stroke-width="2"/>`)}
  ${repeat(Math.min(4, visits.cliff ?? 0), i => at(153 + i * 15, 122, .6, '<rect width="16" height="18" rx="6" y="-15" fill="#203d5c"/><circle cx="8" cy="-20" r="8" fill="#f5c58c"/>'))}
  ${trees(214, 368, 5, .76)}${trees(726, 370, 6, .71)}
  ${network ? landmarks(network.landmarks) : ''}
  ${network?.order ? serviceTrain(network, motion, engine()) : `<g>${motion ? `<animateMotion dur="${journey ? '11s' : '9s'}" repeatCount="indefinite" path="${journey ?? 'M365 240H592'}" keyPoints="0;1;1;0;0" keyTimes="0;.38;.5;.88;1" calcMode="linear"/>` : ''}
    ${at(motion ? 0 : 470, motion ? -1 : 239, .83, engine())}
  </g>`}
  </svg>`
}
