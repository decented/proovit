/**
 * Task templates for the `tray-tens` minigame — conventions per
 * src/content/templates.ts header.
 *
 * PLACE VALUE (the new `place` domain, src/content/atoms.ts §8). Packing
 * bench fiction: items go in trays of ten. Three families, each served in
 * every chore's own fiction (egg-collection / feeding / water / mucking-out):
 *
 *   pack    — place.tens.compose / place.tens.decompose / place.value.2digit
 *             / place.partition.2digit. A raw total is given (decompose:
 *             state trays AND loose together) or trays+loose are given
 *             (compose: state the total).
 *   teens   — place.value.teens. Exactly the pack shape with trays pinned to
 *             one (a teen number is one ten and some ones).
 *   compare — place.compare.2digit. Two packed quantities, labelled by
 *             fixed roles that carry no magnitude hint (mirrors
 *             settle-compare's today/yesterday pattern in
 *             src/content/templates.ts); state the bigger total.
 *
 * All three families share ONE representation set across every chore so the
 * chore/representation parity rule (tests/chore-scenario.test.ts) holds by
 * construction — nobody else authors templates for these atoms.
 */

import type { AuthoredTemplate } from '@core/generator/authoring'

const representationModes: AuthoredTemplate['representationModes'] = [
  'neutral-manipulative',
  'diagram',
  'pictorial',
]

// ---------------------------------------------------------------------------
// pack — place.tens.compose / decompose, place.value.2digit, place.partition.2digit
// ---------------------------------------------------------------------------

const packAtomSelectors = [
  'place.tens.compose',
  'place.tens.decompose',
  'place.value.2digit',
  'place.partition.2digit',
]
const packVariables: AuthoredTemplate['variables'] = [
  { name: 'trays', kind: 'integer', min: 1, max: 9 },
  { name: 'loose', kind: 'integer', min: 0, max: 9 },
  { name: 'total', kind: 'integer', min: 10, max: 99 },
]
const packConstraints = ['total == trays * 10 + loose']
const packSolution = {
  trays: '(total - loose) / 10',
  loose: 'total - trays * 10',
  total: 'trays * 10 + loose',
}
const packFallbacks: readonly Record<string, number>[] = [
  { trays: 3, loose: 4, total: 34 },
  { trays: 5, loose: 0, total: 50 },
  { trays: 7, loose: 9, total: 79 },
]

// ---------------------------------------------------------------------------
// teens — place.value.teens (trays pinned to one)
// ---------------------------------------------------------------------------

const teensVariables: AuthoredTemplate['variables'] = [
  { name: 'trays', kind: 'integer', min: 1, max: 1 },
  { name: 'loose', kind: 'integer', min: 0, max: 9 },
  { name: 'total', kind: 'integer', min: 10, max: 19 },
]
const teensConstraints = ['total == trays * 10 + loose']
const teensSolution = { loose: 'total - trays * 10', total: 'trays * 10 + loose' }
const teensFallbacks: readonly Record<string, number>[] = [
  { trays: 1, loose: 4, total: 14 },
  { trays: 1, loose: 7, total: 17 },
]

// ---------------------------------------------------------------------------
// compare — place.compare.2digit (fixed roles, never numbered by magnitude)
// ---------------------------------------------------------------------------

const compareVariables: AuthoredTemplate['variables'] = [
  { name: 'aTrays', kind: 'integer', min: 1, max: 9 },
  { name: 'aLoose', kind: 'integer', min: 0, max: 9 },
  { name: 'aTotal', kind: 'integer', min: 10, max: 99 },
  { name: 'bTrays', kind: 'integer', min: 1, max: 9 },
  { name: 'bLoose', kind: 'integer', min: 0, max: 9 },
  { name: 'bTotal', kind: 'integer', min: 10, max: 99 },
]
const compareConstraints = [
  'aTotal == aTrays * 10 + aLoose',
  'bTotal == bTrays * 10 + bLoose',
  'aTotal > bTotal',
]
const compareSolution = { aTotal: 'aTrays * 10 + aLoose' }
// N-81: the far crate is the fuller one as often as the near one. The words
// name the near crate first either way; only the asked total moves.
const compareFarConstraints = [
  'aTotal == aTrays * 10 + aLoose',
  'bTotal == bTrays * 10 + bLoose',
  'bTotal > aTotal',
]
const compareFarSolution = { bTotal: 'bTrays * 10 + bLoose' }
const compareFarFallbacks: readonly Record<string, number>[] = [
  { aTrays: 2, aLoose: 9, aTotal: 29, bTrays: 3, bLoose: 4, bTotal: 34 },
  { aTrays: 4, aLoose: 8, aTotal: 48, bTrays: 5, bLoose: 0, bTotal: 50 },
]
const compareFallbacks: readonly Record<string, number>[] = [
  { aTrays: 3, aLoose: 4, aTotal: 34, bTrays: 2, bLoose: 9, bTotal: 29 },
  { aTrays: 5, aLoose: 0, aTotal: 50, bTrays: 4, bLoose: 8, bTotal: 48 },
]

interface ChoreFiction {
  choreTag: 'egg-collection' | 'feeding' | 'water' | 'mucking-out'
  slug: string // 'egg' | 'feed' | 'water' | 'muck'
  itemKind: string
  iconId: string
  packNote: string
  teensNote: string
  compareNote: string
}

const CHORES: readonly ChoreFiction[] = [
  {
    choreTag: 'egg-collection',
    slug: 'egg',
    itemKind: 'egg',
    iconId: 'egg',
    packNote:
      'A tray packed to ten is what travels safely to the shop — loose eggs left over ride in the basket instead.',
    teensNote: 'One full tray is set aside the moment the count passes ten — the rest ride loose.',
    compareNote: 'Knowing which nest holds more is how the fuller box gets carried first.',
  },
  {
    choreTag: 'feeding',
    slug: 'feed',
    itemKind: 'scoop',
    iconId: 'feed-bucket',
    packNote:
      'A bag holds a full ten of scoops — what will not fit stays loose for the next round.',
    teensNote: 'One full bag is set aside the moment the count passes ten — the rest stay loose.',
    compareNote: 'Knowing which batch is bigger is how the store decides what gets topped up.',
  },
  {
    choreTag: 'water',
    slug: 'water',
    // N-17: water carries its own kind — plain 'scoop' is feed, and the
    // water-fiction sweep in tests/container-art.test.ts now pins this.
    itemKind: 'water-scoop',
    iconId: 'water-drop',
    packNote:
      'A crate holds a full ten of cups — what will not fit stays loose for the next round.',
    teensNote: 'One full crate is set aside the moment the count passes ten — the rest stay loose.',
    compareNote: 'Knowing which trough got more is how the round decides where to go next.',
  },
  {
    choreTag: 'mucking-out',
    slug: 'muck',
    itemKind: 'straw-bundle',
    iconId: 'broom',
    packNote:
      'A stack holds a full ten of bundles — what will not fit stays loose by the barn door.',
    teensNote: 'One full stack is set aside the moment the count passes ten — the rest stay loose.',
    compareNote: 'Knowing which heap is bigger is how the barn decides which gets cleared first.',
  },
]

export const trayTensTemplates: readonly AuthoredTemplate[] = CHORES.flatMap((c) => {
  const packFamily = `${c.slug}Pack`
  const teensFamily = `${c.slug}Teens`
  const compareFamily = `${c.slug}Compare`

  const pack: AuthoredTemplate = {
    templateId: `tray-tens-${c.slug}-pack`,
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: packAtomSelectors,
    scenarioTags: [c.choreTag],
    minigameId: 'tray-tens',
    representationModes,
    unknownSlots: ['trays', 'loose', 'total'],
    variables: packVariables,
    constraints: packConstraints,
    promptPatterns: {
      trays: { textKey: `tasks.trayTens.${packFamily}.trays`, iconId: c.iconId },
      loose: { textKey: `tasks.trayTens.${packFamily}.loose`, iconId: c.iconId },
      total: { textKey: `tasks.trayTens.${packFamily}.total`, iconId: c.iconId },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote: c.packNote,
    difficultyFeatures: ['place-value', 'partition'],
    curatedFallbacks: packFallbacks,
    solution: packSolution,
    familyId: `tray-tens-${c.slug}-pack`,
    baseDifficultyBand: 1,
    itemKind: c.itemKind,
  }

  const teens: AuthoredTemplate = {
    templateId: `tray-tens-${c.slug}-teens`,
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['place.value.teens'],
    scenarioTags: [c.choreTag],
    minigameId: 'tray-tens',
    representationModes,
    unknownSlots: ['loose', 'total'],
    variables: teensVariables,
    constraints: teensConstraints,
    promptPatterns: {
      loose: { textKey: `tasks.trayTens.${teensFamily}.loose`, iconId: c.iconId },
      total: { textKey: `tasks.trayTens.${teensFamily}.total`, iconId: c.iconId },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote: c.teensNote,
    difficultyFeatures: ['place-value', 'teens'],
    curatedFallbacks: teensFallbacks,
    solution: teensSolution,
    familyId: `tray-tens-${c.slug}-teens`,
    baseDifficultyBand: 1,
    itemKind: c.itemKind,
  }

  const compare: AuthoredTemplate = {
    templateId: `tray-tens-${c.slug}-compare`,
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['place.compare.2digit'],
    scenarioTags: [c.choreTag],
    minigameId: 'tray-tens',
    representationModes,
    unknownSlots: ['aTotal'],
    variables: compareVariables,
    constraints: compareConstraints,
    promptPatterns: {
      aTotal: { textKey: `tasks.trayTens.${compareFamily}.bigger`, iconId: c.iconId },
    },
    demands: { load: 2 },
    interactionDemand: 'number-entry',
    intrinsicIntegrationNote: c.compareNote,
    difficultyFeatures: ['place-value', 'comparison'],
    curatedFallbacks: compareFallbacks,
    solution: compareSolution,
    familyId: `tray-tens-${c.slug}-compare`,
    baseDifficultyBand: 2,
    itemKind: c.itemKind,
  }

  const compareFar: AuthoredTemplate = {
    ...compare,
    templateId: `tray-tens-${c.slug}-compare-far`,
    unknownSlots: ['bTotal'],
    constraints: compareFarConstraints,
    promptPatterns: {
      bTotal: { textKey: `tasks.trayTens.${compareFamily}.bigger`, iconId: c.iconId },
    },
    curatedFallbacks: compareFarFallbacks,
    solution: compareFarSolution,
  }

  return [pack, teens, compare, compareFar]
})
