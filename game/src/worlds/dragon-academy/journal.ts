import { t } from '@content/strings/index'
import { h, svgIcon } from '@ui/overlays/dom'
import type { Adventure, AdventureProgress, SceneContext } from '../contract'
import { at, dragon, star } from './creatures'
import { stageKeys, type Place } from './missions'
import { range, restore, spell } from './spell'

const chapters = [...stageKeys, 'dragon.journal.orchard', 'dragon.journal.pool', 'dragon.journal.peak', 'dragon.journal.sky']
const pageOf = (visits: number) => Math.min(chapters.length - 1, visits)

function flowersOn(progress: AdventureProgress, page: number) {
  if (progress.network?.version !== 1 || page < 1 || page > (progress.visits.grove ?? 0)) return 0
  const n = progress.network['wreath' + page] ?? 0
  return Number.isSafeInteger(n) && n >= 2 && n <= 12 ? n : 0
}

/** Keep one actual wreath per chapter. Replaying a solution for display
 * after a typed answer must never create a souvenir of a physical choice. */
export const advance: NonNullable<Adventure['advance']> = ({ mission, values, progress, relation, saved, physical }) => {
  const next: Record<string, number> = { version: 1 }
  for (let page = 1; page < chapters.length; page++) {
    const n = flowersOn(progress, page)
    if (n) next['wreath' + page] = n
  }
  if (mission.id === 'grove' && physical && saved?.length && (relation === 'grouping' || relation === 'equal-groups')) {
    const rule = spell('grove', relation, values)
    const { actions, left } = restore(rule, saved)
    const n = rule.ring ? rule.measure(actions) : actions.length
    if (!left.length && n === values.groups && n >= 2 && n <= 12) {
      next['wreath' + pageOf((progress.visits.grove ?? 0) + 1)] = n
    }
  }
  return next
}
const ridge = '<path fill="#63558e" d="M0 148V115L43 54L94 124L172 75L249 131L321 50L360 87V174H0Z"/>'
const ground = '<path fill="#4e9b90" d="M0 155Q62 116 182 158Q290 118 360 141V188H0Z"/>'

function habitat(page: number) {
  switch (page) {
    case 4: return ridge + ground + `
      <path d="M22 170Q62 110 18-19M43 98Q121 68 110-9M332 157Q270 84 339-15" fill="none" stroke="#542c57" stroke-width="21"/>
      <path d="M0 0H360V70Q325 89 311 51Q268 67 277 27Q222 60 168 21Q114 55 98 34Q65 62 0 45Z" fill="#33746e"/>
      ${[21, 80, 122, 273, 328].map((x, i) => at(x, [74, 109, 57, 68, 118][i]!, 1, `
        <path d="M0-11V-74" stroke="#ffda80" stroke-width="2"/><circle r="22" fill="#ffcf9155"/>
        <rect x="-10" y="-14" width="20" height="28" rx="7" fill="#ff9f51" stroke="#722d54" stroke-width="2"/>
        ${star(0, 0, 10)}`)).join('')}`
    case 5: return `<circle cx="61" cy="54" r="31" fill="#fff8c4"/>${ridge}
      <path fill="#4da0ba" d="M0 108Q113 113 197 108H360V188H0Z"/>
      <path stroke="#c3fdee" stroke-width="4" stroke-linecap="round" d="M31 120h56M54 131h24M25 145h66M305 117h22M251 160h49"/>
      <ellipse cx="185" cy="158" rx="107" ry="17" fill="#78d384"/>`
    case 6: return ridge + ground + [22, 54, 86, 280, 317, 345].map((x, i) =>
      at(x, 157, [1.07, .7, .45, .62, 1.24, .81][i]!, `
        <path d="M-18 0L-22-74L0-119L23-71L16 0Z" fill="#875ecc" stroke="#402e73" stroke-width="3"/>
        <path d="M-22-74L0-119L0-63L-12-5Z" fill="#85e1f6"/>
        <path d="M0-119L23-71L0-63Z" fill="#f5cbff"/>${star(4,-79,12)}`)).join('')
    case 7: return `
      <path fill="#965adb" d="M0 40Q55-7 189 52T360 34V77Q284 117 175 72T0 76Z"/>
      <path fill="#58d4c1" d="M0 4Q80 108 190 45T360 53V95Q320 19 206 63T0 46Z"/>
      <path fill="#aff5bd" d="M0 46Q105 107 206 63T360 95Q311 31 218 70Q92 116 0 46"/>
      <path fill="#554d89" d="M0 181L55 99L97 149L170 120L257 144L304 96L360 150V190H0Z"/>`
    default: return `<circle cx="69" cy="64" r="41" fill="#ffecb8"/>${ridge}${ground}
      <path fill="#85d48a" d="M0 145Q261 120 360 181V190H0Z"/>`
  }
}

/** Each completed ring becomes a flower around Fern. */
export function illustration(id: Place, visits: number, flowers = 0) {
  const page = pageOf(visits)
  const sky = page < 4 ? '#cb9aca' : page === 5 || page === 7 ? '#292d67' : '#9265ab'
  const wreath = range(flowers).map(i => {
    const a = Math.PI * (i + 1) / (flowers + 1)
    return at(178 - 141 * Math.cos(a), 133 - 109 * Math.sin(a), 1,
      range(5).map(j => `<ellipse transform="rotate(${j * 72})" cy="-7" rx="4" ry="6" fill="#ff8cb6" stroke="#54345d"/>`).join('')
        + '<circle r="5" fill="#ffd361" stroke="#54345d"/>')
  }).join('')
  return `<svg aria-hidden="true" focusable="false" viewBox="0 0 360 186">
    <rect width="360" height="186" fill="${sky}"/>${habitat(page)}
    ${star(128,40,9)}${star(86,81,5)}${star(304,27,9)}${star(254,63,6)}
    <ellipse cx="177" cy="157" rx="86" ry="12" fill="#462c6b" opacity=".3"/>
    ${at(174,154,flowers ? .84 : 1.04,dragon(id, visits))}
    ${flowers ? '<path d="M37 133A141 109 0 0 1 319 133" fill="none" stroke="#9ef2a6" stroke-width="4" stroke-linecap="round"/>' : ''}${wreath}
  </svg>`
}

/** All discovered pages remain available. Each companion has its own
 * independent history so a child can spend the whole visit with a favourite. */
export function journal({ audio, progress }: SceneContext) {
  const book = h('div', 'da-book')
  const art = h('div', 'da-page-art')
  const page = h('div', 'da-page-text')
  const text = h('div')
  text.setAttribute('role', 'status')
  const nav = h('div', 'da-page-turn')
  const position = h('span')
  let chosen: HTMLButtonElement | undefined
  let index = 0, last = 0, id: Place
  function turn(direction: number) {
    const b = h('button')
    const key = direction < 0 ? 'dragon.journal.prev' : 'dragon.journal.next'
    b.type = 'button'
    b.append(svgIcon(direction < 0 ? 'arrow-left' : 'arrow-right', 22))
    b.setAttribute('aria-label', t(key))
    audio.attachHoldToHear(b, key)
    b.addEventListener('click', () => {
      index = (index + direction + last + 1) % (last + 1)
      draw()
    })
    return b
  }
  function draw() {
    const key = `dragon.journal.${id}.${index}`
    const line = h('p', '', t(key))
    audio.attachHoldToHear(line, key)
    text.replaceChildren(h('strong', '', t('dragon.' + id + '.friend') + ' · ' + t(chapters[index]!)), line)
    const flowers = id === 'grove' ? flowersOn(progress, index) : 0
    if (flowers) {
      const key = 'dragon.journal.fern'
      const note = h('p', '', t(key, { flowers }))
      audio.attachHoldToHear(note, key, { flowers })
      text.append(note)
    }
    art.innerHTML = illustration(id, index, flowers)
    nav.hidden = last === 0
    position.textContent = t('dragon.journal.page', { n: index + 1, total: last + 1 })
  }
  nav.append(turn(-1), position, turn(1))
  page.append(text, nav)
  book.append(art, page)
  book.hidden = true
  function select(member: HTMLButtonElement, place: Place) {
    chosen?.setAttribute('aria-expanded', 'false')
    book.hidden = chosen === member && !book.hidden
    if (book.hidden) return
    chosen = member
    chosen.setAttribute('aria-expanded', 'true')
    id = place
    index = last = pageOf(progress.visits[id] ?? 0)
    draw()
  }
  return { book, select }
}
