// A still close-up of the same sculpted animal used in the pen, and of whoever is
// holding it. Each painted face remains a hit target, including on devices
// without a second WebGL context.
import * as THREE from 'three'
import { SVGRenderer } from 'three/addons/renderers/SVGRenderer.js'
import { buildAnimal } from './models/animals'
import { buildKeeper, buildVisitor, type CharacterRig } from './models/characters'
import { buildBench } from './models/decorations'
import { buildHabitatFence } from './models/fences'
import { buildHutch } from './models/buildings'
import { box } from './models/parts'
import { habitatById, holdingBenches, benchPosition } from './layout'
import { P } from './palette'
import { reach } from './reach'
import { sculptGeometry, setSculptDetail, stillFrom, type SculptData } from './sculpt'
import headData from './sculpt/data/head_kid.json'

/** Every triangle here becomes an SVG path, so the whole picture is built from the light models. */
function inLite<T>(build: () => T): T {
  const probe = headData as unknown as SculptData
  const before = sculptGeometry(probe) === sculptGeometry(probe, { detail: 'lite' }) ? 'lite' : 'full'
  setSculptDetail(null, 'lite')
  try {
    return build()
  } finally {
    setSculptDetail(null, before)
  }
}

/**
 * A posed person as a flat group of ordinary meshes. SVG knows nothing of
 * bones, and the hair and hat hang from them, so each part is drawn from a
 * copy standing where the real one would be.
 */
function drawn(person: CharacterRig): { group: THREE.Group; refresh: () => void } {
  const group = new THREE.Group()
  const { body, face } = person.sculpts
  const copies: { from: THREE.Object3D; to: THREE.Object3D; refresh?: () => void }[] = []
  for (const part of [body, face]) {
    const still = stillFrom(part)
    copies.push({ from: part.mesh, to: still.mesh, refresh: still.refresh })
  }
  person.root.traverse((o) => {
    if (o instanceof THREE.Mesh && !(o instanceof THREE.SkinnedMesh)) copies.push({ from: o, to: new THREE.Mesh(o.geometry, o.material) })
  })
  for (const { to } of copies) {
    to.matrixAutoUpdate = false
    group.add(to)
  }
  const refresh = (): void => {
    person.root.updateMatrixWorld(true)
    for (const c of copies) {
      c.refresh?.()
      c.to.matrix.copy(c.from.matrixWorld)
    }
    group.updateMatrixWorld(true)
  }
  return { group, refresh }
}

/** How high a bench's seat is, just in front of its back. */
function seatHeight(bench: THREE.Object3D): number {
  bench.updateMatrixWorld(true)
  const down = new THREE.Raycaster(new THREE.Vector3(0.02, 2, 0.08), new THREE.Vector3(0, -1, 0))
  return down.intersectObject(bench, true)[0]?.point.y ?? 0.49
}

/** Keep only the triangles further back than z: a post in front would stand across the child's lap. */
function onlyBehind(object: THREE.Object3D, z: number): void {
  object.updateMatrixWorld(true)
  const p = new THREE.Vector3()
  object.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const whole = o.geometry as THREE.BufferGeometry
    const at = whole.getAttribute('position')
    const corners = whole.index ? Array.from(whole.index.array) : Array.from({ length: at.count }, (_, i) => i)
    const back = corners.map((i) => p.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).z < z)
    const kept = corners.filter((_, i) => {
      const first = i - (i % 3)
      return back[first] && back[first + 1] && back[first + 2]
    })
    // A copy: the model's own geometry may be shared with the farm.
    o.geometry = whole.clone().setIndex(kept)
  })
}

/** SVG paints back to front by each triangle's middle, which big planks get wrong, so scenery is put in layers. */
function layer(object: THREE.Object3D, order: number): THREE.Object3D {
  object.traverse((o) => { o.renderOrder = order })
  return object
}

export function pettingPortrait(species: string, variant: number, holder?: 'keeper' | number, keeperLook?: unknown) {
  return inLite(() => portrait(species, variant, holder, keeperLook))
}

function portrait(species: string, variant: number, holder?: 'keeper' | number, keeperLook?: unknown) {
  const rig = buildAnimal(species, variant)
  rig.root.rotation.y = -1.08
  rig.root.rotation.x = 0.10
  const scene = new THREE.Scene()
  const sun = new THREE.DirectionalLight(0xfff3da, 0.8)
  sun.position.set(-2, 4, 3)
  scene.add(rig.root, new THREE.AmbientLight(0xceced8), sun)

  let person: { rig: CharacterRig; view: THREE.Group; redraw: () => void } | undefined
  let lap = 0
  if (holder !== undefined) {
    const garden = habitatById.get(holdingBenches[species === 'rabbit' ? 'rabbit' : 'guinea-pig'].habitat)!
    const seat = benchPosition(garden)
    const fence = buildHabitatFence(garden, 'lite')
    fence.position.set(-seat.x, 0, -seat.z)
    onlyBehind(fence, -.4)
    const hutch = buildHutch('lite')
    hutch.position.set(garden.center.x + garden.halfW * .35 - seat.x, 0,
      garden.center.z - garden.halfD * .45 - seat.z)
    hutch.rotation.y = Math.PI + .4
    const bench = buildBench('lite')

    const sitter = holder === 'keeper' ? buildKeeper(keeperLook) : buildVisitor(holder, false)
    const size = sitter.root.scale.y
    // Thighs along the seat, shins hanging: the hip rests a thigh's thickness above the wood.
    const hip = seatHeight(bench) + .078 * size
    sitter.root.position.set(0, hip - sitter.body.position.y * size, -.05)
    for (const leg of [sitter.legL, sitter.legR]) leg.rotation.x = -1.5
    for (const shin of [sitter.shinL, sitter.shinR]) shin.rotation.x = 1.42
    sitter.head.rotation.set(.20, -.06, -.09)
    lap = hip + .06 * size
    const view = drawn(sitter)
    person = { rig: sitter, view: view.group, redraw: view.refresh }
    const rabbit = species === 'rabbit'
    if (rabbit) rig.root.scale.setScalar(.66)
    rig.root.rotation.set(.06, -1.10, 0)
    // A rabbit sits a little to one side, so its ears do not hide a face.
    rig.root.position.set(rabbit ? -.14 : -.05, lap - .01, .17)
    const meadow = box(10, .06, 9, P.meadow, 0, -.04, -2)
    scene.add(layer(meadow, -3), layer(fence, -2), layer(hutch, -2), layer(bench, -1), view.group)
  }
  // SVG knows nothing of bones, so a sculpted animal is drawn from a posed copy.
  const still = rig.sculpt ? stillFrom(rig.sculpt) : null
  if (still && rig.sculpt) {
    rig.sculpt.mesh.visible = false
    rig.root.add(still.mesh)
  }
  const bounds = new THREE.Box3().setFromObject(still?.mesh ?? rig.root, true)
  const size = bounds.getSize(new THREE.Vector3())
  const centre = bounds.getCenter(new THREE.Vector3())
  const held = person !== undefined
  // Held: from the animal's feet to the top of a child's hair, or a grown-up's.
  const height = held ? (holder === 'keeper' ? 1.14 : 1.26) : Math.max(size.y, size.x / 1.5) * 1.17
  const camera = new THREE.OrthographicCamera(-height * .75, height * .75, height / 2, -height / 2, .01, 12)
  if (held) {
    camera.position.set(.22, lap + height * .36 + .30, 1.60)
    camera.lookAt(0, lap + height * .30, 0)
  } else camera.position.set(centre.x, centre.y, 3)
  camera.updateMatrixWorld()
  const renderer = new SVGRenderer()
  renderer.setSize(360, 240)
  renderer.setPrecision(2)
  const el = renderer.domElement
  el.classList.add('la-pet-animal')
  el.setAttribute('aria-hidden', 'true')
  const ray = new THREE.Raycaster()
  const meet = (from: THREE.Vector3, along: THREE.Vector3): THREE.Vector3 | undefined => {
    ray.set(from, along)
    return ray.intersectObject(still?.mesh ?? rig.root, true)[0]?.point
  }
  /** Where a hand coming from the front meets the animal's side. */
  const touch = (x: number, y: number): THREE.Vector3 =>
    new THREE.Vector3(x, y, (meet(new THREE.Vector3(x, y, 3), new THREE.Vector3(0, 0, -1))?.z ?? centre.z) + .012)
  /** Where a hand coming down from above meets its back. */
  const strokeAt = (x: number, lift: number): THREE.Vector3 => {
    const z = centre.z + .03
    return new THREE.Vector3(x, (meet(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0))?.y ?? bounds.max.y) + .022 + lift, z)
  }
  const draw = (happy: boolean, stroke = 0) => {
    if (person) {
      // Both hands cup the animal; a visitor's right hand lifts to stroke along its back.
      const { min, max } = bounds
      const low = min.y + size.y * .26
      reach(person.rig, -1, touch(min.x + size.x * .20, low))
      reach(person.rig, 1, typeof holder !== 'number' ? touch(max.x - size.x * .22, low)
        : strokeAt(centre.x + size.x * (.28 - stroke * .36), .012 * Math.sin(stroke * Math.PI)))
      person.redraw()
    }
    rig.head.rotation.x = happy ? -.20 : 0
    still?.refresh()
    renderer.render(scene, camera)
    el.style.backgroundColor = 'transparent'
  }
  draw(false)

  // The back, where a stroke belongs. A sculpt's body is a bone, so its size
  // is taken from the whole animal.
  const torso = still ? rig.body : rig.body.children[0]!
  const torsoSize = still
    ? size.clone().multiply(new THREE.Vector3(0.62, 0.42, 1))
    : new THREE.Box3().setFromObject(torso, true).getSize(new THREE.Vector3())
  const point = torso.getWorldPosition(new THREE.Vector3())
  point.y += torsoSize.y * .26
  const onBack = (offset: number) => {
    const p = point.clone()
    p.x += torsoSize.x * offset
    p.project(camera)
    return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 }
  }
  const hitAnimal = held ? (x: number, y: number) => {
    ray.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), camera)
    // Fingers resting on the animal are no barrier: a stroke passes over them.
    const hit = ray.intersectObjects(scene.children.filter((o) => o !== person?.view), true)[0]
    for (let obj: THREE.Object3D | null = hit?.object ?? null; obj; obj = obj.parent) {
      if (obj === rig.root) return true
    }
    return false
  } : undefined
  return { el, hitAnimal, start: onBack(-.23), end: onBack(.26), draw }
}
