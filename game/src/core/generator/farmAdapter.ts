/** Little Acres supplies all herd, inventory and location knowledge. */
import type { AnimalDef, CurrencyDef, ScenarioBinding, WholesalerItemDef } from '@core/types'
import type { WorldSnapshot } from '@core/ports'
import { learning } from '@tuning/index'
import { moneySlotText, type AuthoredTemplate } from './authoring'
import { givenSlots, type Scene } from './builder'
import { quantityContext, type ConstraintContext } from './constraints'

export function eligibleSpecies(animals: ReadonlyMap<string, AnimalDef>, template: AuthoredTemplate, world: WorldSnapshot): AnimalDef[] {
  if (!template.speciesPool) return []
  const present = new Set(world.animals.map((a) => a.speciesId))
  const pool = template.speciesPool
    .filter((id) => present.has(id))
    .map((id) => animals.get(id))
    .filter((a): a is AnimalDef => a !== undefined)
  // A chore happens AT a pen: when the request says where the child is
  // standing, the fiction must be about the animals housed there. Strict on
  // purpose — a template whose species all live elsewhere is filtered out of
  // the candidate pool entirely; generate() reopens to the whole farm only
  // when no template at all can host the location.
  if (!world.locationId) return pool
  return pool.filter((a) => a.habitat === world.locationId)
}

export function speciesCountInWorld(world: WorldSnapshot, speciesId: string): number {
  return world.animals.filter((a) => a.speciesId === speciesId).length
}

export function buildConstraintContext(
  template: AuthoredTemplate,
  species: AnimalDef | null,
  world: WorldSnapshot,
  currency: CurrencyDef,
  wholesaler?: readonly WholesalerItemDef[],
): ConstraintContext {
  const contextVars: Record<string, number> = {
    $settlementCapMinor: learning.generator.settlementAmountMaxCoreMinor,
  }
  const denoms = currency.denominationsMinor
  if (denoms.length > 0) {
    contextVars.$denomMin = denoms[0]!
    contextVars.$denomMax = denoms[denoms.length - 1]!
  }
  if (species) {
    const count = speciesCountInWorld(world, species.speciesId)
    contextVars.$speciesCount = count
    contextVars.$onScreenMin = species.plausibility.onScreenCountRange[0]
    contextVars.$onScreenMax = species.plausibility.onScreenCountRange[1]
    contextVars.$quantityPerAnimalMin = species.plausibility.quantityPerAnimalRange[0]
    contextVars.$quantityPerAnimalMax = species.plausibility.quantityPerAnimalRange[1]
    contextVars.$feedPerAnimalMin = species.care.feedPerAnimalRange[0]
    contextVars.$feedPerAnimalMax = species.care.feedPerAnimalRange[1]
    // What one animal eats every day, the same every day (progression slice 1).
    contextVars.$dailyRation = species.care.dailyRation
    contextVars.$troughCapacity = species.care.troughCapacity
    contextVars.$eggsPerNestMin = species.care.eggsPerNestRange?.[0] ?? 0
    contextVars.$eggsPerNestMax = species.care.eggsPerNestRange?.[1] ?? 0
    // Herd-scale grounding (N-17): what the WHOLE pen needs or yields —
    // the quantities a chore's story is actually about.
    contextVars.$herdFeedMin = count * species.care.feedPerAnimalRange[0]
    contextVars.$herdFeedMax = count * species.care.feedPerAnimalRange[1]
    contextVars.$nestYieldMax = count * (species.care.eggsPerNestRange?.[1] ?? 0)
    contextVars.$herdBagsPerDay = Math.max(
      1,
      Math.round(count * species.care.bagsPerDayPerAnimal),
    )
    const bedding = species.care.beddingPerAnimalRange ?? [1, 3]
    contextVars.$beddingPerAnimalMin = bedding[0]
    contextVars.$beddingPerAnimalMax = bedding[1]
    contextVars.$herdBeddingMax = count * bedding[1]
    const bag = wholesaler?.find((w) => w.species === species.speciesId)
    if (bag) contextVars.$unitsPerBag = bag.unitsPerBag
  }

  return quantityContext(template, contextVars, species ? {
    animalCount: species.plausibility.onScreenCountRange,
    amountEach: species.plausibility.quantityPerAnimalRange,
    perAnimal: species.plausibility.quantityPerAnimalRange,
  } : {}, currency)
}

/**
 * The single derivation of ScenarioBinding.onScreenCounts — the counts the
 * task ASSUMES are in the scene. Used by the generator when assembling an
 * instance and re-derived by the validator to confirm the instance's declared
 * counts match its own variables (tamper check).
 *
 * HONESTY NOTE (spec §12.1): nothing inspects the rendered DOM/world. Render
 * agreement is achieved by construction — species counts are pinned to the
 * live world via `animalCount == $speciesCount` constraints and views derive
 * their rendered item counts from the same validated `task.variables` this
 * helper reads. World/UI code that wants a single source for "how many of X
 * should be on screen" should call this helper (or read the instance's
 * scenarioBinding.onScreenCounts, which is minted from it).
 */
export function deriveOnScreenCounts(
  template: AuthoredTemplate,
  vars: Record<string, number>,
  unknownSlot: string,
  species: AnimalDef | null,
  world: WorldSnapshot,
): Record<string, number> {
  const counts: Record<string, number> = {}
  const isMoney = template.variables.some((v) => v.kind === 'minor')
  const itemKind = template.itemKind ?? species?.care.feedItemKind
  if (species) {
    counts[species.speciesId] = speciesCountInWorld(world, species.speciesId)
  }
  if (itemKind && !isMoney) {
    const shown = template.countVisible ? vars[unknownSlot] : vars.total ?? vars.capacity ?? vars.quantity
    if (shown !== undefined) counts[itemKind] = shown
  }
  if (template.containerKind && vars.denominator !== undefined) {
    counts[template.containerKind] = vars.denominator
  }
  if (isMoney && itemKind === 'coin' && vars.coinCount !== undefined) {
    counts.coin = vars.coinCount
  }
  return counts
}

/**
 * Scenario-consistency rule (spec §12.1 / brief decision 7): the task's
 * DECLARED counts must agree with the world snapshot it will be shown
 * against and with its own variables. This does not (and cannot) inspect
 * the rendered scene — see `deriveOnScreenCounts` for how render agreement
 * is achieved by construction. Returns failures, empty when consistent.
 */
export function scenarioConsistencyFailures(
  onScreenCounts: Record<string, number>,
  vars: Record<string, number>,
  species: AnimalDef | null,
  world: WorldSnapshot,
): string[] {
  const failures: string[] = []
  if (species) {
    const worldCount = speciesCountInWorld(world, species.speciesId)
    const stated = onScreenCounts[species.speciesId]
    if (stated === undefined) {
      failures.push(`no on-screen count declared for ${species.speciesId}`)
    } else if (stated !== worldCount) {
      failures.push(
        `task states ${stated} ${species.speciesId} but the world shows ${worldCount}`,
      )
    }
    if (vars.animalCount !== undefined && vars.animalCount !== worldCount) {
      failures.push(
        `animalCount=${vars.animalCount} does not match the world's ${worldCount} ${species.speciesId}`,
      )
    }
  }
  return failures
}

export function farmScene(
  template: AuthoredTemplate,
  vars: Record<string, number>,
  unknownSlot: string,
  species: AnimalDef | null,
  world: WorldSnapshot,
  currency: CurrencyDef,
  resolve: (key: string) => string,
): Scene {
  const itemKind = template.itemKind ?? species?.care.feedItemKind

  // Prompt slots: every bound variable EXCEPT the unknown (leakage rule),
  // plus resolved species/item names, plus currency-formatted money slots.
  const promptSlots = givenSlots(template, vars, unknownSlot)
  if (species) {
    // {animals} agrees with the herd, like {items} below: one goat, two goats.
    const herdSize = vars.animalCount ?? speciesCountInWorld(world, species.speciesId)
    const one = herdSize === 1
    // How many there are, for prompts that name the herd without it being part of the sum.
    promptSlots.herdSize = herdSize
    promptSlots.animals = one
      ? resolve(`animal.species.${species.speciesId}`).toLowerCase()
      : resolve(`animal.species.${species.speciesId}.plural`)
    // Chooses the `.one` wording. A slot of its own, so that a question saved
    // before this existed keeps the sentence it was asked in.
    if (one) promptSlots.herd = 'one'
    promptSlots.animal = resolve(`animal.species.${species.speciesId}`)
  }
  if (itemKind) {
    // {items} agrees with the count that precedes it in the prompt text
    // ("gets 1 handful", "Here are 6 handfuls") — derived from the raw
    // pattern so wording and grammar stay in the string catalogue.
    const patternKey = template.promptPatterns[unknownSlot]?.textKey
    const rawPattern = patternKey ? resolve(patternKey) : ''
    const agreeVar = /\{(\w+)\}\s*\{items\}/.exec(rawPattern)?.[1]
    const agreeCount = agreeVar ? vars[agreeVar] : undefined
    promptSlots.items = resolve(
      agreeCount === 1 ? `tasks.item.${itemKind}` : `tasks.item.${itemKind}.plural`,
    )
    promptSlots.item = resolve(`tasks.item.${itemKind}`)
  }
  for (const slot of template.moneySlots ?? []) {
    if (slot === unknownSlot) continue
    const value = vars[slot]
    // A coin by its face ("50p coins"), an amount in full ("£1.50") (N-82).
    if (value !== undefined) promptSlots[slot] = moneySlotText(template, slot, value, currency)
  }
  // N-82: an amount asked under a prompt that shows the major unit (£) is
  // answered in that currency, as at the shop and the till. A count of
  // coins stays a count, and a prompt of pence alone keeps "How many pence?".
  const unknownIsAmount = template.variables.some((v) => v.name === unknownSlot && v.kind === 'minor')
  const showsMajor = currency.decimalDisplay && (template.moneySlots ?? []).some((slot) =>
    slot !== unknownSlot && String(promptSlots[slot] ?? '').includes(currency.symbol))
  const answerInCurrency = unknownIsAmount && showsMajor

  // Single source for scene counts (validator re-derives the same values).
  const onScreenCounts = deriveOnScreenCounts(template, vars, unknownSlot, species, world)

  const scenarioBinding: ScenarioBinding = {
    ...(species
      ? {
          animalSpecies: species.speciesId,
          animalCount: vars.animalCount ?? speciesCountInWorld(world, species.speciesId),
          animalNames: world.animals
            .filter((a) => a.speciesId === species.speciesId)
            .map((a) => a.name),
        }
      : {}),
    ...(itemKind ? { itemKind } : {}),
    ...(template.containerKind ? { containerKind: template.containerKind } : {}),
    ...(world.locationId || species?.habitat
      ? { locationId: world.locationId ?? species?.habitat }
      : {}),
    onScreenCounts,
  }

  return {
    worldId: 'little-acres',
    mechanicId: template.mechanicId ?? template.minigameId,
    // Preserve the historical farm hash, including a null species.
    hashContext: { species: species?.speciesId ?? null },
    currency, promptSlots, scenarioBinding, answerInCurrency,
    ...(unknownIsAmount ? { answerLabel: currency.format(vars[unknownSlot]!) } : {}),
  }
}
