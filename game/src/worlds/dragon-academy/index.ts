import { t } from '@content/strings/index'
import { h, svgIcon } from '@ui/overlays/dom'
import type { Adventure, SceneContext } from '../contract'
import { bench } from './bench'
import { portrait } from './creatures'
import { missions, stage, stageKeys } from './missions'
import { advance, journal } from './journal'
import { islands, sanctuary } from './sanctuary'
import { mapStyle, motionAllowed } from './style'

function scene(ctx: SceneContext): HTMLElement {
  const { progress, prefs, audio, open } = ctx
  const root = h('div', 'da-sanctuary' + (prefs.highContrast ? ' da-contrast' : ''))
  const map = h('div', 'da-map')
  map.setAttribute('role', 'group')
  map.setAttribute('aria-label', t('dragon.scene'))
  map.innerHTML = sanctuary(progress.completed, motionAllowed(prefs), progress.visits)
  const family = h('div', 'da-family')
  const { book, select } = journal(ctx)
  family.setAttribute('role', 'group')
  family.setAttribute('aria-label', t('dragon.collection'))
  for (const m of missions) {
    const [x, y] = islands[m.id]
    const visits = progress.visits[m.id] ?? 0
    const age = stage(visits)
    const name = t('dragon.' + m.id + '.friend')
    const place = t(m.nameKey)
    const spot = h('button', 'da-spot')
    spot.type = 'button'
    spot.style.left = x / 1080 * 100 + '%'
    spot.style.top = 'min(' + (y + 54) / 600 * 100 + '%, calc(100% - 31px))'
    spot.setAttribute('aria-label', t('dragon.visit', { name, place }))
    spot.append(svgIcon(m.iconId, 21), h('span', '', place))
    audio.attachHoldToHear(spot, 'dragon.visit', { name, place })
    spot.addEventListener('click', () => open(m.id))
    map.append(spot)

    const card = h('button', 'da-member')
    card.type = 'button'
    const slots = { name, stage: t(stageKeys[age]!) }
    card.setAttribute('aria-expanded', 'false')
    card.setAttribute('aria-label', t('dragon.journal.open', slots))
    audio.attachHoldToHear(card, 'dragon.journal.open', slots)
    card.addEventListener('click', () => select(card, m.id))
    const art = h('div', 'da-thumb')
    art.innerHTML = portrait(m.id, visits)
    const status = h('div')
    status.append(h('strong', '', name), h('span', '', slots.stage))
    card.append(art, status)
    family.append(card)
    if (m.id === progress.lastMission && visits) select(card, m.id)
  }
  const instruction = h('p', 'da-read', t('dragon.journal'))
  audio.attachHoldToHear(instruction, 'dragon.journal')
  root.append(h('style', '', mapStyle), map, instruction, family, book)
  return root
}

export const dragonAcademy: Adventure = {
  id: 'dragon-academy',
  nameKey: 'dragon.name',
  introKey: 'dragon.intro',
  colour: '#452b68',
  background: '#efe6ff',
  missions,
  postcard: sanctuary,
  scene,
  bench,
  advance,
}
