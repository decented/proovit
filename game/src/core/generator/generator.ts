/**
 * The TaskGenerator port implementation (brief decisions 3, 4, 11).
 *
 * - Runtime generation, deterministic from (templateId, templateVersion,
 *   seed): the same triple against the same world snapshot rebuilds the
 *   identical instance and contentHash. The request RNG only *chooses*
 *   template and seed; everything inside an instance derives from the triple.
 * - Every instance passes the RuntimeItemValidator before it is returned;
 *   rejection regenerates with a fresh seed up to
 *   tuning.generator.maxRuntimeRegenAttempts, then falls back to a curated
 *   pre-validated instance. The child never sees a generation error.
 * - Rejections are collected as local defect-log entries; the caller
 *   (persistence) stores them in the `meta` defect ring. Never transmitted.
 * - Variety/exposure control (brief decision 11): recent context streaks,
 *   template-family share caps and unknown-slot rotation are applied as
 *   penalties when choosing among near-equivalent candidates.
 *
 * Headless: no DOM, no Date, no Math.random — RNG comes in on the request.
 */

import { conceptDivision, deliveredFact, divisionKind, matchesRequestedFact } from './deliveredFact'
import type {
  AnimalDef,
  CurrencyDef,
  ProfileId,
  Rng,
  TaskInstance,
  TaskIntent,
  ValidatedTaskInstance,
  ValidationResult,
} from '@core/types'
import type { TaskGenerator, TaskRequest, WorldSnapshot } from '@core/ports'
import { hash32, createRng } from '@core/rng'
import { isOneTimesFact, isRetiredAtom } from '@core/curriculum/tableLadder'
import { learning } from '@tuning/index'
import {
  fallbackResolveString,
  parseFactOperands,
  templateServesAtom,
  type AuthoredTemplate,
  type DefectEntry,
  type GeneratorRegistries,
} from './authoring'
import { pinOperandRanges, sampleVariables } from './constraints'
import { assembleTask } from './builder'
import { withFarmPieces } from '@core/farmPieces'
import { buildConstraintContext, eligibleSpecies, farmScene } from './farmAdapter'
import { answerRepeatPenalty, sanitiseRecentAnswers } from './answerVariety'
import { mintValidated, validateInstance, type ValidatorDeps } from './validator'

interface HistoryEntry {
  familyId: string
  contextKey: string // familyId + species — the "same scenario context" unit
  unknownSlot: string
}

interface ProfileHistory {
  entries: HistoryEntry[]
}

export interface GeneratorOptions {
  /** TEST SEAM ONLY (brief acceptance check 4): force the validator to
   *  reject generated (non-curated) instances to exercise the fallback path. */
  forceRejectGenerated?: boolean
}

const CANDIDATE_SEEDS = 6
/** Seeds tried by `canPose` before the curated bindings. */
const POSE_TRIAL_SEEDS = 12
const FAMILY_OVER_SHARE_PENALTY = 10
const CONTEXT_STREAK_PENALTY = 5
const SLOT_REPEAT_PENALTY = 3
const RECENT_FAMILY_PENALTY = 1
const SCENARIO_MISMATCH_PENALTY = 8

/** A single hen can turn a requested equal-groups review into 1 × 2.
 * Keep that counting job as a last resort, giving genuine groups in the
 * same chore a chance first. Existing saves still use the normal counting
 * attribution when the child finishes a one-animal job. */
function servesRequest(task: TaskInstance, atomId: string): boolean {
  if (!matchesRequestedFact(task, atomId)) return false
  if (!atomId.startsWith('mult.concept.')) return true
  const fact = deliveredFact(task, atomId)
  return !fact || !isOneTimesFact(fact)
}

/** The top number of a counting skill (`counting.cardinality.to5` → 5,
 *  `counting.compose.within10` → 10), or null for any other atom. */
export function countingCap(atomId: string): number | null {
  const m = /^counting\.[a-z-]+\.(?:to|within)(\d+)$/.exec(atomId)
  return m ? Number(m[1]) : null
}

/**
 * N-81: a sharing job asks how many each get and a grouping job how many
 * groups. When the intent is one of those concepts and the template can ask
 * it, that unknown is asked; the seed's own pick is still drawn first, so
 * every other template's numbers are untouched. Null leaves the pick alone.
 */
function divisionSlotFor(template: AuthoredTemplate, atomId: string): string | null {
  const wanted = conceptDivision(atomId)
  if (!wanted) return null
  return template.unknownSlots.find((slot) => {
    const solution = template.solution[slot] ?? ''
    // The shape of the solution stands in for the instance's expression.
    const shape = /^\s*\w+\s*\/\s*\w+\s*$/.test(solution) ? '12 / 3' : '12 * 3'
    return divisionKind({ canonicalExpression: shape, unknownSlot: slot, divisionSemantics: template.divisionSemantics }) === wanted
  }) ?? null
}

/** N-63: the concept and strategy jobs kept small for a new keeper (not remainders, whose
 *  whole is not a multiple by design). */
export function smallGroupsApply(atomId: string): boolean {
  return atomId === 'strategy.skip-count' || atomId === 'strategy.mult.distribute'
    || (/^(mult|div)\.concept\./.test(atomId) && atomId !== 'div.concept.remainder')
}

/**
 * N-63: whether a concept job is small enough for a keeper still on the tens:
 * one of its two numbers is a group of 2, 5 or 10 and the whole is at most 20.
 * Reads the job's own sum (`a × b` or `whole ÷ b`), so it holds whatever the
 * template calls its variables. A job whose sum is not of that shape is not
 * judged here.
 */
export function fitsSmallGroups(
  inst: Pick<TaskInstance, 'canonicalExpression' | 'canonicalAnswer'>,
  sizes: readonly number[] = learning.tables.firstStepGroupSizes,
  maxTotal: number = learning.tables.firstStepMaxTotal,
): boolean {
  const m = /^(\d+)\s*([*/])\s*(\d+)$/.exec(inst.canonicalExpression.trim())
  if (!m) return true
  const a = Number(m[1]), b = Number(m[3]), answer = inst.canonicalAnswer
  const [whole, x, y] = m[2] === '*' ? [answer, a, b] : [a, b, answer]
  return whole <= maxTotal && (sizes.includes(x) || sizes.includes(y))
}

export class DeterministicTaskGenerator implements TaskGenerator {
  private readonly templates: Map<string, AuthoredTemplate>
  private readonly animals: Map<string, AnimalDef>
  /** Places with templates of their own (see `placeAllows`). */
  private readonly ownPlaces: Set<string>
  private readonly deps: ValidatorDeps
  private readonly resolve: (key: string) => string
  private readonly history = new Map<ProfileId, ProfileHistory>()
  private defects: DefectEntry[] = []
  private defectSeq = 0

  constructor(
    private readonly registries: GeneratorRegistries,
    private readonly generatorBuild: string,
    private readonly options: GeneratorOptions = {},
  ) {
    this.templates = new Map(registries.templates.map((t) => [t.templateId, t]))
    this.ownPlaces = new Set(registries.templates.flatMap((t) => (t.status === 'live' ? t.onlyAt ?? [] : [])))
    this.animals = new Map(registries.animals.map((a) => [a.speciesId, a]))
    this.resolve = registries.resolveString ?? fallbackResolveString
    this.deps = {
      templates: this.templates,
      animals: this.animals,
      currencies: registries.currencies,
      wholesaler: registries.wholesaler,
      resolveString: this.resolve,
    }
  }

  // --- port -------------------------------------------------------------

  generate(req: TaskRequest): ValidatedTaskInstance {
    // A retired atom (the unit facts, N-60) has no job of its own, and the
    // fallbacks below would silently pose a different fact in its name.
    // Nothing schedules one; asking is a caller bug, so it fails loudly.
    if (isRetiredAtom(req.intent.atomId)) {
      throw new Error(`task generator: ${req.intent.atomId} is retired and is never posed`)
    }
    if (req.smallGroups && !smallGroupsApply(req.intent.atomId)) req = { ...req, smallGroups: false }
    const small = req.smallGroups === true
    let effReq = req
    let candidates = this.rankCandidates(effReq)
    // A place with its own templates never reopens to the farm: what the
    // farm would pose there is about animals that do not live there.
    if (candidates.length === 0 && req.world.locationId && !this.ownPlaces.has(req.world.locationId)) {
      // No template can host this location's animals (e.g. the duck pond
      // before any duck template exists): reopen to the whole farm rather
      // than fail gameplay.
      effReq = { ...req, world: { ...req.world, locationId: null } }
      candidates = this.rankCandidates(effReq)
    }
    const gen = learning.generator

    let alternate: { template: AuthoredTemplate; task: ValidatedTaskInstance } | undefined
    let repeated: typeof alternate
    const previous = conceptDivision(req.intent.atomId) ? sanitiseRecentAnswers(req.recentAnswers).at(-1) : undefined
    const limit = parseFactOperands(req.intent.atomId)
      ? Math.max(candidates.length, gen.maxRuntimeRegenAttempts) : gen.maxRuntimeRegenAttempts
    for (let attempt = 0; attempt < limit; attempt++) {
      const template = candidates[Math.min(attempt, candidates.length - 1)]
      if (!template) break
      const seed = this.chooseSeed(template, effReq)
      const inst = this.buildFromSeed(template, seed, effReq.intent, effReq.world)
      if (!inst) {
        this.logDefect(template, seed, 'sampling-failed', [])
        continue
      }
      const result: ValidationResult = this.options.forceRejectGenerated
        ? { ok: false, checks: [{ name: 'forced-test-rejection', pass: false }] }
        : this.validate(inst, effReq.world)
      if (result.ok) {
        if (!servesRequest(inst, req.intent.atomId)) {
          alternate ??= { template, task: mintValidated(inst, result) }
          continue
        }
        if (small && !fitsSmallGroups(inst)) continue
        // The herd and the small-group limit can leave a single answer.
        // Try the next story in this chore before repeating it. Keep the
        // genuine share in hand in case nothing else works.
        if (previous === inst.canonicalAnswer && candidates.length > 1) {
          repeated ??= { template, task: mintValidated(inst, result) }
          continue
        }
        this.recordHistory(req.profileId, template, inst)
        return mintValidated(inst, result)
      }
      this.logDefect(
        template,
        seed,
        'validation-reject',
        result.checks.filter((c) => !c.pass).map((c) => c.name),
      )
    }

    if (repeated) {
      this.recordHistory(req.profileId, repeated.template, repeated.task)
      return repeated.task
    }

    // Curated fallback (brief decision 4): pre-validated bindings, silently.
    const countCap = countingCap(req.intent.atomId)
    for (const template of candidates.length > 0 ? candidates : [...this.templates.values()].filter((t) => this.placeAllows(t, effReq.world))) {
      for (let i = 0; i < template.curatedFallbacks.length; i++) {
        if (countCap != null && Object.values(template.curatedFallbacks[i]!).some((v) => typeof v === 'number' && v > countCap)) continue
        const inst = this.buildFromFallback(template, i, effReq.intent, effReq.world)
        if (!inst) continue
        if (small && !fitsSmallGroups(inst)) continue
        const result = this.validate(inst, effReq.world)
        if (result.ok) {
          if (!servesRequest(inst, req.intent.atomId)) {
            alternate ??= { template, task: mintValidated(inst, result) }
            continue
          }
          this.logDefect(template, inst.seed, 'fallback-used', [])
          this.recordHistory(req.profileId, template, inst)
          return mintValidated(inst, result)
        }
      }
    }
    if (alternate) {
      this.recordHistory(req.profileId, alternate.template, alternate.task)
      return alternate.task
    }
    // Nothing small enough here: a bigger job rather than no job (never
    // throws to gameplay for want of a small one).
    if (small) return this.generate({ ...req, smallGroups: false })
    // Only reachable when the content registry itself is corrupt.
    throw new Error(`task generator: no valid instance or fallback for atom ${req.intent.atomId}`)
  }

  /**
   * Can any template `allow` passes actually pose this atom? One real
   * generation trial, kept off the books: the same build and validation the
   * game runs (fixed seeds, then the curated bindings), and the instance
   * must be the fact asked for, but nothing is recorded in the variety
   * history or the defect log and no request RNG is used. Deterministic.
   * N-63: a template can name an atom's family in its selectors yet never
   * reach the requested operands (every bond template stops at 20), so the
   * tags and selectors alone cannot say a job can pose it.
   */
  canPose(atomId: string, allow: (t: AuthoredTemplate) => boolean, world: WorldSnapshot): boolean {
    if (isRetiredAtom(atomId)) return false
    const embedded: Record<string, TaskIntent['purpose']> = {
      settlement: 'settlement', purchase: 'purchase', wholesaler: 'wholesaler',
    }
    for (const template of this.templates.values()) {
      if (template.status !== 'live' || !allow(template) || !templateServesAtom(template, atomId)) continue
      if (!this.placeAllows(template, world)) continue
      if (template.speciesPool && eligibleSpecies(this.animals, template, world).length === 0) continue
      const intent = {
        cueItemId: `${atomId}#probe`, atomId, familyId: `fam.${atomId}`, promptForm: 'story',
        targetRepresentation: template.representationModes[0] ?? 'pictorial', stage: 'M1',
        purpose: embedded[String(template.minigameId)] ?? 'new', schedulerReason: 'can-pose trial',
        selectionReasonCodes: [], predictedRecall: null, previousIntervalSeconds: null,
        contextNovelty: 'practised', isBridgeItem: false, isDelayedCheck: false,
      } as TaskIntent
      const serves = (inst: TaskInstance | null): boolean =>
        inst !== null && this.validate(inst, world).ok && servesRequest(inst, atomId)
      for (let seed = 1; seed <= POSE_TRIAL_SEEDS; seed++) {
        if (serves(this.buildFromSeed(template, seed, intent, world))) return true
      }
      for (let i = 0; i < template.curatedFallbacks.length; i++) {
        if (serves(this.buildFromFallback(template, i, intent, world))) return true
      }
    }
    return false
  }

  validate(inst: TaskInstance, world: WorldSnapshot): ValidationResult {
    return validateInstance(inst, world, this.deps)
  }

  // --- defect log (persistence stores these; never shown, never sent) ----

  drainDefects(): DefectEntry[] {
    const out = this.defects
    this.defects = []
    return out
  }

  private logDefect(
    template: AuthoredTemplate,
    seed: number | null,
    kind: DefectEntry['kind'],
    failedChecks: readonly string[],
  ): void {
    this.defects.push({
      seq: this.defectSeq++,
      templateId: template.templateId,
      templateVersion: template.templateVersion,
      seed,
      kind,
      failedChecks,
    })
    if (this.defects.length > learning.generator.defectLogMaxEntries) {
      this.defects = this.defects.slice(-learning.generator.defectLogMaxEntries)
    }
  }

  // --- candidate ranking (variety & exposure penalties) ------------------

  private rankCandidates(req: TaskRequest): AuthoredTemplate[] {
    const { intent } = req
    const purposeMinigame: Record<string, string> = {
      settlement: 'settlement',
      purchase: 'purchase',
      wholesaler: 'wholesaler',
    }
    const requiredMinigame = purposeMinigame[intent.purpose]
    let pool = [...this.templates.values()].filter((t) => {
      if (t.status !== 'live') return false
      if (requiredMinigame) {
        if (t.minigameId !== requiredMinigame) return false
      } else if (['settlement', 'purchase', 'wholesaler'].includes(t.minigameId)) {
        return false
      }
      if (t.speciesPool && eligibleSpecies(this.animals, t, req.world).length === 0) return false
      if (!this.placeAllows(t, req.world)) return false
      return true
    })
    let matched = pool.filter((t) => templateServesAtom(t, intent.atomId))
    if (matched.length === 0) {
      // Degrade to same-domain templates rather than fail gameplay.
      const domain = intent.atomId.split('.')[0] ?? ''
      matched = pool.filter((t) => t.atomSelectors.some((s) => s.startsWith(`${domain}.`)))
      if (matched.length === 0) matched = pool
      if (pool.length > 0) {
        this.logDefect(matched[0] ?? pool[0]!, null, 'no-template-for-atom', [intent.atomId])
      }
    }
    const fact = parseFactOperands(intent.atomId)
    const division = conceptDivision(intent.atomId)
    const multiplication = intent.atomId.startsWith('mult.concept.')
    if (req.scenarioTag && (fact || division || multiplication)) {
      const themed = matched.filter(t => t.scenarioTags.includes(req.scenarioTag!))
      if (themed.length) matched = themed
    }
    const preferred = matched.filter((t) =>
      t.representationModes.includes(intent.targetRepresentation),
    )
    pool = !fact && preferred.length > 0 ? preferred : matched

    // When no animal model exists, keep a hands-on request hands-on
    // using the tray, rack or beds. The builder uses the template's first
    // representation when the exact target is unavailable.
    const preferPieces = multiplication && preferred.length === 0 && intent.targetRepresentation === 'animal-manipulative'

    const entries = this.history.get(req.profileId)?.entries ?? []
    const windowEntries = entries.slice(-learning.generator.familyShareWindow)
    const scored = pool.map((t) => {
      const mismatch = preferPieces ? t.representationModes[0] !== 'neutral-manipulative' : fact && !preferred.includes(t)
      let penalty = mismatch ? 4 : 0
      if (req.scenarioTag && !t.scenarioTags.includes(req.scenarioTag)) {
        penalty += SCENARIO_MISMATCH_PENALTY
      }
      if (windowEntries.length >= 1 / learning.generator.maxFamilyShareRecent) {
        const share =
          windowEntries.filter((e) => e.familyId === t.familyId).length / windowEntries.length
        if (share > learning.generator.maxFamilyShareRecent) penalty += FAMILY_OVER_SHARE_PENALTY
      }
      const last = entries[entries.length - 1]
      if (last && last.familyId === t.familyId) penalty += RECENT_FAMILY_PENALTY
      const streak = this.trailingContextStreakFor(entries, t)
      if (streak >= learning.generator.maxSameContextStreak) penalty += CONTEXT_STREAK_PENALTY
      return { t, penalty }
    })
    scored.sort((a, b) => a.penalty - b.penalty)
    const best = scored[0]?.penalty ?? 0
    const bestGroup = scored.filter((s) => s.penalty === best).map((s) => s.t)
    const rest = scored.filter((s) => s.penalty !== best).map((s) => s.t)
    // Randomise among near-equivalents (brief decision 11), deterministically.
    const first = bestGroup.length > 0 ? req.rng.pick(bestGroup) : undefined
    const ordered = first
      ? [first, ...bestGroup.filter((t) => t !== first), ...rest]
      : rest
    // A lone animal cannot offer a real share. Try a hands-on basket
    // job in the same chore before settling for counting (N-60, N-81).
    if (division && intent.targetRepresentation === 'animal-manipulative') {
      return [...ordered, ...matched.filter(t =>
        !ordered.includes(t) && t.representationModes.includes('neutral-manipulative'))]
    }
    return ordered
  }

  private trailingContextStreakFor(entries: readonly HistoryEntry[], t: AuthoredTemplate): number {
    let streak = 0
    for (let i = entries.length - 1; i >= 0; i--) {
      if (entries[i]!.familyId === t.familyId) streak++
      else break
    }
    return streak
  }

  /** Pick the seed whose derived (species, unknownSlot) best serves variety. */
  private chooseSeed(template: AuthoredTemplate, req: TaskRequest): number {
    const entries = this.history.get(req.profileId)?.entries ?? []
    const recentAnswers = sanitiseRecentAnswers(req.recentAnswers)
    let bestSeed = req.rng.int(1, 0x7fffffff)
    let bestScore = Number.POSITIVE_INFINITY
    for (let k = 0; k < CANDIDATE_SEEDS; k++) {
      const seed = k === 0 ? bestSeed : req.rng.int(1, 0x7fffffff)
      const { species, unknownSlot } = this.deriveChoices(template, seed, req.world)
      let score = 0
      const contextKey = `${template.familyId}:${species?.speciesId ?? 'none'}`
      let streak = 0
      for (let i = entries.length - 1; i >= 0; i--) {
        if (entries[i]!.contextKey === contextKey) streak++
        else break
      }
      if (streak >= learning.generator.maxSameContextStreak) score += CONTEXT_STREAK_PENALTY
      let slotStreak = 0
      for (let i = entries.length - 1; i >= 0; i--) {
        if (entries[i]!.unknownSlot === unknownSlot) slotStreak++
        else break
      }
      if (slotStreak >= learning.generator.unknownPositionMaxRepeat) score += SLOT_REPEAT_PENALTY
      // N-57: steer away from answers the child has just met. Only the CHOICE
      // of seed moves; a fact that fixes the answer scores the same for every
      // seed, so its true answer stands.
      const division = conceptDivision(req.intent.atomId) !== null
      if (recentAnswers.length > 0 || req.smallGroups || division) {
        const preview = this.buildFromSeed(template, seed, req.intent, req.world)
        // A seed that cannot be built, or misses the requested fact, must not
        // win on a missing penalty (review of N-57). Nor one too big for a
        // keeper still on the tens (N-63).
        if (!preview || !servesRequest(preview, req.intent.atomId)) continue
        if (req.smallGroups && !fitsSmallGroups(preview)) continue
        score += answerRepeatPenalty(preview.canonicalAnswer, recentAnswers)
      }
      if (score < bestScore) {
        bestScore = score
        bestSeed = seed
      }
      if (score === 0) break
    }
    return bestSeed
  }

  // --- deterministic instance building -----------------------------------

  /**
   * A template kept to its places is used only there, and a place with
   * templates of its own uses only those (the brooder, progression slice 2).
   */
  private placeAllows(template: AuthoredTemplate, world: WorldSnapshot): boolean {
    const at = world.locationId ?? null
    if (template.onlyAt) return at !== null && template.onlyAt.includes(at)
    return at === null || !this.ownPlaces.has(at)
  }

  /** The (species, unknownSlot) derivation — a pure function of the triple
   *  and the world, replicated by chooseSeed's preview. */
  private deriveChoices(
    template: AuthoredTemplate,
    seed: number,
    world: WorldSnapshot,
  ): { rng: Rng; species: AnimalDef | null; unknownSlot: string } {
    const rng = createRng(hash32(`${template.templateId}:${template.templateVersion}:${seed}`))
    const eligible = eligibleSpecies(this.animals, template, world)
    const species = eligible.length > 0 ? rng.pick(eligible) : null
    const unknownSlot = rng.pick(template.unknownSlots)
    return { rng, species, unknownSlot }
  }

  /** Deterministic build from the provenance triple; null when the
   *  constraint system cannot be satisfied (counts as a rejected attempt). */
  buildFromSeed(
    template: AuthoredTemplate,
    seed: number,
    intent: TaskIntent,
    world: WorldSnapshot,
  ): TaskInstance | null {
    const currency = this.registries.currencies[world.currencyCode]
    if (!currency) return null
    const { rng, species, unknownSlot: sampledSlot } = this.deriveChoices(template, seed, world)
    const ctx = buildConstraintContext(template, species, world, currency, this.registries.wholesaler)
    // A counting skill works within its own range (count to 5 → nothing above 5).
    const countCap = countingCap(intent.atomId)
    if (countCap != null) for (const r of Object.values(ctx.ranges)) r.max = Math.min(r.max, countCap)
    // Fact intents pin the operands: the child is asked the fact the
    // scheduler requested, not an arbitrary family member (no-op when the
    // atom carries no operands or they fall outside the template's ranges).
    const pinned = pinOperandRanges(template, intent.atomId, ctx)
    const resultSlot = template.operandBinding?.result
    const unknownSlot = pinned && resultSlot && template.unknownSlots.includes(resultSlot)
      ? resultSlot : divisionSlotFor(template, intent.atomId) ?? sampledSlot
    const vars = sampleVariables(template, ctx, rng)
    if (!vars) return null
    return this.assemble(template, seed, species, unknownSlot, vars, intent, world, currency, rng)
  }

  /** Deterministic curated-fallback build (public so tests can verify every
   *  shipped fallback binding validates — brief trap: "do not ship a template
   *  without its curated fallbacks"). */
  buildFromFallback(
    template: AuthoredTemplate,
    index: number,
    intent: TaskIntent,
    world: WorldSnapshot,
  ): TaskInstance | null {
    const binding = template.curatedFallbacks[index]
    if (!binding) return null
    const currency = this.registries.currencies[world.currencyCode]
    if (!currency) return null
    const speciesId = template.fallbackSpecies?.[index] ?? null
    const species = speciesId ? this.animals.get(speciesId) ?? null : null
    const seed = hash32(`${template.templateId}:fallback:${index}`)
    const unknownSlot = divisionSlotFor(template, intent.atomId) ?? template.unknownSlots[0]!
    const rng = createRng(seed)
    return this.assemble(
      template,
      seed,
      species,
      unknownSlot,
      { ...binding },
      intent,
      world,
      currency,
      rng,
    )
  }

  private assemble(
    template: AuthoredTemplate,
    seed: number,
    species: AnimalDef | null,
    unknownSlot: string,
    vars: Record<string, number>,
    intent: TaskIntent,
    world: WorldSnapshot,
    currency: CurrencyDef,
    rng: Rng,
  ): TaskInstance | null {
    const scene = farmScene(template, vars, unknownSlot, species, world, currency, this.resolve)
    const task = assembleTask(template, seed, intent, unknownSlot, vars, this.generatorBuild, rng, scene)
    return task && withFarmPieces(task)
  }

  private recordHistory(
    profileId: ProfileId,
    template: AuthoredTemplate,
    inst: TaskInstance,
  ): void {
    const h = this.history.get(profileId) ?? { entries: [] }
    h.entries.push({
      familyId: template.familyId,
      contextKey: `${template.familyId}:${inst.scenarioBinding.animalSpecies ?? 'none'}`,
      unknownSlot: inst.unknownSlot,
    })
    if (h.entries.length > learning.generator.familyShareWindow) {
      h.entries = h.entries.slice(-learning.generator.familyShareWindow)
    }
    this.history.set(profileId, h)
  }
}
