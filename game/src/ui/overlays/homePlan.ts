import type { AudioPromptService } from '@core/ports'
import type { AnimalDef } from '@core/types'
import { catalogue, t } from '@content/strings'
import { habitatBySpecies, landmarks, planFarm, siteChoices, treePositions, type FarmPlan, type Pt } from '@world/layout'
import { button, h, iconLabel, overlay, svgIcon } from './dom'

interface Options {
  audio: AudioPromptService
  def: AnimalDef
  farm: FarmPlan
  formatMoney(minor: number): string
  reserved?: Readonly<Record<string, string>>
  onChoose(site: string): void
  onBack?(): void
}

/** A snap-to-plot plan. The preview and the finished farm use the same geometry. */
export function createHomePlan({ audio, def, farm, formatMoney, reserved, onChoose, onBack }: Options) {
  const species = def.speciesId
  const chicks = species === 'chick'
  // Validate against the same occupied homes as the preview. Keep promised
  // plots free when possible, since an edit can leave a reservation stale.
  const available = siteChoices(species, farm.sites, farm.layout, farm.items)
  const promised = new Set(Object.entries(reserved ?? {})
    .filter(([key]) => key !== species && !farm.bySpecies.has(key)).map(([, site]) => site))
  const free = available.filter(id => !promised.has(id))
  const options = free.length ? free : available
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
  // Close up on the hen house even after the keeper has moved it.
  const original = habitatBySpecies.get('chicken')!.center
  const coop = farm.bySpecies.get('chicken')?.center ?? original
  const left = chicks ? 2 + coop.x - original.x : -30
  const top = chicks ? -22 + coop.z - original.z : -30
  const span = chicks ? 22 : 60
  paper.setAttribute('viewBox', [left, top, span, span].join(' '))
  paper.setAttribute('aria-hidden', 'true')
  map.append(paper)
  const choices = h('div', 'la-plan-choices')
  const status = h('p')
  status.setAttribute('role', 'status')
  const price = def.unlockRequirements?.priceMinor
  const controls = h('div', 'la-plan-controls')
  controls.append(iconLabel({ key: chicks ? 'plan.chicks' : 'plan.hint', audio, tag: 'p' }), choices, status,
    price ? iconLabel({ key: 'plan.price', slots: { price: formatMoney(price) }, audio })
      : iconLabel({ key: 'plan.free', audio }),
    button({ key: 'plan.confirm', kind: 'primary', audio, onPress: () => onChoose(selected) }))
  body.append(map, controls)

  function preview(site: string) {
    return planFarm([...farm.bySpecies.keys(), species], { ...farm.sites, [species]: site }, farm.layout, farm.items)
  }
  function place(el: HTMLElement, point: Pt) {
    el.style.left = (point.x - left) / span * 100 + '%'
    el.style.top = (point.z - top) / span * 100 + '%'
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
    // Separate the two brooder handles and keep both clear of the gate.
    const offset = chicks ? (id === 'far' ? -1.4 : 1.4) : 0
    place(pin, { x: centre.x - (chicks ? 1.5 : 0), z: centre.z + offset })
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
      const home = plan.bySpecies.get(species)!
      const side = chicks ? 'front' : home.gate.x < home.center.x ? 'left' : 'right'
      status.replaceChildren(iconLabel({ key: 'plan.preview', audio,
        slots: { place: t('plan.site.' + id), entrance: t('plan.entrance.' + side) } }))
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
        if (path.at(-1) === home.viewPoint) line.classList.add('new-path')
        paper.append(line)
      }
      for (const pen of plan.byId.values()) {
        const rect = document.createElementNS(paper.namespaceURI, 'rect')
        // Show the whole bank, beyond the smaller area where ducks swim.
        const bank = pen === plan.pond ? landmarks.expansionPlotRadius : undefined
        const w = bank ?? pen.halfW, d = bank ?? pen.halfD
        rect.setAttribute('x', String(pen.center.x - w))
        rect.setAttribute('y', String(pen.center.z - d))
        rect.setAttribute('width', String(w * 2))
        rect.setAttribute('height', String(d * 2))
        rect.setAttribute('rx', String(bank ?? .6))
        if (bank) rect.classList.add('pond')
        if (pen.speciesId === species) rect.classList.add('preview')
        paper.append(rect)
      }
      const arrow = document.createElementNS(paper.namespaceURI, 'path')
      const angle = side === 'front' ? -90 : side === 'left' ? 0 : 180
      arrow.classList.add('entrance')
      arrow.setAttribute('d', 'M0 0 -2.4 -2.1 V-1 H-4.8 V1 H-2.4 V2.1 Z')
      arrow.setAttribute('transform', `translate(${home.gate.x} ${home.gate.z}) rotate(${angle}) scale(${chicks ? .45 : 1})`)
      paper.append(arrow)
    }
  }
  paint()
  return { el: root, destroy: () => root.remove() }
}
