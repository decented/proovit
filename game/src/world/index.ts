/**
 * The world layer's public face — `createWorld()` returns an implementation
 * of the frozen `WorldApi` contract (src/world/contract.ts). The world
 * renders state and reports interactions; it owns no learning state and
 * draws no DOM beyond its canvas.
 *
 * Extras beyond the contract in contract.ts:
 *   - `setJoystickVector` — the DOM virtual joystick (shell-owned) feeds it.
 *   - `soundHook` — WebAudio cue trigger seam; the app's audio service plays.
 */

import * as THREE from 'three'
import type { GameDayState, DayPhase, EggStallProject, PlacedItem } from '@core/types'
import { feel } from '@tuning/index'
import { AnimalsSystem, spiritsFor } from './animals'
import { ChickBrood } from './brood'
import { motherHenOf } from '@content/animals'
import { CameraRig } from './camera'
import type { AnimalView, InteractableId, Vec2, WorldApi, WorldEvents } from './contract'
import { EmoteSystem } from './emotes'
import { FarmView, type FarmEditView } from './farmView'
import { GuideSystem } from './guide'
import { InputSystem } from './input'
import { InteractablesSystem } from './interactables'
import { KeeperSystem } from './keeper'
import {
  brooderLayout,
  clampKeeper,
  decorationObstacles,
  decorationSlots,
  eggStallObstacles,
  fullFarm, type FarmPlan,
  holdingBenches,
  hutchObstacles,
  insideHabitat,
  itemProblem,
  landmarks,
  staticObstacles,
  type ObstacleCircle,
  type Pt,
} from './layout'
import type { Garden } from '@core/session/garden'
import { FarmProjects } from './projects'
import type { PicnicProject } from '@core/session/picnic'
import { FarmRadio } from './radio'
import { disposeMaterials, mat, P } from './palette'
import { disposePartGeometries } from './models/parts'
import { disposeSculpts, fitDetailToDistance, setSculptDetail } from './sculpt'
import { factoryRobot, discard } from './factoryRobot'
import type { Design } from '@core/session/factory'
import { FarmVolunteer } from './volunteer'
import { Sweepers } from './sweepers'
import { PathSweep, type ScrapId } from './pathSweep'
import { NameTags } from './nameTags'
import { PettingScene, type PettingView } from './pettingScene'
import { RendererCore } from './renderer'
import type { QualityPolicy } from './qualityPolicy'
import { buildFarmScene, type FarmScene } from './scene'
import { dist, isStandable, standingSpotNear } from './steering'
import { VisitorsSystem } from './visitors'
import { worldFeel } from './worldFeel'
import { MuckSceneSystem, type MuckSceneApi, type MuckSceneOpts } from './muckScene'
import { createChoreStage } from './stage/index'
import { createChoreRoom } from './stage/roomScene'
import { createGridStage } from './stage/gridStage'
import type { GridStage } from './stage/gridStage'
import type { ChoreRoom, RoomStyle } from './stage/roomScene'
import type { LiveChoreStage } from './stage/index'

export type { FarmEditView, FarmEditPreview } from './farmView'

export interface SweepView {
  path: PathSweep
  bounds(): DOMRect
  camera: THREE.PerspectiveCamera
  framed(): boolean
  onFrame(draw: () => void): void
  close(): void
}

export interface WorldExtras {
  setFarmPlan(plan: FarmPlan): void
  /** Pause play and frame the farm for the layout HUD. */
  beginFarmEdit(): FarmEditView
  setPathLitter(litter: readonly ScrapId[], sites?: GameDayState['pathSites'], held?: ScrapId): void
  setHelpers(programs: readonly string[], water: boolean, design?: Design): void
  hasGuest(id: string): boolean
  guestReply(id: string, accepted?: ScrapId): void
  openPathSweep(): SweepView | null
  /**
   * Petting in the farm view (N-52): the camera closes in on the pair, the
   * keeper goes to the petting spot (or the holding bench when `held`) and the
   * animal comes over. Null before mount or for an unknown animal. Opening
   * another, or `close()`, hands the keeper, the animal and the camera back.
   */
  openPetting(animalId: string, held: boolean): PettingView | null
  /** Virtual joystick vector from the shell's DOM joystick (null = release). */
  setJoystickVector(v: { x: number; y: number } | null): void
  /** WebAudio cue seam: the audio service subscribes; the world never plays sound. */
  soundHook: ((patchId: string) => void) | null
  /**
   * Duck capstone: when true, the teasing expansion plot is swapped for the
   * built duck-pond habitat (basin fills, rope/sign removed) and
   * `habitat:duck-pond` becomes interactable; the plot tease stops being one.
   * Idempotent — the orchestrator calls it from every world sync.
   */
  setEggStall(project?: EggStallProject): void
  setPicnic(project?: PicnicProject): void
  setGarden(project?: Garden): void
  /** True while the served lunch table stands on the grass, so the keeper can walk to it. */
  hasLunchTable(): boolean
  setExpansionBuilt(built: boolean): void
  /** The farm radio (N-84): shown once the day's jobs are done. Idempotent. */
  setRadioVisible(visible: boolean): void
  /**
   * The keeper's gate latch. Open, the entrance gate stands open and the day's
   * visitors trickle in as parties; shut, nobody new arrives, though anyone
   * already inside still lets themselves out through it.
   *
   * The phase decides what is permitted (the gate is shut outside the trading
   * day whatever the latch says); the shell decides the rest. Idempotent — the
   * orchestrator calls it from every world sync.
   */
  setGateOpen(open: boolean): void
  /** Dress the keeper for a full outfit — slots compose (hat + wellies + …). */
  setKeeperOutfit(outfit: Partial<Record<'hat' | 'boots' | 'neck' | 'outfit', string | null | undefined>>): void
  /** How the child chose the keeper to look (ids from `core/keeperLook`); takes effect at once. */
  setKeeperLook(look: unknown): void
  /** Render the freely placed items and make each one interactable. */
  setPlacedItems(items: readonly PlacedItem[]): void
  /** A free valid spot near the green (fallback home for unplaced items). */
  findFreeSpot(itemId?: string, rot?: number, instanceId?: string): Pt | null
  /**
   * Step into a dedicated chore room: its own scene, its own fixed camera, its
   * own backdrop. The farm stops rendering while it is open, so chore props
   * never depth-sort against fences and animals and the task reads the same
   * however the keeper happened to be standing.
   *
   * Returns null before the world has mounted. Call `destroy()` on the stage
   * to leave the room and give the world its input and its scene back.
   */
  createChoreStage(style?: RoomStyle): LiveChoreStage | null
  /** A grid room — egg trays and arrays, where the structure is the answer. */
  createGridStage(style?: RoomStyle): GridStage | null
  /**
   * Physical mucking: piles + a leaning shovel in
   * the chore's habitat, all standard interactables. Returns null before the
   * world has mounted. One scene at a time — beginning a new one ends the old.
   */
  beginMuckScene(opts: MuckSceneOpts): MuckSceneApi | null
  /** Idempotent backstop teardown (session disposal, minigame teardown). */
  endMuckScene(): void
  /** Route a muck id through the walk-then-interact seam (the contextual
   *  button presses land here — game-side handleInteract stays chore-guarded). */
  muckInteract(id: InteractableId): void
  reactToPetting(animalId: string, firstStroke: boolean): void
  nearestResident(habitatId: string): string | null
  /** The farm hand. She is an interactable, so proximity/anchor/tap are free. */
  setGuideVisible(visible: boolean): void
  /** She walks to the thing she is about to talk about; resolves on arrival. */
  guideLeadTo(target: InteractableId): Promise<boolean>
  /** She settles by the barn (tour finished or declined). */
  guideGoHome(): Promise<boolean>
  guideFaceKeeper(): void
  guidePosition(): Vec2 | null
}

export type LittleAcresWorld = WorldApi & WorldExtras

export function createWorld(): LittleAcresWorld {
  return new World()
}

/** Everything in the farm that differs between Full and Simple graphics. */
function applyFarmTier(farm: FarmScene, tier: 'high' | 'low'): void {
  farm.applyGrassTier(tier)
  setSculptDetail(farm.scene, tier === 'high' ? 'full' : 'lite')
  farm.setSunShadows(tier === 'high')
}

class World implements WorldApi {
  events: Partial<WorldEvents> = {}
  soundHook: ((patchId: string) => void) | null = null

  private qualityPolicy: QualityPolicy | null = null
  private core: RendererCore | null = null
  private plan = fullFarm
  private farmEdit: FarmView | null = null

  /** The ground painting, fences and paths all depend on the plan. Keep
   * both cameras, the renderer and the day's arrivals across rebuilds. */
  setFarmPlan(plan: FarmPlan): void {
    this.plan = plan
    const core = this.core
    const host = core?.canvas.parentElement
    if (!core || !host) return
    const keeper = this.keeper?.position
    const guide = this.guideEditStart ?? this.guide?.position()
    const guideVisible = this.guide?.group.visible
    const visitors = this.visitors
    const camera = this.cameraRig
    this.releaseFarm(true)
    this.buildFarm(host, core, camera ?? undefined, guide)
    if (keeper) this.restoreKeeper(keeper)
    if (guideVisible === false) this.setGuideVisible(false)
    // If Pip was already waiting at a gate, it may now be elsewhere.
    if (this.guideWalk?.arrived) void this.takeGuideTo(this.guideWalk.target)
    if (visitors) this.visitors?.resumeFrom(visitors, plan)
  }
  private farm: FarmScene | null = null
  private projects: FarmProjects | null = null
  private cameraRig: CameraRig | null = null
  private keeper: KeeperSystem | null = null
  /** Chosen before the keeper stands in the farm. */
  private keeperLook: unknown = undefined
  private guide: GuideSystem | null = null
  private guideEditStart: Pt | null = null
  private guideWalk: { target: InteractableId | 'home'; arrived: boolean } | null = null
  private animals: AnimalsSystem | null = null
  /** The brooder's chicks, drawn together and never tapped (progression slice 2). */
  private brood: ChickBrood | null = null
  private nameTags: NameTags | null = null
  private visitors: VisitorsSystem | null = null
  private guestRobot?: THREE.Group
  private helperRefs?: Map<string, THREE.Group>
  private volunteer?: FarmVolunteer
  private readonly sweepers = new Sweepers()
  private programmed: readonly PlacedItem[] = []
  private emotes: EmoteSystem | null = null
  private interactables: InteractablesSystem | null = null
  private input: InputSystem | null = null
  private stage: LiveChoreStage | null = null
  private room: ChoreRoom | null = null
  private pathSweep: PathSweep | null = null
  private sweeping = false
  private petting: PettingScene | null = null
  private drawSweepTargets: (() => void) | null = null
  private grid: GridStage | null = null
  private muckScene: MuckSceneSystem | null = null
  private stagePointerHandlers: (() => void) | null = null
  private obstacles: readonly ObstacleCircle[] = []
  private radio: FarmRadio | null = null
  private radioShown = false

  private reducedMotion = false
  private overlayActive = false
  private phase: DayPhase = 'morning'
  /** The evening laid over the day's light (N-78), 0..1. */
  private evening = 0
  private pendingAnimals: readonly AnimalView[] = []
  private expansionBuilt = false
  /** The keeper's gate latch; open until they close it (see setGateOpen). */
  private gateOpen = true
  private tapMarker: THREE.Mesh | null = null
  private tapMarkerAge = Infinity

  // Decorations contribute to the live steering obstacles.
  private staticObstacleCount = 0
  private slotDecorations: Record<string, string> = {}
  private placedItems: readonly PlacedItem[] = []

  // -------------------------------------------------------------------------
  // Lifecycle
  // -------------------------------------------------------------------------

  mount(host: HTMLElement): void {
    if (this.core) return
    const core = new RendererCore(host, this.qualityPolicy)
    // Keep the running renderer reachable for destroy() if scene setup fails.
    this.core = core
    this.buildFarm(host, core)
  }

  private buildFarm(host: HTMLElement, core: RendererCore, cameraRig = new CameraRig(), guideAt?: Pt): void {
    const farm = buildFarmScene(this.plan, core.qualityTier)
    this.pathSweep = new PathSweep(farm.scene)
    const emotes = new EmoteSystem()
    farm.scene.add(emotes.group)

    // ONE live array, shared by reference with the keeper's steering: the
    // static circles up front, then a refreshed tail of placed-item circles
    // (refreshPlacedObstacles) — so the keeper walks round the child's bench.
    const obstacles: ObstacleCircle[] = staticObstacles(this.plan)
    this.obstacles = obstacles
    this.staticObstacleCount = obstacles.length
    const keeper = new KeeperSystem(farm.scene, obstacles, this.keeperLook, this.plan)
    const guideSpot = guideAt && isStandable(guideAt, obstacles) && !this.plan.fenced.some(h => insideHabitat(h, guideAt))
      ? guideAt : landmarks.guideSpawn
    const guide = new GuideSystem(farm.scene, guideSpot, this.plan, obstacles)
    const animals = new AnimalsSystem(farm.scene, emotes, this.plan)
    animals.soundHook = (p) => this.soundHook?.(p)
    // The same live list: whatever stands inside a pen is solid to its animals too (N-83).
    animals.setScenery(obstacles)
    const brood = new ChickBrood(this.plan.dz, this.plan.dx)
    brood.soundHook = (p) => this.soundHook?.(p)
    farm.scene.add(brood.mesh)
    const visitors = new VisitorsSystem(farm.scene, emotes)
    visitors.onBin = id => this.events.onLitterBinned?.(id)
    visitors.onDrop = (id, site) => {
      if (!this.reducedMotion && !this.sweeping && !this.interactables?.has(`scrap:${id}`)) this.pathSweep?.drop(id)
      this.events.onLitterDrop?.(id, site)
    }
    visitors.soundHook = (p) => this.soundHook?.(p)
    const coinTarget = new THREE.Vector3()
    farm.valueBoxCoinTarget.getWorldPosition(coinTarget)
    visitors.setCoinTarget(coinTarget)

    const interactables = new InteractablesSystem(() => this.events)
    for (const s of farm.staticInteractables) {
      interactables.register({
        id: s.id as InteractableId,
        object: s.object,
        rangeM: s.rangeM,
        anchorHeightM: s.anchorHeightM,
      })
    }
    interactables.register({
      id: 'guide',
      object: guide.group,
      rangeM: feel.guide.interactRangeM,
      anchorHeightM: feel.guide.bubbleHeightM,
    })

    const groundMesh = farm.scene.getObjectByName('ground')
    const input = new InputSystem(core.canvas, cameraRig.camera, groundMesh ?? farm.scene, {
      onGroundTap: (point) => this.handleGroundTap(point),
      onInteractableTap: (px, py) => this.handleInteractableTap(px, py),
      onZoom: (delta) => cameraRig.zoomBy(delta),
    })

    // Tap marker ring (ground ping, feel.movement.tapMoveMarkerMs)
    const markerMat = mat(P.chickenWhite).clone()
    markerMat.transparent = true
    const marker = new THREE.Mesh(
      new THREE.RingGeometry(worldFeel.markerRadiusM * 0.72, worldFeel.markerRadiusM, 20),
      markerMat,
    )
    marker.rotation.x = -Math.PI / 2
    marker.position.y = 0.14
    marker.visible = false
    farm.scene.add(marker)
    this.tapMarker = marker

    core.update = (dt) => this.update(dt)
    if (this.events.onFrameInterval) {
      core.onFrameInterval = (ms, tier) => {
        const scene = this.room ? 'room' : visitors.presentCount ? 'visitors' : 'farm'
        this.events.onFrameInterval?.(scene, tier, ms)
      }
    }
    // While a chore room is open the farm stops rendering entirely: you have
    // stepped into a space, not had props dropped into the field of view.
    core.render = () => {
      if (this.room) core.renderer.render(this.room.scene, this.room.camera)
      else if (this.farmEdit) this.farmEdit.render(core.renderer)
      else core.renderer.render(farm.scene, cameraRig.camera)
    }
    core.onResize = (w, h) => {
      cameraRig.setViewport(w, h)
      this.farmEdit?.reframe()
      this.room?.resize(w, h)
      // A tablet turned on its side changes which field of view is the narrow
      // one, so the props may need to wrap differently.
      this.stage?.relayout()
      this.grid?.frameToRoom()
    }
    core.onTierChanged = (tier) => {
      this.qualityPolicy = { tier, probing: false }
      applyFarmTier(farm, tier)
      this.events.onQualityTierChanged?.(tier)
    }
    applyFarmTier(farm, core.qualityTier)
    const { w, h } = core.viewport
    cameraRig.setViewport(w, h)

    this.farm = farm
    this.cameraRig = cameraRig
    this.keeper = keeper
    this.guide = guide
    this.animals = animals
    this.brood = brood
    this.nameTags = new NameTags(host)
    this.visitors = visitors
    this.volunteer = new FarmVolunteer(farm.scene, this.plan)
    this.emotes = emotes
    this.interactables = interactables
    this.projects = new FarmProjects(farm.scene, interactables)
    this.input = input

    farm.setDayPhase(this.phase)
    farm.setEvening(this.evening)
    visitors.setDayPhase(this.phase)
    this.applyGateOpen()
    if (this.expansionBuilt) this.applyExpansionBuilt()
    if (this.pendingAnimals.length) this.setAnimals(this.pendingAnimals)
    this.radio = new FarmRadio(farm.scene)
    this.setRadioVisible(this.radioShown)
    if (this.placedItems.length) this.setPlacedItems(this.placedItems)
    this.farmEdit?.attach(farm, this.plan)
    this.setOverlayActive(this.overlayActive)
  }

  destroy(): void {
    this.guideWalk = null
    this.farmEdit?.close()
    this.releaseFarm()
    this.core?.dispose()
    this.core = null
  }

  private releaseFarm(preserveVisitors = false): void {
    this.farmEdit?.detach()
    this.radio?.dispose()
    this.radio = null
    this.petting?.close()
    this.nameTags?.dispose()
    this.nameTags = null
    this.pathSweep = null
    this.drawSweepTargets = null
    this.sweeping = false
    this.muckScene?.end()
    this.stage?.destroy()
    this.grid?.destroy()
    this.input?.dispose()
    this.keeper?.dispose()
    this.guide?.dispose()
    this.animals?.dispose()
    this.brood?.dispose()
    this.brood = null
    if (this.guestRobot) discard(this.guestRobot)
    this.guestRobot = undefined
    this.helperRefs = undefined
    this.volunteer?.dispose()
    this.volunteer = undefined
    this.sweepers.reset()
    this.visitors?.dispose(preserveVisitors)
    this.emotes?.dispose()
    this.projects?.dispose()
    this.projects = null
    this.farm?.dispose()
    disposeMaterials()
    disposePartGeometries()
    disposeSculpts()
    this.tapMarker = null
    this.tapMarkerAge = Infinity
    this.farm = null
    this.cameraRig = null
    this.keeper = null
    this.guide = null
    this.animals = null
    this.visitors = null
    this.emotes = null
    this.interactables = null
    this.input = null
  }

  // -------------------------------------------------------------------------
  // Frame update
  // -------------------------------------------------------------------------

  private update(dt: number): void {
    if (!this.farm || !this.keeper || !this.animals || !this.visitors || !this.cameraRig) return

    const steer = this.input?.getSteerVector() ?? { x: 0, z: 0 }
    this.keeper.setSteerVector(steer.x, steer.z)
    this.keeper.setBodies(this.visitors.bodyCircles())
    // Animals are walked round, never walked into; they make way (N-83).
    this.keeper.setSoftBodies(this.animals.bodyCircles())
    this.keeper.update(dt, this.reducedMotion)
    this.guide?.update(dt, this.reducedMotion)
    // A burst of joy waits until the farm is on screen: not inside a chore
    // room, not behind a blurred overlay (petting and sweeping keep it in view).
    const onStage = !this.room && (!this.overlayActive || this.sweeping || this.petting !== null)
    this.animals.update(dt, this.keeper.position, this.reducedMotion, onStage)
    if (this.brood) {
      // Where the mother hen has settled over them, the chicks gather round.
      this.brood.setMother(this.animals.motherSettledAt())
      // While a job is open, every chick stands still to be counted.
      const k = this.keeper.position
      const near = Math.hypot(k.x - this.plan.brooder.center.x, k.z - this.plan.brooder.center.z) < feel.brooder.peepRadiusM
      // Chicks make room for the keeper and for their mother on her feet; when
      // she settles they huddle under her, so then she is no one to avoid.
      const bodies: ObstacleCircle[] = [{ x: k.x, z: k.z, r: feel.movement.keeperRadiusM }]
      const mother = this.animals.motherInBrooder()
      if (mother && !mother.settled) bodies.push({ x: mother.at.x, z: mother.at.z, r: mother.r })
      this.brood.setBodies(bodies)
      this.brood.update(dt, this.reducedMotion, !onStage, near)
    }
    this.petting?.update(dt)
    this.visitors.update(dt, this.reducedMotion, this.keeper.position)
    if (this.heldOwner) this.updateGuestTargets()
    this.pathSweep?.update(dt)
    this.emotes?.update(dt, this.reducedMotion)
    // The entrance gate swings for visitors passing through it; pen gates
    // swing for the keeper alone.
    if (!this.sweeping && !this.farmEdit && this.phase === 'gatesOpen' && this.gateOpen) {
      if (this.volunteer?.update(dt, this.reducedMotion)) this.events.onVolunteerWater?.()
      this.sweepers.update(dt, this.programmed, this.helperRefs ?? this.farm.placedRefs, this.obstacles,
        this.reducedMotion, id => this.events.onRobotSweep?.(id))
    }
    const gateUsers = this.visitors.gateUsers()
    const helper = this.volunteer?.gateUser()
    if (helper) gateUsers.push(helper)
    this.farm.updateGate(dt, gateUsers)
    this.farm.updatePenGates(dt, this.keeper.position)
    this.farm.followShadow(this.keeper.position)
    this.cameraRig.update(dt, this.keeper.worldPosition, this.reducedMotion)
    if (this.sweeping) this.pathSweep?.holdPan(this.keeper)
    this.drawSweepTargets?.()
    if (this.nameTags) {
      const { w, h } = this.core?.viewport ?? { w: 1, h: 1 }
      const animals = this.animals
      // Names show on the farm itself: not in a chore room, behind an overlay or while petting.
      const visible = !this.room && !this.overlayActive && this.petting === null
      this.nameTags.update(dt, this.cameraRig.camera, w, h, visible, this.reducedMotion, (id, out) => animals.headPointOf(id, out))
    }
    for (const crowd of [this.animals, this.visitors]) {
      fitDetailToDistance(crowd.bodies(), this.cameraRig.camera.position, feel.quality.fullDetailWithinM)
    }

    // Slow decoration spinners (windmill) — stilled in reduced motion (D10)
    if (!this.reducedMotion) {
      for (const spinner of this.farm.spinners) spinner.rotation.z += dt * 0.8
    }

    // Animal interactables follow their animals
    // (registered objects are the rigs themselves, so nothing to sync here.)

    const stop = this.guideWalk?.target
    this.interactables?.update(this.keeper.position, stop === 'home' ? undefined : stop)

    this.stage?.tick(dt)
    this.grid?.tick(dt)

    // Tap marker fade
    if (this.tapMarker && this.tapMarker.visible) {
      this.tapMarkerAge += dt
      const life = feel.movement.tapMoveMarkerMs / 1000
      if (this.tapMarkerAge >= life) {
        this.tapMarker.visible = false
      } else {
        const t = this.tapMarkerAge / life
        ;(this.tapMarker.material as THREE.MeshLambertMaterial).opacity = 1 - t
        if (!this.reducedMotion) this.tapMarker.scale.setScalar(1 + t * 0.5)
      }
    }
  }

  // -------------------------------------------------------------------------
  // Input handling
  // -------------------------------------------------------------------------

  createChoreStage(style: RoomStyle = 'barn'): LiveChoreStage | null {
    if (!this.core) return null
    this.stage?.destroy()

    const room = createChoreRoom(style)
    const { w, h } = this.core.viewport
    room.resize(w, h)
    this.room = room

    const stage = createChoreStage({
      room,
      canvas: this.core.canvas,
      soundHook: (patchId) => this.soundHook?.(patchId),
      reducedMotion: this.reducedMotion,
    })

    const canvas = this.core.canvas
    const down = (e: PointerEvent): void => stage.handlePointer({ type: 'down', x: e.clientX, y: e.clientY })
    const move = (e: PointerEvent): void => stage.handlePointer({ type: 'move', x: e.clientX, y: e.clientY })
    const up = (e: PointerEvent): void => stage.handlePointer({ type: 'up', x: e.clientX, y: e.clientY })
    const cancel = (): void => stage.handlePointer({ type: 'cancel' })
    // Capture phase: the room owns the canvas for as long as it is open.
    const opts = { capture: true } as const
    canvas.addEventListener('pointerdown', down, opts)
    canvas.addEventListener('pointermove', move, opts)
    canvas.addEventListener('pointerup', up, opts)
    canvas.addEventListener('pointercancel', cancel, opts)
    this.stagePointerHandlers = () => {
      canvas.removeEventListener('pointerdown', down, opts)
      canvas.removeEventListener('pointermove', move, opts)
      canvas.removeEventListener('pointerup', up, opts)
      canvas.removeEventListener('pointercancel', cancel, opts)
    }

    const closeStage = stage.destroy.bind(stage)
    stage.destroy = (): void => {
      this.stagePointerHandlers?.()
      this.stagePointerHandlers = null
      if (this.stage === stage) this.stage = null
      closeStage()
      room.dispose()
      if (this.room === room) this.room = null
    }

    this.stage = stage
    return stage
  }

  createGridStage(style: RoomStyle = 'coop'): GridStage | null {
    if (!this.core) return null
    this.grid?.destroy()

    const room = createChoreRoom(style)
    const { w, h } = this.core.viewport
    room.resize(w, h)
    this.room = room

    const grid = createGridStage({
      room,
      canvas: this.core.canvas,
      soundHook: (patchId) => this.soundHook?.(patchId),
      reducedMotion: this.reducedMotion,
    })

    const canvas = this.core.canvas
    const down = (e: PointerEvent): void => grid.handlePointer({ type: 'down', x: e.clientX, y: e.clientY })
    const up = (e: PointerEvent): void => grid.handlePointer({ type: 'up', x: e.clientX, y: e.clientY })
    const cancel = (): void => grid.handlePointer({ type: 'cancel' })
    const opts = { capture: true } as const
    canvas.addEventListener('pointerdown', down, opts)
    canvas.addEventListener('pointerup', up, opts)
    canvas.addEventListener('pointercancel', cancel, opts)
    const detach = (): void => {
      canvas.removeEventListener('pointerdown', down, opts)
      canvas.removeEventListener('pointerup', up, opts)
      canvas.removeEventListener('pointercancel', cancel, opts)
    }

    const closeGrid = grid.destroy.bind(grid)
    grid.destroy = (): void => {
      detach()
      if (this.grid === grid) this.grid = null
      closeGrid()
      room.dispose()
      if (this.room === room) this.room = null
    }

    this.grid = grid
    return grid
  }

  private handleGroundTap(point: THREE.Vector3): void {
    if (!this.keeper || this.overlayActive || this.farmEdit || this.stage || this.grid) return
    if (this.tapMarker) {
      this.tapMarker.position.set(point.x, 0.14, point.z)
      this.tapMarker.scale.setScalar(1)
      this.tapMarker.visible = true
      this.tapMarkerAge = 0
    }
    // A tap can land on a fence, a wall or the pond. Walk to the nearest place
    // a body fits instead of shoving at whatever was tapped.
    const wanted = { x: point.x, z: point.z }
    void this.keeper.walkToPoint(
      isStandable(wanted, this.obstacles)
        ? wanted
        : standingSpotNear(this.keeper.position, wanted, 0.9, this.obstacles, 0.9, 0.3, this.plan.fenced),
    )
  }

  private handleInteractableTap(px: number, py: number): boolean {
    if (
      this.farmEdit ||
      !this.interactables ||
      !this.cameraRig ||
      !this.core ||
      !this.input ||
      this.overlayActive ||
      this.stage ||
      this.grid
    ) {
      return false
    }
    const { w, h } = this.core.viewport
    const id = this.interactables.pickAt(px, py, this.cameraRig.camera, w, h, this.input.raycasterRef)
    if (!id) return false
    this.dispatchInteract(id)
    return true
  }

  private dispatchInteract(id: InteractableId): void {
    if (!this.keeper || !this.interactables) return
    const p = this.interactables.positionOf(id)
    if (p && dist(this.keeper.position, p) > this.interactables.rangeOf(id)) {
      // Distant tap = walk intent (the "walk + contextual button" seam,
      // docs/architecture.md): walk toward the thing, tap-to-walk style, and
      // fire the interaction only if the keeper actually arrives within
      // range. A superseding tap, steering input or a blocked path quietly
      // turns this into a plain walk — never a cross-park interaction.
      if (this.tapMarker) {
        this.tapMarker.position.set(p.x, 0.14, p.z)
        this.tapMarker.scale.setScalar(1)
        this.tapMarker.visible = true
        this.tapMarkerAge = 0
      }
      void this.walkTo(id).then((arrived) => {
        // Require BOTH a real arrival and current range: a superseded walk
        // resolves false, and the stuck watchdog's graceful give-up resolves
        // true but can leave the keeper short of the target.
        if (!arrived || !this.keeper || !this.interactables || this.overlayActive) return
        const now = this.interactables.positionOf(id)
        if (now && dist(this.keeper.position, now) <= this.interactables.rangeOf(id)) {
          this.fireInteract(id)
        }
      })
      return
    }
    this.fireInteract(id)
  }

  private fireInteract(id: InteractableId): void {
    // Muck-scene interactions are world responses first (shovel in hand,
    // pile scooped) — range-gated here exactly as petting is. The event
    // still goes up so the shell can cue and count.
    if ((id === 'muck-shovel' || id.startsWith('muck-pile:')) && this.keeper && this.interactables) {
      const p = this.interactables.positionOf(id)
      if (p && dist(this.keeper.position, p) <= this.interactables.rangeOf(id)) {
        this.muckScene?.handleInteract(id)
      }
      this.events.onInteract?.(id)
      return
    }
    this.events.onInteract?.(id)
  }

  // -------------------------------------------------------------------------
  // WorldApi state setters
  // -------------------------------------------------------------------------

  /**
   * The first stroke of a visit is a moment enjoyed. Hearts and happy sounds
   * are the petting scene's to give, sparsely; no jump for joy on every stroke.
   */
  reactToPetting(_animalId: string, firstStroke: boolean): void {
    if (firstStroke) this.events.onMomentEnjoyed?.('petting')
  }

  nearestResident(habitatId: string): string | null {
    const habitat = this.plan.byId.get(habitatId)
    if (!habitat || !this.keeper || !this.animals) return null
    let nearest: string | null = null
    let best = Infinity
    for (const view of this.pendingAnimals) {
      if (view.speciesId !== habitat.speciesId) continue
      const pos = this.animals.positionOf(view.animalId)
      if (!pos) continue
      const distance = dist(this.keeper.position, pos)
      if (distance < best) { best = distance; nearest = view.animalId }
    }
    return nearest
  }

  setQualityPolicy(tier: 'high' | 'low', probing: boolean): void {
    this.qualityPolicy = { tier, probing }
    this.core?.setQualityPolicy(tier, probing)
    if (this.farm) applyFarmTier(this.farm, tier)
    this.farmEdit?.refresh()
  }

  setDayPhase(phase: DayPhase, coopEggsCollected?: boolean): void {
    if (this.phase === 'gatesOpen' && phase !== this.phase) this.sweepers.reset()
    this.phase = phase
    this.farm?.setDayPhase(phase, coopEggsCollected)
    this.visitors?.setDayPhase(phase)
    this.applyGateOpen()
  }

  /**
   * The evening over the farm (N-78): 0 is the day, 1 night. Once the sun
   * starts to set the gate stops letting visitors in and those inside head
   * home the way they do when the keeper shuts the gate; the keeper's own
   * latch and the day's takings are untouched.
   */
  setEvening(level: number): void {
    const next = Math.min(1, Math.max(0, level))
    const homewardChanged = (next > 0) !== (this.evening > 0)
    this.evening = next
    this.farm?.setEvening(next)
    if (homewardChanged) this.applyGateOpen()
  }

  setGateOpen(open: boolean): void {
    this.gateOpen = open
    this.applyGateOpen()
  }

  /**
   * The latch the keeper set, gated by what the phase permits: the entrance
   * gate is shut outside the trading day however the child left it, and the
   * latch is theirs again the moment the park reopens.
   */
  private applyGateOpen(): void {
    const trading = this.phase === 'gatesOpen' || this.phase === 'settlement'
    // From sunset on (N-78) the gate closes for the night whatever the latch.
    const evening = this.evening > 0
    const latched = trading && this.gateOpen && !evening
    this.farm?.setGateLatched(latched)
    // Arrivals only during gatesOpen: at settlement the day's takings are
    // being counted and nobody new should be walking in behind them.
    this.visitors?.setArrivalsOpen(this.phase === 'gatesOpen' && this.gateOpen && !evening)
  }

  setAnimals(allViews: readonly AnimalView[]): void {
    this.pendingAnimals = allViews
    if (!this.animals || !this.interactables) return
    // The chicks are a brood, not animals to tap, pet or name: they are drawn
    // together and the rest of the farm never sees them one by one.
    const chicks = allViews.filter((view) => view.speciesId === brooderLayout.speciesId)
    const animalViews = allViews.filter((view) => view.speciesId !== brooderLayout.speciesId)
    this.animals.setAnimals(animalViews)
    this.brood?.setCount(chicks.length)
    if (chicks[0]) this.brood?.setSpirits(spiritsFor(chicks[0]))
    this.farm?.brooder.setLit(chicks.length > 0)
    // The mother hen is the first hen in the save, and only once there are chicks to visit.
    const mother = chicks.length > 0 ? motherHenOf(animalViews) : undefined
    this.animals.setMother(mother?.animalId ?? null)
    this.nameTags?.sync(animalViews)
    this.refreshPlacedObstacles()
    const canHold = animalViews.some(a => a.speciesId === 'guinea-pig')
    for (const [species, def] of Object.entries(holdingBenches)) {
      const bench = this.farm?.scene.getObjectByName(def.id)
      if (bench && canHold && animalViews.some(a => a.speciesId === species)) {
        this.interactables.register({id:def.id,object:bench,rangeM:worldFeel.interactionRangeM.habitat,anchorHeightM:1})
      } else this.interactables.unregister(def.id)
    }
    this.visitors?.setPastures(animalViews.map(a => a.speciesId), this.plan)
    this.interactables.unregisterByPrefix('animal:')
    for (const view of animalViews) {
      const object = this.animals.objectOf(view.animalId)
      if (!object) continue
      this.interactables.register({
        id: `animal:${view.animalId}`,
        object,
        rangeM: worldFeel.interactionRangeM.animal,
        anchorHeightM: this.animals.emoteHeightOf(view.animalId) + 0.15,
      })
    }
    // Restore both compartments from the day's saved animal care.
    if (this.farm) {
      for (const { layout, trough } of this.farm.habitatRefs.values()) {
        const residents = allViews.filter((view) => view.speciesId === layout.speciesId)
        trough.setResidentCount(residents.length)
        trough.feed.visible = residents.some((view) => view.fedToday)
        trough.water.visible = residents.some((view) => view.troughFilled)
      }
    }
  }

  setVisitors(count: number, moodLevel: number, seed: number, handled?: readonly ScrapId[]): void {
    this.visitors?.setVisitors(count, moodLevel, seed, handled)
  }

  setCleanliness(byHabitat: Record<string, number>): void {
    this.farm?.setCleanliness(byHabitat)
    this.visitors?.setCleanliness(byHabitat)
  }

  setDecorations(placed: Record<string, string>): void {
    if (!this.farm) return
    this.slotDecorations = placed
    this.farm.setDecorations(placed)
    this.refreshDecorationInteractables()
    this.refreshPlacedObstacles()
  }

  /** Render the freely placed items and make each one interactable (move flow). */
  setPlacedItems(items: readonly PlacedItem[]): void {
    this.placedItems = items
    if (!this.farm) return
    this.farm.setPlacedItems(items)
    this.refreshDecorationInteractables()
    this.refreshPlacedObstacles()
    this.farmEdit?.refresh()
  }

  /**
   * Whatever stands in the park only once it has been made or bought is real
   * to the keeper's steering too: placed and slotted decorations, the egg
   * stall, and the guinea garden's hutch once there are guinea pigs.
   */
  private refreshPlacedObstacles(): void {
    if (this.staticObstacleCount === 0) return
    const live = this.obstacles as ObstacleCircle[]
    live.length = this.staticObstacleCount
    const bins: ObstacleCircle[] = []
    for (const it of this.placedItems) {
      const shapes = decorationObstacles(it.itemId, it, it.rot)
      if (it.itemId === 'dec-bin') bins.push(...shapes)
      live.push(...shapes)
    }
    for (const [itemId, slotId] of Object.entries(this.slotDecorations)) {
      const at = decorationSlots[slotId]
      if (at && this.farm?.slotGroups.get(slotId)?.children.length) live.push(...decorationObstacles(itemId, at, 0))
    }
    // The egg stall is there once the child has built it.
    if (this.farm?.eggCounter.visible) live.push(...eggStallObstacles())
    // Items change here, so the radio re-checks that its spot is still free.
    if (this.radio?.visible) this.radio.moveTo(this.radioSpot())
    if (this.radio) live.push(...this.radio.obstacles())
    const guinea = this.plan.byId.get('guinea-garden')
    if (guinea && this.farm?.habitatRefs.get('guinea-garden')?.hutch?.visible) live.push(...hutchObstacles(guinea))
    this.projects?.place(this.plan, live)
    this.visitors?.setBins(bins, live)
    this.animals?.setScenery(live)
  }

  private refreshDecorationInteractables(): void {
    if (!this.farm || !this.interactables) return
    this.interactables.unregisterByPrefix('decoration:')
    for (const [itemId, slotId] of Object.entries(this.slotDecorations)) {
      const slot = this.farm.slotGroups.get(slotId)
      if (!slot || slot.children.length === 0) continue
      this.interactables.register({
        id: `decoration:${itemId}`,
        object: slot,
        rangeM: worldFeel.interactionRangeM.decoration,
        anchorHeightM: 1.6,
      })
    }
    for (const it of this.placedItems) {
      const ref = this.farm.placedRefs.get(it.instanceId)
      if (!ref) continue
      this.interactables.register({
        id: `decoration:placed-${it.instanceId}`,
        object: ref,
        rangeM: worldFeel.interactionRangeM.decoration,
        anchorHeightM: it.itemId === 'dec-bin' ? .65 : 1.6,
      })
    }
  }

  // -------------------------------------------------------------------------
  // Farm layout
  // -------------------------------------------------------------------------

  beginFarmEdit(): FarmEditView {
    if (this.farmEdit) return this.farmEdit
    this.sweepers.reset()
    const start = this.keeper?.position
    this.guideEditStart = this.guide?.position() ?? null
    const view = new FarmView(
      () => this.core?.canvas.getBoundingClientRect() ?? { left: 0, top: 0, width: 1, height: 1 },
      () => this.core?.requestStillFrame(),
      () => {
        this.farmEdit = null
        if (this.guestRobot) this.guestRobot.visible = !!this.helperRefs
        this.guideEditStart = null
        // Undo may have made the original standing place clear again.
        if (start) this.restoreKeeper(start)
        if (this.guide?.resumeAfterEdit() && this.guideWalk?.arrived) void this.takeGuideTo(this.guideWalk.target)
        this.setOverlayActive(this.overlayActive)
      },
    )
    this.farmEdit = view
    if (this.guestRobot) this.guestRobot.visible = false
    if (this.farm) view.attach(this.farm, this.plan)
    if (this.tapMarker) this.tapMarker.visible = false
    this.keeper?.setJoystickVector(null)
    this.setOverlayActive(this.overlayActive)
    return view
  }

  /** A fence, pond or decoration may now occupy the original spot. */
  private restoreKeeper(at: Pt): void {
    const radius = feel.movement.keeperRadiusM
    const clear = (p: Pt) => isStandable(p, this.obstacles, radius)
    const fallback = () => clampKeeper(standingSpotNear(
      landmarks.keeperSpawn, at, 1, this.obstacles, 5, radius, this.plan.fenced,
    ))
    const spot = clear(at) ? at : fallback()
    this.keeper?.restorePosition(clear(spot) ? spot : landmarks.keeperSpawn)
  }

  /** Find grass near the green using the same footprint as the edit preview. */
  findFreeSpot(itemId = '', rot = 0, instanceId = ''): Pt | null {
    const centre = landmarks.green
    for (let r = 2; r <= 16; r += 1.5) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        const p = { x: centre.x + Math.cos(a) * r, z: centre.z + Math.sin(a) * r }
        if (this.isPlacementSpotValid(p, itemId, rot, instanceId)) return p
      }
    }
    return null
  }

  private isPlacementSpotValid(p: Pt, itemId = '', rot = 0, instanceId = ''): boolean {
    if (this.projects?.blocks(p, feel.placement.obstacleClearanceM)) return false
    const plan = { ...this.plan, items: this.placedItems }
    return !itemProblem(plan, { ...p, itemId, instanceId, rot })
  }

  setKeeperCostume(costumeId: string | null): void {
    this.keeper?.setCostume(costumeId)
  }

  setKeeperOutfit(outfit: Partial<Record<'hat' | 'boots' | 'neck' | 'outfit', string | null | undefined>>): void {
    this.keeper?.setOutfit(outfit)
  }

  setKeeperLook(look: unknown): void {
    this.keeperLook = look
    this.keeper?.setLook(look)
  }

  showChoreOutcome(habitat: string, kind: 'fed' | 'watered' | 'cleaned' | 'eggs' | 'counted'): void {
    if (!this.farm || !this.animals) return
    const refs = this.farm.habitatRefs.get(habitat)
    switch (kind) {
      case 'fed': {
        if (refs) {
          refs.trough.setResidentCount(this.pendingAnimals.filter(view => view.speciesId === refs.layout.speciesId).length)
          refs.trough.feed.visible = true
        }
        if (habitat === brooderLayout.habitatId) this.brood?.feed(this.reducedMotion)
        else this.animals.showFed(habitat)
        break
      }
      case 'watered': {
        if (refs) refs.trough.water.visible = true
        this.animals.emoteHabitat(habitat, 'droplet')
        break
      }
      case 'cleaned': {
        this.farm.setCleanliness({ [habitat]: 1 })
        this.animals.emoteHabitat(habitat, 'sparkle')
        break
      }
      case 'eggs': {
        if (habitat === 'chicken-coop') for (const nest of this.farm.nestBoxes) nest.eggs.visible = false
        this.animals.emoteHabitat(habitat, 'egg')
        break
      }
      case 'counted': {
        // Counted: a little scatter and a chorus of peeps.
        this.brood?.scatter(this.reducedMotion)
        break
      }
    }
  }

  setHelpers(programs: readonly string[], water: boolean, design?: Design): void {
    this.programmed = this.placedItems.filter(it => it.itemId === 'dec-sweeper' && programs.includes(it.instanceId))
    // Borrowed machines never enter the shop inventory or the editable layout.
    this.volunteer?.setActive(water, design?.tank ? design : undefined)
    this.helperRefs = undefined
    if (this.guestRobot && (!design || design.tank)) {
      discard(this.guestRobot)
      this.guestRobot = undefined
    }
    if (design && !design.tank && this.farm) {
      const id = 'factory-guest'
      const spot = this.findFreeSpot('dec-sweeper', 0, id)
      if (!spot) {
        if (this.guestRobot) this.guestRobot.visible = false
        return
      }
      if (!this.guestRobot) {
        this.guestRobot = factoryRobot(design)
        this.guestRobot.name = id
        this.farm.scene.add(this.guestRobot)
      }
      this.guestRobot.visible = !this.farmEdit
      this.guestRobot.position.set(spot.x, 0, spot.z)
      this.programmed = [...this.programmed, { ...spot, instanceId:id, itemId:'dec-sweeper', rot:0 }]
      this.helperRefs = new Map(this.farm.placedRefs)
      this.helperRefs.set(id, this.guestRobot)
    }
  }

  hasGuest(id: string): boolean { return this.visitors?.hasGuest(id) ?? false }

  guestReply(id: string, accepted?: ScrapId): void { this.visitors?.replyToKeeper(id, accepted) }

  private heldOwner?: string
  private ownerPresent = false
  private readonly guests = new Set<string>()

  private updateGuestTargets(): void {
    const items = this.interactables
    if (!items || !this.visitors) return
    this.guests.clear()
    if (this.heldOwner) {
      this.visitors.forEachGuest((id, object) => {
        this.guests.add(id)
        const target = `visitor:${id}` as const
        if (!items.has(target)) items.register({ id: target, object, rangeM: 2, anchorHeightM: .9 })
      })
    }
    for (const id of this.guestTargets) if (!this.guests.has(id)) items.unregister(`visitor:${id}`)
    this.guestTargets.clear()
    for (const id of this.guests) this.guestTargets.add(id)
    const wasHere = this.ownerPresent
    this.ownerPresent = !!this.heldOwner && this.guests.has(this.heldOwner)
    if (wasHere && this.heldOwner && !this.ownerPresent) this.events.onScrapOwnerLeft?.()
  }

  private readonly guestTargets = new Set<string>()

  setPathLitter(litter: readonly ScrapId[], sites?: GameDayState['pathSites'], held?: ScrapId): void {
    const path = this.pathSweep
    if (!path || !this.interactables || !this.keeper) return
    this.heldOwner = held && sites?.[held]?.visitorId
    path.carry(this.keeper, held)
    this.updateGuestTargets()
    if (this.sweeping) return path.addLitter(litter)
    this.sweepers.scatter(litter, sites)
    path.scatter(litter, sites)
    for (const [id, object] of path.pieces) {
      const target = `scrap:${id}` as const
      // While returning a piece, a tap at a visitor's feet should reach
      // the visitor even if they are standing over a second piece.
      if (!held && object.visible) this.interactables.register({ id: target, object, rangeM: 1.6, anchorHeightM: .12 })
      else this.interactables.unregister(target)
    }
  }

  openPathSweep(): SweepView | null {
    const path = this.pathSweep, core = this.core, rig = this.cameraRig
    if (!path || !core || !rig || !path.root.visible) return null
    this.sweeping = true
    rig.focusOnGround(path.root.position, this.reducedMotion)
    path.restore([], true)
    this.keeper?.setStance({pose:'crouch', at:path.stance(), yaw:0, lift:0})
    // The sweep controls own input, while the normal farm loop keeps visitors
    // walking and follows the camera as it moves in towards the litter.
    core.setOverlayActive(false)
    return {
      path, camera:rig.camera, bounds:() => core.canvas.getBoundingClientRect(),
      framed:() => rig.groundFramed,
      onFrame:draw => { this.drawSweepTargets = draw },
      close:() => {
        this.drawSweepTargets = null
        this.sweeping = false
        this.keeper?.setStance(null)
        path.setToolsReady(false)
        rig.focusOnGround(null, this.reducedMotion)
        core.setOverlayActive(this.overlayActive)
      },
    }
  }

  openPetting(animalId: string, held: boolean): PettingView | null {
    const core = this.core, rig = this.cameraRig, keeper = this.keeper
    const actor = this.animals?.actor(animalId)
    if (!core || !rig || !keeper || !actor || !this.animals) return null
    this.petting?.close()
    const animals = this.animals
    const scene: PettingScene = new PettingScene({
      keeper, actor, camera: rig, held,
      canvasSize: () => core.viewport,
      reducedMotion: () => this.reducedMotion,
      sparkle: (heart, sound) => animals.pettingSparkle(animalId, heart, sound),
      onClosed: () => {
        if (this.petting === scene) this.petting = null
        core.setOverlayActive(this.overlayActive)
      },
    })
    this.petting = scene
    // The petting controls own input; the farm keeps drawing behind them.
    core.setOverlayActive(false)
    return scene
  }

  setOverlayActive(active: boolean): void {
    this.overlayActive = active
    const paused = active || !!this.farmEdit
    this.core?.setOverlayActive(paused, active && !this.farmEdit)
    this.input?.setEnabled(!paused)
    if (paused) {
      this.nameTags?.hideAll()
      this.keeper?.cancelWalk()
    }
  }

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on
    this.stage?.setReducedMotion(on)
    this.grid?.setReducedMotion(on)
  }

  getAnchorFor(target: InteractableId): Vec2 | null {
    if (!this.interactables || !this.cameraRig || !this.core || this.farmEdit) return null
    const { w, h } = this.core.viewport
    return this.interactables.getAnchorFor(target, this.cameraRig.camera, w, h)
  }

  async walkTo(target: InteractableId): Promise<boolean> {
    if (!this.interactables || !this.keeper || this.farmEdit) return false
    const p = this.interactables.positionOf(target)
    if (!p) return false
    if (target.startsWith('visitor:')) this.visitors?.waitForHandoff(target.slice(8))
    // Stop a stride short of the thing itself, not inside it — and somewhere a
    // body actually fits. A pen's anchor is its gate, which sits ON the fence
    // line, so the old straight-line stop point regularly landed inside a fence
    // circle: the keeper then shoved at the rails until the watchdog gave up.
    // A muck pile is INSIDE a pen the keeper may be outside of, and
    // standingSpotNear's same-side rule (right for gate anchors) would send
    // them to the wrong side of the fence, out of scoop range. Walk to the
    // pile itself — routeTo already takes the gate — and let arriveRadius
    // stop the stride beside it.
    if (target.startsWith('muck-pile:')) {
      return this.keeper.walkToPoint(p)
    }
    const from = this.keeper.position
    const range = this.interactables.rangeOf(target)
    // The keeper counts as arrived a little early, so aim far enough inside the
    // range that they can always reach what they came for.
    const within = Math.min(range * 0.85, range - feel.movement.arriveRadius - 0.05)
    const stop = Math.min(dist(from, p), Math.max(0.6, within))
    // The camera follows the keeper and looks along -z, so a table the keeper
    // reaches from the side ends up off the edge of a portrait phone. Stand on
    // the camera's side of a project table: it then sits centred, in front.
    const projectTable = target === 'picnic' || target === 'garden' || target === 'lunch'
    const approach = projectTable ? { x: p.x + Math.sin(worldFeel.cameraAzimuthRad) * 10, z: p.z + Math.cos(worldFeel.cameraAzimuthRad) * 10 } : from
    return this.keeper.walkToPoint(standingSpotNear(approach, p, stop, this.obstacles, range, 0.3, this.plan.fenced))
  }

  setRunning(running: boolean): void {
    if (!running) this.nameTags?.hideAll()
    this.core?.setRunning(running)
  }

  // -------------------------------------------------------------------------
  // Extras beyond the contract
  // -------------------------------------------------------------------------

  setJoystickVector(v: { x: number; y: number } | null): void {
    if (!this.farmEdit) this.keeper?.setJoystickVector(v)
  }

  setGarden(project?: Garden): void {
    if (this.projects?.setGarden(project)) this.refreshPlacedObstacles()
  }

  setPicnic(project?: PicnicProject): void {
    if (this.projects?.setPicnic(project)) this.refreshPlacedObstacles()
  }

  hasLunchTable(): boolean {
    return !!this.projects?.isPlaced('lunch')
  }

  setEggStall(project?: EggStallProject): void {
    this.farm?.setEggStall(project)
    this.refreshPlacedObstacles()
    if (this.farm && this.interactables) {
      if (project && !this.interactables.has('egg-counter')) {
        this.interactables.register({id:'egg-counter', object:this.farm.eggCounter, rangeM:1.9, anchorHeightM:1.45})
      } else if (!project) this.interactables.unregister('egg-counter')
    }
    if (this.visitors) {
      this.visitors.collectOrder = project?.stage === 'stocked' ? () => {
        this.events.onStallCollection?.()
        return project.boxSize ?? 6
      } : null
    }
  }

  setExpansionBuilt(built: boolean): void {
    this.expansionBuilt = built
    this.applyExpansionBuilt() // no-ops before mount; mount() replays it
  }

  private applyExpansionBuilt(): void {
    if (!this.farm || !this.interactables) return
    this.farm.setExpansionBuilt(this.expansionBuilt)
    const gateAnchor = this.farm.habitatRefs.get('duck-pond')?.gateAnchor
    if (!this.expansionBuilt || !gateAnchor) {
      this.interactables.unregister('habitat:duck-pond')
    } else if (!this.interactables.has('habitat:duck-pond')) {
      this.interactables.register({
        id: 'habitat:duck-pond',
        object: gateAnchor,
        rangeM: worldFeel.interactionRangeM.habitat,
        anchorHeightM: 1.4,
      })
    }
  }

  beginMuckScene(opts: MuckSceneOpts): MuckSceneApi | null {
    if (!this.farm || !this.interactables || !this.keeper) return null
    this.muckScene?.end()
    const scene = new MuckSceneSystem(
      this.farm.scene,
      this.interactables,
      this.keeper,
      this.obstacles,
      opts,
      () => {
        if (this.muckScene === scene) this.muckScene = null
      },
      this.plan.byId,
    )
    this.muckScene = scene
    return scene
  }

  endMuckScene(): void {
    this.muckScene?.end()
  }

  muckInteract(id: InteractableId): void {
    if (id !== 'muck-shovel' && !id.startsWith('muck-pile:')) return
    this.dispatchInteract(id)
  }

  setRadioVisible(visible: boolean): void {
    this.radioShown = visible
    if (!this.radio || this.radio.visible === visible) return
    if (visible) this.radio.moveTo(this.radioSpot())
    this.radio.setVisible(visible, this.interactables)
    this.refreshPlacedObstacles()
  }

  /**
   * The radio's home spot is kept free for new items, but an item placed
   * there before the radio existed stays put: the radio then stands at the
   * first nearby spot that is free, rather than on top of it.
   */
  private radioSpot(): Pt {
    const home = feel.radio.at
    const taken = (p: Pt): boolean =>
      this.placedItems.some((it) => Math.hypot(p.x - it.x, p.z - it.z) < feel.placement.minItemSpacingM)
    if (!taken(home)) return home
    for (const o of feel.radio.fallbackOffsets) {
      const p = { x: home.x + o.x, z: home.z + o.z }
      if (!taken(p) && this.isPlacementSpotValid(p)) return p
    }
    return home
  }

  setGuideVisible(visible: boolean): void {
    this.guide?.setVisible(visible)
    // A hidden guide must not keep offering a contextual button — and a
    // re-shown one (tour restarted) needs it registered again, since hiding
    // dropped it from the registry rather than merely toggling a flag.
    if (!visible) {
      this.interactables?.unregister('guide')
    } else if (this.guide && this.interactables && !this.interactables.has('guide')) {
      this.interactables.register({
        id: 'guide',
        object: this.guide.group,
        rangeM: feel.guide.interactRangeM,
        anchorHeightM: feel.guide.bubbleHeightM,
      })
    }
  }

  guideLeadTo(target: InteractableId): Promise<boolean> {
    return this.takeGuideTo(target)
  }

  guideGoHome(): Promise<boolean> {
    return this.takeGuideTo('home')
  }

  /** The tour waits on this promise. Replacing the ground cancels the
   * old rig's walk, so continue towards the new anchor unless a different
   * tour step (including Skip) has superseded this one. */
  private async takeGuideTo(target: InteractableId | 'home'): Promise<boolean> {
    const walk = { target, arrived: false }
    this.guideWalk = walk
    while (this.guide && this.guideWalk === walk) {
      const guide = this.guide
      const to = target === 'home' ? landmarks.guideHome : this.interactables?.positionOf(target)
      if (!to) return false
      const arrived = await guide.walkToPoint(to)
      if (guide !== this.guide) continue
      walk.arrived = arrived
      return arrived && this.guideWalk === walk
    }
    return false
  }

  guideFaceKeeper(): void {
    this.guideWalk = null
    this.guide?.cancelWalk()
    const keeperPos = this.keeper?.position
    if (keeperPos) this.guide?.faceToward(keeperPos)
  }

  guidePosition(): Vec2 | null {
    const p = this.guide?.position()
    return p ? { x: p.x, y: p.z } : null
  }
}
