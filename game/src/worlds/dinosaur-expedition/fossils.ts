/** Field drawings shared by the cutaway, the dig and the museum drawer. */
export const finds = {
  dig: ['tooth', 'skin'],
  trail: ['print', 'trackway'],
  skeleton: ['neck', 'rib'],
  gallery: ['cast', 'leaf'],
} as const
export type Find = (typeof finds)[keyof typeof finds][number]
export type Fossil = Find | 'bone' | 'burrow'

const footprint = '<path d="M24 37Q17 25 10 21Q3 20 8 28L19 46Q17 58 30 59Q41 60 45 46L58 25Q62 16 54 20L39 35L37 10Q34-2 29 10L27 34Z"/>'
const bone = '<path d="M11 19Q-1 4 13 3Q18 1 21 8Q33 7 30 16Q29 21 23 21L44 42Q56 34 56 46Q68 55 58 59Q53 62 49 56Q36 61 38 49L16 26Q7 30 6 23Q5 19 11 19Z"/>'

export function specimen(name: Fossil): string {
  switch (name) {
    case 'print': return footprint
    case 'trackway':
      return [0, 1, 2].map(i => `<g transform="translate(${i % 2 ? 33 : 7} ${i * 18}) scale(.42)">${footprint}</g>`).join('')
    case 'burrow':
      return `<path fill="#da9755" d="M4 14Q25 5 58 12L60 51Q39 61 4 53Z"/>
        <path d="M5 26Q31 20 58 23M6 35Q29 30 58 37M5 46Q36 43 59 45" stroke="#f9c46e" fill="none" stroke-width="4"/>
        <path d="M19 11Q6 25 32 30T39 50M35 29Q46 28 48 18" fill="none" stroke-width="10"/>
        <path d="M19 10Q6 24 32 29T39 49M35 28Q46 27 48 17" fill="none" stroke="#ffe5ab" stroke-width="4"/>`
    case 'bone':
    case 'cast': return bone
    case 'tooth':
      return '<path d="M14 8Q35 0 54 18Q51 46 14 60Q27 36 14 8Z"/><path fill="#a76c3e" stroke="none" d="M24 9Q33 28 20 53Q42 31 38 11Z"/>'
    case 'skin':
      return `<path d="M6 20 20 6 45 9 58 25 54 47 35 58 12 52Z"/>
        <g fill="#b97744" stroke-width="1">${[19, 31, 43].flatMap((y, j) =>
          [18, 32, 46].map(x => `<path transform="translate(${x + (j % 2) * 3} ${y})" d="M-5-2L0-6 6-3 5 3 0 6-6 3Z"/>`)).join('')}</g>`
    case 'rib':
      return '<path d="M14 8Q14 2 21 5L27 10Q32 4 36 12L35 17Q66 45 18 60Q49 39 27 22Q16 20 19 14Z"/>'
    case 'neck':
      return '<path fill-rule="evenodd" d="M5 36Q5 23 16 30Q14 17 25 15L26 6 39 6 39 16Q53 21 49 32Q62 22 59 43L59 50Q56 60 48 54L39 48 23 48Q10 60 6 51ZM23 32Q32 18 41 31L40 36H24Z"/>'
    case 'leaf':
      return '<path d="M10 52Q5 15 55 5Q55 57 10 52Z"/><path d="M6 59L45 17M17 46L18 29M27 36L28 21M23 41L39 39M33 30L44 29" fill="none"/>'
  }
}

export function sample(name: Fossil): string {
  return `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" fill="#fff0ba" stroke="#693c27" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${specimen(name)}</svg>`
}

/** Neck and tail vertebrae follow cubic arcs and taper towards their ends. */
function spine(xs: number[], ys: number[], count: number, from: number, to: number) {
  const point = (v: number[], t: number) => {
    const u = 1 - t
    return u ** 3 * v[0]! + 3 * t * u * u * v[1]! + 3 * t * t * u * v[2]! + t ** 3 * v[3]!
  }
  return Array.from({ length: count }, (_, i) => {
    const a = i / count
    const b = (i + 1) / count
    const x = point(xs, a)
    const y = point(ys, a)
    const dx = point(xs, b) - x
    const dy = point(ys, b) - y
    const r = (from + (to - from) * a).toFixed(1)
    const angle = Math.atan2(dy, dx) * 180 / Math.PI
    const unit = (Math.hypot(dx, dy) / 11).toFixed(1)
    return `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(1)}) scale(${unit} ${r})" d="M0 4Q5 2 10 4V-4L7-3 4-9 3-3 0-4Z" stroke="#63392e" stroke-width=".88"/>`
  }).join('')
}

function leg(x: number, y: number, rear: boolean, far: boolean) {
  return `<g transform="translate(${x} ${y}) skewX(${far ? -12 : 0})" fill="${far ? '#d59a57' : '#ffedb0'}">
    <path d="M-6 0Q-17-7-7-13Q1-18 10-12Q17-6 8 1L${rear ? -1 : 10} 43Q14 52 5 54Q-11 55-8 45Q-1 32-6 0Z"/>
    <path d="M-6 54Q-16 59-6 68L-8 94Q-15 106-1 106Q12 104 6 96L6 66Q14 54 3 55ZM7 62Q13 60 14 67L10 96L7 98Z"/>
    <path d="M-13 109Q-5 103 8 108L10 116H-24Q-26 109-13 109Z"/>
    <path d="M-17 110V116M-11 109V116M-4 108V116" fill="none"/>
  </g>`
}

export function sauropod() {
  return `<g fill="#ffeeb4" stroke="#68402d" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
    ${leg(216,114,false,true)}${leg(300,114,true,true)}
    <path fill="#ce8d49" d="M180 105Q198 155 243 161Q281 165 291 112L280 94 204 96Z"/>
    <path fill="#274d42" d="M190 104Q198 150 243 155Q274 156 281 111L274 99 205 99Z"/>
    ${Array.from({ length: 8 }, (_, i) => `<path transform="translate(${190 + i * 11} ${i < 3 ? 100 - i * 3 : 91 + (i - 3) * 2})" d="M-5 0Q21 17 14 63Q29 29 3-2Z"/>`).join('')}
    <path d="M46 28C108 20 117 86 179 99C213 105 239 75 284 95C347 118 420 150 483 65" stroke="#523728" stroke-width="7" fill="none"/>
    <g transform="scale(.1)">
      ${spine([460,1080,1170,1790],[280,200,860,990],14,10,20)}
      ${spine([1790,2130,2390,2840],[990,1050,750,950],10,20,24)}
      ${spine([2840,3470,4200,4830],[950,1180,1500,650],21,23,4)}
    </g>
    <path d="M169 100Q174 90 202 85L213 94 191 120 173 126Z"/>
    <path d="M253 89Q286 72 316 94L307 103Q288 105 287 123L276 129 270 108 260 107Z"/>
    ${leg(180,119,false,false)}${leg(279,119,true,false)}
    <g transform="translate(32 26) rotate(-9)">
      <path d="M-27 1Q-15-3-8-14Q14-24 27-5L26 8Q18 23 8 16L-24 16Q-32 12-27 1Z"/>
      <path d="M-26 15L11 14Q20 9 20 17Q12 25-20 22Z"/>
      <path d="M-20 5Q-10-3-8 5L-11 8H-20ZM-5-3A7 7 0 1 1 8 1Q7 8 1 6Q-5 4-5-3ZM15-6Q24-6 20 6L14 5Z" fill="#45302b"/>
      <path d="M-22 11V15M-17 11V15M-12 11V15M-7 11V15" fill="none"/>
    </g>
  </g>`
}
