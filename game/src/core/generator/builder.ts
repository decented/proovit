/** Shared task assembly. The world supplies the scene, never the answer. */
import type { CurrencyDef, Rng, ScenarioBinding, TaskInstance, TaskIntent } from '@core/types'
import { hash32 } from '@core/rng'
import { learning } from '@tuning/index'
import type { AuthoredTemplate } from './authoring'
import { substitute } from './expression'
import { constructForTask } from './relations'
import { enumerateAccepted, errorModelCandidates } from './solver'

export interface Scene {
  worldId: string
  mechanicId: string
  hashContext: Record<string, string | null>
  promptSlots: TaskInstance['promptSlots']
  scenarioBinding: ScenarioBinding
  currency?: CurrencyDef
  answerInCurrency?: boolean
  answerLabel?: string
}

export function givenSlots(
  template: AuthoredTemplate, vars: Record<string, number>, unknownSlot: string,
): TaskInstance['promptSlots'] {
  const promptSlots: Record<string, string | number> = {}
  for (const v of template.variables) {
    if (v.name === unknownSlot) continue
    const value = vars[v.name]
    if (value !== undefined) promptSlots[v.name] = value
  }
  return promptSlots
}

export function assembleTask(
  template: AuthoredTemplate, seed: number, intent: TaskIntent, unknownSlot: string,
  vars: Record<string, number>, generatorBuild: string, rng: Rng, scene: Scene,
): TaskInstance | null {
  const { currency, promptSlots, scenarioBinding, answerInCurrency } = scene
  const solution = template.solution[unknownSlot]
  if (!solution) return null
  const answer = vars[unknownSlot]
  if (answer === undefined) return null
  let canonicalExpression: string
  try {
    canonicalExpression = substitute(solution, vars)
  } catch {
    return null
  }
  const isMoney = template.variables.some((v) => v.kind === 'minor')
  if (isMoney && !currency) return null
  // Distractors only where the template shows options, only from named
  // error models (brief decision 8) — never random near-misses.
  let distractors: { value: number; errorModel: string }[] | undefined
  if (template.distractorModels && template.distractorModels.length > 0) {
    distractors = pickDistractors(template, canonicalExpression, answer)
    // TODO(feel): the UI decides where the key sits among the shuffled options
    // (randomise per presentation; never a fixed position — brief D14).
    if (distractors && distractors.length > 1) {
      // Deterministic Fisher–Yates presentation shuffle — the scored answer
      // never depends on option order (brief decision 8).
      for (let i = distractors.length - 1; i > 0; i--) {
        const j = rng.int(0, i)
        const tmp = distractors[i]!
        distractors[i] = distractors[j]!
        distractors[j] = tmp
      }
    }
  }

  const magnitude = Math.max(
    0,
    ...template.variables.map((v) => {
      const value = vars[v.name] ?? 0
      return v.kind === 'minor' ? value / currency!.minorPerMajor : value
    }),
  )
  const difficultyBand = Math.max(
    0,
    Math.min(
      4,
      template.baseDifficultyBand +
        (unknownSlot !== template.unknownSlots[0] ? 1 : 0) +
        (magnitude >= 20 ? 1 : 0),
    ),
  )

  const pattern = template.promptPatterns[unknownSlot]
  if (!pattern) return null

  const hashInput = JSON.stringify({
    templateId: template.templateId,
    templateVersion: template.templateVersion,
    seed,
    unknownSlot,
    ...scene.hashContext,
    vars,
    canonicalExpression,
    answer,
  })

  const inst: TaskInstance = {
    worldId: scene.worldId,
    mechanicId: scene.mechanicId,
    instanceId: `${template.templateId}:${template.templateVersion}:${seed}`,
    templateId: template.templateId,
    templateVersion: template.templateVersion,
    generatorBuild,
    seed,
    intent, // TaskIntent passthrough — cueItemId/promptForm unchanged
    locale: 'en-GB',
    variables: vars,
    canonicalExpression,
    canonicalAnswer: answer,
    acceptedEquivalents: enumerateAccepted(canonicalExpression, isMoney ? currency : undefined),
    ...(distractors && distractors.length > 0 ? { distractors } : {}),
    representation: template.representationModes.includes(intent.targetRepresentation)
      ? intent.targetRepresentation
      : template.representationModes[0]!,
    // Symbolic caption appears ALONGSIDE the manipulative from the R0
    // bridge stage onward (manipulatives brief D2/D3); never at M0/M1.
    symbolicAlongside: intent.stage === 'R0' || intent.stage === 'R1',
    unknownSlot,
    promptTextKey: pattern.textKey,
    promptSlots,
    scenarioBinding,
    minigameId: template.minigameId,
    ...(template.divisionSemantics ? { divisionSemantics: template.divisionSemantics } : {}),
    demands: template.demands,
    interactionDemand: template.interactionDemand,
    difficultyBand,
    predictedDifficulty: {
      value: difficultyBand / 4,
      se: learning.generator.provisionalDifficultySE,
      provisional: true,
    },
    contextFamily: template.familyId,
    countVisible: template.countVisible === true,
    ...(answerInCurrency ? { answerInCurrency: true as const } : {}),
    ...(scene.answerLabel ? { answerLabel: scene.answerLabel } : {}),
    contentHash: (hash32(hashInput) >>> 0).toString(16).padStart(8, '0'),
  }
  const construct = constructForTask(inst, isMoney ? currency?.code : undefined)
  if (construct) {
    inst.constructId = construct.constructId
    inst.equivalenceKey = construct.equivalenceKey
  }
  return inst
}

function pickDistractors(
  template: AuthoredTemplate,
  canonicalExpression: string,
  answer: number,
): { value: number; errorModel: string }[] | undefined {
  const gap = learning.generator.numericDistractorMinGap
  const needed = learning.generator.optionCount - 1
  const chosen: { value: number; errorModel: string }[] = []
  const taken = [answer]
  for (const model of template.distractorModels ?? []) {
    if (chosen.length >= needed) break
    for (const candidate of errorModelCandidates(model, canonicalExpression, answer)) {
      if (taken.every((t) => Math.abs(candidate - t) >= gap)) {
        chosen.push({ value: candidate, errorModel: model })
        taken.push(candidate)
        break
      }
    }
  }
  return chosen.length === needed ? chosen : undefined
}
