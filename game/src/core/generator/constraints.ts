/**
 * Declarative constraint engine (brief decisions 6 & 7).
 *
 * A template's variable ranges are intersected with the animal/object
 * registry's plausibility ranges and pinned to the live world snapshot, then
 * the template's declarative constraint expressions are solved/checked. The
 * spec §12.1 scenario-validity rules are encoded HERE, once — never
 * re-implemented per template:
 *
 *   1. a correct answer exists            → solvable assignment chain + solver check
 *   2. sufficient information             → every solution/prompt identifier bound
 *   3. quantities fit the objects         → registry-range intersection below
 *   4. no implausible animal-care claims  → per-animal quantity ranges below
 *   5. reading level held                 → controlled prompt-pattern keys (content)
 *   6. solvable by the intended concept   → solution model per unknown slot
 *   7. unknown position rotates           → generator exposure history
 *   8. no accidental count clues          → validator leakage check (+ countVisible tag)
 *
 * Context variables available to template constraint expressions (bound from
 * registries + world + tuning, `$`-prefixed):
 *   $speciesCount            animals of the bound species in the world snapshot
 *   $onScreenMin/$onScreenMax        registry plausibility of on-screen count
 *   $quantityPerAnimalMin/Max        registry plausibility per animal
 *   $feedPerAnimalMin/Max            registry feed range per animal
 *   $troughCapacity                  registry trough capacity
 *   $eggsPerNestMin/Max              registry eggs-per-nest range (0 when n/a)
 *   $unitsPerBag                     wholesaler units per bag for the species' feed
 *   $denomMin/$denomMax              smallest/largest currency denomination
 *   $settlementCapMinor              tuning credible-magnitude cap (minor units)
 *
 * Variable-name conventions with registry semantics (rule 3/4 intersection):
 *   animalCount              ∩ onScreenCountRange
 *   amountEach / perAnimal   ∩ quantityPerAnimalRange
 *   variables named denom*   sampled FROM the currency's denominations
 *
 * Headless, deterministic; RNG injected.
 */

import type { AnimalDef, CurrencyDef, Rng, VariableDef, WholesalerItemDef } from '@core/types'
import type { WorldSnapshot } from '@core/ports'
import { learning } from '@tuning/index'
import { parseFactOperands, type AuthoredTemplate } from './authoring'
import { evalBool, evalNumber, identifiers, parseExpression } from './expression'

export interface ConstraintContext {
  /** `$`-prefixed context variables, bound once per (template, species, world). */
  contextVars: Record<string, number>
  /** Intersected sampling range per template variable. */
  ranges: Record<string, { min: number; max: number; step: number }>
  species: AnimalDef | null
  currency: CurrencyDef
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

  const ranges: ConstraintContext['ranges'] = {}
  for (const v of template.variables) {
    let min = v.min
    let max = v.max
    if (species) {
      if (v.name === 'animalCount') {
        min = Math.max(min, species.plausibility.onScreenCountRange[0])
        max = Math.min(max, species.plausibility.onScreenCountRange[1])
      }
      if (v.name === 'amountEach' || v.name === 'perAnimal') {
        min = Math.max(min, species.plausibility.quantityPerAnimalRange[0])
        max = Math.min(max, species.plausibility.quantityPerAnimalRange[1])
      }
    }
    ranges[v.name] = { min, max, step: v.step ?? 1 }
  }
  return { contextVars, ranges, species, currency }
}

/**
 * Pin template variables to the operands encoded in a fact-atom id
 * (template.operandBinding). Mutates `ctx.ranges` to single-value ranges so
 * `sampleVariables`/`checkBinding` produce exactly the asked fact. All-or-
 * nothing: if any mapped operand falls outside its intersected range, no
 * range is narrowed and sampling stays free (the template still serves the
 * domain). Returns whether pinning was applied.
 *
 * The runtime validator deliberately rebuilds its context WITHOUT pinning:
 * pinned values always lie inside the wide authored ranges, so validation is
 * unchanged, and curated fallbacks (whose bindings predate any specific
 * intent) remain acceptable as a last resort.
 */
export function pinOperandRanges(
  template: AuthoredTemplate,
  atomId: string,
  ctx: ConstraintContext,
): boolean {
  const binding = template.operandBinding
  if (!binding) return false
  const ops = parseFactOperands(atomId)
  if (!ops) return false
  const roles = (['a', 'b', 'result'] as const).filter(role => binding[role])
  if (!roles.length) return false
  // Either part of a number bond can occupy the filled spaces. For example,
  // a tray which needs at least one piece can start empty for 0 + 5.
  const orders = [ops]
  if ((atomId.startsWith('bonds.') || template.operandsCommute) && ops.a !== ops.b) orders.push({...ops, a:ops.b, b:ops.a})
  const fits = orders.find(order => roles.every(role => {
    const range = ctx.ranges[binding[role]!]
    return range && inRange(order[role], range)
  }))
  if (!fits) return false
  for (const role of roles) {
    const name = binding[role]!
    ctx.ranges[name] = { min: fits[role], max: fits[role], step: ctx.ranges[name]!.step }
  }
  return true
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
    const shown = template.countVisible ? vars[unknownSlot] : vars.total ?? vars.capacity
    if (shown !== undefined) counts[itemKind] = shown
  }
  if (isMoney && itemKind === 'coin' && vars.coinCount !== undefined) {
    counts.coin = vars.coinCount
  }
  return counts
}

interface Assignment {
  target: string
  rhs: string
}

/** Constraints of the form `x == expr` (x a template variable not in its own
 *  RHS) are treated as derivations; the rest are boolean checks. */
function splitConstraints(template: AuthoredTemplate): {
  assignments: Assignment[]
  checks: string[]
} {
  const varNames = new Set(template.variables.map((v) => v.name))
  const assignments: Assignment[] = []
  const checks: string[] = []
  for (const c of template.constraints) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*==\s*(.+)$/.exec(c)
    if (m && varNames.has(m[1]!) && !identifiers(m[2]!).includes(m[1]!)) {
      assignments.push({ target: m[1]!, rhs: m[2]! })
    } else {
      checks.push(c)
    }
  }
  return { assignments, checks }
}

function inRange(
  value: number,
  range: { min: number; max: number; step: number },
): boolean {
  if (!Number.isFinite(value)) return false
  if (value < range.min || value > range.max) return false
  const offset = (value - range.min) / range.step
  return Math.abs(offset - Math.round(offset)) < 1e-9
}

function sampleFromRange(
  range: { min: number; max: number; step: number },
  rng: Rng,
): number | null {
  const steps = Math.floor((range.max - range.min) / range.step)
  if (steps < 0) return null
  return range.min + rng.int(0, steps) * range.step
}

function sampleDenomination(
  range: { min: number; max: number },
  currency: CurrencyDef,
  rng: Rng,
): number | null {
  const eligible = currency.denominationsMinor.filter(
    (d) => d >= range.min && d <= range.max,
  )
  if (eligible.length === 0) return null
  return rng.pick(eligible)
}

export interface CheckOutcome {
  ok: boolean
  failures: readonly string[]
}

/**
 * Full deterministic verification of a variable binding against the template
 * and registries — used for sampled bindings, curated fallbacks and by the
 * runtime validator. Never mutates.
 */
export function checkBinding(
  template: AuthoredTemplate,
  vars: Record<string, number>,
  ctx: ConstraintContext,
): CheckOutcome {
  const failures: string[] = []
  const scope: Record<string, number> = { ...ctx.contextVars, ...vars }
  for (const v of template.variables) {
    const value = vars[v.name]
    const range = ctx.ranges[v.name]!
    if (value === undefined) {
      failures.push(`unbound variable ${v.name}`)
      continue
    }
    if (!Number.isInteger(value)) failures.push(`${v.name} is not an integer`)
    if (v.kind === 'minor' && value < 0) failures.push(`${v.name} money amount below zero`)
    if (v.name.startsWith('denom')) {
      if (!ctx.currency.denominationsMinor.includes(value)) {
        failures.push(`${v.name}=${value} is not a ${ctx.currency.code} denomination`)
      }
    } else if (!inRange(value, range)) {
      failures.push(`${v.name}=${value} outside plausible range [${range.min}, ${range.max}]`)
    }
  }
  for (const c of template.constraints) {
    try {
      // Assignments double as equality checks here.
      const node = parseExpression(c)
      if (node.t === 'bin' && ['==', '!=', '<=', '>=', '<', '>', '&&', '||'].includes(node.op)) {
        if (!evalBool(c, scope)) failures.push(`constraint failed: ${c}`)
      } else {
        failures.push(`constraint is not a condition: ${c}`)
      }
    } catch (err) {
      failures.push(`constraint error in "${c}": ${(err as Error).message}`)
    }
  }
  return { ok: failures.length === 0, failures }
}

/**
 * Sample a complete, constraint-satisfying variable binding: independent
 * variables from intersected ranges (denominations from the currency
 * registry), derived variables via the assignment chain, then a full
 * `checkBinding`. Bounded rejection loop; null when unsatisfiable.
 */
export function sampleVariables(
  template: AuthoredTemplate,
  ctx: ConstraintContext,
  rng: Rng,
  maxTries = 40,
): Record<string, number> | null {
  const { assignments } = splitConstraints(template)
  const derived = new Set(assignments.map((a) => a.target))

  for (let attempt = 0; attempt < maxTries; attempt++) {
    const vars: Record<string, number> = {}
    let feasible = true
    for (const v of template.variables) {
      if (derived.has(v.name)) continue
      const range = ctx.ranges[v.name]!
      const value = v.name.startsWith('denom')
        ? sampleDenomination(range, ctx.currency, rng)
        : sampleFromRange(range, rng)
      if (value === null) {
        feasible = false
        break
      }
      vars[v.name] = value
    }
    if (!feasible) return null // empty intersected range — retrying cannot help

    // Resolve the assignment chain (repeat until stable for chained derivations).
    const pending = [...assignments]
    let progressed = true
    while (pending.length > 0 && progressed) {
      progressed = false
      for (let i = pending.length - 1; i >= 0; i--) {
        const a = pending[i]!
        const scope: Record<string, number> = { ...ctx.contextVars, ...vars }
        if (identifiers(a.rhs).every((id) => scope[id] !== undefined)) {
          vars[a.target] = evalNumber(a.rhs, scope)
          pending.splice(i, 1)
          progressed = true
        }
      }
    }
    if (pending.length > 0) return null // underdetermined template — a defect

    if (checkBinding(template, vars, ctx).ok) return vars
  }
  return null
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
  for (const [kind, count] of Object.entries(onScreenCounts)) {
    if (!Number.isInteger(count) || count < 0) {
      failures.push(`implausible on-screen count ${kind}=${count}`)
    }
  }
  return failures
}
