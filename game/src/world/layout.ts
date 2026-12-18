/**
 * The farm-park ground plan — pure data + pure geometry helpers.
 * No three.js imports so it stays headlessly testable.
 *
 * Coordinate system: metres, x → east, z → south. The entrance gate sits at
 * the south edge; the barn to the north; habitats flank the central green.
 */
import { MAX_FARM_PATHS } from '@core/farmLayout'
import type { FarmLayout, PlacedItem } from '@core/types'
import { feel } from '@tuning/index'
import { accessPaths, crosses, distance, lineHits, overlaps, type Footprint } from './layoutGeometry'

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
  /** Centre of the fence gap, or the edge of the bank at the pond. */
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

/** The fence line runs near 27m. Leave room just beyond the entrance gate
 * for the keeper to reach the value box, and keep jobs inside these bounds. */
export function clampKeeper(p: Pt): Pt {
  return {
    x: Math.min(26, Math.max(-26, p.x)),
    z: Math.min(25.2, Math.max(-26, p.z)),
  }
}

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
const pondRadius = 4.5
export const duckPondLayout: HabitatLayout = {
  habitatId: 'duck-pond',
  speciesId: 'duck',
  center: { x: -17, z: -15 }, // == landmarks.expansionPlot
  halfW: 3,
  halfD: 3,
  gate: { x: -17 + pondRadius, z: -15 }, // reachable bank, beyond the ducks' swimming area
  gateWidth: 1.6,
  fenceStyle: 'post-rail',
  troughPos: { x: -15.05, z: -13.45 },
  viewPoint: { x: -17 + pondRadius + 1.2, z: -15 },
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
  expansionPlotRadius: pondRadius,
  keeperSpawn: { x: 0, z: 14 },
  /** Where Pip is waiting when a new keeper first arrives, beside keeperSpawn. */
  guideSpawn: { x: 1.8, z: 15.5 },
  /** Where Pip settles beside the barn once the tour is done or skipped. */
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
export const barnPath = [green, { x: -1.5, z: -4 }, { x: -3.5, z: -12.5 }] as const
const brookApproach = [barnPath[2], { x: -8.6, z: -13 }] as const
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
  [...brookApproach, duckPondLayout.viewPoint],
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
      for (let k = 0; k <= n; k++) {
        const x = a.x + (b.x - a.x) * k / n
        const z = a.z + (b.z - a.z) * k / n
        // Use the post itself at the two ends of this narrow gate. The
        // larger circles along the rails would close the gap to a keeper.
        const post = Math.hypot(x - brooderLayout.gate.x, z - brooderLayout.gate.z) <= brooderLayout.gateWidth / 2 + .01
        out.push({ x, z, r: post ? .2 : .4 })
      }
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
    case 'dec-sweeper':
      return footprint(at, yaw, [[0, 0, .52]])
    case 'dec-bin':
      return footprint(at, yaw, [[0, 0, .44]])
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
  if (plan.chicks) out.push(...brooderObstacles().map(o => ({ x: o.x + plan.dx, z: o.z + plan.dz, r: o.r })))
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

/** The initial home choice stores a meadow name. An explicit centre in
 * the layout takes precedence after the keeper moves that home. */
interface Meadow {
  id: string
  x: number
  z: number
  fits: readonly string[]
  approach: readonly Pt[]
}

const small = ['sheep', 'donkey', 'guinea-pig']
const large = [...small, 'rabbit', 'duck']
const legacyMeadows: readonly Meadow[] = [
  { id: 'green', x: 13, z: 2, fits: large, approach: [green, rabbitPath[1]] },
  { id: 'brook', x: -17, z: -15, fits: large, approach: brookApproach },
  { id: 'oak', x: -9, z: 15.3, fits: small, approach: [spineMid] },
  { id: 'office', x: 9, z: 11.4, fits: small, approach: [spineMid] },
  { id: 'garden', x: -15.8, z: -5.35, fits: ['guinea-pig'], approach: [barnPath[1]] },
  { id: 'hill', x: 14, z: -24, fits: large, approach: [barnPath[2], { x: 2, z: -15 }, { x: 3, z: -21 }, { x: 7.6, z: -21 }] },
  { id: 'sunset', x: -19.5, z: 23.5, fits: large, approach: [officeJunction, { x: -6, z: 21 }] },
  { id: 'sunrise', x: 24, z: 21, fits: large, approach: [officeJunction, { x: 5, z: 22 }, { x: 14, z: 24 }, { x: 17.2, z: 24 }] },
]

function moved(h: HabitatLayout, centre: Pt): HabitatLayout {
  const flip = Math.sign(h.center.x * centre.x)
  const shift = (p: Pt) => ({ x: centre.x + flip * (p.x - h.center.x), z: centre.z + p.z - h.center.z })
  return { ...h, center: { x: centre.x, z: centre.z }, gate: shift(h.gate),
    troughPos: shift(h.troughPos), viewPoint: shift(h.viewPoint) }
}

export type HomeSites = Readonly<Record<string, string>>

/** Keep enough large meadows free for both the pond and rabbit run. */
function legacyChoices(species: string, sites: HomeSites): string[] {
  if (species === 'chick') return ['near', 'far']
  const used = new Set(Object.entries(sites).filter(([key]) => key !== species).map(([, id]) => id))
  const free = legacyMeadows.filter(m => !used.has(m.id))
  const needed = ['duck', 'rabbit'].filter(key => !sites[key]).length
  const reserve = small.includes(species) && free.filter(m => m.fits.includes('duck')).length <= needed + 1
  const choices = free.filter(m => m.fits.includes(species) && !(reserve && m.fits.includes('duck')))
  const original = habitatBySpecies.get(species)
  const preferred = choices.find(m => m.x === original?.center.x && m.z === original.center.z)
  return (preferred ? [preferred, ...choices.filter(m => m !== preferred)] : choices).map(m => m.id)
}

/** New keepers start with the two gates facing one another across the green. */
export function starterLayout(): FarmLayout {
  return { version: 1, homes: { goat: { x: -9, z: 4 }, chicken: { x: 7.5, z: 3 } }, paths: [] }
}

const allHomes = [...habitats, duckPondLayout]
const henHouse = habitatBySpecies.get('chicken')!
const fixedPaths = [pathPolylines[0]!, barnPath, officePath, paymentPath]
const junctions = [officeJunction, spineMid, ...barnPath]
// The compact hen house uses the old rabbit plot. Keep the old plot where
// it always was and offer another close to the green for the new arrivals.
export const meadows: readonly Meadow[] = [
  ...legacyMeadows, { id: 'orchard', x: 9, z: -7.5, fits: large, approach: [barnPath[1]] },
]
const suggestions = new Map(large.map(species => {
  const original = habitatBySpecies.get(species)!.center
  const score = (m: Meadow) => m.x === original.x && m.z === original.z ? 0 : distance(m, green)
  return [species, meadows.filter(m => m.fits.includes(species)).sort((a, b) => score(a) - score(b))]
}))

/**
 * Rebuild from the original model, including on successive moves. Gates
 * face the centre walk. Keep the coop's hatch on its east rail and keep
 * the goat trough on the opposite side from the fixed climbing platform.
 */
export function movedHome(h: HabitatLayout, center: Pt): HabitatLayout {
  const model = habitatById.get(h.habitatId)!
  const shift = (p: Pt) => ({ x: center.x + (p.x - model.center.x), z: center.z + (p.z - model.center.z) })
  const moved = { ...model, center: { x: center.x, z: center.z }, gate: shift(model.gate),
    troughPos: shift(model.troughPos), viewPoint: shift(model.viewPoint) }
  if (model === brooderLayout) return moved
  const direction = model === henHouse || center.x >= 0 ? -1 : 1
  moved.gate.x = center.x + direction * Math.abs(model.gate.x - model.center.x)
  if (model.speciesId !== 'goat' && direction !== Math.sign(model.gate.x - model.center.x)) {
    moved.troughPos.x = center.x - (model.troughPos.x - model.center.x)
  }
  moved.viewPoint = outwardGatePoint(moved, feel.world.muck.shovelFromGateM)
  return moved
}

export function besideCoop(coop: HabitatLayout, site: string): HabitatLayout {
  return movedHome(brooderLayout, {
    x: brooderLayout.center.x + (coop.center.x - henHouse.center.x),
    z: brooderLayout.center.z + (coop.center.z - henHouse.center.z) - (site === 'far' ? 2.5 : 0),
  })
}

/** Both hatches stay possible until the keeper chooses one. These reserved
 * footprints are only for editing. They never create invisible fences. */
function reserveBrooder(homes: HabitatLayout[]): HabitatLayout[] {
  const coop = homes.find(h => h.speciesId === 'chicken')
  return !coop || homes.some(h => h.speciesId === 'chick')
    ? homes : [...homes, besideCoop(coop, 'near'), besideCoop(coop, 'far')]
}

const trees = treePositions.map(p => ({ ...p, r: .55 }))
const buildings: Footprint[] = [
  { ...landmarks.barn, halfW: 3.6, halfD: 3.4 },
  { ...landmarks.office, halfW: 2.45, halfD: 2.45 },
  { ...landmarks.gate, halfW: 5.2, halfD: .4 },
  { ...landmarks.valueBox, r: .6 }, { ...landmarks.eggStall, r: 1 },
  { ...feel.radio.at, r: feel.radio.obstacleRadiusM },
]
const keepFree = [...buildings, { ...landmarks.guideSpawn, r: .65 }, { ...landmarks.guideHome, r: .65 }]
// The strip extends past each joint by a fifth of its width.
const pathEdge = Math.hypot(PATH_WIDTH / 2, PATH_WIDTH * .2)
const fenceClearance = .55 + feel.visitors.pathOffsetM + feel.movement.visitorRadiusM + .02

function ground(h: HabitatLayout): Footprint {
  return h.speciesId === 'duck' ? { ...h.center, r: pondRadius }
    : { ...h.center, halfW: h.halfW, halfD: h.halfD }
}

function itemParts(item: PlacedItem) {
  return decorationObstacles(item.itemId, item, item.rot)
}

/** The route graph is independent of the save order and the current camera.
 * Reserve the entire width of the walking lanes at each fence. */
function routesTo(homes: HabitatLayout[], items: ObstacleCircle[]) {
  const avoid = reserveBrooder(homes).map(h => {
    const o = ground(h)
    if ('r' in o) return o
    const extra = fenceClearance - pathEdge
    return { ...o, halfW: o.halfW + extra, halfD: o.halfD + extra }
  })
  const fixed = [...avoid, ...buildings, ...trees]
  const route = accessPaths(junctions, fixed, pathEdge)
  const aroundItems = accessPaths(junctions, [...fixed, ...items], pathEdge)
  const routes = new Map<string, readonly Pt[]>()
  for (const home of homes) {
    if (home.speciesId === 'chick') continue
    const direct = route(home.viewPoint)
    // Adding a pen may put a long-established bench in the way of its
    // automatic path. Leave every unaffected branch where it was.
    const line = direct && items.some(item => lineHits(direct, item, pathEdge)) ? aroundItems(home.viewPoint) : direct
    if (line) routes.set(home.speciesId, line)
  }
  return routes
}

interface Space {
  homes: HabitatLayout[]
  paths: readonly (readonly Pt[])[]
  items: ObstacleCircle[]
}

function fixedWalks(layout?: FarmLayout) {
  return [...fixedPaths, ...(layout?.paths ?? []).map(line => [line.from, line.to])]
}

function hasHomeEdits(layout?: FarmLayout): boolean {
  return !!layout && Object.keys(layout.homes).length > 0
}

function spaceOn(plan: FarmPlan, items = plan.items): Space {
  const homes = [...plan.byId.values()]
  // The first edit of an old farm widens the viewing spots. Check the
  // approaches the edited plan will actually draw, including at older pens.
  return { homes: reserveBrooder(hasHomeEdits(plan.layout) ? homes : homes.map(h => movedHome(h, h.center))),
    paths: fixedWalks(plan.layout), items: items.flatMap(itemParts) }
}

function accessible(p: Pt) {
  const bounded = clampKeeper(p)
  return bounded.x === p.x && bounded.z === p.z
}

function homeProblem(space: Space, h: HabitatLayout): string | null {
  const shape = ground(h)
  if (!accessible(h.viewPoint)) return 'layout.blocked.edge'
  if (keepFree.some(o => overlaps(o, shape, .5))) return 'layout.blocked.building'
  if (trees.some(o => overlaps(o, shape, .1))) return 'layout.blocked.tree'
  for (const other of space.homes) {
    const next = ground(other)
    if (overlaps(next, shape, 1)) return other.speciesId === 'chick' ? 'layout.blocked.chick' : 'layout.blocked.pen'
    // Leave room for a shovel, the open gate and a visitor at both homes.
    if (overlaps(next, { ...h.viewPoint, r: fenceClearance }) ||
        overlaps(shape, { ...other.viewPoint, r: fenceClearance })) return 'layout.blocked.gate'
  }
  const clearance = 'r' in shape ? pathEdge : fenceClearance
  if (space.paths.some(line => lineHits(line, shape, fixedPaths.includes(line) ? clearance : pathEdge))) return 'layout.blocked.path'
  if (space.items.some(o => overlaps(o, shape, .6) || distance(o, h.viewPoint) < o.r + pathEdge)) return 'layout.blocked.item'
  return null
}

// Keep room for later arrivals without staking out any particular plot.
// At most five homes remain. Try the species with the fewest choices first,
// then test the approaches with all their fences up. Two individually
// accessible homes can close off the only gap to a third.
function roomForArrivals(space: Space): boolean {
  const pending = large.filter(key => !space.homes.some(h => h.speciesId === key))
  if (!pending.length) return true
  const options = pending.map(key => suggestions.get(key)!
    .map(m => ({ site: m.id, home: movedHome(habitatBySpecies.get(key)!, m) }))
    .filter(candidate => !homeProblem(space, candidate.home)))
  options.sort((a, b) => a.length - b.length)
  const chosen = new Set<string>()
  const homes = [...space.homes]
  function fill(index: number): boolean {
    if (index === options.length) return !accessProblem(homes, space.items)
    for (const { site, home } of options[index]!) {
      if (chosen.has(site)) continue
      chosen.add(site)
      homes.push(home)
      if (fill(index + 1)) return true
      homes.pop()
      chosen.delete(site)
    }
    return false
  }
  return fill(0)
}

/** The chicks have a keeper entrance but no public path. Before their
 * arrival, check both possible positions of the brooder independently. */
function broodReachable(homes: HabitatLayout[], items: ObstacleCircle[]): boolean {
  for (const h of homes) {
    if (h.speciesId !== 'chick') continue
    const pens = homes.filter(o => o === h || o.speciesId !== 'chick').map(ground)
    const avoid = [...pens, ...buildings, ...trees, ...items]
    const clearance = .55 + feel.movement.keeperRadiusM
    if (junctions.some(j => !avoid.some(o => crosses(j, h.viewPoint, o, clearance)))) continue
    if (!accessPaths(junctions, avoid, clearance)(h.viewPoint)) return false
  }
  return true
}

function accessProblem(homes: HabitatLayout[], items: ObstacleCircle[]): string | null {
  const routes = routesTo(homes, items)
  if (homes.some(h => h.speciesId !== 'chick' && !routes.has(h.speciesId))) return 'layout.blocked.gate'
  return broodReachable(homes, items) ? null : 'layout.blocked.chick'
}

function movingGroup(plan: FarmPlan, h: HabitatLayout): HabitatLayout[] {
  if (h.speciesId === 'chicken' && plan.chicks) return [h, besideCoop(h, plan.sites.chick!)]
  return reserveBrooder([h])
}

/** An explicit, all-or-nothing edit. Arrange the two starter gates as on a
 * new farm, with the larger homes above the green and smaller ones below.
 * Trying the same short list in order makes grouping repeatable, even
 * after a reload. Test the new footprints together, with the old ones gone. */
export function groupPens(plan: FarmPlan): FarmLayout | null {
  const starter = starterLayout().homes
  const northWest = { x: -9.5, z: -7 }, northEast = { x: 7.5, z: -6.5 }
  const southWest = { x: -7.5, z: 13 }, southEast = { x: 7.5, z: 11.5 }
  const spots: Record<string, Pt[]> = {
    goat: [starter.goat!], chicken: [starter.chicken!],
    rabbit: [northEast, northWest, { x: 14, z: -9 }],
    duck: [northWest, northEast, { x: -14, z: -7.5 }],
    sheep: [southWest, southEast, { x: -8, z: 15.5 }],
    donkey: [southEast, { x: 10.5, z: 12 }, { x: -8, z: 15.5 }],
    'guinea-pig': [southWest, southEast, northWest, northEast, { x: -7.5, z: 20 }, { x: 7, z: -17 }],
  }
  const keys = Object.keys(spots).filter(key => plan.bySpecies.has(key))
  const space: Space = { homes: [], paths: fixedWalks(plan.layout), items: plan.items.flatMap(itemParts) }
  function fit(index: number): boolean {
    const key = keys[index]
    if (!key) return !accessProblem(space.homes, space.items) && roomForArrivals(space)
    for (const center of spots[key]!) {
      const home = movedHome(plan.bySpecies.get(key)!, center)
      const group = movingGroup(plan, home)
      if (group.some(h => homeProblem(space, h))) continue
      space.homes.push(...group)
      if (fit(index + 1)) return true
      space.homes.length -= group.length
    }
    return false
  }
  if (!fit(0)) return null
  if (plan.layout && space.homes.every(h => h.speciesId === 'chick' ||
    distance(h.center, plan.bySpecies.get(h.speciesId)!.center) < .001)) return plan.layout
  const homes = { ...plan.layout?.homes }
  for (const h of space.homes) if (h.speciesId !== 'chick') homes[h.speciesId] = h.center
  return { version: 1, homes, paths: plan.layout?.paths ?? [] }
}

/** The HUD and the click handler use these same checks. A null result
 * means the spot is clear. Otherwise the result is a prompt catalogue key. */
export function moveHomeProblem(plan: FarmPlan, species: string, center: Pt): string | null {
  const current = plan.bySpecies.get(species)
  if (!current || species === 'chick' || species === 'cockerel') return 'layout.blocked.pen'
  // Some older named plots extend beyond the free-placement boundary.
  // Putting the pen back exactly where it was is always a no-op.
  if (distance(current.center, center) < .001) return null
  const space = spaceOn(plan)
  space.homes = space.homes.filter(h => h.speciesId !== species && !(species === 'chicken' && h.speciesId === 'chick'))
  const group = movingGroup(plan, movedHome(current, center))
  for (const h of group) {
    const shape = ground(h)
    const w = 'r' in shape ? shape.r : shape.halfW, d = 'r' in shape ? shape.r : shape.halfD
    if (Math.abs(shape.x) + w > 26.5 || shape.z + d > 25.7 || shape.z - d < -26.5) return 'layout.blocked.edge'
    const problem = homeProblem(space, h)
    if (problem) return h.speciesId === 'chick' ? 'layout.blocked.chick' : problem
  }
  space.homes.push(...group)
  return accessProblem(space.homes, space.items) ?? (roomForArrivals(space) ? null : 'layout.blocked.space')
}

export function pathProblem(plan: FarmPlan, from: Pt, to?: Pt): string | null {
  if ((plan.layout?.paths.length ?? 0) >= MAX_FARM_PATHS) return 'layout.blocked.limit'
  const end = to ?? from
  if (!accessible(from) || !accessible(end)) return 'layout.blocked.edge'
  if (to && distance(from, to) < .75) return 'layout.blocked.short'
  const hits = (shape: Footprint) => crosses(from, end, shape, pathEdge)
  if (buildings.some(hits)) return 'layout.blocked.building'
  if (trees.some(hits)) return 'layout.blocked.tree'
  const space = spaceOn(plan)
  for (const h of space.homes) {
    if (hits(ground(h))) return h.speciesId === 'chick' ? 'layout.blocked.chick' : 'layout.blocked.pen'
  }
  if (space.items.some(hits)) return 'layout.blocked.item'
  if (!to) return null
  // A path can join two walks or cross them. A stroke tracing existing
  // gravel (even across several adjoining sections) adds nothing.
  const gravel = (p: Pt) => plan.paths.some(line => lineHits(line, { ...p, r: .3 }, 0))
  if (gravel(from) && gravel(to)) {
    const count = Math.ceil(distance(from, to) / .5)
    let covered = true
    for (let i = 1; i < count && covered; i++) {
      covered = gravel({ x: from.x + (to.x - from.x) * i / count, z: from.z + (to.z - from.z) * i / count })
    }
    if (covered) return 'layout.blocked.same'
  }
  space.paths = [...space.paths, [from, to]]
  return roomForArrivals(space) ? null : 'layout.blocked.space'
}

export function itemProblem(plan: FarmPlan, item: PlacedItem): string | null {
  if (!Number.isFinite(item.rot) || !accessible(item)) return 'layout.blocked.edge'
  const parts = itemParts(item)
  const others = plan.items.filter(it => it.instanceId !== item.instanceId)
  const space = spaceOn(plan, others)
  if (others.some(it => distance(it, item) < feel.placement.minItemSpacingM)) return 'layout.blocked.item'
  for (const part of parts) {
    if (!accessible(part)) return 'layout.blocked.edge'
    const hits = (o: Footprint) => overlaps(part, o, .2)
    if (keepFree.some(hits)) return 'layout.blocked.building'
    if (trees.some(hits)) return 'layout.blocked.tree'
    for (const h of space.homes) {
      if (overlaps(part, ground(h), .6)) return h.speciesId === 'chick' ? 'layout.blocked.chick' : 'layout.blocked.pen'
      if (distance(part, h.viewPoint) < part.r + pathEdge) return 'layout.blocked.gate'
    }
    if (plan.paths.some(line => lineHits(line, part, pathEdge))) return 'layout.blocked.path'
    if (space.items.some(hits)) return 'layout.blocked.item'
  }
  space.items.push(...parts)
  if (!broodReachable(space.homes, space.items)) return 'layout.blocked.chick'
  if (roomForArrivals(space)) return null
  // Older keepers could decorate every meadow. Let syncWorld move a
  // displaced item to clear grass even if other meadows are still full.
  const relocating = others.length !== plan.items.length
  if (relocating && !hasHomeEdits(plan.layout) && !roomForArrivals(spaceOn(plan))) return null
  return 'layout.blocked.space'
}

/** Build only the homes which have a site or an explicit saved position. */
function occupiedHomes(occupied: Set<string>, sites: HomeSites, layout?: FarmLayout): HabitatLayout[] {
  const homes: HabitatLayout[] = []
  for (const h of allHomes) {
    const key = h.speciesId
    if (!occupied.has(key) && !(key === 'chicken' && occupied.has('cockerel'))) continue
    const meadow = meadows.find(m => m.id === sites[key])
    const center = layout?.homes[key] ?? meadow ?? (key === 'chicken' || key === 'goat' ? h.center : undefined)
    if (center) homes.push(layout ? movedHome(h, center) : meadow ? moved(h, meadow) : h)
  }
  return homes
}

/** A moved home frees its former plot. Check the real footprints, including
 * player paths and placed items. Keep the familiar names and suggestions. */
export function siteChoices(species: string, sites: HomeSites, layout?: FarmLayout, items: readonly PlacedItem[] = []): string[] {
  if ((!layout && !items.length) || species === 'chick') return legacyChoices(species, sites)
  const model = habitatBySpecies.get(species)
  if (!model || !large.includes(species)) return []
  const occupied = new Set(['goat', 'chicken', ...Object.keys(sites), ...Object.keys(layout?.homes ?? {})])
  occupied.delete(species)
  const homes = occupiedHomes(occupied, sites, layout ?? { version: 1, homes: {}, paths: [] })
  if (sites.chick) homes.push(besideCoop(homes.find(h => h.speciesId === 'chicken')!, sites.chick))
  const space: Space = { homes: reserveBrooder(homes), paths: fixedWalks(layout), items: items.flatMap(itemParts) }
  const available = (area: Space) => suggestions.get(species)!.filter(m => {
    const h = movedHome(model, m)
    if (homeProblem(area, h)) return false
    const next = [...area.homes, h]
    return !accessProblem(next, area.items) && roomForArrivals({ ...area, homes: next })
  })
  let choices = available(space)
  if (!choices.length && items.length && !hasHomeEdits(layout)) {
    // Older farms did not reserve future plots. Keep existing paths and
    // homes fixed. Prefer a clear plot today, moving an item only if needed.
    const plots = available({ ...space, items: [] })
    const clear = plots.filter(m => !homeProblem(space, movedHome(model, m)))
    choices = clear.length ? clear : plots
  }
  return choices.map(m => m.id)
}

/** One layout per farm. Without a layout, retain the original pen positions
 * and hand-drawn approaches. A move changes only the saved centre. */
export function planFarm(species: readonly string[], choices: HomeSites = {}, layout?: FarmLayout, items: readonly PlacedItem[] = []) {
  const occupied = new Set(species)
  const sites: Record<string, string> = {}
  const chicks = occupied.has('chick')
  if (chicks) sites.chick = choices.chick === 'far' ? 'far' : 'near'
  const edited = hasHomeEdits(layout)
  const parts = items.flatMap(itemParts)
  const placed = edited ? occupiedHomes(occupied, {}, layout) : []
  const hens = placed.find(h => h.speciesId === 'chicken')
  if (chicks && hens) placed.push(besideCoop(hens, sites.chick!))
  const space = { homes: reserveBrooder(placed), paths: fixedWalks(layout), items: parts }
  // Honour explicit choices before assigning a default to a new arrival.
  for (const h of allHomes) {
    const key = h.speciesId
    const site = choices[key]
    if (!occupied.has(key) || !site) continue
    const meadow = (edited ? meadows : legacyMeadows).find(m => m.id === site && m.fits.includes(key))
    if (!meadow) continue
    if (!edited) {
      // The old suggestion rule kept a spare meadow. Applying it again in
      // species order could overwrite an already chosen, valid plot.
      if (Object.values(sites).includes(site)) continue
      const shape = ground(moved(h, meadow))
      if (layout?.paths.some(p => crosses(p.from, p.to, shape, pathEdge))) continue
      sites[key] = site
      continue
    }
    // A reserved site may have been occupied by a move since it was
    // chosen. A home already moved off its site leaves that plot free.
    if (!layout?.homes[key]) {
      const home = movedHome(h, meadow)
      if (homeProblem(space, home)) continue
      space.homes.push(home)
    }
    sites[key] = site
  }
  for (const { speciesId: key } of allHomes) {
    if (!occupied.has(key) || sites[key] || layout?.homes[key] || key === 'chicken' || key === 'goat') continue
    const site = siteChoices(key, sites, layout, items)[0]
    if (site) sites[key] = site
  }
  const built = occupiedHomes(occupied, sites, edited ? layout : undefined)
  const pens = built.filter(h => h.speciesId !== 'duck')
  const pond = built.find(h => h.speciesId === 'duck')
  const coop = pens.find(h => h.speciesId === 'chicken')
  const brooder = besideCoop(coop ?? henHouse, sites.chick ?? 'near')
  const dx = brooder.center.x - brooderLayout.center.x, dz = brooder.center.z - brooderLayout.center.z
  const shift = (p: Pt) => ({ x:p.x + dx, z:p.z + dz })
  const hatch = { width: henHatch.width, at: shift(henHatch.at),
    coopSide: shift(henHatch.coopSide), brooderSide: shift(henHatch.brooderSide) }
  const fenced = chicks ? [...pens, brooder] : pens
  const homes = pond ? [...fenced, pond] : fenced
  const bySpecies = new Map(homes.map(h => [h.speciesId, h]))
  if (coop) bySpecies.set('cockerel', coop)
  const paths: (readonly Pt[])[] = [...fixedPaths]
  const branches: (readonly Pt[])[] = []
  const homePaths = edited ? routesTo(homes, parts) : new Map<string, readonly Pt[]>()
  let detours: ReturnType<typeof routesTo> | undefined
  for (const h of built) {
    const key = h.speciesId
    if (!edited) {
      const meadow = meadows.find(m => m.id === sites[key])
      const original = meadow ? [...meadow.approach, h.viewPoint] : key === 'goat' ? goatPath : coopPath
      // Adding the first player path to an older save should leave every
      // original approach in place unless the way is actually blocked.
      if (parts.some(item => lineHits(original, item, pathEdge))) {
        detours ??= routesTo(homes.map(home => movedHome(home, home.center)), parts)
        homePaths.set(key, detours.get(key) ?? original)
      } else homePaths.set(key, original)
    }
    const line = homePaths.get(key)
    if (!line) continue
    paths.push(line)
    if (key !== 'chicken' && key !== 'goat') branches.push(line)
  }
  for (const path of layout?.paths ?? []) {
    if (distance(path.from, path.to) > 0) paths.push([path.from, path.to])
  }
  return { sites, layout, items, pens, fenced, pond, chicks, brooder, dx, dz, hatch, lamp: shift(underLamp),
    paths, branches, homePaths, bySpecies, byId: new Map(homes.map(h => [h.habitatId, h])) }
}
export type FarmPlan = ReturnType<typeof planFarm>
export const fullFarm = planFarm([...habitatBySpecies.keys()])
