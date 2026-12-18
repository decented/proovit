/**
 * Item thumbnails for the fitting room: every shop
 * and wardrobe listing shows the actual item, rendered from the same 3D
 * models the world uses — never hand-drawn stand-ins that could drift.
 *
 * One lazy offscreen renderer and one keeper rig serve every snapshot;
 * costumes are framed as close-ups of the slot they dress (a straw hat on
 * the head reads clearly at 64px), outfits and decorations are framed whole. Results
 * are cached as data-URLs per itemId for the session — models are static
 * data, so reopening the shop costs nothing. Anywhere WebGL is missing the
 * service returns null and callers fall back to the item's icon.
 */

import * as THREE from 'three'
import { feel } from '@tuning/index'
import { createRenderer } from './renderer'
import type { CostumeSlot } from '@core/types'
import { resolveKeeperLook } from '@core/keeperLook'
import { applyKeeperLook, applyKeeperOutfit, buildKeeper, type KeeperRig } from './models/characters'
import { buildDecoration } from './models/decorations'
import { buildAnimal } from './models/animals'
import { releaseSculpts } from './sculpt'

export interface ThumbableItem {
  itemId: string
  category: string
  costumeSlot?: CostumeSlot | undefined
}

interface Studio {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  rig: KeeperRig
}

let studio: Studio | null = null
let studioFailed = false
const cache = new Map<string, string | null>()

function getStudio(): Studio | null {
  if (studioFailed) return null
  if (studio) return studio
  try {
    const px = feel.preview.thumbPx * 2 // rendered at 2× for crispness
    const renderer = createRenderer({ antialias: true, alpha: true })
    renderer.setSize(px, px)
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 30)
    const hemi = new THREE.HemisphereLight(feel.lighting.hemiSky, feel.lighting.hemiGround, feel.lighting.hemiIntensity)
    const sun = new THREE.DirectionalLight(feel.lighting.sunColor, feel.lighting.sunIntensity)
    sun.position.set(2, 4, 3)
    scene.add(hemi, sun)
    const rig = buildKeeper()
    scene.add(rig.root)
    studio = { renderer, scene, camera, rig }
    return studio
  } catch {
    studioFailed = true
    return null
  }
}

const span = (x: number, y0: number, y1: number, z0: number, z1: number): THREE.Box3 =>
  new THREE.Box3(new THREE.Vector3(-x, y0, z0), new THREE.Vector3(x, y1, z1))

/** Stand the camera just far enough back, at this angle and rise, for the box to fill the picture. */
function frame(camera: THREE.PerspectiveCamera, box: THREE.Box3, angle: number, rise: number): void {
  const centre = box.getCenter(new THREE.Vector3())
  const away = new THREE.Vector3(Math.sin(angle), rise, Math.cos(angle)).normalize()
  const corner = new THREE.Vector3()
  let distance = box.getSize(corner).length() * 2
  // Perspective makes the near corners loom, so close in by looking a few times.
  for (let pass = 0; pass < 4; pass++) {
    camera.position.copy(centre).addScaledVector(away, distance)
    camera.lookAt(centre)
    camera.updateMatrixWorld()
    let edge = 0
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera)
      edge = Math.max(edge, Math.abs(corner.x), Math.abs(corner.y))
    }
    distance *= edge / 0.94
  }
}

/** The part of the keeper each slot dresses: what the picture is of. */
function slotBounds(rig: KeeperRig, slot: CostumeSlot): THREE.Box3 {
  if (slot === 'boots') return span(0.15, 0, 0.25, -0.08, 0.16)
  if (slot === 'outfit') return new THREE.Box3().setFromObject(rig.root)
  const worn = slot === 'hat' ? rig.hatAnchor : rig.neckAnchor
  // Nothing worn there (the wardrobe's "everyday" rows): show the hair, or the collar.
  if (worn.children.length) return new THREE.Box3().setFromObject(worn)
  return slot === 'hat' ? new THREE.Box3().setFromObject(rig.hairAnchor) : span(0.17, 0.62, 0.88, -0.1, 0.16)
}

function snapshotCostume(s: Studio, slot: CostumeSlot, itemId: string): string {
  s.rig.root.visible = true
  // Costumes are pictured on the usual keeper, whatever a hair picture left behind.
  s.rig.look = resolveKeeperLook(undefined)
  // An unknown id (the wardrobe's "everyday" rows) simply leaves the slot
  // plain — applyKeeperOutfit ignores ids it has no recipe for.
  applyKeeperOutfit(s.rig, { [slot]: itemId })
  s.rig.root.updateMatrixWorld(true)
  // The same friendly three-quarter angle the big preview starts at, and the
  // slot's own tilt: boots are seen from well above, a hat nearly level.
  const f = feel.preview.thumb[slot]
  frame(s.camera, slotBounds(s.rig, slot), Math.PI / 7, (f.height - f.lookY) / f.dist)
  s.renderer.render(s.scene, s.camera)
  return s.renderer.domElement.toDataURL()
}

function snapshotModel(s: Studio, item: ThumbableItem, rotation: number): string | null {
  const animal = item.category === 'animal'
  const built = animal ? buildAnimal(item.itemId, 0) : buildDecoration(item.itemId)
  if (!built) return null
  if (!animal) built.root.rotation.y = rotation
  s.rig.root.visible = false
  s.scene.add(built.root)
  try {
    const box = new THREE.Box3().setFromObject(built.root)
    frame(s.camera, box, animal ? Math.PI / 3 : Math.PI / 5, animal ? 0.25 : 0.5)
    s.renderer.render(s.scene, s.camera)
    return s.renderer.domElement.toDataURL()
  } finally {
    releaseSculpts(built.root, s.scene)
  }
}

/** Data-URL picture of the item, or null where it can't be rendered. */
export function itemThumbnail(item: ThumbableItem, rotation = 0): string | null {
  const key = `${item.costumeSlot ?? item.category}:${item.itemId}:${rotation}`
  const hit = cache.get(key)
  if (hit !== undefined) return hit
  const s = getStudio()
  let url: string | null = null
  if (s) {
    try {
      url = item.costumeSlot
        ? snapshotCostume(s, item.costumeSlot, item.itemId)
        : snapshotModel(s, item, rotation)
    } catch {
      url = null
    }
  }
  cache.set(key, url)
  return url
}

/**
 * A picture of one hairstyle on a head, in the skin and hair colour the child
 * has chosen so far (N-79): it is the hair they would get, not a diagram.
 */
export function hairThumbnail(styleId: string, look: unknown): string | null {
  const chosen = resolveKeeperLook(look)
  const key = `hair:${styleId}:${chosen.skin}:${chosen.hairColour}`
  const hit = cache.get(key)
  if (hit !== undefined) return hit
  const s = getStudio()
  let url: string | null = null
  if (s) {
    try {
      s.rig.root.visible = true
      applyKeeperOutfit(s.rig, {})
      applyKeeperLook(s.rig, { skin: chosen.skin, hairColour: chosen.hairColour, hairStyle: styleId })
      s.rig.root.updateMatrixWorld(true)
      const hair = new THREE.Box3().setFromObject(s.rig.hairAnchor)
      // The whole head, face and all: the hair is judged against the face it frames.
      const head = new THREE.Box3(
        new THREE.Vector3(Math.min(hair.min.x, -0.2), hair.min.y - 0.12, Math.min(hair.min.z, -0.2)),
        new THREE.Vector3(Math.max(hair.max.x, 0.2), hair.max.y, Math.max(hair.max.z, 0.2)),
      )
      const f = feel.preview.thumb.hat
      frame(s.camera, head, Math.PI / 7, (f.height - f.lookY) / f.dist)
      s.renderer.render(s.scene, s.camera)
      url = s.renderer.domElement.toDataURL()
    } catch {
      url = null
    }
  }
  cache.set(key, url)
  return url
}
