import { t } from '@content/strings/index'
import { h, svgIcon } from '@ui/overlays/dom'
import type { Adventure, SceneContext } from '../contract'
import { bench } from './bench'
import { missions } from './missions'
import { starbasePostcard } from './postcard'
import { mapStyle, motionAllowed } from './style'

const positions = {
  launch: [59, 50],
  array: [82, 61],
  habitat: [40, 62],
  rover: [23, 77],
} as const

function scene({ progress, prefs, audio, open }: SceneContext): HTMLElement {
  const map = h('div', 'sb-valley')
  map.setAttribute('role', 'group')
  map.setAttribute('aria-label', t('starbase.scene'))
  map.innerHTML = starbasePostcard(progress.completed, motionAllowed(prefs), progress.visits)
  map.append(h('style', '', mapStyle))
  for (const mission of missions) {
    const [x, y] = positions[mission.id]
    const done = (progress.visits[mission.id] ?? 0) > 0
    const key = done ? 'starbase.visited' : 'starbase.visit'
    const slots = { place: t(mission.nameKey) }
    const spot = h('button', 'sb-spot')
    spot.type = 'button'
    spot.style.left = x + '%'
    spot.style.top = y + '%'
    spot.setAttribute('aria-label', t(key, slots))
    spot.append(svgIcon(done ? 'check' : 'arrow-right', 20), h('span', 'sb-label', slots.place))
    audio.attachHoldToHear(spot, key, slots)
    spot.addEventListener('click', () => open(mission.id))
    map.append(spot)
  }
  return map
}

export const starbase: Adventure = {
  id: 'starbase',
  nameKey: 'starbase.name',
  introKey: 'starbase.intro',
  colour: '#204577',
  background: '#e2f5ff',
  missions,
  postcard: starbasePostcard,
  scene,
  bench,
}
