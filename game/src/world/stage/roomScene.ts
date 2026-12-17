/**
 * The chore room — a dedicated scene you step into, not props dropped into the
 * farm.
 *
 * Putting chore objects in the live farm meant they depth-sorted against
 * fences, animals and buildings, and whether the task was readable depended on
 * where the keeper happened to be standing. A room fixes that at the root: its
 * own scene, its own fixed camera, its own light, and a solid backdrop. The
 * farm stops rendering while you are in here.
 *
 * It should still feel like the same world — same palette, same hand-made
 * models (`art/rooms.py`) — just a specific place: a corner of the barn, a bench
 * by the coop. It does not have to be geographically exact.
 *
 * The room is the quiet half of the picture. It sits darker and plainer than the
 * pieces, it never moves, and nothing standing about in it looks like anything a
 * job counts.
 */

import * as THREE from 'three'
import { feel } from '@tuning/index'
import { mergeSculpts, sculptMesh, type Placed, type SculptData } from '../sculpt'
import barnLeft from '../sculpt/data/barnLeft.json'
import barnRight from '../sculpt/data/barnRight.json'
import barnWall from '../sculpt/data/barnWall.json'
import benchData from '../sculpt/data/bench.json'
import coopLeft from '../sculpt/data/coopLeft.json'
import coopRight from '../sculpt/data/coopRight.json'
import coopWall from '../sculpt/data/coopWall.json'
import fencePost from '../sculpt/data/fencePost.json'
import fenceRail from '../sculpt/data/fenceRail.json'
import floorBoards from '../sculpt/data/floorBoards.json'
import floorGrass from '../sculpt/data/floorGrass.json'
import floorStraw from '../sculpt/data/floorStraw.json'
import meadowView from '../sculpt/data/meadowView.json'
import penLeft from '../sculpt/data/penLeft.json'
import penRight from '../sculpt/data/penRight.json'

export type RoomStyle = 'barn' | 'coop' | 'pen'

/** Optional refinements to `frameContent`. */
export interface FrameOptions {
  /** How tall the props are above the bench, in metres (default: a generous guess). */
  height?: number
  /**
   * The props' real extents, in world space. Given these, the camera fits the
   * corners of each one instead of one big box round all of them, so a low bench
   * of crates is not framed as if it were a wall, and the view is centred on what
   * is really there.
   */
  boxes?: readonly THREE.Box3[]
  /** How much of the frame the content may fill, 0 to 1 (default 0.9). */
  fill?: number
}

export interface ChoreRoom {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  /** Where props stand. Everything a chore builds goes in here. */
  props: THREE.Group
  resize(width: number, height: number): void
  setWorkInsets?(top: number, bottom: number): void
  /**
   * Frame a patch of the working surface so it fits whatever shape the screen
   * is. Content is laid out along X, and a perspective camera holds its
   * VERTICAL field of view fixed while the horizontal one shrinks with aspect —
   * so on a portrait tablet a fixed camera simply cropped the row away. Call
   * this after laying props out, and again on every resize.
   *
   * `centreZ` is where the middle of the content actually is: props are laid
   * out in front of the bench as well as on it, so assuming they straddle the
   * origin reserved empty room behind the crates and pushed everything down
   * the screen.
   */
  frameContent(halfWidth: number, halfDepth: number, centreZ?: number, centreX?: number, options?: FrameOptions): void
  /**
   * How far back the camera would have to stand to show these props (world-space
   * boxes) at the room's current shape of screen, without touching the room.
   * Smaller means the props come out bigger. Lets a layout be tried out and
   * compared before it is built.
   */
  measureFit?(boxes: readonly THREE.Box3[], fill?: number): number
  dispose(): void
}

const ROOMS = feel.rooms

/** The bench as modelled: half its width and half its depth, before it is stretched to its load. */
const BENCH = { w: 3.6, d: 1.7 }
/** One bay of a wall is this wide; seven of them reach past the edge of any screen. */
const BAY = 4.8
const BAYS = 7
/** As the farm builds it in `models/fences.ts`, a little closer together. */
const FENCE = { spacing: 1.6, rails: [0.44, 0.8] }

const placed = (data: unknown, at: THREE.Matrix4, options?: Placed['options']): Placed => ({ data: data as SculptData, at, options })
const moved = (x: number, y = 0, z = 0): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(x, y, z)

/** What each room is made of. The models' zones are named after the colours in `feel.rooms`. */
const MODELS: Record<RoomStyle, { floor: unknown; left: unknown; right: unknown }> = {
  barn: { floor: floorBoards, left: barnLeft, right: barnRight },
  coop: { floor: floorStraw, left: coopLeft, right: coopRight },
  pen: { floor: floorGrass, left: penLeft, right: penRight },
}

/**
 * What stands behind the bench. It sits at the bench's back edge (placed when
 * the bench is sized) so it shows as a band above the work, not miles away.
 */
function buildBackdrop(style: RoomStyle): THREE.Mesh {
  const tint = ROOMS[style]
  if (style === 'pen') {
    // The farm's own post and rail, with the meadow going away behind it.
    const posts = Array.from({ length: 15 }, (_, i) => (i - 7) * FENCE.spacing)
    return mergeSculpts([
      placed(meadowView, moved(0), { tint }),
      ...posts.map((x) => placed(fencePost, moved(x, 0, 0.1))),
      // A rail is modelled a metre long, so it is stretched from post to post.
      ...posts.flatMap((x) => FENCE.rails.map((y) => placed(fenceRail, moved(x, y, 0.1).scale(new THREE.Vector3(FENCE.spacing, 1, 1))))),
    ])
  }
  const bay = style === 'barn' ? barnWall : coopWall
  return mergeSculpts(Array.from({ length: BAYS }, (_, i) => placed(bay, moved((i - (BAYS - 1) / 2) * BAY), { tint })))
}

export function createChoreRoom(style: RoomStyle): ChoreRoom {
  const scene = new THREE.Scene()
  const colours = ROOMS[style]
  scene.background = new THREE.Color(colours.sky)
  // A short fog keeps the back wall soft, so the room has depth without
  // needing detail the child would only be distracted by.
  const fog = new THREE.Fog(new THREE.Color(colours.sky), 9, 22)

  scene.fog = fog

  // One warm sun plus a hemisphere fill. A touch more sun than fill, so rounded
  // things turn from light to dark and the pieces read as solid.
  const hemi = new THREE.HemisphereLight(0xffffff, 0xa8977a, 1.5)
  const key = new THREE.DirectionalLight(0xfff3dd, 1.75)
  const sunFrom = new THREE.Vector3(-2.6, 7, 3.2)
  key.position.copy(sunFrom)
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.radius = 3
  scene.add(hemi, key, key.target)
  // The room has no say in the graphics setting, so it asks the renderer: short
  // soft shadows on Full, none on Simple. Switching the light itself makes every
  // material follow, even if the setting drops in the middle of a job.
  scene.onBeforeRender = (renderer) => {
    key.castShadow = renderer.shadowMap.enabled
  }

  // Floor: a broad surface so nothing ever floats, plus a working surface the
  // props sit on at a comfortable reading angle.
  const still = (data: unknown): THREE.Mesh => {
    const mesh = sculptMesh(data as SculptData, { tint: colours })
    scene.add(mesh)
    return mesh
  }
  const floor = still(MODELS[style].floor)
  const bench = still(benchData)
  const left = still(MODELS[style].left)
  const right = still(MODELS[style].right)
  const backWall = buildBackdrop(style)
  scene.add(backWall)
  // Shadows are for the work: the room's own would only be noise behind it.
  for (const mesh of [floor, backWall, left, right]) mesh.castShadow = false

  // The close-up camera still uses the room's lighting and work surface.
  for (const object of [hemi, key, floor, bench, backWall, left, right]) object.layers.enable(1)

  /** Stand the wall and the odds and ends round the bench, whatever size it has grown to. */
  function dress(): void {
    backWall.position.z = -BENCH.d * bench.scale.z - 0.7
    const x = BENCH.w * bench.scale.x
    left.position.set(-x - 0.75, 0, backWall.position.z + 1.0)
    right.position.set(x + 0.75, 0, backWall.position.z + 1.0)
  }
  dress()

  /** Centre the shadowed patch on the work, no bigger than it needs to be. */
  function aimSun(centre: THREE.Vector3, reach: number): void {
    key.target.position.set(centre.x, 0.2, centre.z)
    key.position.copy(sunFrom).normalize().multiplyScalar(reach * 2 + 2).add(key.target.position)
    Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: reach * 4 + 4 })
    key.shadow.normalBias = reach * 0.006
    key.shadow.camera.updateProjectionMatrix()
  }

  const props = new THREE.Group()
  props.position.y = 0.22 // stand on the bench
  scene.add(props)

  // Fixed camera, slightly above and in front, looking down at the working
  // surface. It never moves: a stable projection is what keeps the touch
  // targets and the accessibility proxies aligned with what is drawn.
  const VFOV_DEG = 42
  const camera = new THREE.PerspectiveCamera(VFOV_DEG, 1, 0.1, 100)
  const lookTarget = new THREE.Vector3(0, 0.5, 0)
  // Direction the camera sits in, relative to what it is looking at. Fixed:
  // only the distance changes, so the room always reads from the same angle.
  const viewDir = new THREE.Vector3(0, 6.4, 3.7).normalize()
  /** How tall the props standing on the surface are, for the vertical fit. */
  const PROP_HEIGHT = 0.95
  let content: { halfWidth: number; halfDepth: number; height: number; boxes?: readonly THREE.Box3[]; fill: number } = {
    halfWidth: 2.6,
    halfDepth: 1.4,
    height: PROP_HEIGHT,
    fill: 0.9,
  }

  /** How much of the frame the content is allowed to fill (NDC, per axis). */
  let screenHeight = 1
  let topInset = 0
  let bottomInset = 0
  const FILL = 0.9
  const corner = new THREE.Vector3()

  /**
   * Pull the camera back until the working surface fits, and no further.
   *
   * Fitting the content's bounding SPHERE into the tighter field of view — the
   * horizontal one on a portrait tablet — was badly pessimistic twice over: it
   * charged a metre of depth as a metre of screen, when the camera looks down
   * across the surface and foreshortens depth, and it fitted the
   * hypotenuse of width and depth rather than each against its own field. On a
   * portrait screen that put the camera 14m away from a 1.7m bench and the
   * crates came out the size of a fingernail. Estimating it the other way round
   * overshot and pushed the basket off the edge.
   *
   * So it is measured rather than estimated: place the camera, project the
   * eight corners of the content box, and step back until the worst corner sits
   * inside the frame. It converges in a handful of iterations and it cannot be
   * wrong about the projection, because it IS the projection.
   */
  function place(): void {
    const visibleFraction = Math.max(0.22, 1 - (topInset + bottomInset) / screenHeight)
    const vFov = (VFOV_DEG * Math.PI) / 180
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect)
    const { halfWidth: hw, halfDepth: hd, height: propHeight } = content
    if (content.boxes && content.boxes.length > 0) {
      placeTight(content.boxes, content.fill, visibleFraction)
      return
    }

    // Analytic first guess, then refine. Depth is foreshortened by the pitch;
    // prop height is not.
    const cosPitch = Math.hypot(viewDir.x, viewDir.z)
    const halfScreenV = hd * viewDir.y + propHeight * cosPitch * 0.5
    let distance = Math.max(
      hw / Math.tan(hFov / 2) + hd * cosPitch,
      halfScreenV / (visibleFraction * Math.tan(vFov / 2)) + hd * cosPitch,
      1.5,
    )

    for (let pass = 0; pass < 12; pass++) {
      camera.position.copy(lookTarget).addScaledVector(viewDir, distance)
      camera.lookAt(lookTarget)
      camera.updateMatrixWorld()
      camera.updateProjectionMatrix()
      let worst = 0
      for (let i = 0; i < 8; i++) {
        // Props stand ON the bench, so the box runs from the bench top to the
        // tallest prop above it, and its depth is measured from wherever the
        // content's middle is — not from the origin.
        corner.set(
          lookTarget.x + (i & 1 ? hw : -hw),
          props.position.y + (i & 2 ? propHeight : 0),
          lookTarget.z + (i & 4 ? hd : -hd),
        )
        corner.project(camera)
        worst = Math.max(worst, Math.abs(corner.x), Math.abs(corner.y) / visibleFraction)
      }
      if (worst <= FILL) break
      distance *= Math.min(1.6, worst / FILL)
    }

    finish(lookTarget, distance, hd)
  }

  /**
   * The tight fit: project the real corners of every prop, centre the view on
   * where they land and pull back until the worst one touches the fill line.
   * It converges from either side, so a small job is not left floating in a
   * frame sized for a big one.
   */
  function placeTight(boxes: readonly THREE.Box3[], fill: number, visibleFraction: number): void {
    const fit = solveTight(camera, lookTarget, boxes, fill, visibleFraction)
    finish(fit.target, fit.distance, content.halfDepth)
  }

  /**
   * The tight fit itself: project the real corners of every prop, centre the view
   * on where they land and pull back until the worst one touches the fill line.
   * It converges from either side, so a small job is not left floating in a frame
   * sized for a big one. Leaves `cam` standing where it ended up.
   */
  function solveTight(
    cam: THREE.PerspectiveCamera,
    aim: THREE.Vector3,
    boxes: readonly THREE.Box3[],
    fill: number,
    visibleFraction: number,
  ): { target: THREE.Vector3; distance: number } {
    const tanHalf = Math.tan((VFOV_DEG * Math.PI) / 360)
    const sinPitch = viewDir.y
    const target = aim.clone()
    const point = new THREE.Vector3()
    let distance = 8
    for (let pass = 0; pass < 24; pass++) {
      cam.position.copy(target).addScaledVector(viewDir, distance)
      cam.lookAt(target)
      cam.updateMatrixWorld()
      cam.updateProjectionMatrix()
      let maxX = 0
      let minY = Infinity
      let maxY = -Infinity
      for (const box of boxes) {
        for (let i = 0; i < 8; i++) {
          point.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
          point.project(cam)
          maxX = Math.max(maxX, Math.abs(point.x))
          minY = Math.min(minY, point.y)
          maxY = Math.max(maxY, point.y)
        }
      }
      const centreY = (minY + maxY) / 2
      const worst = Math.max(maxX, (maxY - minY) / 2 / visibleFraction)
      if (Math.abs(worst - fill) < 0.004 && Math.abs(centreY) < 0.004) break
      // A point nearer the camera lifts the content up the screen; the other way
      // lowers it. Looking further back brings a too-high content down.
      target.z -= (centreY * distance * tanHalf) / sinPitch
      distance *= Math.min(1.6, Math.max(0.6, worst / fill))
    }
    return { target, distance }
  }

  function finish(target: THREE.Vector3, distance: number, hd: number): void {
    camera.position.copy(target).addScaledVector(viewDir, distance)
    camera.lookAt(target)
    camera.updateMatrixWorld()
    // Map the centre of the bench to the free strip below the question.
    // Keep the inverse in sync for the world's actual tap and drag rays.
    camera.projectionMatrix.elements[9] += (topInset - bottomInset) / screenHeight
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    // Even the largest order stays in front of the backdrop haze.
    fog.near = distance + hd + 1
    fog.far = distance + hd + 14
    aimSun(target, Math.max(content.halfWidth, hd) + 0.4)
  }

  place()

  return {
    scene,
    camera,
    props,
    resize(width: number, height: number): void {
      screenHeight = Math.max(1, height)
      camera.aspect = width / screenHeight
      camera.updateProjectionMatrix()
      place()
    },
    measureFit(boxes: readonly THREE.Box3[], fill = 0.9): number {
      const scratch = camera.clone()
      // The whole screen, never what the shell's bars leave of it: how a bench is
      // arranged must not change when the bars arrive or leave.
      const all = new THREE.Box3()
      for (const box of boxes) all.union(box)
      const aim = lookTarget.clone()
      aim.x = (all.min.x + all.max.x) / 2
      aim.z = (all.min.z + all.max.z) / 2
      return solveTight(scratch, aim, boxes, fill, 1).distance
    },
    setWorkInsets(top: number, bottom: number) {
      if (top === topInset && bottom === bottomInset) return
      topInset = top
      bottomInset = bottom
      place()
    },
    frameContent(halfWidth: number, halfDepth: number, centreZ = 0, centreX = 0, options: FrameOptions = {}): void {
      bench.scale.x = Math.max(bench.scale.x, (Math.abs(centreX) + halfWidth + 0.18) / BENCH.w)
      bench.scale.z = Math.max(bench.scale.z, (Math.abs(centreZ) + halfDepth + 0.18) / BENCH.d)
      dress()
      content = { halfWidth, halfDepth, height: options.height ?? PROP_HEIGHT, boxes: options.boxes, fill: options.fill ?? FILL }
      lookTarget.x = centreX
      lookTarget.z = centreZ
      place()
    },
    dispose(): void {
      // The wall was put together for this room. Every other model is shared
      // with the next room, so it is left alone.
      backWall.geometry.dispose()
      key.dispose()
      scene.clear()
    },
  }
}
