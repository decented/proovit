/**
 * Task templates for the `fact-triangle` minigame — conventions per
 * src/content/templates.ts header.
 *
 * Two families per chore, both driving the SAME triangle shape (a, b,
 * product with product = a * b) but pinned to a different fact domain so
 * `operandBinding` maps correctly onto each (mixing mult.fact and div.fact
 * atom ids under one operandBinding would pin the wrong corner — see
 * src/core/generator/authoring.ts `parseFactOperands`):
 *
 *   fact-triangle-mult-* — product or either factor blank. mult.fact.*
 *                          retrieval (any corner can be the "one blank").
 *   fact-triangle-div-*  — the quotient corner blank, product and divisor
 *                          given. div.fact.* retrieval (the standard
 *                          "product ÷ divisor = ?" framing).
 */

import type { AuthoredTemplate } from '@core/generator/authoring'

const FACT_TRIANGLE_ID = 'fact-triangle' satisfies AuthoredTemplate['minigameId']

interface ChoreFiction {
  chore: 'water' | 'feeding' | 'mucking-out' | 'egg-collection'
  slug: string
  itemKind: string
  iconId: string
}

const CHORE_FICTIONS: readonly ChoreFiction[] = [
  { chore: 'egg-collection', slug: 'eggs', itemKind: 'egg', iconId: 'egg' },
  { chore: 'feeding', slug: 'feeding', itemKind: 'scoop', iconId: 'feed-bucket' },
  { chore: 'water', slug: 'water', itemKind: 'jug', iconId: 'water-drop' },
  { chore: 'mucking-out', slug: 'mucking', itemKind: 'straw-bundle', iconId: 'box' },
]

const multTemplates: AuthoredTemplate[] = CHORE_FICTIONS.map((f) => ({
  templateId: `fact-triangle-mult-${f.slug}`,
  templateVersion: '1.0.0',
  status: 'live',
  atomSelectors: ['mult.fact.*', 'mult.concept.commutativity', 'strategy.skip-count'],
  scenarioTags: [f.chore],
  minigameId: FACT_TRIANGLE_ID,
  representationModes: ['diagram', 'symbolic'],
  unknownSlots: ['product', 'a', 'b'],
  variables: [
    { name: 'a', kind: 'integer', min: 2, max: 12 },
    { name: 'b', kind: 'integer', min: 2, max: 12 },
    { name: 'product', kind: 'integer', min: 4, max: 144 },
  ],
  constraints: ['product == a * b'],
  promptPatterns: {
    product: {
      textKey: `tasks.factTriangle.mult.product.${f.slug}`,
      iconId: f.iconId,
    },
    a: { textKey: `tasks.factTriangle.mult.factorA.${f.slug}`, iconId: f.iconId },
    b: { textKey: `tasks.factTriangle.mult.factorB.${f.slug}`, iconId: f.iconId },
  },
  demands: { load: 1 },
  interactionDemand: 'number-entry',
  intrinsicIntegrationNote:
    'The blank corner the child keys is the fact the barn door needs — filling it is what lets the family be said both ways.',
  difficultyFeatures: ['operand-magnitude', 'unknown-position'],
  curatedFallbacks: [
    { a: 6, b: 7, product: 42 },
    { a: 4, b: 8, product: 32 },
  ],
  solution: { product: 'a * b', a: 'product / b', b: 'product / a' },
  familyId: `fact-triangle-mult-${f.slug}`,
  baseDifficultyBand: 2,
  itemKind: f.itemKind,
  operandBinding: { a: 'a', b: 'b', result: 'product' },
}))

const divTemplates: AuthoredTemplate[] = CHORE_FICTIONS.map((f) => ({
  templateId: `fact-triangle-div-${f.slug}`,
  templateVersion: '1.0.0',
  status: 'live',
  // N-81: a triangle states no sharing or grouping, so it credits neither concept.
  atomSelectors: ['div.fact.*'],
  scenarioTags: [f.chore],
  minigameId: FACT_TRIANGLE_ID,
  representationModes: ['diagram', 'symbolic'],
  unknownSlots: ['a'],
  variables: [
    { name: 'a', kind: 'integer', min: 2, max: 12 },
    { name: 'b', kind: 'integer', min: 2, max: 12 },
    { name: 'product', kind: 'integer', min: 4, max: 144 },
  ],
  constraints: ['product == a * b'],
  promptPatterns: {
    a: { textKey: `tasks.factTriangle.div.quotient.${f.slug}`, iconId: f.iconId },
  },
  demands: { load: 1 },
  interactionDemand: 'number-entry',
  intrinsicIntegrationNote:
    'The quotient the child keys is the same family the multiplication triangle taught — division read straight off it.',
  difficultyFeatures: ['operand-magnitude'],
  curatedFallbacks: [
    { a: 6, b: 7, product: 42 },
    { a: 8, b: 4, product: 32 },
  ],
  solution: { a: 'product / b' },
  familyId: `fact-triangle-div-${f.slug}`,
  baseDifficultyBand: 2,
  itemKind: f.itemKind,
  operandBinding: { a: 'product', b: 'b', result: 'a' },
}))

export const factTriangleTemplates: readonly AuthoredTemplate[] = [...multTemplates, ...divTemplates]
