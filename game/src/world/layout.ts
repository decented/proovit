/**
 * The farm-park ground plan — pure data + pure geometry helpers.
 * No three.js imports so it stays headlessly testable.
 *
 * Coordinate system: metres, x → east, z → south. The entrance gate sits at
 * the south edge; the barn to the north; habitats flank the central green.
 */

export interface Pt {
  x: number
  z: number
}

export type FenceStyle = 'post-rail' | 'wire' | 'picket' | 'brooder'

export interface HabitatLayout {
  habitatId: string
  speciesId: string
  center: Pt
  /** Half-extent along x. */
  halfW: number
  /** Half-extent along z. */
  halfD: number
  /** Centre of the fence gap (the pen gate) — always on the fence line. */
  gate: Pt
  gateWidth: number
  fenceStyle: FenceStyle
  troughPos: Pt
  /** Where visitors pause to watch this pen (just outside the fence). */
  viewPoint: Pt
}

/** Centre of the dry bay along the trough model's long axis, in model units. */
export const feedBayX = 0.56

export function troughYaw(h: HabitatLayout): number {
  return Math.atan2(h.center.x - h.troughPos.x, h.center.z - h.troughPos.z)
}

export function troughScale(h: HabitatLayout): number {
  return ['goat','sheep','donkey'].includes(h.speciesId) ? 1 : 0.68
}

/** The farm camera follows a fixed bearing. Across that view, a row leaves
 * a separate silhouette for each diner, including the smaller birds. */
export function feedingPlace(h: HabitatLayout, index: number, count: number): { stand: Pt; food: Pt } {
  const pitch = troughScale(h) === 1 ? 1.18 : 0.78
  const halfRow = (count - 1) * pitch / 2
  const rowX = Math.max(h.center.x - h.halfW + 0.85 + halfRow,
    Math.min(h.center.x + h.halfW - 0.85 - halfRow, h.troughPos.x))
  // The pond's diners feed at the bank. Other residents approach from inside their pen.
  const side = h.speciesId === 'duck' ? 1 : Math.sign(h.center.z - h.troughPos.z) || 1
  const panDistance = h.speciesId === 'duck' ? 0.96 : troughScale(h)
  const food = { x: rowX - halfRow + index * pitch, z: h.troughPos.z + side * panDistance }
  const reach = troughScale(h) === 1 ? 0.85 : 0.52
  const approach = h.speciesId === 'duck' ? -side : side
  const stand = clampToHabitat(h, {x:food.x, z:food.z + approach * reach}, 0.5)
  return { stand, food }
}

/** Convert the feeding point into the rotated trough model's coordinates. */
export function feedPanOffset(h: HabitatLayout, index: number, count: number): Pt {
  const {food} = feedingPlace(h,index,count)
  const dx = food.x - h.troughPos.x, dz = food.z - h.troughPos.z
  const yaw = troughYaw(h)
  return {x: Math.cos(yaw)*dx - Math.sin(yaw)*dz, z: Math.sin(yaw)*dx + Math.cos(yaw)*dz}
}

export interface ObstacleCircle {
  x: number
  z: number
  r: number
}

export const GROUND_HALF = 32

export const habitats: readonly HabitatLayout[] = [
  {
    habitatId: 'goat-pen',
    speciesId: 'goat',
    center: { x: -13, z: 4 },
    halfW: 6,
    halfD: 5,
    gate: { x: -7, z: 4 },
    gateWidth: 1.8,
    fenceStyle: 'post-rail',
    troughPos: { x: -16.5, z: 2 },
    viewPoint: { x: -5.6, z: 4 },
  },
  {
    habitatId: 'rabbit-run',
    speciesId: 'rabbit',
    center: { x: 13, z: 2 },
    halfW: 5,
    halfD: 4,
    gate: { x: 8, z: 2 },
    gateWidth: 1.6,
    fenceStyle: 'wire',
    troughPos: { x: 15.5, z: 3.5 },
    viewPoint: { x: 6.6, z: 2 },
  },
  {
    habitatId: 'chicken-coop',
    speciesId: 'chicken',
    center: { x: 10, z: -12 },
    halfW: 4.5,
    halfD: 4,
    gate: { x: 5.5, z: -12 },
    gateWidth: 1.6,
    fenceStyle: 'picket',
    troughPos: { x: 12, z: -9.5 },
    viewPoint: { x: 4.2, z: -12 },
  },
  { habitatId: 'sheep-meadow', speciesId: 'sheep', center: { x: -9, z: 15.3 }, halfW: 4, halfD: 3,
    gate: {x:-5,z:15.3}, gateWidth: 1.9, fenceStyle:'post-rail', troughPos:{x:-10,z:13.6}, viewPoint:{x:-4,z:15.3} },
  { habitatId: 'donkey-paddock', speciesId: 'donkey', center: {x:9,z:11.4}, halfW:4, halfD:3.2,
    gate:{x:5,z:11.4}, gateWidth:1.9, fenceStyle:'post-rail', troughPos:{x:10,z:10}, viewPoint:{x:4,z:11.4} },
  { habitatId: 'guinea-garden', speciesId: 'guinea-pig', center:{x:-15.8,z:-5.35}, halfW:4.3, halfD:2.6,
    gate:{x:-11.5,z:-5.35}, gateWidth:1.6, fenceStyle:'picket', troughPos:{x:-16,z:-6.6}, viewPoint:{x:-10.7,z:-5.35} },
] as const

/**
 * The default pond, moved to the keeper’s chosen meadow on purchase.
 * Its obstacle circle keeps the keeper on the bank while ducks paddle.
 */
export const duckPondLayout: HabitatLayout = {
  habitatId: 'duck-pond',
  speciesId: 'duck',
  center: { x: -17, z: -15 }, // == landmarks.expansionPlot
  halfW: 3,
  halfD: 3,
  gate: { x: -14, z: -15 }, // east edge, toward the barn path
  gateWidth: 1.6,
  fenceStyle: 'post-rail',
  troughPos: { x: -15.05, z: -13.45 },
  viewPoint: { x: -11.8, z: -15 },
}

/**
 * The brooder (progression slice 2): a small pen of its own where the chicks
 * are raised, sharing the hen house's east fence. Like the pond it is not in
 * `habitats`: it has no trough, no mess and no visitors' view, and the scene
 * builds its low wall, lamp, feeder and drinker itself. Its gate faces the
 * play camera, so the keeper sees the brooder with the hen house beside it.
 * `troughPos` is the chick feeder, where the chicks come to eat.
 */
export const brooderLayout: HabitatLayout = {
  habitatId: 'brooder',
  speciesId: 'chick',
  center: { x: 16.9, z: -11.2 },
  halfW: 2.4,
  halfD: 2.2,
  gate: { x: 17.7, z: -9 },
  gateWidth: 1.2,
  fenceStyle: 'brooder',
  troughPos: { x: 18.25, z: -12.55 },
  viewPoint: { x: 17.7, z: -7.7 },
}

/** Where the brooder's own furniture stands, in farm coordinates. */
export const brooderProps = {
  /** The heat lamp's stand. Its shade hangs `lampReach` metres east of it. */
  lamp: { x: 15.75, z: -12.35 },
  lampReach: 0.58,
  drinker: { x: 18.95, z: -10.05 },
} as const

/** The warm spot under the lamp, where chicks huddle and the mother settles. */
export const underLamp: Pt = { x: brooderProps.lamp.x + brooderProps.lampReach, z: brooderProps.lamp.z }

/**
 * The mother hen's hatch in the fence the hen house and the brooder share:
 * raised off the ground with a ramp each side, so only she goes through.
 * `coopSide` and `brooderSide` are the feet of its two ramps.
 */
export const henHatch = {
  at: { x: 14.5, z: -11.35 } as Pt,
  width: 0.5,
  coopSide: { x: 13.85, z: -11.35 } as Pt,
  brooderSide: { x: 15.15, z: -11.35 } as Pt,
} as const

/**
 * The brooder's wall as runs of fence: every side but the one it shares with
 * the hen house (that fence is the hen house's, with the hatch in it), broken
 * at the gate.
 */
export function brooderWallLines(h: HabitatLayout = brooderLayout): Pt[][] {
  const x0 = h.center.x - h.halfW, x1 = h.center.x + h.halfW
  const z0 = h.center.z - h.halfD, z1 = h.center.z + h.halfD
  const half = h.gateWidth / 2
  return [
    [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: h.gate.x + half, z: z1 }],
    [{ x: h.gate.x - half, z: z1 }, { x: x0, z: z1 }],
  ]
}

export const holdingBenches = {
  'guinea-pig': { id: 'guinea-bench', habitat: 'guinea-garden' },
  rabbit: { id: 'rabbit-bench', habitat: 'rabbit-run' },
} as const
export type HeldSpecies = keyof typeof holdingBenches

export function benchPosition(h: HabitatLayout): Pt {
  return { x: h.center.x - 1.1, z: h.center.z + 1.1 }
}

export const habitatById = new Map(habitats.map((h) => [h.habitatId, h]))
export const habitatBySpecies = new Map(habitats.map((h) => [h.speciesId, h]))
// The pond habitat is findable by id/species as soon as ducks exist in a
// save; while locked, no duck animals exist so these entries are inert.
habitatById.set(duckPondLayout.habitatId, duckPondLayout)
habitatBySpecies.set(duckPondLayout.speciesId, duckPondLayout)
habitatById.set(brooderLayout.habitatId, brooderLayout)
habitatBySpecies.set(brooderLayout.speciesId, brooderLayout)
// The cockerel lives with the hens: one hen house, two kinds of bird.
habitatBySpecies.set('cockerel', habitatById.get('chicken-coop')!)

/** Where feet rest: the park is flat, and paths lie just proud of the grass. */
export const FEET_Y = 0.02

/** Buildings, landmarks and the locked expansion plot. */
export const landmarks = {
  gate: { x: 0, z: 24 },
  valueBox: { x: 2.4, z: 23 },
  office: { x: 9, z: 18.5 },
  /** Beside the office and square to it, its awning clear of the roof. */
  eggStall: { x: 5.98, z: 17.84 },
  barn: { x: -4, z: -17 },
  green: { x: 0, z: 6 },
  expansionPlot: { x: -17, z: -15 }, // duck-pond tease: staked rope, sign, dry basin
  expansionPlotRadius: 4.5,
  keeperSpawn: { x: 0, z: 14 },
  /** Where Pip is waiting when a new keeper first arrives, beside keeperSpawn. */
  guideSpawn: { x: 1.8, z: 15.5 },
  /**
   * Where she settles once the tour is done or skipped — near the barn front
   * (the visitor dwell point sits at {-3.5,-13.8}, inside the barn's 3.4m
   * obstacle circle; nudged out to clear it plus body radius) so "I'll be by
   * the barn" is literally true.
   */
  guideHome: { x: -0.4, z: -13.5 },
} as const

/** Decoration slots (fixed vocabulary). */
export const decorationSlots: Record<string, Pt> = {
  'slot-gate': { x: -3.2, z: 21.5 },
  'slot-path-1': { x: 2.6, z: 12 },
  'slot-path-2': { x: -2.8, z: -5 },
  'slot-green': { x: 3.6, z: 6.5 },
  'slot-barn': { x: 1.5, z: -14.5 },
}

export const treePositions: readonly Pt[] = [
  { x: -24, z: 18 },
  { x: -22, z: -4 },
  { x: -25, z: -22 },
  { x: 6, z: -24 },
  { x: 22, z: -18 },
  { x: 24, z: -2 },
  { x: 22, z: 12 },
  { x: 16, z: 22 },
  { x: -14, z: 14 },
] as const

/**
 * Width of every walk path, in metres. Shared by the drawn ribbon
 * (`buildPath`) and by `pathObstacles`, which keeps grass off it — one
 * constant so the two can never drift apart and leave tufts growing through
 * the gravel.
 */
export const PATH_WIDTH = 1.7

// Route junctions are also vertices of the visible gravel. These branches
// are walked in both directions, including the return from the value box.
export const gateApproach: Pt = { x: landmarks.gate.x, z: landmarks.gate.z + 3.2 }
const gateJunction: Pt = { x: 0, z: 22.5 }
const officeJunction: Pt = { x: 0, z: 21 }
const spineMid: Pt = { x: 0, z: 14 }
const green = landmarks.green
const goatPath = [green, { x: -4, z: 4.6 }, { x: -6.4, z: 4 }] as const
const barnPath = [green, { x: -1.5, z: -4 }, { x: -3.5, z: -13.8 }] as const
const coopPath = [barnPath[2], { x: 1, z: -12.6 }, { x: 4.8, z: -12 }] as const
export const rabbitPath = [green, { x: 4, z: 3.6 }, { x: 7.4, z: 2 }] as const
export const officePath = [officeJunction, { x: 5, z: 19.6 }, { x: 7.35, z: 18.95 }] as const
export const paymentPath = [gateJunction, { x: landmarks.valueBox.x - .65, z: gateJunction.z }] as const

export const pasturePaths = {
  sheep: [spineMid, habitatById.get('sheep-meadow')!.viewPoint],
  donkey: [spineMid, habitatById.get('donkey-paddock')!.viewPoint],
  'guinea-pig': [barnPath[1], habitatById.get('guinea-garden')!.viewPoint],
} as const

export const pathPolylines: readonly (readonly Pt[])[] = [
  [gateApproach, gateJunction, officeJunction, spineMid, green],
  goatPath, barnPath, coopPath, rabbitPath, officePath, paymentPath, ...Object.values(pasturePaths),
  [barnPath[2], { x: -8.6, z: -14.4 }, { x: -11.9, z: -15 }],
]

/** Follow each branch out and back using the same vertices as the mesh. */
export const visitorLoop: readonly Pt[] = [
  gateJunction, spineMid, ...goatPath,
  goatPath[1], ...barnPath,
  coopPath[1], coopPath[2], coopPath[1], coopPath[0],
  barnPath[1], ...rabbitPath, rabbitPath[1], green, spineMid, gateJunction,
]

/** Indices into visitorLoop where visitors linger (pen gates + barn front). */
export const visitorDwellIndices: readonly number[] = [4, 8, 10, 16] as const

/** Index of the gate end of the loop — where a leaving visitor is heading. */
export const visitorLoopGateIndex = visitorLoop.length - 1

// ---------------------------------------------------------------------------
// Obstacles (circle approximations for steering avoidance)
// ---------------------------------------------------------------------------

/**
 * Fence perimeter of a habitat as a chain of obstacle circles, skipping the
 * gate gap so keeper/animals can pass through it.
 */
export function fenceObstacles(h: HabitatLayout, spacing = 1.1, radius = 0.55): ObstacleCircle[] {
  const out: ObstacleCircle[] = []
  const x0 = h.center.x - h.halfW
  const x1 = h.center.x + h.halfW
  const z0 = h.center.z - h.halfD
  const z1 = h.center.z + h.halfD
  const gateClear = h.gateWidth / 2 + 0.35
  const sides: readonly (readonly [Pt, Pt])[] = [
    [{ x: x0, z: z0 }, { x: x1, z: z0 }],
    [{ x: x1, z: z0 }, { x: x1, z: z1 }],
    [{ x: x1, z: z1 }, { x: x0, z: z1 }],
    [{ x: x0, z: z1 }, { x: x0, z: z0 }],
  ]
  for (const [a, b] of sides) {
    const dx = b.x - a.x
    const dz = b.z - a.z
    const len = Math.hypot(dx, dz)
    const n = Math.max(1, Math.round(len / spacing))
    for (let i = 0; i <= n; i++) {
      const x = a.x + (dx * i) / n
      const z = a.z + (dz * i) / n
      if (Math.hypot(x - h.gate.x, z - h.gate.z) < gateClear) continue
      out.push({ x, z, r: radius })
    }
  }
  return out
}

/**
 * The walk paths as a chain of circles, in the same idiom as `fenceObstacles`.
 *
 * NOT a steering obstacle — nobody avoids a path, they walk on it. This is for
 * scattering: grass tufts were sown from a plain random spread that knew about
 * fences, trees and buildings but nothing whatever about the paths, so spikes
 * of meadow grew straight up through the gravel.
 */
export function pathObstacles(spacing = 0.8, radius = PATH_WIDTH / 2, lines = pathPolylines): ObstacleCircle[] {
  const out: ObstacleCircle[] = []
  for (const poly of lines) {
    for (let i = 0; i < poly.length - 1; i++) {
      const a = poly[i]!
      const b = poly[i + 1]!
      const dx = b.x - a.x
      const dz = b.z - a.z
      const len = Math.hypot(dx, dz)
      const n = Math.max(1, Math.round(len / spacing))
      for (let j = 0; j <= n; j++) {
        out.push({ x: a.x + (dx * j) / n, z: a.z + (dz * j) / n, r: radius })
      }
    }
  }
  return out
}

/**
 * A solid footprint: circles given in a prop's own frame (x, z, r), turned by
 * the prop's yaw (three.js `rotation.y`) and moved to `at`. Long things get a
 * few circles in a row; a single big one would wall off the ground beside them.
 */
function footprint(at: Pt, yaw: number, parts: readonly (readonly [number, number, number])[]): ObstacleCircle[] {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  return parts.map(([lx, lz, r]) => ({ x: at.x + lx * c + lz * s, z: at.z - lx * s + lz * c, r }))
}

/** Where a pen's own furniture (climbing rock, hutch, coop house) stands. */
export function furniturePlace(h: HabitatLayout): { at: Pt; yaw: number } {
  return {
    at: { x: h.center.x + h.halfW * 0.35, z: h.center.z - h.halfD * 0.45 },
    yaw: Math.PI + 0.4,
  }
}

/** The coop's two nest boxes, against the back rail (turned to face the pen). */
export function nestBoxPlaces(coop: HabitatLayout): Pt[] {
  return ([-2.5, -1.2] as const).map((off) => ({ x: coop.center.x + off, z: coop.center.z + coop.halfD - 1.2 }))
}

/** A hutch is solid, but the guinea garden's only stands once guinea pigs live there. */
export function hutchObstacles(h: HabitatLayout): ObstacleCircle[] {
  const { at, yaw } = furniturePlace(h)
  return footprint(at, yaw, [[0, 0.33, 0.85]])
}

/** The holding bench: a row of small circles along its seat. */
export function benchObstacles(h: HabitatLayout): ObstacleCircle[] {
  return footprint(benchPosition(h), 0, [
    [-0.48, -0.04, 0.28],
    [0, -0.04, 0.28],
    [0.48, -0.04, 0.28],
  ])
}

/** A trough's two ends (it is long and shallow, and faces into its pen). */
export function troughObstacles(h: HabitatLayout): ObstacleCircle[] {
  const k = troughScale(h)
  return footprint(h.troughPos, troughYaw(h), [
    [-0.31 * k, 0, 0.5 * k],
    [0.31 * k, 0, 0.5 * k],
  ])
}

/**
 * Everything a person could not walk through inside and around the pens: the
 * goat's climbing rock, the rabbit hutch, the coop house and its nest boxes,
 * the holding benches and every trough. (The guinea garden's hutch is added by
 * the world once there are guinea pigs; see `hutchObstacles`.)
 */
export function penPropObstacles(pens = habitats): ObstacleCircle[] {
  const out: ObstacleCircle[] = []
  for (const h of pens) {
    out.push(...troughObstacles(h))
    const { at, yaw } = furniturePlace(h)
    if (h.habitatId === 'goat-pen') {
      out.push(...footprint(at, yaw, [[-0.35, 0.21, 0.75], [0.37, 0.21, 0.75], [1.09, 0.21, 0.75]]))
    } else if (h.habitatId === 'rabbit-run') {
      out.push(...hutchObstacles(h))
    } else if (h.habitatId === 'chicken-coop') {
      out.push(...footprint(at, yaw, [[0, -0.1, 0.8], [0, 0.75, 0.8]]))
      for (const nest of nestBoxPlaces(h)) out.push(...footprint(nest, Math.PI, [[-0.16, 0, 0.3], [0.16, 0, 0.3]]))
    }
    if (h.speciesId === 'rabbit' || h.speciesId === 'guinea-pig') out.push(...benchObstacles(h))
  }
  return out
}

/**
 * The brooder: its low wall (all but the side the hen house's fence already
 * walls), its lamp stand, feeder and drinker. The wall runs leave the gate
 * open, so the keeper can reach in.
 */
export function brooderObstacles(): ObstacleCircle[] {
  const out: ObstacleCircle[] = []
  for (const line of brooderWallLines()) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]!, b = line[i]!
      const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 0.9))
      for (let k = 0; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n, r: 0.4 })
    }
  }
  out.push({ x: brooderProps.lamp.x, z: brooderProps.lamp.z, r: 0.3 })
  out.push(...footprint(brooderLayout.troughPos, 0, [[-0.22, 0, 0.22], [0.22, 0, 0.22]]))
  out.push({ x: brooderProps.drinker.x, z: brooderProps.drinker.z, r: 0.2 })
  return out
}

/** The egg stall's counter, once built (it is 1.6m wide, turned a little). */
export function eggStallObstacles(): ObstacleCircle[] {
  return footprint(landmarks.eggStall, 0.3, [[-0.31, 0.1, 0.5], [0.31, 0.1, 0.5]])
}

/**
 * What a shop decoration takes up where it stands. Each is a few circles in its
 * own frame (see `footprint`); anything not listed gets the old 0.7m circle.
 */
export function decorationObstacles(itemId: string, at: Pt, yaw: number): ObstacleCircle[] {
  switch (itemId) {
    case 'dec-bench':
      return footprint(at, yaw, [[-0.48, -0.04, 0.28], [0, -0.04, 0.28], [0.48, -0.04, 0.28]])
    case 'dec-flowerbed':
      return footprint(at, yaw, [[-0.4, 0, 0.5], [0.4, 0, 0.5]])
    case 'dec-scarecrow':
      return footprint(at, yaw, [[0, 0, 0.4]])
    case 'dec-windmill':
      return footprint(at, yaw, [[0, 0.05, 0.8]])
    case 'act-picnic-table':
      return footprint(at, yaw, [[0, 0, 0.75]])
    case 'dec-bunting': // two posts; the line between them hangs overhead
      return footprint(at, yaw, [[-1.4, 0, 0.2], [1.4, 0, 0.2]])
    default:
      return [{ x: at.x, z: at.z, r: 0.7 }]
  }
}

/**
 * The entrance's two wings of fence, either side of the gateway. The keeper (and
 * anyone else) goes in and out through the gap between the gateposts, not
 * through the rails.
 */
export function entranceObstacles(): ObstacleCircle[] {
  const out: ObstacleCircle[] = []
  for (const side of [-1, 1]) {
    for (let dx = 1.9; dx <= 5.1; dx += 0.7) {
      out.push({ x: landmarks.gate.x + side * dx, z: landmarks.gate.z, r: 0.3 })
    }
  }
  return out
}

/** All static steering obstacles: fences, buildings, trees, furniture. */
export function staticObstacles(plan: FarmPlan = fullFarm): ObstacleCircle[] {
  const out: ObstacleCircle[] = []
  for (const h of plan.pens) out.push(...fenceObstacles(h))
  out.push({ x: landmarks.barn.x, z: landmarks.barn.z, r: 3.4 })
  out.push({ x: landmarks.office.x, z: landmarks.office.z, r: 2.1 })
  out.push({ x: landmarks.valueBox.x, z: landmarks.valueBox.z, r: 0.6 })
  if (plan.pond) out.push({
    ...plan.pond.center,
    r: landmarks.expansionPlotRadius,
  })
  for (const t of treePositions) out.push({ x: t.x, z: t.z, r: 0.55 })
  out.push(...penPropObstacles(plan.pens))
  out.push(...entranceObstacles())
  if (plan.chicks) out.push(...brooderObstacles().map(o => ({ ...o, z: o.z + plan.dz })))
  return out
}

/**
 * The props an animal in pen `h` must go round (N-83): whatever solid thing in
 * `scenery` stands inside the pen, so the climbing rock, hutches, coop house,
 * nest boxes, benches, troughs, the brooder's lamp, feeder and drinker, and
 * anything the child has placed there. Not the fence (that is the animals'
 * own chain), and nothing building-sized: the pond's whole basin is one
 * circle round the ducks' own water. The pond's trough is not in the keeper's
 * scenery (the keeper never goes in), so it is added here.
 */
export function propsInside(h: HabitatLayout, scenery: readonly ObstacleCircle[]): ObstacleCircle[] {
  const out = scenery.filter((o) => o.r <= 1.5 && insideHabitat(h, o, 0.05))
  if (h.habitatId === duckPondLayout.habitatId) out.push(...troughObstacles(h))
  return out
}

/** Is a point inside a habitat's fenced rectangle? */
export function insideHabitat(h: HabitatLayout, p: Pt, margin = 0): boolean {
  return (
    Math.abs(p.x - h.center.x) <= h.halfW - margin && Math.abs(p.z - h.center.z) <= h.halfD - margin
  )
}

/** Clamp a point into the habitat's inner area (used for animal wander). */
export function clampToHabitat(h: HabitatLayout, p: Pt, margin = 1): Pt {
  return {
    x: Math.min(h.center.x + h.halfW - margin, Math.max(h.center.x - h.halfW + margin, p.x)),
    z: Math.min(h.center.z + h.halfD - margin, Math.max(h.center.z - h.halfD + margin, p.z)),
  }
}

/**
 * Waypoints for walking to `target`: if the walk crosses a fence line, route
 * via that habitat's gate first (nav-free two-leg walk, architecture §world).
 */
export function routeTo(from: Pt, target: Pt): Pt[] {
  for (const h of [...habitats, brooderLayout]) {
    const fromIn = insideHabitat(h, from, 0.2)
    const targetIn = insideHabitat(h, target, 0.2)
    if (fromIn !== targetIn) {
      const outward = outwardGatePoint(h, 1.0)
      const inward = inwardGatePoint(h, 1.0)
      return fromIn ? [inward, outward, target] : [outward, inward, target]
    }
  }
  return [target]
}

/** A point just outside the habitat gate. */
export function outwardGatePoint(h: HabitatLayout, dist: number): Pt {
  const nx = Math.sign(h.gate.x - h.center.x) * (Math.abs(h.gate.x - h.center.x) >= h.halfW - 0.01 ? 1 : 0)
  const nz = Math.sign(h.gate.z - h.center.z) * (Math.abs(h.gate.z - h.center.z) >= h.halfD - 0.01 ? 1 : 0)
  return { x: h.gate.x + nx * dist, z: h.gate.z + nz * dist }
}

/** A point just inside the habitat gate. */
export function inwardGatePoint(h: HabitatLayout, dist: number): Pt {
  const o = outwardGatePoint(h, dist)
  return { x: h.gate.x * 2 - o.x, z: h.gate.z * 2 - o.z }
}

/** A child picks a meadow. The farm supplies the fence, a gate facing the
 * approach and a connected path. Only these identifiers go into the save. */
interface Meadow {
  id: string
  x: number
  z: number
  fits: readonly string[]
  approach: readonly Pt[]
}

const small = ['sheep', 'donkey', 'guinea-pig']
const large = [...small, 'rabbit', 'duck']
export const meadows: readonly Meadow[] = [
  { id: 'green', x: 13, z: 2, fits: large, approach: [green, rabbitPath[1]] },
  { id: 'brook', x: -17, z: -15, fits: large, approach: [barnPath[2], { x: -8.6, z: -14.4 }] },
  { id: 'oak', x: -9, z: 15.3, fits: small, approach: [spineMid] },
  { id: 'office', x: 9, z: 11.4, fits: small, approach: [spineMid] },
  { id: 'garden', x: -15.8, z: -5.35, fits: ['guinea-pig'], approach: [barnPath[1]] },
  { id: 'hill', x: 14, z: -24, fits: large, approach: [barnPath[2], { x: 2, z: -16 }, { x: 3, z: -21 }] },
  { id: 'sunset', x: -19.5, z: 23.5, fits: large, approach: [officeJunction, { x: -6, z: 21 }] },
  { id: 'sunrise', x: 24, z: 21, fits: large, approach: [officeJunction, { x: 5, z: 22 }, { x: 14, z: 24 }, { x: 18, z: 24 }] },
]

function moved(h: HabitatLayout, centre: Pt): HabitatLayout {
  const flip = Math.sign(h.center.x * centre.x)
  const shift = (p: Pt) => ({ x: centre.x + flip * (p.x - h.center.x), z: centre.z + p.z - h.center.z })
  return { ...h, center: { x: centre.x, z: centre.z }, gate: shift(h.gate),
    troughPos: shift(h.troughPos), viewPoint: shift(h.viewPoint) }
}

export type HomeSites = Readonly<Record<string, string>>

/** Keep enough large meadows free for both the pond and rabbit run. */
export function siteChoices(species: string, sites: HomeSites): string[] {
  if (species === 'chick') return ['near', 'far']
  const used = new Set(Object.entries(sites).filter(([key]) => key !== species).map(([, id]) => id))
  const free = meadows.filter(m => !used.has(m.id))
  const needed = ['duck', 'rabbit'].filter(key => !sites[key]).length
  const reserve = small.includes(species) && free.filter(m => m.fits.includes('duck')).length <= needed + 1
  const choices = free.filter(m => m.fits.includes(species) && !(reserve && m.fits.includes('duck')))
  const original = habitatBySpecies.get(species)
  const preferred = choices.find(m => m.x === original?.center.x && m.z === original.center.z)
  return (preferred ? [preferred, ...choices.filter(m => m !== preferred)] : choices).map(m => m.id)
}

/** One layout per farm. A pre-planner save retains every occupied home. */
export function planFarm(species: readonly string[], choices: HomeSites = {}) {
  const occupied = new Set(species)
  const sites: Record<string, string> = {}
  const pens: HabitatLayout[] = []
  const paths: (readonly Pt[])[] = [pathPolylines[0]!, barnPath, officePath, paymentPath]
  const branches: (readonly Pt[])[] = []
  const all = [...habitats, duckPondLayout]
  // Honour explicit choices before assigning a default to a new arrival.
  for (const h of all) {
    const key = h.speciesId
    if (occupied.has(key) && choices[key] && siteChoices(key, sites).includes(choices[key]!)) sites[key] = choices[key]!
  }
  let pond: HabitatLayout | undefined
  for (const h of all) {
    const key = h.speciesId
    if (!occupied.has(key) && !(key === 'chicken' && occupied.has('cockerel'))) continue
    if (key === 'goat' || key === 'chicken') {
      pens.push(h)
      paths.push(key === 'goat' ? goatPath : coopPath)
      continue
    }
    const site = sites[key] ?? siteChoices(key, sites)[0]
    const meadow = meadows.find(m => m.id === site)
    if (!meadow) continue
    sites[key] = meadow.id
    const pen = moved(h, meadow)
    if (key === 'duck') {
      pond = pen
      pen.viewPoint = outwardGatePoint(pen, 2.2)
    } else pens.push(pen)
    const branch = [...meadow.approach, pen.viewPoint]
    paths.push(branch)
    branches.push(branch)
  }
  // Both positions share the hen house wall, including the hen's little ramp.
  const chicks = occupied.has('chick')
  if (chicks) sites.chick = choices.chick === 'far' ? 'far' : 'near'
  const dz = sites.chick === 'far' ? -2.5 : 0
  const brooder = dz ? moved(brooderLayout, { x: brooderLayout.center.x, z: brooderLayout.center.z + dz }) : brooderLayout
  const shift = (p: Pt) => ({ x:p.x, z:p.z + dz })
  const hatch = { width: henHatch.width, at: shift(henHatch.at),
    coopSide: shift(henHatch.coopSide), brooderSide: shift(henHatch.brooderSide) }
  const fenced = chicks ? [...pens, brooder] : pens
  const homes = pond ? [...fenced, pond] : fenced
  const bySpecies = new Map(homes.map(h => [h.speciesId, h]))
  const coop = bySpecies.get('chicken')
  if (coop) bySpecies.set('cockerel', coop)
  return { sites, pens, fenced, pond, chicks, brooder, dz, hatch, lamp: shift(underLamp), paths, branches,
    bySpecies, byId: new Map(homes.map(h => [h.habitatId, h])) }
}
export type FarmPlan = ReturnType<typeof planFarm>
export const fullFarm = planFarm([...habitatBySpecies.keys()])
