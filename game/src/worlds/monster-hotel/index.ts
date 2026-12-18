import { t } from '@content/strings/index'
import { hotelStoryCount } from '@content/strings/en-GB/monster-hotel'
import { h, svgIcon } from '@ui/overlays/dom'
import type { Adventure, SceneContext } from '../contract'
import { bench } from './bench'
import { band, player } from './band'
import { portrait } from './hosts'
import { hotel, positions } from './hotel'
import { missions, story } from './missions'
import { checkIn, order, perform } from './service'
import { mapStyle, motionAllowed } from './style'

/** Match each note to this visit's room choice. Keep only the same ten
 * recent turns as the guestbook, so a repeat never inherits an old choice. */
const advance: NonNullable<Adventure['advance']> = ({ progress, mission, relation, values, saved, physical }) => {
  const turns = progress.visits.reception ?? 0
  const arriving = mission.id === 'reception'
  const next: Record<string, number> = { version: 1 }
  if (progress.network?.version === 1) {
    for (let i = 1; i <= Math.min(turns, hotelStoryCount - Number(arriving)); i++) {
      const key = 'room' + (turns - i)
      const choice = progress.network[key]
      if (choice === checkIn.quiet || choice === checkIn.bouncy) next[key] = choice
    }
  }
  if (arriving && physical && saved?.length) {
    let room = order('reception', relation, values)
    for (const n of saved) room = perform(room, n)
    if (room.kind === 'beds' && room.wing && room.marked.length + room.before === room.beds) {
      next['room' + turns] = checkIn[room.wing]
    }
  }
  return next
}

/** Rebuild each host's most recent set of letters from existing progress.
 * A repeat performance never grows the save or removes a discovered note. */
function guestbook({ progress, audio }: SceneContext) {
  const notes = missions.flatMap(({ id }) => {
    const n = progress.visits[id] ?? 0
    return Array.from({ length: Math.min(n, hotelStoryCount) }, (_, i) => ({ id, turn: n - 1 - i }))
  })
  const book = h('details', 'mh-book')
  const label = h('summary')
  label.append(svgIcon('heart', 22), h('span', '', t('hotel.book.open')))
  audio.attachHoldToHear(label, 'hotel.book.open')
  book.append(label)
  if (notes.length === 0) {
    const intro = h('p', '', t('hotel.book.intro'))
    audio.attachHoldToHear(intro, 'hotel.book.intro')
    book.append(intro)
    return book
  }
  const page = h('div', 'mh-letter')
  page.setAttribute('role', 'status')
  const nav = h('div', 'mh-nav')
  const count = h('span')
  let index = Math.max(0, notes.findIndex(n => n.id === progress.lastMission))
  function draw() {
    const { id, turn } = notes[index]!
    const name = t('hotel.' + id + '.host')
    const avatar = h('div', 'mh-face')
    avatar.innerHTML = portrait(id, turn + 1, true)
    const text = h('div')
    text.append(h('strong', '', t('hotel.book.label', { name })))
    const room = id === 'reception' && progress.network?.version === 1 && progress.network['room' + turn]
    if (room === checkIn.quiet || room === checkIn.bouncy) {
      const key = room === checkIn.quiet ? 'hotel.book.quiet' : 'hotel.book.bouncy'
      const note = h('p', 'mh-room-note', t(key))
      audio.attachHoldToHear(note, key)
      text.append(note)
    }
    for (const key of [story(id, 'request', turn), story(id, 'note', turn)]) {
      const line = h('p', '', t(key))
      audio.attachHoldToHear(line, key)
      text.append(line)
    }
    const guest = h('p', 'mh-signature')
    const spoken = player(turn, id)
    guest.append(h('strong', '', t(player(turn, 'name')) + '  '), h('q', '', t(spoken)))
    audio.attachHoldToHear(guest, spoken)
    text.append(guest)
    page.replaceChildren(avatar, text)
    count.textContent = t('hotel.book.pages', { current: index + 1, count: notes.length })
  }
  function step(key: string, dir: number, icon: string) {
    const button = h('button', 'mh-button')
    button.type = 'button'
    button.setAttribute('aria-label', t(key))
    button.append(svgIcon(icon, 24))
    audio.attachHoldToHear(button, key)
    button.addEventListener('click', () => {
      index = (index + dir + notes.length) % notes.length
      draw()
    })
    return button
  }
  nav.append(step('hotel.book.previous', -1, 'arrow-left'), count, step('hotel.book.next', 1, 'arrow-right'))
  draw()
  book.append(page)
  if (notes.length > 1) book.append(nav)
  return book
}

function scene(ctx: SceneContext) {
  const { prefs, progress, audio } = ctx
  const root = h('div', 'mh-lobby' + (prefs.highContrast ? ' mh-contrast' : ''))
  const art = h('div', 'mh-map')
  art.setAttribute('role', 'group')
  art.setAttribute('aria-label', t('hotel.map'))
  art.innerHTML = hotel(progress.completed, motionAllowed(prefs), progress.visits)
  for (const m of missions) {
    const [x, y] = positions[m.id]
    const slots = { name: t('hotel.' + m.id + '.host'), place: t(m.nameKey) }
    const door = h('button', 'mh-button mh-door')
    door.type = 'button'
    door.style.left = x / 1100 * 100 + '%'
    door.style.top = 'min(' + y / 620 * 100 + '%, calc(100% - 32px))'
    door.setAttribute('aria-label', t('hotel.door', slots))
    door.append(svgIcon(m.iconId, 21), h('span', '', slots.place))
    audio.attachHoldToHear(door, 'hotel.door', slots)
    door.addEventListener('click', () => ctx.open(m.id))
    art.append(door)
  }
  root.append(h('style', '', mapStyle), art, band(ctx), guestbook(ctx))
  return root
}

export const monsterHotel: Adventure = {
  id: 'monster-hotel',
  nameKey: 'hotel.name',
  introKey: 'hotel.intro',
  colour: '#723047',
  background: '#ffe6c8',
  missions,
  postcard: hotel,
  scene,
  bench,
  advance,
}
