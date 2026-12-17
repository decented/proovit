/**
 * The brooder's jobs (progression slice 2): bonds to 10, on the ten chicks
 * and the ten-hole chick feeder. Both are kept to the brooder (`onlyAt`), and
 * the brooder uses only these, so nothing about the chicks is posed anywhere
 * else and nothing about another pen is posed here.
 *
 * The numbers are the brooder's own: always ten chicks, always ten holes.
 * What the child sees is exactly what the words say: the frame holds ten,
 * `have` of them filled (chicks under the lamp, holes with feed in).
 * "Ten lots of" and "share between ten" wait for a later slice, once the
 * tens are shown; the brooder only ever poses a bond to 10 for now.
 */

import type { AuthoredTemplate } from '@core/generator/authoring'

const atomSelectors = ['bonds.*', 'strategy.bonds.*', 'addsub.missing.*', 'counting.compose.*']

const representationModes: AuthoredTemplate['representationModes'] = ['neutral-manipulative', 'diagram', 'pictorial']

const variables: AuthoredTemplate['variables'] = [
  { name: 'capacity', kind: 'integer', min: 10, max: 10 },
  { name: 'have', kind: 'integer', min: 1, max: 9 },
  { name: 'missing', kind: 'integer', min: 1, max: 9 },
]

const constraints = ['capacity == 10', 'missing == capacity - have', 'have < capacity', 'have >= 1']
const solution = { missing: 'capacity - have' }

const curatedFallbacks = [
  { capacity: 10, have: 6, missing: 4 },
  { capacity: 10, have: 3, missing: 7 },
  { capacity: 10, have: 8, missing: 2 },
]

export const brooderTemplates: readonly AuthoredTemplate[] = [
  // The headcount: ten chicks, some under the lamp. How many are still out?
  {
    templateId: 'brooder-headcount',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors,
    scenarioTags: ['headcount'],
    minigameId: 'tens-frame',
    representationModes,
    unknownSlots: ['missing'],
    variables,
    constraints,
    promptPatterns: {
      missing: { textKey: 'tasks.brooder.headcount.missing', iconId: 'chicken' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'Every chick back under the lamp before the brooder cools: the keeper counts who is still out.',
    difficultyFeatures: ['missing-addend'],
    curatedFallbacks,
    operandBinding: { a: 'missing', b: 'have', result: 'capacity' },
    solution,
    familyId: 'brooder-headcount',
    baseDifficultyBand: 1,
    speciesPool: ['chick'],
    onlyAt: ['brooder'],
    itemKind: 'chick',
  },

  // The feeder: ten holes, some with feed in. How many more to fill all ten?
  {
    templateId: 'brooder-feeder',
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors,
    scenarioTags: ['feeding'],
    minigameId: 'tens-frame',
    representationModes,
    unknownSlots: ['missing'],
    variables,
    constraints,
    promptPatterns: {
      missing: { textKey: 'tasks.brooder.feeder.missing', iconId: 'feed-bucket' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote:
      'A hole for every chick: fill all ten and nobody is pushed out at breakfast.',
    difficultyFeatures: ['missing-addend'],
    curatedFallbacks,
    operandBinding: { a: 'missing', b: 'have', result: 'capacity' },
    solution,
    familyId: 'brooder-feeder',
    baseDifficultyBand: 1,
    speciesPool: ['chick'],
    onlyAt: ['brooder'],
    itemKind: 'grain-handful',
  },
]
