import { ask, equalGroups, missingPart, parts } from '@core/generator/algebra'
import type { AuthoredTemplate } from '@core/generator/authoring'
import type { VariableDef } from '@core/types'

const n = (name: string, min: number, max: number, step = 1): VariableDef =>
  ({ name, kind: 'integer', min, max, step })
const pence = (name: string, min: number, max: number, step = 1): VariableDef =>
  ({ name, kind: 'minor', min, max, step })

/** A tally is common to every care job. Distinguish the strategy being
 * practised from the related arithmetic fact, even when the answer agrees. */
function derive(
  strategy: string, slug: string, band: number, model: Record<string, string>, unknown: string,
  variables: VariableDef[], constraints: string[], curatedFallbacks: Record<string, number>[],
): AuthoredTemplate {
  const shop = unknown === 'change'
  return {
    templateId: 'derive-' + slug,
    templateVersion: '1.0.0',
    status: 'live',
    minigameId: 'derivation',
    mechanicId: 'derive-' + slug,
    atomSelectors: ['strategy.' + strategy],
    scenarioTags: shop ? ['shop'] : ['feeding', 'water', 'mucking-out', 'egg-collection'],
    representationModes: ['pictorial', 'neutral-manipulative', 'diagram'],
    ...ask(model, unknown),
    variables,
    constraints: [...constraints, unknown + ' == ' + model[unknown]],
    promptPatterns: { [unknown]: { textKey: 'derive.' + slug + '.prompt', iconId: shop ? 'coin' : 'note' } },
    demands: { motor: 1, load: band > 1 ? 2 : 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote: shop
      ? 'Start at the feed price and count up to the visitor’s payment to set aside exact change.'
      : 'The keeper completes a running chart of care jobs using marks from the previous rows.',
    difficultyFeatures: ['operand-magnitude', 'derived-fact'],
    curatedFallbacks, familyId: 'derive-' + slug, baseDifficultyBand: band,
    ...(shop && { itemKind: 'coin', moneySlots: ['price', 'denomPaid'] }),
  }
}

export const derivationTemplates: readonly AuthoredTemplate[] = [
  derive('count-on', 'count-on', 0, parts(), 'total', [
    n('a', 4, 7), n('b', 1, 3), n('total', 5, 10),
  ], [], [
    { a: 6, b: 2, total: 8 }, { a: 7, b: 3, total: 10 },
  ]),
  derive('double', 'double', 1, parts(), 'total', [
    n('a', 2, 9), n('b', 2, 9), n('total', 4, 18),
  ], ['b == a'], [
    { a: 4, b: 4, total: 8 }, { a: 6, b: 6, total: 12 },
  ]),
  // Both directions matter. Always adding one would turn the adjustment
  // into a fixed button sequence, independent of the second row.
  derive('near-double', 'near-double', 1, parts(), 'total', [
    n('a', 3, 9), n('b', 2, 10), n('anchor', 6, 18), n('less', 0, 1), n('total', 5, 19),
  ], ['anchor == a + a', 'b == a + 1 - 2 * less'], [
    { a: 6, b: 7, anchor: 12, less: 0, total: 13 },
    { a: 7, b: 6, anchor: 14, less: 1, total: 13 },
  ]),
  // Ask for the part on the second row. Typing the original sum cannot
  // stand in for partitioning the new marks at the boundary of ten.
  derive('bridge-ten', 'bridge-ten', 2, parts('gap', 'left', 'b'), 'left', [
    n('a', 6, 9), n('b', 5, 9), n('gap', 1, 4), n('left', 1, 8),
  ], ['gap == 10 - a'], [
    { a: 8, b: 5, gap: 2, left: 3 }, { a: 6, b: 8, gap: 4, left: 4 },
  ]),
  derive('bonds.derive-tens', 'tens', 2, missingPart, 'missing', [
    n('capacity', 100, 100), n('strips', 1, 9), n('have', 10, 90, 10), n('missing', 10, 90, 10),
  ], ['have == strips * 10'], [
    { capacity: 100, strips: 6, have: 60, missing: 40 },
    { capacity: 100, strips: 3, have: 30, missing: 70 },
  ]),
  derive('skip-count', 'skip-count', 1, equalGroups(), 'total', [
    n('groups', 3, 6), n('perGroup', 2, 5, 3), n('total', 6, 30),
  ], [], [
    { groups: 4, perGroup: 2, total: 8 }, { groups: 3, perGroup: 5, total: 15 },
  ]),
  derive('mult.distribute', 'distribute', 3, equalGroups(), 'total', [
    n('groups', 6, 9), n('perGroup', 2, 10), n('anchor', 10, 50), n('total', 12, 90),
  ], ['anchor == 5 * perGroup'], [
    { groups: 7, perGroup: 8, anchor: 40, total: 56 },
    { groups: 6, perGroup: 2, anchor: 10, total: 12 },
  ]),
  derive('change.count-up', 'count-up', 2, parts('price', 'change', 'denomPaid'), 'change', [
    pence('price', 45, 95, 10), pence('denomPaid', 100, 100), pence('change', 5, 55, 10),
  ], ['denomPaid > price'], [
    { price: 65, denomPaid: 100, change: 35 }, { price: 85, denomPaid: 100, change: 15 },
  ]),
]
