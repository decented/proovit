import { t } from '@content/strings/index'
import { h, svgIcon } from '@ui/overlays/dom'
import type { Adventure, SceneContext } from '../contract'
import { bench } from './bench'
import { recordObservation } from './fieldwork'
import { finds, sample } from './fossils'
import { fieldGuide } from './guide'
import { missions } from './missions'
import { expeditionPostcard } from './postcard'
import { allowMotion, mapStyle } from './style'

const locations = {
  dig: [17, 79], trail: [65, 79], skeleton: [48, 34], gallery: [82, 36], lab: [16, 34], survey: [40, 79],
} as const

function scene({ prefs, progress, audio, open }: SceneContext) {
  const el = h('div', 'dx-valley')
  const map = h('div', 'dx-map')
  map.setAttribute('role', 'group')
  map.setAttribute('aria-label', t('dino.map'))
  map.innerHTML = expeditionPostcard(progress.completed, allowMotion(prefs), progress.visits)
  const drawer = h('div', 'dx-drawer')
  const note = h('div', 'dx-note')
  note.setAttribute('role', 'status')
  const heading = h('strong', '', t('dino.collection'))
  audio.attachHoldToHear(heading, 'dino.collection')
  drawer.append(heading)
  el.append(h('style', '', mapStyle), map)

  for (const { id, nameKey } of missions) {
    const [x, y] = locations[id]
    const trips = progress.visits[id] ?? 0
    const spot = h('button', 'dx-pin')
    const slots = { place: t(nameKey) }
    spot.type = 'button'
    spot.style.left = x + '%'
    spot.style.top = y + '%'
    spot.setAttribute('aria-label', t('dino.visit', slots))
    spot.append(svgIcon(trips ? 'check' : 'arrow-right', 22), h('span', '', slots.place))
    audio.attachHoldToHear(spot, 'dino.visit', slots)
    spot.addEventListener('click', () => open(id))
    map.append(spot)

    if (id === 'lab' || id === 'survey') continue
    for (const find of finds[id].slice(0, trips)) {
      const key = 'dino.find.' + find
      const fact = 'dino.note.' + find
      const button = h('button', 'dx-find')
      button.type = 'button'
      button.innerHTML = sample(find)
      button.setAttribute('aria-label', t(key))
      button.setAttribute('aria-expanded', 'false')
      audio.attachHoldToHear(button, key)
      button.addEventListener('click', () => {
        const expand = button.getAttribute('aria-expanded') === 'false'
        drawer.querySelectorAll('button').forEach(b => b.setAttribute('aria-expanded', 'false'))
        note.replaceChildren()
        if (!expand) return
        button.setAttribute('aria-expanded', 'true')
        const art = h('div', 'dx-plate')
        art.innerHTML = sample(find)
        const label = h('div')
        const text = h('p', '', t(fact))
        audio.attachHoldToHear(text, fact)
        label.append(h('strong', '', t(key)), text)
        note.append(art, label)
      })
      drawer.append(button)
    }
  }
  if (drawer.childElementCount > 1) el.append(drawer, note)
  const guide = fieldGuide(progress.network, audio)
  if (guide) el.append(guide)
  return el
}

export const dinosaurExpedition: Adventure = {
  id: 'dinosaur-expedition',
  nameKey: 'dino.name',
  introKey: 'dino.intro',
  colour: '#175440',
  background: '#f9efd0',
  missions,
  postcard: expeditionPostcard,
  scene,
  bench,
  advance: recordObservation,
}
