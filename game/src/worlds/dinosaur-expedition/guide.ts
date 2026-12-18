import { t } from '@content/strings/index'
import { h, svgIcon } from '@ui/overlays/dom'
import type { AdventureProgress, SceneContext } from '../contract'
import { drawing } from './drawing'
import { evidence, evidenceKind, identified, survey } from './fieldwork'
import { sample } from './fossils'

export function fieldGuide(network: AdventureProgress['network'], audio: SceneContext['audio']) {
  if (!network) return
  const mask = identified(network.identified)
  const { span = 0, shaded = 0 } = network
  const measured = Number.isSafeInteger(span) && Number.isSafeInteger(shaded) &&
    span > 0 && span <= 20 && shaded >= 0 && shaded <= span
  if (!mask && !measured) return

  const book = h('details', 'dx-guide')
  const title = h('summary')
  title.append(svgIcon('book', 23), h('strong', '', t('dino.guide')))
  audio.attachHoldToHear(title, 'dino.guide')
  const pages = h('div', 'dx-pages')
  book.append(title, pages)

  for (const [i, group] of evidenceKind.entries()) {
    const entries = evidence.filter(([, kind], j) => i === kind && mask & (1 << j))
    if (!entries.length) continue
    const section = h('section', 'dx-leaf')
    const key = 'dino.lab.' + group
    const heading = h('strong', '', t(key))
    audio.attachHoldToHear(heading, key)
    section.append(heading)
    for (const [name] of entries) {
      const entry = h('div', 'dx-entry')
      const art = h('span')
      art.innerHTML = sample(name)
      const note = 'dino.lab.note.' + name
      const text = h('p', '', t(note))
      audio.attachHoldToHear(text, note)
      entry.append(art, text)
      section.append(entry)
    }
    pages.append(section)
  }

  if (measured) {
    const plate = h('section', 'dx-study')
    const work = survey(span, shaded)
    const { board, place } = drawing(work)
    place(work.start, work.end)
    const heading = h('strong', '', t('dino.survey.drawing', { amount: span }))
    audio.attachHoldToHear(heading, 'dino.survey.drawing', { amount: span })
    plate.append(heading, board)
    if (shaded) {
      const amount = span - shaded
      const note = h('p', '', t('dino.survey.section', { amount }))
      audio.attachHoldToHear(note, 'dino.survey.section', { amount })
      plate.append(note)
    }
    pages.append(plate)
  }
  return book
}
