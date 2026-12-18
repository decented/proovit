/**
 * Minigame registry — data-driven per the contract: adding a minigame is
 * adding an entry here; no engine change. The orchestrator mounts modules
 * from this map against ValidatedTaskInstances.
 */

import type { MinigameRegistry } from './contract';
import { sharingRoomMinigame } from './views/sharing-room';
import { cratePackingMinigame } from './views/crate-packing';
import { eggRoomMinigame } from './views/egg-room';
import { waterSceneMinigame } from './views/water-scene';
import { orderCounterMinigame } from './views/order-counter';
import { countingBenchMinigame } from './views/counting-bench';
import { muckClearingMinigame } from './views/muck-clearing';
import { basketPlannerMinigame } from './views/basket-planner';
import { tensFrameMinigame } from './views/tens-frame';
import { trayTensMinigame } from './views/tray-tens';
import { steppingStonesMinigame } from './views/stepping-stones';
import { factTriangleMinigame } from './views/fact-triangle';
import { balanceScaleMinigame } from './views/balance-scale';
import { derivationMinigame } from './views/derivation';
import { packShelfMinigame } from './views/pack-shelf';

export const minigameRegistry: MinigameRegistry = new Map([
  [sharingRoomMinigame.id, sharingRoomMinigame],
  [cratePackingMinigame.id, cratePackingMinigame],
  [eggRoomMinigame.id, eggRoomMinigame],
  [waterSceneMinigame.id, waterSceneMinigame],
  [orderCounterMinigame.id, orderCounterMinigame],
  [countingBenchMinigame.id, countingBenchMinigame],
  // The newer minigames — seven more surfaces, one entry each.
  [muckClearingMinigame.id, muckClearingMinigame],
  [basketPlannerMinigame.id, basketPlannerMinigame],
  [tensFrameMinigame.id, tensFrameMinigame],
  [trayTensMinigame.id, trayTensMinigame],
  [steppingStonesMinigame.id, steppingStonesMinigame],
  [factTriangleMinigame.id, factTriangleMinigame],
  [balanceScaleMinigame.id, balanceScaleMinigame],
  // Pack pictures for tables up to 12 (progression slice 3, N-70).
  [packShelfMinigame.id, packShelfMinigame],
  [derivationMinigame.id, derivationMinigame],
]);
