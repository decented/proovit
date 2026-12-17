/**
 * Grid stage — an egg tray, for arrays.
 *
 * Arrays are not units-into-containers: the structure IS the answer, so the
 * child builds a rectangle rather than filling something to a capacity. This
 * needs its own stage, but it shares the room, the camera, the feel constants
 * and the focus-proxy contract with the packing stage.
 *
 * Like the packing stage, it knows nothing about mathematics — only cells,
 * whether they hold an egg, and a lid.
 */

import * as THREE from 'three'
import type { StageInspection } from './types'
import { feel } from '@tuning/index'
import { mat, P } from '../palette'
import { mergeSculpts, type Placed, type SculptData } from '../sculpt'
import trayCell from '../sculpt/data/trayCell.json'
import trayCorner from '../sculpt/data/trayCorner.json'
import trayCup from '../sculpt/data/trayCup.json'
import trayLid from '../sculpt/data/trayLid.json'
import trayPull from '../sculpt/data/trayPull.json'
import trayRim from '../sculpt/data/trayRim.json'
import { buildPieceMesh, isPieceKind, UNIT_R } from './pieceArt'
import { Handling, handlingClassFor } from './handling'
import type { ChoreRoom } from './roomScene'
import { Director, PF, easeInOut, easeOut, visibleSpan } from './payoff'
import { HenScene } from './payoffScenes'

const CELL = 0.5
const EGG_R = 0.14
/** The tray draws pieces larger than the packing stage: its cells are bigger. */
const GRID_SCALE = EGG_R / UNIT_R

export interface GridLayout {
  rows: number
  cols: number
  lidId: string
  /** Moulded cups in the tray announce the row length, so they are gated. */
  showCups: boolean
  /**
   * What each filled cell holds, drawn as itself (decision N-10: the props
   * follow the words). Defaults to 'egg' — the tray's original and still
   * most common fiction — so callers that never set it keep behaving exactly
   * as before.
   */
  kind?: string
}

/** A finish for the egg room: the tray gets its lid, bounces once and a hen pops up behind it. */
export type GridPayoff = { kind: 'hen'; modelId: string; voice?: string }

export type GridEventName = 'toggled' | 'lid' | 'stable'

export interface GridEventPayload {
  row?: number
  col?: number
  filled?: boolean
  via?: 'pointer' | 'external'
}

/**
 * The item a filled cell holds, drawn as itself rather than always as an
 * egg. Egg keeps its original elongated silhouette (`aspectY` 1.25, stashed
 * on the mesh so the placement tween and reduced-motion paths can stay
 * shape-agnostic); every other kind is a plain simple mesh scaled evenly.
 */
export function buildCellItem(kind: string | undefined): THREE.Mesh {
  const k = kind ?? 'egg'
  if (isPieceKind(k)) {
    // The tray draws a piece a little larger than the packing stage does; the
    // scale is baked into the (shared) geometry so the placement tween can stay
    // shape-agnostic. The egg keeps its original silhouette: a plain sphere
    // stretched on the mesh (`aspectY` 1.25).
    const item = buildPieceMesh(k, k === 'egg'
      ? { scale: EGG_R / (UNIT_R * 0.92), eggAspectOnMesh: true }
      : { scale: GRID_SCALE })
    item.userData.aspectY = k === 'egg' ? 1.25 : 1
    return item
  }
  // Anything not otherwise named: a plain wooden block.
  const block = new THREE.Mesh(
    new THREE.BoxGeometry(EGG_R * 1.7, EGG_R * 1.3, EGG_R * 1.7),
    mat(P.woodLight),
  )
  block.userData.aspectY = 1
  return block
}

const piece = (data: unknown, at: THREE.Matrix4): Placed => ({ data: data as SculptData, at })

/** The tray's rolled edge, `w` by `d` inside, with a nub at each corner to stack another on. */
function trayEdge(w: number, d: number): Placed[] {
  const x = (w + 0.08) / 2
  const z = (d + 0.08) / 2
  const along = new THREE.Matrix4().makeScale(w + 0.08, 1, 1)
  const across = new THREE.Matrix4().makeRotationY(Math.PI / 2).multiply(new THREE.Matrix4().makeScale(d + 0.08, 1, 1))
  const at = (px: number, pz: number): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(px, 0, pz)
  return [
    ...[-z, z].map((pz) => piece(trayRim, at(0, pz).multiply(along))),
    ...[-x, x].map((px) => piece(trayRim, at(px, 0).multiply(across))),
    ...[-x, x].flatMap((px) => [-z, z].map((pz) => piece(trayCorner, at(px, pz)))),
  ]
}

export const cellId = (r: number, c: number): string => `r${r}c${c}`
export function parseCell(id: string): { row: number; col: number } | null {
  const m = /^r(\d+)c(\d+)$/.exec(id)
  return m ? { row: Number(m[1]), col: Number(m[2]) } : null
}

export interface GridStage {
  inspection?: StageInspection
  setLayout(layout: GridLayout): void
  setCells(cells: readonly (readonly boolean[])[]): void
  setShowCups(show: boolean): void
  on(event: GridEventName, fn: (p: GridEventPayload) => void): () => void
  focusOrder(): readonly string[]
  rectOf(id: string): { x: number; y: number; w: number; h: number } | null
  isAnimating(): boolean
  /** Re-frame the room around the tray — called when the screen shape changes. */
  frameToRoom(): void
  toggleAt(row: number, col: number, via?: 'pointer' | 'external'): void
  pullLid(via?: 'pointer' | 'external'): void
  handlePointer(e: { type: 'down' | 'up' | 'cancel'; x?: number; y?: number }): void
  tick(dt: number): void
  setReducedMotion(on: boolean): void
  /** Play a finish in the room; resolves when over, skipped or cancelled, and never rejects. */
  playOutcome?(spec: GridPayoff): Promise<void>
  /** Jump a playing finish to its end at once. */
  skipOutcome?(): void
  destroy(): void
}

interface EggTween {
  mesh: THREE.Mesh
  age: number
  ms: number
  from: number
  to: number
}

export function createGridStage(deps: {
  room: ChoreRoom
  canvas: HTMLCanvasElement
  soundHook?: (patchId: string) => void
  reducedMotion: boolean
}): GridStage {
  const group = new THREE.Group()
  deps.room.props.add(group)

  const raycaster = new THREE.Raycaster()
  const listeners = new Map<GridEventName, Set<(p: GridEventPayload) => void>>()
  const cellMeshes = new Map<string, THREE.Mesh>()
  const eggMeshes = new Map<string, THREE.Mesh>()
  let tray: THREE.Group | null = null
  let lid: THREE.Group | null = null
  let layout: GridLayout | null = null
  let reducedMotion = deps.reducedMotion
  let tweens: EggTween[] = []
  /** The settle each item plays after it has been set down (`handling.ts`). Empty in reduced motion. */
  const settling = new Map<THREE.Mesh, Handling>()
  let pressed: string | null = null
  /** The lid's hinge; the lid swings shut about it when pulled and opens again when the child goes back. */
  let lidHinge: THREE.Group | null = null
  let lidClosed = false
  let lidAnim: { age: number; ms: number; from: number; to: number } | null = null
  let lidAngle = 0
  const director = new Director(
    {
      group,
      sound: (id) => deps.soundHook?.(id),
      closeUp: () => closeUp !== null,
      span: (z) => visibleSpan(deps.room.camera, deps.room.props.position.y, z),
    },
    deps.reducedMotion,
  )
  let msSinceChange = 0
  let stableFired = true
  let closeUp: string | null = null

  /** What was merged for this layout alone. Everything else is shared and stays. */
  const owned: THREE.BufferGeometry[] = []
  const own = (mesh: THREE.Mesh): THREE.Mesh => {
    owned.push(mesh.geometry)
    return mesh
  }
  const freeOwned = (): void => {
    for (const g of owned) g.dispose()
    owned.length = 0
  }

  const emit = (e: GridEventName, p: GridEventPayload): void => {
    for (const fn of listeners.get(e) ?? []) fn(p)
  }

  /** Half the piece's height: how far its centre sits above the cell floor. */
  function restHeight(item: THREE.Mesh): number {
    // The egg has always sat EGG_R above the floor (its stretch sinks it a touch
    // into the moulded cell); every other piece rests on the floor by its own box.
    if (item.userData.aspectY === 1.25) return EGG_R
    const box = item.geometry.boundingBox ?? (item.geometry.computeBoundingBox(), item.geometry.boundingBox!)
    return -box.min.y
  }

  function build(l: GridLayout): void {
    // A new layout ends whatever was playing in the old one.
    director.cancel()
    lidClosed = false
    lidAnim = null
    lidHinge = null
    group.clear()
    freeOwned()
    cellMeshes.clear()
    eggMeshes.clear()
    tweens = []
    settling.clear()

    const w = l.cols * CELL
    const d = l.rows * CELL
    tray = new THREE.Group()
    group.add(tray)
    // A moulded pulp carton, merged into ONE mesh: a rolled edge, and the same
    // cell for every place in it.
    const carton = trayEdge(w, d)
    const collars: Placed[] = []

    for (let r = 0; r < l.rows; r++) {
      for (let c = 0; c < l.cols; c++) {
        const x = (c - (l.cols - 1) / 2) * CELL
        const z = (r - (l.rows - 1) / 2) * CELL

        // Every place in the tray is drawn, always. This is the tray's own
        // moulding, not a hint: the tray is deliberately bigger than any answer
        // needs (rows and columns both exceed the target), so a uniform grid of
        // places says where an egg can go and nothing whatever about how many
        // belong in a row. Without it the child faced a blank board and had no
        // way to know the thing was even divided into places.
        const at = new THREE.Matrix4().makeTranslation(x, 0, z)
        carton.push(piece(trayCell, at))

        // The moulded CUP is the capacity cue: a raised collar round the hollow
        // says how long a row is before the child has decided. Gated by scaffolds,
        // like every other cue (all cups are one mesh, shown or hidden together).
        collars.push(piece(trayCup, at))

        // A flat invisible pad is the touch target, so an empty place is as
        // easy to hit as a full one.
        const pad = new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.92, 0.02, CELL * 0.92), mat(P.woodLight))
        pad.position.set(x, 0.09, z)
        pad.visible = false
        pad.userData.cell = cellId(r, c)
        group.add(pad)
        cellMeshes.set(cellId(r, c), pad)

        const egg = buildCellItem(l.kind)
        const aspectY = (egg.userData.aspectY as number) ?? 1
        egg.scale.set(1, aspectY, 1)
        egg.position.set(x, 0.09 + restHeight(egg), z)
        egg.visible = false
        egg.castShadow = egg.receiveShadow = true
        group.add(egg)
        eggMeshes.set(cellId(r, c), egg)
      }
    }

    const cups = own(mergeSculpts(collars))
    cups.visible = l.showCups
    cups.userData.cell = 'cups'
    tray.add(own(mergeSculpts(carton)), cups)

    frameToRoom()

    // The lid: a hinged flap with a brass handle on it. A bare plank lying in
    // front of the tray gave no sign it was the thing you closed the tray with.
    lid = new THREE.Group()
    lid.add(own(mergeSculpts([
      piece(trayLid, new THREE.Matrix4().makeScale(w + 0.2, 1, 1)),
      piece(trayPull, new THREE.Matrix4()),
    ])))
    // It hangs from its far edge (the hinge cylinder), so pulling it swings it
    // up and over towards the tray. The board is where it always was when open.
    lidHinge = new THREE.Group()
    lidHinge.position.set(0, 0.06, d / 2 + 0.55 - 0.17)
    lid.position.set(0, -0.06, 0.17)
    lidHinge.add(lid)
    group.add(lidHinge)
    setLidAngle(lidClosed ? -Math.PI : 0)
  }

  function setLidAngle(angle: number): void {
    lidAngle = angle
    if (lidHinge) lidHinge.rotation.x = angle
  }

  /** Shut the lid (or open it again). Returns how long that takes on the lid's own clock. */
  function moveLid(closed: boolean, animate = true): number {
    if (lidClosed === closed && !lidAnim) return 0
    lidClosed = closed
    const to = closed ? -Math.PI : 0
    if (!animate || reducedMotion) {
      lidAnim = null
      setLidAngle(to)
      return 0
    }
    const ms = closed ? PF.lid.trayCloseMs : PF.lid.trayOpenMs
    lidAnim = { age: 0, ms, from: lidAngle, to }
    return ms
  }

  /** Tell the room how much surface the tray needs, so nothing is cropped. */
  function frameToRoom(): void {
    if (!layout) return
    const w = layout.cols * CELL
    const d = layout.rows * CELL
    // The lid sits in front of the tray, so it has to be inside the frame too —
    // and the pair of them are not centred on the origin.
    if (closeUp) {
      const x = (closeUp.endsWith('Left') ? -1 : 1) * w / 4
      const z = (closeUp.startsWith('top') ? -1 : 1) * d / 4
      deps.room.frameContent(w / 4 + 0.14, d / 4 + 0.14, z, x)
      return
    }
    const zBack = -d / 2 - 0.12
    const zFront = d / 2 + 0.78
    deps.room.frameContent(w / 2 + 0.3, (zFront - zBack) / 2, (zFront + zBack) / 2)
  }

  function screenRect(obj: THREE.Object3D): { x: number; y: number; w: number; h: number } | null {
    const box = new THREE.Box3().setFromObject(obj)
    if (box.isEmpty()) return null
    const rect = deps.canvas.getBoundingClientRect()
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    const v = new THREE.Vector3()
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
      v.project(deps.room.camera)
      const sx = rect.left + ((v.x + 1) / 2) * rect.width
      const sy = rect.top + ((1 - v.y) / 2) * rect.height
      minX = Math.min(minX, sx); maxX = Math.max(maxX, sx)
      minY = Math.min(minY, sy); maxY = Math.max(maxY, sy)
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
  }

  function hitTest(px: number, py: number): string | null {
    const rect = deps.canvas.getBoundingClientRect()
    const ndc = new THREE.Vector2(
      ((px - rect.left) / rect.width) * 2 - 1,
      -((py - rect.top) / rect.height) * 2 + 1,
    )
    raycaster.setFromCamera(ndc, deps.room.camera)
    const pads = [...cellMeshes.values()]
    // Pads are invisible; raycast them explicitly rather than through the tree.
    const hits = raycaster.intersectObjects(pads, false)
    for (const h of hits) {
      const id = (h.object.userData as { cell?: string }).cell
      if (id) return id
    }
    if (lid) {
      const lidHits = raycaster.intersectObject(lid, true)
      if (lidHits.length > 0 && layout) return layout.lidId
    }

    // Nothing hit exactly. On a small screen a cell can be drawn well under the
    // minimum target size, so accept the nearest one within a forgiving margin
    // rather than making the child aim at a 22px square. The art does not grow.
    const pad = feel.interaction.softTargetExpansionPx
    let best: { id: string; d: number } | null = null
    for (const [id, mesh] of cellMeshes) {
      const r = screenRect(mesh)
      if (!r) continue
      const cx = r.x + r.w / 2
      const cy = r.y + r.h / 2
      const dx = Math.max(0, Math.abs(px - cx) - r.w / 2)
      const dy = Math.max(0, Math.abs(py - cy) - r.h / 2)
      if (dx > pad || dy > pad) continue
      const d = Math.hypot(px - cx, py - cy)
      if (!best || d < best.d) best = { id, d }
    }
    return best ? best.id : null
  }

  return {
    inspection: {
      setWorkInsets(top, bottom) { deps.room.setWorkInsets?.(top, bottom) },
      closeUpTargets: () => ['topLeft','topRight','bottomLeft','bottomRight'].map(id => ({id,kind:id})),
      lookCloser(id) { closeUp = id; frameToRoom() },
    },
    setLayout(l) {
      layout = l
      build(l)
      frameToRoom()
    },
    frameToRoom,
    setCells(cells) {
      if (!layout) return
      for (let r = 0; r < layout.rows; r++) {
        for (let c = 0; c < layout.cols; c++) {
          const id = cellId(r, c)
          const egg = eggMeshes.get(id)
          if (!egg) continue
          const want = cells[r]?.[c] === true
          if (egg.visible === want) continue
          // Going back to the tray opens the lid again.
          moveLid(false)
          egg.visible = want
          const aspectY = (egg.userData.aspectY as number) ?? 1
          const gone = settling.get(egg)
          if (gone) {
            gone.finish()
            settling.delete(egg)
          }
          if (want && !reducedMotion) {
            // An item is set down, not popped into being.
            tweens = tweens.filter((t) => t.mesh !== egg)
            tweens.push({ mesh: egg, age: 0, ms: feel.interaction.snapMs, from: 0.4, to: 1 })
            egg.scale.set(0.4, 0.4 * aspectY, 0.4)
          } else if (want) {
            egg.scale.set(1, aspectY, 1)
          }
        }
      }
      msSinceChange = 0
      stableFired = false
    },
    setShowCups(show) {
      if (!tray) return
      tray.traverse((o) => {
        if ((o.userData as { cell?: string }).cell && o !== tray) o.visible = show
      })
    },
    on(event, fn) {
      let set = listeners.get(event)
      if (!set) { set = new Set(); listeners.set(event, set) }
      set.add(fn)
      return () => set!.delete(fn)
    },
    focusOrder() {
      if (!layout) return []
      const ids: string[] = []
      for (let r = 0; r < layout.rows; r++) for (let c = 0; c < layout.cols; c++) ids.push(cellId(r, c))
      ids.push(layout.lidId)
      return ids
    },
    rectOf(id) {
      if (layout && id === layout.lidId) return lid ? screenRect(lid) : null
      const pad = cellMeshes.get(id)
      return pad ? screenRect(pad) : null
    },
    isAnimating: () => tweens.length > 0 || settling.size > 0 || lidAnim !== null || director.active,
    toggleAt(row, col, via = 'external') {
      emit('toggled', { row, col, via })
    },
    pullLid(via = 'external') {
      deps.soundHook?.('stage.latch')
      // The lid answers the pull itself, whatever is in the tray.
      moveLid(true)
      emit('lid', { via })
    },
    handlePointer(e) {
      // While the room plays its finish a press is "skip", not a tap on a cell.
      if (director.active) {
        if (e.type === 'down') director.finishNow()
        return
      }
      if (e.type === 'down' && e.x !== undefined && e.y !== undefined) {
        pressed = hitTest(e.x, e.y)
        return
      }
      if (e.type === 'cancel') { pressed = null; return }
      if (e.type === 'up' && e.x !== undefined && e.y !== undefined) {
        const over = hitTest(e.x, e.y)
        if (over !== null && over === pressed) {
          if (layout && over === layout.lidId) this.pullLid('pointer')
          else {
            const cell = parseCell(over)
            if (cell) emit('toggled', { row: cell.row, col: cell.col, via: 'pointer' })
          }
        }
        pressed = null
      }
    },
    tick(dt) {
      director.tick(dt)
      if (lidAnim) {
        lidAnim.age += dt * 1000
        const k = Math.min(1, lidAnim.age / lidAnim.ms)
        // Swinging shut it gathers speed and settles; opening it is a plain lift.
        const e = lidAnim.to < lidAnim.from ? easeInOut(k) : easeOut(k)
        setLidAngle(lidAnim.from + (lidAnim.to - lidAnim.from) * e)
        if (k >= 1) {
          setLidAngle(lidAnim.to)
          lidAnim = null
        }
      }
      if (tweens.length > 0) {
        const ms = dt * 1000
        tweens = tweens.filter((t) => {
          t.age += ms
          const k = Math.min(1, t.age / t.ms)
          const e = 1 - Math.pow(1 - k, 3)
          const s = t.from + (t.to - t.from) * e
          const aspectY = (t.mesh.userData.aspectY as number) ?? 1
          t.mesh.scale.set(s, s * aspectY, s)
          if (k >= 1 && !reducedMotion && t.mesh.visible) {
            // Set down, then it settles the way its kind settles.
            const cls = handlingClassFor(layout?.kind ?? 'egg')
            if (cls) {
              const h = new Handling(cls, t.mesh)
              h.beginSettle(t.mesh.position, new THREE.Vector3(1, aspectY, 1))
              settling.set(t.mesh, h)
            }
          }
          return k < 1
        })
      }
      for (const [mesh, h] of settling) if (h.stepSettle(dt * 1000)) settling.delete(mesh)
      if (stableFired) return
      msSinceChange += dt * 1000
      if (msSinceChange >= feel.interaction.stableStateMs) {
        stableFired = true
        emit('stable', {})
      }
    },
    playOutcome(spec) {
      if (!layout || !tray) return Promise.resolve()
      const eggs = [...eggMeshes.values()].filter((m) => m.visible)
      const trayGroup = tray
      const l = layout
      return director.play(
        () =>
          new HenScene(
            {
              group,
              sound: (id) => deps.soundHook?.(id),
              closeUp: () => closeUp !== null,
              span: (z) => visibleSpan(deps.room.camera, deps.room.props.position.y, z),
            },
            {
              bounce: [trayGroup, ...eggs],
              carton: trayGroup,
              width: l.cols * CELL,
              backZ: -(l.rows * CELL) / 2 - 0.09,
              closeLid: () => moveLid(true),
            },
            { modelId: spec.modelId, voice: spec.voice },
          ),
      )
    },
    skipOutcome() {
      director.finishNow()
    },
    setReducedMotion(on) {
      reducedMotion = on
      director.setReduced(on)
      if (on) {
        if (lidAnim) setLidAngle(lidAnim.to)
        lidAnim = null
        for (const t of tweens) {
          const aspectY = (t.mesh.userData.aspectY as number) ?? 1
          t.mesh.scale.set(1, aspectY, 1)
        }
        tweens = []
        for (const h of settling.values()) h.finish()
        settling.clear()
      }
    },
    destroy() {
      director.cancel()
      listeners.clear()
      group.clear()
      freeOwned()
      deps.room.props.remove(group)
    },
  }
}
