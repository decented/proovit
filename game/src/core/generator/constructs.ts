/** Public bridge between a world-independent question and a playable mission. */
import { createRng } from '@core/rng'
import type { InteractionDemand, Representation, StringKey, TaskIntent, ValidatedTaskInstance } from '@core/types'
import type { AuthoredTemplate } from './authoring'
import { assembleTask, givenSlots } from './builder'
import { quantityContext } from './constraints'
import { constructForAtom, solutionModel, type MathsConstruct } from './relations'
import { mintValidated, validateTask } from './validator'

export { constructForAtom, constructForTask, type ConstructId, type ConstructOptions, type MathsConstruct } from './relations'

export interface WorldBinding {
  worldId: string
  /** Identifies the interaction. An art or wording change keeps this id. */
  mechanicId: string
  templateId: string
  promptTextKey: StringKey
  iconId: string
  itemKind: string
  containerKind?: string
  locationId?: string
  representation?: Representation
  interactionDemand?: InteractionDemand
}

export interface WorldTaskRequest {
  construct: MathsConstruct
  intent: TaskIntent
  seed: number
  binding: WorldBinding
  resolveString?: (key: StringKey) => string
  generatorBuild?: string
}

/**
 * The mission supplies a surface, not a key or a solver. Rebuild the
 * mathematical binding from the requested atom, even when resuming a draft.
 * No farm snapshot, animal registry or placeholder currency is required.
 */
export function worldTask({
  construct, intent, seed, binding, resolveString, generatorBuild = 'world-mission-v1',
}: WorldTaskRequest): ValidatedTaskInstance | null {
  const { worldId, mechanicId, templateId, promptTextKey, iconId, itemKind, containerKind, locationId } = binding
  if ([worldId, mechanicId, templateId, promptTextKey, iconId, itemKind].some(s => !s?.trim())) return null
  const replay = constructForAtom(intent.atomId, seed, {
    division: construct.divisionSemantics, variables: construct.variables,
  })
  if (!replay || replay.constructId === 'money' ||
      replay.constructId !== construct.constructId || replay.unknownSlot !== construct.unknownSlot ||
      replay.equivalenceKey !== construct.equivalenceKey || replay.divisionSemantics !== construct.divisionSemantics ||
      replay.canonicalAnswer !== construct.canonicalAnswer || replay.canonicalExpression !== construct.canonicalExpression ||
      Object.keys(replay.variables).length !== Object.keys(construct.variables).length) return null

  const { constructId, variables, unknownSlot } = replay
  const expression = solutionModel(constructId)
  const target = binding.representation ?? intent.targetRepresentation
  const representation = target === 'animal-manipulative' ? 'neutral-manipulative' : target
  const template: AuthoredTemplate = {
    templateId,
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: [intent.atomId],
    scenarioTags: [worldId],
    familyId: `${worldId}:${mechanicId}`,
    minigameId: 'world-mission',
    itemKind, containerKind,
    representationModes: [representation],
    unknownSlots: [unknownSlot],
    // As for an embedded purchase, the exact quantities are already chosen.
    variables: Object.entries(variables).map(([name, n]) => ({ name, kind: 'integer', min: n, max: n })),
    constraints: constructId === 'count' ? [] : [`${unknownSlot} == ${expression}`],
    solution: { [unknownSlot]: expression },
    promptPatterns: { [unknownSlot]: { textKey: promptTextKey, iconId } },
    countVisible: constructId === 'count',
    divisionSemantics: replay.divisionSemantics,
    interactionDemand: binding.interactionDemand ?? 'tap',
    demands: { motor: 1, load: 1 },
    intrinsicIntegrationNote: `${worldId} / ${mechanicId} uses the solved ${unknownSlot}.`,
    baseDifficultyBand: constructId === 'count' ? 0 : 1,
    difficultyFeatures: ['operand-magnitude', 'unknown-position'],
    curatedFallbacks: [variables],
  }
  const promptSlots = givenSlots(template, variables, unknownSlot)
  const text = resolveString?.(promptTextKey)
  if (resolveString && (!text?.trim() || text === promptTextKey || /[0-9]/.test(text) ||
      [...text.matchAll(/\{(\w+)\}/g)].some(m => !Object.hasOwn(promptSlots, m[1]!)))) return null
  const expectedCounts = missionCounts(replay, binding)
  const task = assembleTask(template, seed, intent, unknownSlot, variables, generatorBuild, createRng(seed), {
    worldId, mechanicId, hashContext: { worldId, mechanicId },
    promptSlots,
    scenarioBinding: { itemKind, containerKind, locationId, onScreenCounts: { ...expectedCounts } },
  })
  if (!task || task.equivalenceKey !== replay.equivalenceKey) return null
  const result = validateTask(task, template, {
    context: quantityContext(template), expectedCounts, resolveString,
  })
  return result.ok ? mintValidated(task, result) : null
}

/** Count the initial pieces, never reveal a hidden result as a scene count. */
function missionCounts({ variables: v, unknownSlot, constructId }: MathsConstruct, binding: WorldBinding): Record<string, number> {
  const counts: Record<string, number> = {}
  const initial = v.have ?? v.start ?? v.quantity ?? v.total
  if (initial !== undefined && (unknownSlot !== 'total' || constructId === 'count')) {
    counts[binding.itemKind] = initial
  }
  if (binding.containerKind && unknownSlot !== 'groups' && v.groups !== undefined) {
    counts[binding.containerKind] = v.groups
  }
  return counts
}
