/**
 * Task templates for the `pack-shelf` minigame: times-table facts told as
 * packs (progression slice 3, decision N-70). One template per pack in
 * src/content/packs.ts; conventions per src/content/templates.ts header.
 *
 * Every story states the pack size and the number of packs and asks for the
 * total ("A dozen box holds 12 eggs. How many eggs in 7 boxes?"), so the
 * question, the picture (7 identical boxes of 12) and the debrief (7 × 12 =
 * 84) state one relationship in one direction.
 *
 * The pack size is pinned: its range is the one size. A ration or a feed bag
 * has one template per size, told by the animals whose size it is (pools read
 * from the registries in src/content/packs.ts). The number of packs is the
 * other factor. `operandsCommute` lets one template serve a
 * fact whichever way round its id is written: mult.fact.10x12 is twelve
 * trays of ten as well as ten of something holding twelve.
 *
 * Only `mult.fact.*`: these are fact pictures, not concept jobs, so they
 * never enter the first-step small-groups rule (N-63) or the herd guard.
 */

import type { AuthoredTemplate } from '@core/generator/authoring'
import { ask, equalGroups } from '@core/generator/algebra'
import { PACKS, type PackDef } from '../packs'

const MAX_PACKS = 12

const NOTES: Record<PackDef['style'], string> = {
  tray: 'Full trays are how a load travels: the child counts trays, each visibly holding the same number.',
  box: 'Eggs go out in boxes of a fixed size; counting the boxes is counting the eggs.',
  bag: 'Feed arrives in bags of a fixed number of scoops; the bags are the store.',
  ration: 'An animal eats the same ration every day; days of rations are what the feed store must hold.',
  bunch: 'Carrots come tied in bunches of five; the bunches are what the hutch gets.',
  week: 'A hen lays about one egg a day; weeks of laying are rows of seven.',
  trayAndOne: 'A standing order of a tray and one more; the orders are what the stall sends out.',
}

function packTemplate(p: PackDef): AuthoredTemplate {
  const small = Math.min(...p.sizes)
  const big = Math.max(...p.sizes)
  const constraints = ['total == packs * perPack']
  return {
    templateId: p.templateId,
    templateVersion: '1.0.0',
    status: 'live',
    atomSelectors: ['mult.fact.*'],
    scenarioTags: [p.chore],
    minigameId: 'pack-shelf',
    representationModes: ['pictorial', 'animal-manipulative', 'neutral-manipulative'],
    ...ask(equalGroups('packs', 'perPack'), 'total'),
    variables: [
      { name: 'packs', kind: 'integer', min: 2, max: MAX_PACKS },
      { name: 'perPack', kind: 'integer', min: small, max: big },
      { name: 'total', kind: 'integer', min: 2 * small, max: MAX_PACKS * big },
    ],
    constraints,
    promptPatterns: {
      total: { textKey: `tasks.packs.${p.slug}.total`, iconId: p.chore === 'egg-collection' ? 'egg' : p.chore === 'water' ? 'water-drop' : p.chore === 'mucking-out' ? 'broom' : 'feed-bucket' },
    },
    demands: { load: 1 },
    interactionDemand: 'tap',
    intrinsicIntegrationNote: NOTES[p.style],
    difficultyFeatures: ['operand-magnitude'],
    curatedFallbacks: [
      { packs: 3, perPack: small, total: 3 * small },
      { packs: 7, perPack: small, total: 7 * small },
    ],
    ...(p.speciesPool
      ? { speciesPool: p.speciesPool, fallbackSpecies: [p.speciesPool[0]!, p.speciesPool[0]!] }
      : {}),
    familyId: p.templateId,
    baseDifficultyBand: 1,
    ...(p.itemKind ? { itemKind: p.itemKind } : {}),
    operandBinding: { a: 'packs', b: 'perPack', result: 'total' },
    operandsCommute: true,
  }
}

export const packTemplates: readonly AuthoredTemplate[] = PACKS.map(packTemplate)
