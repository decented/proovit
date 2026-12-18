/**
 * RuntimeItemValidator (brief decision 2b) — every generated instance passes
 * here before display; there is NO bypass path. This module is the ONLY
 * place in the codebase where the `ValidatedTaskInstance` brand is minted.
 *
 * Checks (each a named entry in ValidationResult.checks):
 *   template-live         template exists, live, version matches
 *   solver-agreement      independent solver == generator key == unknown var;
 *                         key ∈ acceptedEquivalents; single-valued answer
 *   constraints           variable ranges ∩ registry plausibility + template
 *                         constraint expressions (constraint engine)
 *   scenario-consistency  on-screen counts equal task quantities (spec §12.1)
 *   distractors           named error models only, reproducible, pairwise
 *                         distinct, never semantically equal to the key
 *   non-drag-route        interaction spec offers a non-drag route
 *   answer-leakage        prompt carries no answer-bearing information
 *   currency-aware        integer minor units; 2-dp display for decimal
 *                         currencies, integers for sats (decisions.md A-11)
 *   completeness          instance fields fully populated and well-formed
 */

import type {
  AnimalDef,
  CurrencyDef,
  StringKey,
  TaskInstance,
  ValidatedTaskInstance,
  ValidationResult,
  WholesalerItemDef,
} from '@core/types'
import type { WorldSnapshot } from '@core/ports'
import { learning } from '@tuning/index'
import { moneySlotText, type AuthoredTemplate } from './authoring'
import {
  buildConstraintContext,
  deriveOnScreenCounts,
  scenarioConsistencyFailures,
} from './farmAdapter'
import { checkBinding, type ConstraintContext } from './constraints'
import { substitute } from './expression'
import { constructForTask } from './relations'
import { errorModelCandidates, semanticallyEqual, solve } from './solver'

export interface ValidatorDeps {
  templates: ReadonlyMap<string, AuthoredTemplate>
  animals: ReadonlyMap<string, AnimalDef>
  currencies: Record<string, CurrencyDef>
  wholesaler?: readonly WholesalerItemDef[]
  /** Optional catalogue lookup for pattern-text leakage checks (app-wired). */
  resolveString?: (key: StringKey) => string
}

interface Check {
  name: string
  pass: boolean
  detail?: string
}

/** InteractionDemand values acceptable per minigame. The five manipulative
 *  minigames and the money screens guarantee tap-tap + keyboard parity
 *  structurally (minigame contract / manipulatives brief D10); `numeric`
 *  tasks must themselves be non-drag. */
const ALLOWED_DEMANDS: Record<string, readonly string[]> = {
  'equal-sharing': ['tap', 'drag', 'multi-drag'],
  'group-making': ['tap', 'drag', 'multi-drag'],
  'array-builder': ['tap', 'drag', 'multi-drag'],
  'fill-to-capacity': ['tap'],
  'feed-order': ['tap', 'drag', 'ordering'],
  numeric: ['tap', 'number-entry'],
  'world-mission': ['tap', 'number-entry'],
  settlement: ['tap', 'drag', 'number-entry'],
  wholesaler: ['tap', 'number-entry'],
  purchase: ['tap', 'drag', 'number-entry'],
  // The newer minigames: every module offers tap + keyboard
  // parity structurally; none requires drag.
  'muck-clearing': ['tap', 'number-entry'],
  'basket-planner': ['number-entry', 'tap'],
  'tens-frame': ['tap', 'number-entry'],
  'tray-tens': ['tap', 'number-entry'],
  'stepping-stones': ['tap', 'number-entry'],
  'fact-triangle': ['number-entry', 'tap'],
  'balance-scale': ['tap'],
  'pack-shelf': ['tap', 'number-entry'],
  derivation: ['tap', 'number-entry'],
}

export function validateInstance(
  inst: TaskInstance,
  world: WorldSnapshot,
  deps: ValidatorDeps,
): ValidationResult {
  const template = deps.templates.get(inst.templateId)
  const currency = deps.currencies[world.currencyCode]
  const species = inst.scenarioBinding.animalSpecies
    ? deps.animals.get(inst.scenarioBinding.animalSpecies) ?? null
    : null
  if (!currency) {
    return { ok: false, checks: [{ name: 'currency-aware', pass: false, detail: `unknown currency ${world.currencyCode}` }] }
  }
  if (inst.scenarioBinding.animalSpecies && !species) {
    return { ok: false, checks: [{ name: 'scenario-consistency', pass: false, detail: `unknown species ${inst.scenarioBinding.animalSpecies}` }] }
  }
  if (!template) {
    return { ok: false, checks: [{ name: 'template-live', pass: false, detail: `unknown template ${inst.templateId}` }] }
  }
  const failures = scenarioConsistencyFailures(inst.scenarioBinding.onScreenCounts, inst.variables, species, world)
  if (inst.worldId !== undefined && inst.worldId !== 'little-acres') failures.push('world does not match the farm')
  if (inst.mechanicId !== undefined && inst.mechanicId !== (template.mechanicId ?? template.minigameId)) {
    failures.push('mechanic does not match the template')
  }
  return validateTask(inst, template, {
    context: buildConstraintContext(template, species, world, currency, deps.wholesaler),
    expectedCounts: deriveOnScreenCounts(template, inst.variables, inst.unknownSlot, species, world),
    failures,
    resolveString: deps.resolveString,
  })
}

interface ValidationScene {
  context: ConstraintContext
  expectedCounts: Readonly<Record<string, number>>
  failures?: readonly string[]
  resolveString?: (key: StringKey) => string
}

/** The same nine checks apply to a farm chore and an independent world. */
export function validateTask(
  inst: TaskInstance,
  template: AuthoredTemplate,
  scene: ValidationScene,
): ValidationResult {
  const checks: Check[] = []
  const add = (name: string, pass: boolean, detail?: string): void => {
    checks.push(detail === undefined ? { name, pass } : { name, pass, detail })
  }

  // --- template-live ------------------------------------------------------
  if (template.templateId !== inst.templateId || template.status !== 'live' || template.templateVersion !== inst.templateVersion) {
    add('template-live', false, template.status !== 'live'
      ? `template ${inst.templateId} is quarantined`
      : `version mismatch ${template.templateVersion} vs ${inst.templateVersion}`)
    return { ok: false, checks }
  }
  add('template-live', true)

  const { context, expectedCounts, failures = [] } = scene
  const currency = context.currency

  // --- solver-agreement ---------------------------------------------------
  let answer: number | null = null
  try {
    answer = solve(inst.canonicalExpression)
  } catch (err) {
    add('solver-agreement', false, `unsolvable expression: ${(err as Error).message}`)
  }
  if (answer !== null) {
    const unknownValue = inst.variables[inst.unknownSlot]
    const agreeSolver = Math.abs(answer - inst.canonicalAnswer) < 1e-9
    const agreeVars = unknownValue !== undefined && Math.abs(answer - unknownValue) < 1e-9
    const inAccepted = inst.acceptedEquivalents.some((e) => semanticallyEqual(e, inst.canonicalAnswer))
    const singleValued = Number.isFinite(answer)
    add(
      'solver-agreement',
      agreeSolver && agreeVars && inAccepted && singleValued,
      agreeSolver && agreeVars && inAccepted
        ? undefined
        : `solver=${answer} key=${inst.canonicalAnswer} vars[${inst.unknownSlot}]=${String(unknownValue)}`,
    )
  }

  // --- constraints (ranges ∩ registry ∩ template expressions) -------------
  const binding = checkBinding(template, inst.variables, context)
  add('constraints', binding.ok, binding.ok ? undefined : binding.failures.join('; '))

  // --- scenario-consistency ----------------------------------------------
  const scenarioFailures = [...failures]
  const declaredCounts = inst.scenarioBinding.onScreenCounts
  for (const [kind, count] of Object.entries(expectedCounts)) {
    if (!Number.isSafeInteger(count) || count < 0) scenarioFailures.push(`implausible on-screen count ${kind}=${count}`)
    if (declaredCounts[kind] !== count) {
      scenarioFailures.push(
        `declared on-screen count ${kind}=${String(declaredCounts[kind])} != derived ${count}`,
      )
    }
  }
  for (const kind of Object.keys(declaredCounts)) {
    if (!(Object.hasOwn(expectedCounts, kind))) {
      scenarioFailures.push(`declared on-screen count ${kind} has no derivation from the task`)
    }
  }
  add(
    'scenario-consistency',
    scenarioFailures.length === 0,
    scenarioFailures.length === 0 ? undefined : scenarioFailures.join('; '),
  )

  // --- distractors --------------------------------------------------------
  add('distractors', ...distractorCheck(inst, template))

  // --- non-drag-route -----------------------------------------------------
  const allowed = ALLOWED_DEMANDS[inst.minigameId]
  add(
    'non-drag-route',
    allowed !== undefined &&
      allowed.includes(inst.interactionDemand) &&
      (inst.demands.temporal ?? 0) === 0,
    allowed?.includes(inst.interactionDemand)
      ? undefined
      : `${inst.interactionDemand} not offered with a non-drag route by ${inst.minigameId}`,
  )

  // --- answer-leakage -----------------------------------------------------
  add('answer-leakage', ...leakageCheck(inst, template, scene))

  // --- currency-aware -----------------------------------------------------
  add('currency-aware', ...currencyCheck(inst, template, currency))

  // --- completeness -------------------------------------------------------
  const pattern = template.promptPatterns[inst.unknownSlot]
  const completeness: string[] = []
  if (!pattern) completeness.push(`no prompt pattern for unknown slot ${inst.unknownSlot}`)
  else {
    if (pattern.textKey !== inst.promptTextKey) completeness.push('promptTextKey mismatch')
    if (!pattern.iconId) completeness.push('prompt pattern has no iconId')
  }
  if (!template.unknownSlots.includes(inst.unknownSlot)) {
    completeness.push(`unknown slot ${inst.unknownSlot} not declared by template`)
  }
  // An equally-valued expression for some other question must not acquire
  // the requested question's identity, even after a save/load round trip.
  try {
    const authored = template.solution[inst.unknownSlot]
    if (!authored || substitute(authored, inst.variables) !== inst.canonicalExpression) {
      completeness.push('expression does not match the bound solution')
    }
  } catch {
    completeness.push('unbound solution')
  }
  if (inst.constructId !== undefined || inst.equivalenceKey !== undefined) {
    const money = template.variables.some(v => v.kind === 'minor')
    const actual = constructForTask(inst, money ? currency?.code : undefined)
    if (!actual || inst.constructId !== actual.constructId || inst.equivalenceKey !== actual.equivalenceKey) {
      completeness.push('mathematical identity does not match the question')
    }
  }
  if (inst.contextFamily.length === 0) completeness.push('empty contextFamily')
  if (!Number.isInteger(inst.difficultyBand) || inst.difficultyBand < 0 || inst.difficultyBand > 4) {
    completeness.push(`difficultyBand ${inst.difficultyBand} outside 0..4`)
  }
  if (inst.predictedDifficulty.provisional !== true) completeness.push('difficulty not provisional')
  if (inst.instanceId !== `${inst.templateId}:${inst.templateVersion}:${inst.seed}`) {
    completeness.push('instanceId does not encode provenance triple')
  }
  if (template.divisionSemantics && inst.divisionSemantics !== template.divisionSemantics) {
    completeness.push('divisionSemantics not carried from template')
  }
  add('completeness', completeness.length === 0, completeness.join('; ') || undefined)

  return { ok: checks.every((c) => c.pass), checks }
}

function distractorCheck(
  inst: TaskInstance,
  template: AuthoredTemplate,
): [boolean, string?] {
  const ds = inst.distractors
  if (!template.distractorModels || template.distractorModels.length === 0) {
    return ds === undefined || ds.length === 0
      ? [true]
      : [false, 'distractors present on a constructed-response template']
  }
  if (ds === undefined || ds.length === 0) return [true] // options optional
  if (ds.length !== learning.generator.optionCount - 1) {
    return [false, `expected ${learning.generator.optionCount - 1} distractors, got ${ds.length}`]
  }
  const gap = learning.generator.numericDistractorMinGap
  const values = [inst.canonicalAnswer, ...ds.map((d) => d.value)]
  for (const d of ds) {
    if (!template.distractorModels.includes(d.errorModel)) {
      return [false, `distractor model ${d.errorModel} not named by the template`]
    }
    const candidates = errorModelCandidates(d.errorModel, inst.canonicalExpression, inst.canonicalAnswer)
    if (!candidates.includes(d.value)) {
      return [false, `${d.errorModel} does not reproduce value ${d.value}`]
    }
    if (semanticallyEqual(d.value, inst.canonicalAnswer)) {
      return [false, `distractor ${d.value} equivalent to the key`]
    }
  }
  for (let i = 0; i < values.length; i++) {
    for (let j = i + 1; j < values.length; j++) {
      if (Math.abs(values[i]! - values[j]!) < gap) {
        return [false, `options ${values[i]} and ${values[j]} closer than ${gap}`]
      }
    }
  }
  return [true]
}

function leakageCheck(
  inst: TaskInstance,
  template: AuthoredTemplate,
  deps: Pick<ValidationScene, 'resolveString'>,
): [boolean, string?] {
  if (template.countVisible) return [true] // intentionally concrete counting
  if (inst.unknownSlot in inst.promptSlots) {
    return [false, `unknown slot ${inst.unknownSlot} interpolated into the prompt`]
  }
  const pattern = template.promptPatterns[inst.unknownSlot]
  if (pattern) {
    const text = deps.resolveString ? deps.resolveString(pattern.textKey) : null
    if (text) {
      if (text.includes(`{${inst.unknownSlot}}`)) {
        return [false, 'prompt pattern references the unknown slot']
      }
      // Controlled language: pattern text itself carries no numerals, so no
      // literal can leak the key (slot values are checked structurally above).
      if (/[0-9]/.test(text)) return [false, 'numeral hard-coded in prompt pattern']
    }
  }
  return [true]
}

function currencyCheck(
  inst: TaskInstance,
  template: AuthoredTemplate,
  currency: CurrencyDef | undefined,
): [boolean, string?] {
  if (!currency) return template.variables.some(v => v.kind === 'minor') || template.moneySlots?.length
    ? [false, 'no currency provided for amount']
    : [true]
  for (const v of template.variables) {
    if (v.kind !== 'minor') continue
    const value = inst.variables[v.name]
    if (value === undefined || !Number.isInteger(value) || value < 0) {
      return [false, `money variable ${v.name} is not a non-negative integer of minor units`]
    }
  }
  for (const slot of template.moneySlots ?? []) {
    const shown = inst.promptSlots[slot]
    if (shown === undefined) continue
    const text = String(shown)
    // A coin or note is shown by its face ("50p", "£2"), never "£0.50" (N-82).
    if (template.faceSlots?.includes(slot) && currency.faceLabel) {
      const value = inst.variables[slot]
      if (value === undefined || text !== moneySlotText(template, slot, value, currency)) {
        return [false, `coin slot ${slot}="${text}" is not the coin's face`]
      }
      continue
    }
    if (currency.decimalDisplay) {
      if (!/\d\.\d{2}(\D|$)/.test(text)) {
        return [false, `money slot ${slot}="${text}" not shown to 2 decimal places`]
      }
    } else if (text.includes('.')) {
      return [false, `money slot ${slot}="${text}" shows decimals for integer currency`]
    }
  }
  return [true]
}

/**
 * The single brand-minting site. Nothing else in the repo may cast to
 * `ValidatedTaskInstance` — the no-bypass gate (brief acceptance check 8).
 */
export function mintValidated(
  inst: TaskInstance,
  result: ValidationResult,
): ValidatedTaskInstance {
  if (!result.ok) {
    const failed = result.checks.filter((c) => !c.pass).map((c) => c.name)
    throw new Error(`cannot mint an invalid task instance (failed: ${failed.join(', ')})`)
  }
  return inst as ValidatedTaskInstance
}
