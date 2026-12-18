import { t } from '@content/strings'
import { h, svgIcon } from '@ui/overlays/dom'
import type { Adventure, SceneContext } from '../contract'
import { railwayPostcard } from './art'
import { bench } from './bench'
import { timetableBoard } from './dispatch'
import { advance, networkOf, nextStop } from './network'
import { missions } from './missions'
import { mapStyle, motionAllowed } from './style'

const locations = { harbour: [20, 86], cliff: [18, 43], viaduct: [82, 12], signal: [83, 86] } as const

function scene(ctx: SceneContext) {
  const { progress, prefs, audio, open } = ctx
  const service = networkOf(progress)
  const next = service.order && nextStop(service.order)
  const island = h('div', 'ri-island')
  if (prefs.highContrast) island.classList.add('ri-contrast')
  const map = h('div', 'railway-map')
  map.setAttribute('role', 'group')
  map.setAttribute('aria-label', t('railway.scene'))
  map.innerHTML = railwayPostcard(progress.completed, motionAllowed(prefs), progress.visits, progress.lastMission, service)
  map.append(h('style', '', mapStyle))
  for (const mission of missions) {
    const name = t(mission.nameKey)
    const done = !!progress.visits[mission.id]
    const key = done ? 'railway.return' : 'railway.visit'
    const [x, y] = locations[mission.id]
    const spot = h('button', 'ri-stop')
    spot.type = 'button'
    spot.style.setProperty('--stop-x', x + '%')
    spot.style.setProperty('--stop-y', y + '%')
    spot.dataset.station = mission.id
    if (next === mission.id) {
      spot.classList.add('ri-up-next')
      spot.setAttribute('aria-current', 'step')
    }
    spot.setAttribute('aria-label', t(key, { station: name }))
    spot.append(svgIcon(mission.iconId), h('span', '', name))
    if (next === mission.id || done) {
      const marker = svgIcon(next === mission.id ? 'arrow-right' : 'check', 20)
      marker.classList.add('ri-badge')
      spot.append(marker)
    }
    audio.attachHoldToHear(spot, key, { station: name })
    spot.addEventListener('click', () => open(mission.id))
    map.append(spot)
  }
  island.append(map, timetableBoard(ctx))
  return island
}

export const railwayIsland: Adventure = {
  id: 'railway-island', nameKey: 'railway.name', introKey: 'railway.intro',
  colour: '#125267', background: '#d8f4ef',
  missions, postcard: railwayPostcard, scene, bench, advance,
}
