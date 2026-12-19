/**
 * Extension template registry — one file per minigame added in the minigame
 * variety work, concatenated into the main registry by
 * src/content/templates.ts. Same authoring conventions as the base file;
 * splitting per minigame keeps each file small and separate.
 */

import type { AuthoredTemplate } from '@core/generator/authoring'
import { muckClearingTemplates } from './muck-clearing'
import { basketPlannerTemplates } from './basket-planner'
import { tensFrameTemplates } from './tens-frame'
import { trayTensTemplates } from './tray-tens'
import { steppingStonesTemplates } from './stepping-stones'
import { factTriangleTemplates } from './fact-triangle'
import { balanceScaleTemplates } from './balance-scale'
import { packTemplates } from './packs'
import { brooderTemplates } from './brooder'
import { remainderTemplates } from './remainders'
import { derivationTemplates } from './derivation'
import { bouquetTemplate, gardenTemplate } from './garden'
import { picnicTemplates } from './picnic'

export const extensionTemplates: readonly AuthoredTemplate[] = [
  ...muckClearingTemplates,
  ...basketPlannerTemplates,
  ...tensFrameTemplates,
  ...trayTensTemplates,
  ...steppingStonesTemplates,
  ...factTriangleTemplates,
  ...balanceScaleTemplates,
  ...packTemplates,
  ...brooderTemplates,
  ...remainderTemplates,
  ...picnicTemplates,
  gardenTemplate,
  bouquetTemplate,
  ...derivationTemplates,
]
