import type { Room } from './missions'

export const edge = '#49283c'
export const stroke = `stroke="${edge}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"`
export const accents = ['#ff896c', '#69dac4', '#ffcf52', '#ffa4c7', '#b9aff4'] as const

export function repeat(n: number, draw: (i: number) => string) {
  return Array.from({ length: n }, (_, i) => draw(i)).join('')
}

export function place(x: number, y: number, content: string, scale = 1) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">${content}</g>`
}

export function eye(x: number, y: number, r: number, joy: boolean) {
  return place(x, y, `<g class="mh-eye">
    <circle fill="#fffaf0" r="20" ${stroke}/>
    ${joy ? `<path d="M-10 4Q0-12 10 4" stroke="${edge}" stroke-width="5" fill="none" stroke-linecap="round"/>`
      : `<ellipse fill="${edge}" cx="2" cy="3" rx="9" ry="12"/><circle fill="white" cx="5" cy="-2" r="4"/>`}
    </g>`, r / 20)
}

export function grin(x: number, y: number, size: number, joy: boolean) {
  return place(x, y, `<ellipse cx="-35" cy="-4" rx="10" ry="5" fill="#ed756c"/>
    <ellipse cx="35" cy="-4" rx="10" ry="5" fill="#ed756c"/>
    ${joy ? `<path fill="${edge}" d="M-30-4Q0 0 30-4Q25 27 0 26Q-25 27-30-4"/>
      <path fill="#ff9f9d" d="M-14 19Q-5 5 15 18Q0 30-14 19"/>
      <path fill="#fffced" d="M-18-2L-12 10L-5-1M7-2L16 9L21-2"/>`
      : `<path fill="none" ${stroke} d="M-24 0Q-3 22 23-1"/><path fill="#fff8df" stroke="${edge}" stroke-width="2" d="M-17 6L-14 17L-7 9Z"/>`}`, size)
}

function arm(side: number, colour: string, joy: boolean) {
  return `<g transform="scale(${side} 1) translate(53 -69)">
    <g transform="rotate(${joy ? -40 : side === 1 ? 5 : 34})">
      <path d="M-8-4Q17-1 26-25L42-17Q40 20 3 20" fill="${colour}" ${stroke}/>
      <path fill="#fff8da" ${stroke} d="M23-18Q7-24 13-32Q18-37 23-31Q19-54 30-51L35-40Q34-61 44-55L44-39Q54-52 56-42Q54-22 42-16Z"/>
      <path fill="#ffc554" ${stroke} d="M21-21L44-13L41-5L19-13Z"/>
    </g>
  </g>`
}

function hostBody(colour: string, shadow: string, uniform: string, joy: boolean) {
  return `${arm(-1, colour, joy)}${arm(1, colour, joy)}
    <path fill="${shadow}" ${stroke} d="M-56-73Q-75-32-52-20L-59-7Q-58 1-24 0L-19-10Q0-5 21-10L25 0Q64 2 57-7L50-18Q78-53 45-84Z"/>
    <path fill="${uniform}" ${stroke} d="M-56-82Q-73-60-60-32Q3-15 60-32Q69-62 53-82Z"/>
    <path d="M-30-79L0-44L30-79" fill="#fff0cd" ${stroke}/>
    <path d="M0-62L-23-72L-24-52L0-57L23-51L22-73Z" ${stroke} fill="#ea5466"/>
    <circle fill="#ffcf55" cy="-60" r="7" ${stroke}/>
    <circle fill="#ffe87f" cy="-35" r="4" stroke="${edge}" stroke-width="2"/>
    <path d="M-54-41L-25-36M27-36L55-41" fill="none" stroke="#ffc763" stroke-width="4"/>
  `
}

function miso(joy: boolean, trim: string) {
  return `${hostBody('#59c8ab', '#278477', '#9c2e47', joy)}
    <path fill="#75dcc1" ${stroke} d="M-53-128Q-85-169-88-136Q-87-107-48-101M53-128Q85-169 88-136Q87-107 48-101"/>
    <path fill="#1f8275" d="M-55-116Q-81-140-80-132Q-77-112-49-106M56-116Q82-140 80-132Q77-112 49-106"/>
    <path fill="#2b9586" ${stroke} d="M-66-101Q-69-160-28-152Q0-188 31-151Q70-158 66-98Q60-64 0-68Q-61-63-66-101"/>
    <path fill="#6ad7b4" d="M-62-99Q-64-155-25-149Q0-181 30-148Q66-153 61-105Q53-68-4-75Q-60-72-62-99"/>
    ${eye(-35, -121, 17, joy)}${eye(0, -136, 20, joy)}${eye(35, -121, 17, joy)}
    ${grin(0, -92, .8, joy)}
    <path d="M-14-104Q-8-115 7-108Q15-101 0-98Q-14-98-14-104" fill="#fe9577" ${stroke}/>
    <g transform="translate(3 -163) rotate(6)">
      <path fill="#b93b49" d="M-28 1L-32-22Q0-33 32-22L27 2Z" ${stroke}/>
      <path fill="${trim}" ${stroke} d="M-31-6Q0-11 31-6L31 3Q0-1-31 3Z"/>
      <circle cy="-14" r="5" fill="#ffe775"/>
    </g>`
}

export const cake = `<ellipse rx="30" ry="8" fill="#ba682e" ${stroke}/><ellipse cy="-3" rx="29" ry="7" fill="#ffbf57" stroke="#98522d" stroke-width="2"/>
  <path d="M-18-3Q-5-7 11-5" stroke="#ffe597" stroke-width="3" stroke-linecap="round" fill="none"/>`

function nibs(joy: boolean, stack: number) {
  return `${hostBody('#f6a34a', '#c45a38', '#fff6e4', joy)}
    <path fill="#ffb458" ${stroke} d="M-69-89Q-88-91-69-113Q-79-143-49-135Q-32-161 0-144Q33-165 43-138Q77-153 70-116Q96-90 62-89Q57-67 36-79Q18-58 0-74Q-32-58-38-78Q-58-64-69-89"/>
    <path fill="#ffd786" d="M-55-109Q-57-140-29-132Q4-151 31-126Q62-126 54-101Q37-81 0-86Q-39-80-55-109"/>
    <path fill="#efffe6" ${stroke} d="M-58-131Q-81-134-79-153Q-68-159-40-137M58-128Q81-134 79-153Q68-159 40-137"/>
    ${eye(-21, -114, 19, joy)}${eye(21, -114, 19, joy)}
    ${grin(0, -91, .77, joy)}
    <path fill="#fff5d5" ${stroke} d="M-31-138Q-42-153-40-163Q-64-171-43-185Q-31-196-19-187Q-2-208 17-187Q37-197 47-183Q58-170 38-161L32-137Z"/>
    <path fill="#d39d78" d="M-33-139L-38-153Q-7-147 38-152L32-139"/>
    <g class="mh-sway">${repeat(stack, i => place((i % 2) * 4 - 2, -194 - 4 * i, cake, .72))}</g>`
}

function loop(joy: boolean, scarf: string) {
  return `${hostBody('#bd94dd', '#8b5fae', '#37777d', joy)}
    <path fill="#bd94dd" ${stroke} d="M-57-96L-51-141Q-44-173-11-149Q10-171 42-142L67-102Q73-76 38-74L-27-67Q-66-67-57-96"/>
    <path fill="#f1bfef" d="M-43-99Q-46-156-8-136Q26-161 49-106Q17-85-43-99"/>
    <path d="M-30-136Q-63-157-42-170M21-139Q12-183 41-177" fill="none" stroke="${edge}" stroke-width="15"/>
    <path d="M-30-136Q-63-157-42-170M21-139Q12-183 41-177" fill="none" stroke="#bd94dd" stroke-width="9"/>
    ${eye(-42, -165, 21, joy)}${eye(39, -174, 23, joy)}
    <ellipse cx="2" cy="-110" rx="33" ry="19" fill="#ff907a" ${stroke}/>
    <g fill="#963c64"><ellipse cx="-11" cy="-108" rx="5" ry="7"/><ellipse cx="14" cy="-108" rx="5" ry="7"/></g>
    ${grin(0, -91, .76, joy)}
    <path fill="${scarf}" ${stroke} d="M-47-71Q-16-60 47-78L56-57Q12-43-44-53Z"/>
    <path fill="${scarf}" ${stroke} d="M32-65L55-66L69-24L49-17Z"/>
    <path stroke="#fff5ac" stroke-width="6" d="M-29-65L-25-54M-5-63L0-52M18-65L21-54M48-34L62-39"/>
    <g fill="#fffdf3"><circle cx="-43" cy="-116" r="4"/><circle cx="-37" cy="-129" r="3"/><circle cx="45" cy="-100" r="4"/></g>`
}

function jelly(joy: boolean, hat: string) {
  return `${hostBody('#fc7c96', '#be3f70', '#243952', joy)}
    <path fill="#fb82a0" ${stroke} d="M-67-91Q-80-125-57-151Q-19-183 0-145Q25-182 54-153Q82-135 67-95Q82-68 55-80Q54-61 29-74Q3-59-16-73Q-36-59-46-74Q-69-62-67-91"/>
    <path fill="#ffacc2" d="M-58-129Q-48-166-13-143Q-28-122-58-129M12-146Q40-165 57-133Q21-125 12-146"/>
    <path fill="#96366e" d="M-53-116Q-46-147-25-139Q-8-143 0-125Q20-157 42-131Q55-127 52-104L4-99L-42-104Z"/>
    ${eye(-23, -116, 18, joy)}${eye(24, -116, 18, joy)}
    ${grin(0, -96, .92, joy)}
    <g transform="translate(37 -151) rotate(18)">
      <path fill="${hat}" ${stroke} d="M-26-1L0-52L25 0Q0 8-26-1Z"/>
      <path d="M-14-26L8-35M-21-10L15-24" stroke="#fff4b3" stroke-width="6"/>
      <circle r="10" cy="-50" fill="#ffe574" ${stroke}/>
    </g>
    <g fill="#fff4b3"><path d="M-48-105L-43-96L-48-87L-53-96ZM48-105L43-96L48-87L53-96Z"/></g>`
}

export function host(room: Room, visits: number, joy = false) {
  const trim = accents[visits % accents.length]!
  const art = room === 'reception' ? miso(joy, trim)
    : room === 'breakfast' ? nibs(joy, Math.min(10, visits))
    : room === 'laundry' ? loop(joy, trim) : jelly(joy, trim)
  return `<g class="mh-host${joy ? ' mh-joy' : ''}">${art}</g>`
}

export function portrait(room: Room, visits: number, joy = false) {
  return `<svg focusable="false" aria-hidden="true" viewBox="-125 -246 250 258">
    <ellipse cy="-4" rx="74" ry="13" fill="#49283c" opacity=".2"/>${host(room, visits, joy)}
  </svg>`
}
