import type { TaskInstance } from './types'

/** Farm materials with dedicated pictures, including species-specific feed. */
export const FARM_PIECES = [
  'carrot-piece',
  'scoop',
  'grain-handful',
  'water-scoop',
  'jug',
  'straw-bundle',
  'bedding-bale',
  'egg',
  'chick',
] as const

// Apply after question selection. Preserve the requested exercise and the
// saved working state, but record the actual objects shown on the farm.
export function withFarmPieces<T extends TaskInstance>(task: T): T {
  const kind = task.scenarioBinding.itemKind
  if (task.representation !== 'neutral-manipulative' || !kind) return task
  if (!(FARM_PIECES as readonly string[]).includes(kind)) return task
  return { ...task, representation: 'animal-manipulative' }
}
