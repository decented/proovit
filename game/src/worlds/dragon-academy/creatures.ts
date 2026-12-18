import type { Place } from './missions'
import { stage } from './missions'

/** Local coordinates place each creature's feet at the origin. The guardian
 * and the four hatchlings share a skeleton and have different crests. */
const scales = {
  hatchery: ['#ff7950', '#c44148', '#ffc269', '#ffe7aa', '#ef498b'],
  alchemy: ['#aa77ed', '#7351b7', '#e4afff', '#ffe7b8', '#fa72bc'],
  roost: ['#4caee6', '#4065bb', '#93ede9', '#d9ffdd', '#807bff'],
  grove: ['#44bc86', '#22847b', '#b9f488', '#fff5aa', '#f7998f'],
  guardian: ['#36bcc2', '#236698', '#8df4db', '#ffdf93', '#9358cf'],
} as const
const ink = '#33284e'
const gold = '#ffcf60'

export function at(x: number, y: number, scale: number, content: string): string {
  return `<g transform="translate(${x} ${y}) scale(${scale})">${content}</g>`
}

export function star(x: number, y: number, r: number, colour = '#fff8bf'): string {
  return at(x, y, r / 12, `<path class="da-twinkle" fill="${colour}" d="M0-12 Q1-1 10 0Q1 1 0 12Q-1 1-10 0Q-1-1 0-12"/>`)
}

function egg(place: Place) {
  const [skin, shadow, light, cream] = scales[place]
  return `<g class="da-egg">
    <path fill="${shadow}" stroke="${ink}" stroke-width="3" d="M-36-37C-36-63-16-98 0-98S36-63 36-37Q36-1 0-1T-36-37"/>
    <path fill="${skin}" d="M-34-37C-34-64-15-96 0-96Q18-93 25-54Q33-14-9-12Q-32-15-34-37"/>
    <path fill="${light}" d="M-30-42Q-25-83 1-91Q13-88 16-73Q-12-74-30-42"/>
    <g fill="${cream}"><ellipse cx="-15" cy="-68" rx="5" ry="11" transform="rotate(28 -15 -68)"/>
      <path d="M0-62L6-48L17-43L6-37L0-22L-6-37L-17-43L-6-48Z"/>
      <circle cx="16" cy="-63" r="4"/><circle cx="-22" cy="-28" r="4"/><circle cx="23" cy="-26" r="3"/>
    </g><path d="M0-52L5-43L0-33L-5-43Z" fill="${shadow}"/>
  </g>`
}

function body(place: keyof typeof scales, growth: number) {
  const [skin, shade, light, belly, wing] = scales[place]
  const wings = growth > 1
  const crest = place === 'grove' ? 'M-29-96Q-44-130-13-112Q-12-128 7-130Q14-108-3-95'
    : place === 'roost' ? 'M-36-98L-33-122L-17-112L-6-131L1-96'
    : place === 'alchemy' ? 'M-31-100Q-24-111-19-127Q-1-120-7-100'
    : 'M-38-94Q-44-112-27-119Q-28-106-12-111Q0-116-1-131Q19-103-3-94'
  return `<g stroke="${ink}" stroke-width="3.1" stroke-linejoin="round" stroke-linecap="round">
    <g class="da-tail">
      <path fill="${shade}" d="M25-41Q46-12 77-20Q94-27 90-49Q119-26 90-10Q53 12 12-10"/>
      <path fill="${skin}" stroke="none" d="M34-31Q90-3 95-37Q100-12 65-10Q33-12 30-25"/>
      <path fill="${gold}" d="M90-41Q79-55 95-68Q107-53 93-40Z"/>
      <path stroke="none" fill="#fff9c2" d="M93-44Q87-54 94-59Q99-51 93-44"/>
    </g>
    ${wings ? `<g class="da-wing">
      <path fill="${shade}" d="M15-43Q33-105 70-112Q55-100 51-80Q67-94 89-91Q73-83 65-65Q80-70 92-62Q73-61 56-43Q36-29 15-43Z"/>
      <path fill="${wing}" stroke="none" d="M25-45Q31-87 59-103Q43-78 45-64Q65-85 77-86L54-54L77-60Q45-27 25-45"/>
      <path fill="none" stroke="${light}" d="M24-49Q42-78 61-101M26-47Q46-56 68-74M29-43L55-49"/>
    </g>` : ''}
    <path fill="${shade}" d="M-23-69C-50-45-46-7-9-6Q52 1 46-25Q42-68-23-69Z"/>
    <path stroke="none" fill="${skin}" d="M-22-63Q32-66 39-31Q29-17 6-14Q-45-3-38-43Z"/>
    <path stroke="none" fill="${belly}" d="M-27-54Q-7-57 5-38Q17-14-4-9Q-50-12-27-54Z"/>
    <path stroke="#d38757" fill="none" stroke-width="2" d="M-31-32Q-22-29-8-34M-31-21Q-17-18-4-24"/>
    <path fill="${skin}" d="M-36-40Q-51-22-40-12Q-23-13-26-31M5-42Q-4-32-2-17Q4-10 14-13L19-30"/>
    <g fill="${shade}"><path d="M-19-13Q-30-19-39-10Q-44 0-33 0H-12Q-4-6-19-13"/>
      <path d="M22-18Q35-20 39-10Q43 1 31 1H14Q4-1 12-12"/></g>
    <path stroke="${belly}" d="M-34-7L-35-4M-26-7L-27-4M19-7L17-3M27-7L26-3"/>
    <g class="da-head">
      <path fill="${wing}" d="M-52-84Q-74-108-80-95Q-75-68-48-65M8-87Q31-119 43-102Q41-82 13-66"/>
      <path fill="${light}" d="${crest}"/>
      <g fill="${gold}"><path d="M-48-89Q-62-95-56-119Q-48-107-34-106L-30-90"/>
        <path d="M-3-95Q12-103 16-122Q28-95 9-89"/></g>
      <path fill="${shade}" d="M-58-77Q-57-105-24-104Q19-106 22-77Q30-51 0-44Q-57-34-58-77"/>
      <path fill="${skin}" stroke="none" d="M-56-77Q-54-103-26-102Q15-105 16-75Q19-53-2-49Q-56-36-56-77"/>
      <path fill="${light}" stroke="none" d="M-51-85Q-36-110-3-95Q-25-92-28-79Q-34-89-51-85"/>
      <path fill="${belly}" d="M-51-68Q-63-66-62-56Q-60-42-37-43Q-12-41-9-55Q-8-67-24-68Q-38-72-51-68Z"/>
      <g stroke="none" fill="${ink}" class="da-eyes">
        <ellipse cx="-48" cy="-78" rx="6.2" ry="8.7"/><ellipse cx="-8" cy="-76" rx="8.3" ry="10.1"/>
        <circle fill="white" cx="-50" cy="-81" r="2.7"/><circle fill="white" cx="-10" cy="-79" r="3.5"/>
        <circle fill="${light}" cx="-6" cy="-72" r="1.7"/>
      </g>
      <path fill="none" stroke-width="2.4" d="M-51-60L-49-59M-39-60L-37-61M-43-51Q-35-47-24-54"/>
      <ellipse stroke="none" fill="#ff9e8a" cx="5" cy="-63" rx="8" ry="3.8"/>
      <path stroke="${light}" stroke-width="3.5" d="M4-72l1-1m6-5l1-1m1 8l1-1"/>
      ${growth >= 3 ? `<path fill="${gold}" d="M-35-94L-42-109L-31-105L-25-116L-18-105L-9-110L-13-95Z"/>
        <circle fill="${wing}" cx="-24" cy="-101" r="3" stroke-width="1.7"/>` : ''}
    </g>
  </g>`
}

export function dragon(id: Place, visits: number) {
  const age = stage(visits)
  if (!age) return egg(id)
  const trail = ['#ffb737', '#9bfcff', '#e69cff', '#83ffb8'].slice(0, Math.max(0, visits - 3))
    .map((colour, i) => at(82 + 6 * Math.sin(i), -122 + i * 18, 1,
      `<path d="M0-8L6 0L0 8L-6 0Z" fill="${colour}" stroke="${ink}" stroke-width="2"/>`)).join('')
  return `<g class="da-age-${age}">${at(0, age === 3 ? -10 : 0, [0, .69, .84, .92][age]!, body(id, age))}
    ${age === 1 ? '<path fill="#ffeac5" stroke="#6d4770" stroke-width="2" d="M-39-13L-27-8L-21-14L-12-6L-1-12L12-5L22-13L39-16Q34 6 0 5Q-39 5-39-13Z"/>' : ''}
    ${age === 3 ? star(66, -98, 11) + star(-60, -57, 7) : ''}${trail}
  </g>`
}

export function guardian() {
  return body('guardian', 3)
}

export function portrait(id: Place, visits: number) {
  return `<svg viewBox="-98 -145 212 162" focusable="false" aria-hidden="true">
    <ellipse cx="3" cy="2" rx="54" ry="8" fill="#37204f" opacity=".16"/>
    ${dragon(id, visits)}
  </svg>`
}
