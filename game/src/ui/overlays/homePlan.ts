import type { AudioPromptService } from '@core/ports'
import type { AnimalDef } from '@core/types'
import { catalogue, t } from '@content/strings'
import { landmarks, planFarm, siteChoices, treePositions, type FarmPlan, type Pt } from '@world/layout'
import { button, h, iconLabel, overlay, svgIcon } from './dom'

interface Options {
  audio: AudioPromptService
  def: AnimalDef
  farm: FarmPlan
  reserved?: Readonly<Record<string, string>>
  onChoose(site: string): void
  onBack?(): void
}

/** A snap-to-plot plan. The preview and the finished farm use the same geometry. */
export function createHomePlan({ audio, def, farm, reserved, onChoose, onBack }: Options) {
  const species = def.speciesId
  const chicks = species === 'chick'
  const options = siteChoices(species, { ...reserved, ...farm.sites })
  const suggested = options[0]!
  const planned = reserved?.[species]
  let selected = planned && options.includes(planned) ? planned : suggested
  const slots = { home: t('habitat.' + def.habitat) }
  const { root, body } = overlay({
    titleKey: 'plan.title', titleSlots: slots, wide: true, audio,
    onExit: onBack ?? (() => onChoose(suggested)),
    exitKey: onBack ? 'common.action.back' : 'plan.help',
  })
  root.classList.add('la-plan')
  const map = h('div', 'la-plan-map')
  const paper = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  paper.setAttribute('viewBox', chicks ? '2 -22 22 22' : '-30 -30 60 60')
  paper.setAttribute('aria-hidden', 'true')
  map.append(paper)
  const choices = h('div', 'la-plan-choices')
  const status = h('p')
  status.setAttribute('role', 'status')
  const controls = h('div', 'la-plan-controls')
  controls.append(iconLabel({ key: chicks ? 'plan.chicks' : 'plan.hint', audio, tag: 'p' }), choices, status,
    button({ key: 'plan.confirm', kind: 'primary', audio, onPress: () => onChoose(selected) }))
  body.append(map, controls)

  function preview(site: string) {
    return planFarm([...farm.bySpecies.keys(), species], { ...farm.sites, [species]: site })
  }
  function place(el: HTMLElement, point: Pt) {
    const span = chicks ? 22 : 60
    el.style.left = (point.x - (chicks ? 2 : -30)) / span * 100 + '%'
    el.style.top = (point.z + (chicks ? 22 : 30)) / span * 100 + '%'
    map.append(el)
  }
  function symbol(icon: string, point: Pt) {
    const tag = h('div','la-plan-symbol')
    tag.append(svgIcon(icon, 28))
    place(tag, point)
  }
  if (!chicks) {
    symbol('barn', landmarks.barn)
    symbol('gate', landmarks.gate)
    symbol('home', landmarks.office)
  }
  for (const pen of farm.byId.values()) {
    if (pen.speciesId === species || (chicks && pen.speciesId !== 'chicken')) continue
    symbol(catalogue['habitat.' + pen.habitatId]?.iconId ?? 'home', pen.center)
  }

  const marks = options.map((id, index) => {
    const pick = () => { selected = id; paint() }
    const key = 'plan.site.' + id
    const label = button({ key, audio, onPress: pick })
    const pin = button({ key, audio, onPress: pick, className: 'la-plan-pin' })
    const number = String(index + 1)
    pin.setAttribute('aria-label', number + ' · ' + t(key))
    pin.replaceChildren(h('b', '', number))
    label.prepend(h('b', '', number))
    const plan = preview(id)
    const centre = plan.bySpecies.get(species)!.center
    // Separate the two brooder handles even on a narrow touch screen.
    const offset = chicks ? (id === 'far' ? -1.4 : 1.4) : 0
    place(pin, { x: centre.x, z: centre.z + offset })
    choices.append(label)
    return { id, label, pin, plan }
  })

  function paint() {
    paper.replaceChildren()
    for (const { id, label, pin, plan } of marks) {
      const active = id === selected
      label.setAttribute('aria-pressed', String(active))
      pin.setAttribute('aria-pressed', String(active))
      if (!active) continue
      status.textContent = t('plan.preview', { ...slots, place: t('plan.site.' + id) })
      for (const tree of treePositions) {
        const canopy = document.createElementNS(paper.namespaceURI, 'circle')
        canopy.setAttribute('cx', String(tree.x))
        canopy.setAttribute('cy', String(tree.z))
        canopy.setAttribute('r', '1.5')
        paper.append(canopy)
      }
      for (const path of plan.paths) {
        const line = document.createElementNS(paper.namespaceURI, 'polyline')
        line.setAttribute('points', path.map(p => p.x + ',' + p.z).join(' '))
        if (path.at(-1) === plan.bySpecies.get(species)?.viewPoint) line.classList.add('new-path')
        paper.append(line)
      }
      for (const pen of plan.byId.values()) {
        const rect = document.createElementNS(paper.namespaceURI, 'rect')
        rect.setAttribute('x', String(pen.center.x - pen.halfW))
        rect.setAttribute('y', String(pen.center.z - pen.halfD))
        rect.setAttribute('width', String(pen.halfW * 2))
        rect.setAttribute('height', String(pen.halfD * 2))
        rect.setAttribute('rx', pen.speciesId === 'duck' ? '3' : '.6')
        if (pen.speciesId === 'duck') rect.classList.add('pond')
        if (pen.speciesId === species) rect.classList.add('preview')
        paper.append(rect)
      }
    }
  }
  paint()
  return { el: root, destroy: () => root.remove() }
}
