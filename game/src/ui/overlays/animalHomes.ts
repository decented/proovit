import type { AnimalDef, WorldSave } from '@core/types'
import type { AudioPromptService } from '@core/ports'
import { expansionOfferState } from '@core/economy/expansion'
import { arrivalAnimals, morningsUntilNext, type ArrivalPlan } from '@core/economy/arrivals'
import { catalogue, t } from '@content/strings/index'
import { motherHenOf } from '@content/animals'
import { button, h, iconLabel, overlay } from './dom'

interface AnimalHomesOptions {
  animals: readonly AnimalDef[]
  save: Pick<WorldSave, 'starterHutch' | 'daysCompleted' | 'totalsHistory' | 'animals' | 'unlockedSpecies' | 'wallet' | 'openMilestones' | 'arrivals' | 'careMornings'>
  /** Who arrives next and the waits (content queue + tuning). */
  arrivals: ArrivalPlan
  /** Species a new farm starts with: their homes are never "coming". */
  starterSpecies: readonly string[]
  habitat?: string
  audio: AudioPromptService
  formatMoney(pence: number): string
  dayNumber?: number
  onBuildHutch?(def: AnimalDef): void
  onPlan?(def: AnimalDef): void
  planned?: string
  onMeet?(animalId: string): void
  onBuild(def: AnimalDef): void
  onBack(): void
}

export function createAnimalHomes(opts: AnimalHomesOptions) {
  const { audio, save, habitat } = opts
  const { root, body } = overlay({
    titleKey: habitat ? 'habitat.' + habitat : 'homes.title',
    audio,
    onExit: opts.onBack,
  })
  const queued = new Set([...opts.arrivals.queue.map(step => step.speciesId), ...opts.arrivals.companions])
  const listed = opts.animals.filter(def =>
    habitat
      ? def.habitat === habitat
      // A starter pen is listed once it is open (its companions are coming);
      // an unopened starter pen is never "coming".
      : (queued.has(def.speciesId) && (!opts.starterSpecies.includes(def.speciesId) || save.unlockedSpecies.includes(def.speciesId)))
        || def.unlockRequirements,
  )
  // One row a home: a second kind of animal in it (the cockerel with the
  // hens) is a line in its first resident's row, never a row of its own.
  const firstOfHome = (def: AnimalDef) => opts.animals.find(d => d.habitat === def.habitat) ?? def
  const homes = listed.filter(def => firstOfHome(def) === def || !listed.includes(firstOfHome(def)))
  const lodgers = (def: AnimalDef) => opts.animals.filter(d => d !== def && d.habitat === def.habitat && listed.includes(d))
  /** A species may say it its own way ("Ten chicks are coming to the brooder"). */
  const own = (key: string, speciesId: string) => catalogue[`${key}.${speciesId}`] ? `${key}.${speciesId}` : key
  const next = morningsUntilNext(save, opts.animals, opts.arrivals)
  /** Who the next arrival is, by name when it is one animal. */
  const nextLines = (def: AnimalDef, joining: boolean) => {
    if (!next || next.step.speciesId !== def.speciesId) return false
    const herd = save.animals.filter(animal => animal.speciesId === def.speciesId)
    const count = Math.min(next.step.herd, def.count) - herd.length
    // The same helper that brings the animal in names it, so a renamed
    // resident cannot make this say "Bramble" when "Clover" arrives.
    const name = arrivalAnimals(save, next.step, def)[0]?.name ?? ''
    const slots = { name, animal: t(def.nameKey).toLowerCase(), animals: t(def.nameKey + '.plural'), count, mornings: next.mornings }
    if (next.mornings === 0) {
      row.append(iconLabel({ key: own(count === 1 ? 'homes.arrivingOne' : 'homes.arriving', def.speciesId), slots, audio, tag: 'p' }))
    } else {
      const key = joining ? 'homes.companion' : count === 1 ? 'homes.comingOne' : own('homes.coming', def.speciesId)
      row.append(iconLabel({ key, slots, audio, tag: 'p' }), iconLabel({ key: 'homes.toGo', slots, audio, tag: 'p' }))
    }
    return true
  }
  let row = h('section', 'la-home-row')
  for (const def of homes) {
    row = h('section', 'la-home-row')
    if (!habitat) row.append(iconLabel({ key: 'habitat.' + def.habitat, audio, tag: 'h3' }))
    const animals = t(def.nameKey + '.plural')
    if (save.unlockedSpecies.includes(def.speciesId)) {
      const count = save.animals.filter(animal => animal.speciesId === def.speciesId).length
      const single = save.animals.find(animal => animal.speciesId === def.speciesId)
      if (count === 1 && single) {
        row.append(iconLabel({ key: 'homes.single', slots: { name: single.name }, audio, tag: 'p' }))
        if (opts.onMeet && def.speciesId === 'guinea-pig') {
          row.append(button({ key: 'hutch.meet', slots: { name: single.name }, audio, onPress: () => opts.onMeet?.(single.animalId) }))
        }
      } else row.append(iconLabel({ key: 'homes.residents', slots: { animals, count }, audio, tag: 'p' }))
      // The brooder's chicks have the first hen to look after them.
      const mother = def.speciesId === 'chick' ? motherHenOf(save.animals) : undefined
      if (mother) row.append(iconLabel({ key: 'homes.mother', slots: { name: mother.name }, audio, tag: 'p' }))
      nextLines(def, true)
      for (const other of lodgers(def)) {
        const lodger = save.animals.find(animal => animal.speciesId === other.speciesId)
        if (lodger) row.append(iconLabel({ key: 'homes.lodger', slots: { name: lodger.name, animal: t(other.nameKey).toLowerCase() }, audio, tag: 'p' }))
        else nextLines(other, true)
      }
    } else if (save.starterHutch === 'planned' && def.speciesId === 'guinea-pig') {
      const ready = (opts.dayNumber ?? 1) >= 3
      row.append(iconLabel({ key: ready ? 'hutch.guide' : 'hutch.promise', audio, tag: 'p' }))
      if (ready && opts.onBuildHutch) row.append(button({ key: 'hutch.build', audio, onPress: () => opts.onBuildHutch?.(def) }))
    } else if (save.starterHutch === 'planned' && queued.has(def.speciesId)) {
      row.append(iconLabel({ key: 'hutch.afterBuild', audio, tag: 'p' }))
    } else if (queued.has(def.speciesId)) {
      if (next?.step.speciesId === def.speciesId && opts.onPlan) {
        row.append(button({ key: opts.planned ? 'plan.again' : 'plan.next', audio, onPress: () => opts.onPlan?.(def) }))
      }
      if (!nextLines(def, false)) row.append(iconLabel({ key: 'homes.later', slots: { animals }, audio, tag: 'p' }))
    } else if (def.unlockRequirements) {
      const price = def.unlockRequirements.priceMinor
      const state = expansionOfferState(save, def)
      if (save.starterHutch === 'planned') row.append(iconLabel({ key: 'hutch.beforePond', audio, tag: 'p' }))
      const slots = {
        price: opts.formatMoney(price),
        left: opts.formatMoney(Math.max(0, price - save.wallet.balanceMinor)),
      }
      row.append(iconLabel({ key: 'homes.pond', slots, audio, tag: 'p' }))
      if (state === 'purchasable') {
        row.append(button({ key: 'shell.world.pondOffer.build', audio, onPress: () => opts.onBuild(def) }))
      } else if (state === 'saving') {
        // Savings alone open the pond: no maths condition (progression slice 1).
        row.append(iconLabel({ key: 'homes.saveForPond', slots, audio, tag: 'p' }))
      }
    }
    body.append(row)
  }
  return { el: root, destroy: () => root.remove() }
}
