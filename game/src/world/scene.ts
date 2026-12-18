/**
 * The farm scene draws the paths and homes in the keeper’s plan alongside
 * the barn, office, gate, value box and trees. Day-phase lighting grades over
 * `tuning.feel.lighting`; every colour comes from `tuning.feel.palette`.
 */

import * as THREE from 'three'
import { buildBench } from './models/decorations'
import type { DayPhase, EggStallProject } from '@core/types'
import { createRng } from '@core/rng'
import { feel } from '@tuning/index'
import {
  fullFarm,
  brooderWallLines,
  decorationSlots,
  GROUND_HALF,
  benchPosition,
  furniturePlace,
  nestBoxPlaces,
  holdingBenches,
  landmarks,
  outwardGatePoint,
  PATH_WIDTH,
  pathObstacles,
  staticObstacles,
  treePositions,
  troughYaw,
  troughScale,
  type HabitatLayout,
  type Pt,
} from './layout'
import { P } from './palette'
import {
  buildBarn,
  buildCoopHouse,
  buildDuckPond,
  buildGateAndValueBox,
  buildGoatPlatform,
  buildHutch,
  buildNestBox,
  buildOffice,
  buildEggCounter,
  buildTrough,
  type GateBuild,
  type NestBoxBuild,
  type TroughBuild,
} from './models/buildings'
import { buildDecoration } from './models/decorations'
import {
  buildCountryside,
  buildGrassTufts,
  buildGround,
  buildMeadowLife,
  buildMudPatch,
  buildPaths,
  buildSky,
  buildTree,
  lookAtGrass,
} from './models/nature'
import { blowGrass } from './models/groundPaint'
import { buildBrooderWall, buildHabitatFence, buildPenGate } from './models/fences'
import { buildBrooder, type BrooderBuild } from './models/brooder'
import { worldFeel } from './worldFeel'

export interface HabitatRefs {
  /** All the home's scenery in one group, including the gate and furniture.
   * Its children use farm coordinates so a movable copy needs only a delta. */
  root: THREE.Group
  layout: HabitatLayout
  trough: TroughBuild
  /** Mess patches whose visibility tracks (1 - cleanliness). */
  messPatches: THREE.Mesh[]
  gateAnchor: THREE.Object3D
  hutch?: THREE.Group
}

export interface StaticInteractable {
  id: string
  object: THREE.Object3D
  rangeM: number
  anchorHeightM: number
}

export interface FarmScene {
  scene: THREE.Scene
  sun: THREE.DirectionalLight
  hemi: THREE.HemisphereLight
  gate: GateBuild
  habitatRefs: Map<string, HabitatRefs>
  nestBoxes: NestBoxBuild[]
  slotGroups: Map<string, THREE.Group>
  /** Freely placed items by instance id (positions the child chose). */
  placedRefs: Map<string, THREE.Group>
  /** Slow-turning decoration parts (windmill sails). */
  spinners: THREE.Object3D[]
  valueBoxCoinTarget: THREE.Object3D
  staticInteractables: StaticInteractable[]
  eggCounter: THREE.Group
  /** The chicks' pen beside the hen house (progression slice 2). */
  brooder: BrooderBuild
  setEggStall(project?: EggStallProject): void
  setDayPhase(phase: DayPhase, coopEggsCollected?: boolean): void
  /**
   * The evening laid over the day's light (N-78): 0 the day as it is, the
   * tuned glow share the sunset grade, 1 night. Not a day phase.
   */
  setEvening(level: number): void
  /** Keep the whole farm legible from above, including after sunset. */
  setLayoutMode(active: boolean): void
  setCleanliness(byHabitat: Record<string, number>): void
  setDecorations(placed: Record<string, string>): void
  /** Render the freely placed items (buy → place anywhere → move). */
  setPlacedItems(
    items: readonly { instanceId: string; itemId: string; x: number; z: number; rot: number }[],
  ): void
  /**
   * Add water, reeds and the trough at the chosen pond site.
   * When first built, registers `habitatRefs['duck-pond']` so chore visuals
   * (trough feed/water, mess patches, cleanliness) work like any other pen.
   * Returns the new habitat's gate anchor when (and only when) a fresh
   * registration happened — the caller wires the interactable.
   */
  setExpansionBuilt(built: boolean): THREE.Object3D | null
  applyGrassTier(tier: 'high' | 'low'): void
  /**
   * Latch the entrance gate open (the keeper has opened it) or shut. Latched
   * open it stands open and visitors come in; latched shut nobody new arrives,
   * but `updateGate` still swings the doors for anyone already inside who is
   * on their way out.
   */
  setGateLatched(open: boolean): void
  /**
   * @param passers World positions of anyone currently walking through the
   * gateway (arriving or leaving). While the gate is latched shut, the doors
   * open for them and close again behind them.
   */
  updateGate(dt: number, passers?: readonly Pt[]): void
  /** Pen gates swing open for the keeper alone, and close behind them. */
  updatePenGates(dt: number, keeper: Pt): void
  /** Keep the sun shadows centred on the keeper. */
  followShadow(at: Pt): void
  /**
   * Sun shadows on or off. The light itself must change: materials already
   * drawn keep their old shadow if only the renderer's switch is flipped.
   */
  setSunShadows(on: boolean): void
  dispose(): void
}

/** A pen gate's hinge pivot and the swing that opens it. */
interface PenGateRef {
  pivot: THREE.Group
  gate: Pt
  closedYaw: number
  /** Signed radians at fully open — always away from the pen. */
  swing: number
  openNow: number
  openTarget: number
}

/** How far from the middle of the pond its trodden bank lies. */
const POND_BANK_M = 3.4

/** How fast the render loop turns a spinner, in radians a second. */
const SPINNER_RATE = 0.8

/** Oak, blossom, pine and birch, placed so each side of the park has its own mix. */
const treeKinds = [0, 0, 2, 1, 0, 1, 3, 0, 2] as const

export function buildFarmScene(plan = fullFarm, initialTier: 'high' | 'low' = 'high'): FarmScene {
  const { pens: habitats, brooder: brooderLayout, paths: pathPolylines } = plan
  const scene = new THREE.Scene()
  const haze = new THREE.Color(P.skyHorizon)
  scene.background = haze
  const fog = new THREE.Fog(haze, 46, 118)
  scene.fog = fog
  const sky = buildSky()
  scene.add(sky.root, buildCountryside())

  // Lighting — one warm sun + hemisphere fill (style guide §2)
  const hemi = new THREE.HemisphereLight(
    new THREE.Color(feel.lighting.hemiSky),
    new THREE.Color(feel.lighting.hemiGround),
    feel.lighting.hemiIntensity,
  )
  const sun = new THREE.DirectionalLight(new THREE.Color(feel.lighting.sunColor), feel.lighting.sunIntensity)
  /** Where the sun stands from whatever it lights; each phase of the day moves it. */
  const sunFrom = new THREE.Vector3(...feel.lighting.sunPosition)
  sun.position.copy(sunFrom)
  // One soft shadow map that travels with the keeper (Full graphics only:
  // the renderer switches shadow maps off on the low tier).
  const reach = feel.lighting.shadowRadiusM
  sun.castShadow = true
  sun.shadow.mapSize.set(feel.lighting.shadowMapSize, feel.lighting.shadowMapSize)
  sun.shadow.normalBias = 0.03
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 90 })
  scene.add(hemi, sun, sun.target)
  /** Centre the shadowed area on a point, in whole texels so edges never crawl. */
  const followShadow = (at: Pt): void => {
    const texel = (reach * 2) / feel.lighting.shadowMapSize
    const x = Math.round(at.x / texel) * texel
    const z = Math.round(at.z / texel) * texel
    sun.target.position.set(x, 0, z)
    sun.position.copy(sunFrom).add(sun.target.position)
  }

  // Ground + paths
  scene.add(buildGround(GROUND_HALF, plan))
  scene.add(buildPaths(pathPolylines, plan))

  const staticInteractables: StaticInteractable[] = []
  const habitatRefs = new Map<string, HabitatRefs>()
  const homeRoot = (h: HabitatLayout): THREE.Group => {
    const root = new THREE.Group()
    root.name = `home-${h.habitatId}`
    scene.add(root)
    return root
  }

  // Mess patches: churned mud scattered in a pen (visibility tracks
  // 1 - cleanliness). Shared by the starter habitats and the built pond.
  const buildMessPatches = (h: HabitatLayout, root: THREE.Group): THREE.Mesh[] => {
    const messPatches: THREE.Mesh[] = []
    const rng = createRng(h.habitatId, 'mess')
    for (let i = 0; i < 5; i++) {
      const patch = buildMudPatch()
      const radius = 0.28 + rng.next() * 0.2
      patch.scale.set(radius * 2.3, 1, radius * 2.3)
      patch.rotation.y = i * 2.39996
      const dx = (rng.next() * 2 - 1) * (h.halfW - 1.4)
      const dz = (rng.next() * 2 - 1) * (h.halfD - 1.4)
      // At the pond that would be open water: the mud gathers on the bank instead.
      const toBank = h.speciesId === 'duck' ? POND_BANK_M / Math.hypot(dx, dz) : 1
      patch.position.set(h.center.x + dx * toBank, 0.004, h.center.z + dz * toBank)
      patch.visible = false
      messPatches.push(patch)
      root.add(patch)
    }
    return messPatches
  }

  // Pen gates: one hinged leaf standing in the gap the fence leaves.
  const penGates: PenGateRef[] = []
  const gateHeightFor = (h: HabitatLayout): number =>
    h.fenceStyle === 'wire' ? 0.9 : h.fenceStyle === 'picket' ? 1.0 : h.fenceStyle === 'brooder' ? 0.5 : 1.05

  const mountPenGate = (h: HabitatLayout, root: THREE.Group): void => {
    // Which way the fence line runs at the gate: a gate on an east or west
    // side hangs along z, one on a north or south side hangs along x.
    const onXSide = Math.abs(h.gate.x - h.center.x) >= h.halfW - 0.01
    const dir: Pt = onXSide ? { x: 0, z: 1 } : { x: 1, z: 0 }

    // Hinge at one end of the gap; the leaf reaches across to the other.
    const hinge: Pt = {
      x: h.gate.x - dir.x * (h.gateWidth / 2),
      z: h.gate.z - dir.z * (h.gateWidth / 2),
    }
    // Rotation about Y maps local +X to (cos y, -sin y), so this yaw lays the
    // shut gate exactly along the fence line.
    const closedYaw = Math.atan2(-dir.z, dir.x)

    // Swing outward, into the park rather than into the animals. Opening
    // rotates the tip along (dir.z, -dir.x), so the sign that agrees with the
    // outward normal is the one that does not sweep through the pen.
    const out = outwardGatePoint(h, 1)
    const n: Pt = { x: out.x - h.gate.x, z: out.z - h.gate.z }
    const sign = dir.z * n.x - dir.x * n.z >= 0 ? 1 : -1

    const pivot = buildPenGate(h.gateWidth, gateHeightFor(h))
    pivot.position.set(hinge.x, 0, hinge.z)
    pivot.rotation.y = closedYaw
    pivot.userData.faceGate = true
    root.add(pivot)
    penGates.push({
      pivot,
      gate: { x: h.gate.x, z: h.gate.z },
      closedYaw,
      swing: sign * (Math.PI / 2) * 0.95,
      openNow: 0,
      openTarget: 0,
    })
  }

  const mountTrough = (h: HabitatLayout, root: THREE.Group): TroughBuild => {
    const trough = buildTrough(h)
    trough.root.position.set(h.troughPos.x, 0, h.troughPos.z)
    trough.root.rotation.y = troughYaw(h)
    trough.root.scale.setScalar(troughScale(h))
    trough.root.userData.faceGate = h.speciesId !== 'goat'
    root.add(trough.root)
    return trough
  }

  const registerHome = (h: HabitatLayout, root: THREE.Group, trough: TroughBuild, hutch?: THREE.Group): THREE.Object3D => {
    const gateAnchor = new THREE.Object3D()
    gateAnchor.position.set(h.gate.x, 0, h.gate.z)
    root.add(gateAnchor)
    const messPatches = h === brooderLayout ? [] : buildMessPatches(h, root)
    habitatRefs.set(h.habitatId, { root, layout: h, trough, messPatches, gateAnchor, hutch })
    // The pond registers its own interaction when built.
    if (h !== plan.pond) staticInteractables.push({
      id: `habitat:${h.habitatId}`,
      object: gateAnchor,
      rangeM: worldFeel.interactionRangeM.habitat,
      anchorHeightM: h === brooderLayout ? 1.1 : 1.4,
    })
    return gateAnchor
  }

  // Habitats: fence + furniture + trough + mess patches
  const nestBoxes: NestBoxBuild[] = []
  for (const h of habitats) {
    const root = homeRoot(h)
    // The hen house's fence leaves a gap for the mother hen's hatch.
    const fence = buildHabitatFence(h, undefined, h.habitatId === 'chicken-coop' && plan.chicks ? [plan.hatch] : [])
    fence.userData.faceGate = true
    root.add(fence)
    mountPenGate(h, root)

    let furniture: THREE.Group | null = null
    if (h.habitatId === 'goat-pen') furniture = buildGoatPlatform()
    else if (h.habitatId === 'chicken-coop') {
      furniture = buildCoopHouse()
      for (const place of nestBoxPlaces(h)) {
        const nest = buildNestBox()
        nest.root.position.set(place.x, 0, place.z)
        nest.root.rotation.y = Math.PI
        nestBoxes.push(nest)
        root.add(nest.root)
      }
    }
    if (h.speciesId === 'guinea-pig' || h.speciesId === 'rabbit') {
      furniture = buildHutch()
      const position = benchPosition(h)
      const bench = buildBench()
      bench.position.set(position.x, 0, position.z)
      bench.name = holdingBenches[h.speciesId].id
      root.add(bench)
    }
    if (furniture) {
      const place = furniturePlace(h)
      furniture.position.set(place.at.x, 0, place.at.z)
      furniture.rotation.y = place.yaw
      root.add(furniture)
    }

    const hutch = h.speciesId === 'guinea-pig' && furniture ? furniture : undefined
    registerHome(h, root, mountTrough(h, root), hutch)
  }

  // The brooder beside the hen house: its low wall, a little gate, the lamp,
  // feeder, drinker and straw, and a sign while it waits for its chicks.
  const brooder = buildBrooder()
  if (plan.chicks) {
    const root = homeRoot(brooderLayout)
    brooder.root.position.set(plan.dx, 0, plan.dz)
    root.add(buildBrooderWall(brooderLayout, brooderWallLines(brooderLayout)), brooder.root)
    mountPenGate(brooderLayout, root)
    registerHome(brooderLayout, root, brooder.feeder)
  }

  // Barn, office, gate + value box
  const barn = buildBarn()
  barn.position.set(landmarks.barn.x, 0, landmarks.barn.z)
  scene.add(barn)
  staticInteractables.push({
    id: 'barn',
    object: barn,
    rangeM: worldFeel.interactionRangeM.barn,
    anchorHeightM: 2.6,
  })

  const office = buildOffice()
  office.position.set(landmarks.office.x, 0, landmarks.office.z)
  office.rotation.y = Math.PI + 0.3
  scene.add(office)
  const stall = buildEggCounter()
  stall.counter.position.set(landmarks.eggStall.x, 0, landmarks.eggStall.z)
  stall.counter.rotation.y = 0.3
  scene.add(stall.counter)
  staticInteractables.push({
    id: 'office',
    object: office,
    rangeM: worldFeel.interactionRangeM.office,
    anchorHeightM: 2.2,
  })

  const gate = buildGateAndValueBox()
  gate.root.position.set(landmarks.gate.x, 0, landmarks.gate.z)
  scene.add(gate.root)
  staticInteractables.push({
    id: 'gate',
    object: gate.root,
    rangeM: worldFeel.interactionRangeM.gate,
    anchorHeightM: 2.3,
  })
  staticInteractables.push({
    id: 'valuebox',
    object: gate.valueBox,
    rangeM: worldFeel.interactionRangeM.valuebox,
    anchorHeightM: 1.6,
  })

  // Built duck pond (replaces the tease once the unlock is bought)
  let pondBuilt = false
  let pondGroup: THREE.Group | null = null
  const setExpansionBuilt = (built: boolean): THREE.Object3D | null => {
    if (built === pondBuilt || !plan.pond) return null
    pondBuilt = built
    if (!built) {
      if (pondGroup) pondGroup.visible = false
      return null
    }
    if (pondGroup) {
      pondGroup.visible = true
      return null
    }
    // The pond has a trough, mess patches and a gate anchor like any pen.
    const h = plan.pond
    pondGroup = homeRoot(h)
    const pond = buildDuckPond(landmarks.expansionPlotRadius - 0.6)
    pond.position.set(h.center.x, 0, h.center.z)
    // The house and jetty are part of the bank model. Mirror the bank
    // with its trough so the house always stands on the opposite side.
    pond.scale.x = Math.sign(h.troughPos.x - h.center.x)
    pond.userData.faceGate = true
    pondGroup.add(pond)
    return registerHome(h, pondGroup, mountTrough(h, pondGroup))
  }

  // Trees
  const trees = treePositions.map((t, i) => {
    const tree = buildTree(treeKinds[i % treeKinds.length]!)
    tree.position.set(t.x, 0, t.z)
    tree.rotation.y = (i * 2.39996) % (Math.PI * 2)
    scene.add(tree)
    return tree
  })

  // Decoration slots (empty groups; setDecorations fills them)
  const slotGroups = new Map<string, THREE.Group>()
  for (const [slotId, pos] of Object.entries(decorationSlots)) {
    const g = new THREE.Group()
    g.name = slotId
    g.position.set(pos.x, 0, pos.z)
    slotGroups.set(slotId, g)
    scene.add(g)
  }

  // Grass tufts and wild flowers, replaced per quality tier
  let grass: THREE.InstancedMesh | null = null
  let meadow: THREE.Mesh | null = null
  const grassAvoid = [
    ...staticObstacles(plan),
    { x: stall.counter.position.x, z: stall.counter.position.z, r: 0.9 },
    // The paths. Without these the scatter knew about fences, trees and
    // buildings but nothing about the gravel, so spikes of meadow grass grew
    // straight up through the middle of every path in the park.
    // A little wider than the path itself, whose edge wanders into the grass.
    ...pathObstacles(0.8, PATH_WIDTH / 2 + 0.25, plan.paths),
    ...plan.fenced.map((h) => ({ x: h.center.x, z: h.center.z, r: Math.max(h.halfW, h.halfD) })),
  ]
  let grassTier: 'high' | 'low' | undefined
  const applyGrassTier = (tier: 'high' | 'low'): void => {
    if (tier === grassTier) return
    if (grass) {
      // The blade geometry is shared; only this scatter's own buffers go.
      scene.remove(grass)
      grass.dispose()
      grass = null
    }
    if (meadow) {
      scene.remove(meadow)
      meadow.geometry.dispose()
    }
    meadow = buildMeadowLife(tier === 'high' ? 1 : feel.quality.plantShareLow, plan)
    scene.add(meadow)
    const count = tier === 'high' ? feel.quality.grassTuftsHigh : feel.quality.grassTuftsLow
    grass = buildGrassTufts(count, GROUND_HALF, createRng('grass', tier), grassAvoid)
    scene.add(grass)
    grassTier = tier
  }
  applyGrassTier(initialTier)

  // --- Day phase: light grade + gate doors + eggs ---
  // The entrance gate is worked by the keeper now, not by the clock: the latch
  // is what they left it at, and `World` decides what the phase permits.
  let gateLatched = false
  let gateOpenNow = 0

  // The evening (N-78) is laid over the day's own grade rather than being a
  // part of the day: 0 is the phase's grade as it is, `sunsetGlowShare` the
  // evening's sunset grade (feel.lighting.sunset), 1 the night grade. Both setters relight through
  // `applyLight`, so a world sync that re-sends the day phase never undoes
  // the evening.
  let lightPhase: DayPhase = 'morning'
  let eveningLevel = 0
  let layoutMode = false
  const ca = new THREE.Color()
  const cb = new THREE.Color()
  const mixColour = (a: string, b: string, t: number): THREE.Color => ca.set(a).lerp(cb.set(b), t)
  const applyLight = (): void => {
    const base = worldFeel.dayPhaseLight[layoutMode ? 'gatesOpen' : lightPhase]
    const level = layoutMode ? 0 : eveningLevel
    const glow = feel.lighting.sunset
    const night = feel.lighting.night
    const split = feel.evening.sunsetGlowShare
    // Two legs: the day's grade to the sunset grade, then the sunset to night.
    const [from, to, t] = level <= split
      ? [base, glow, split > 0 ? level / split : 1]
      : [glow, night, (level - split) / (1 - split)]
    const k = Math.min(1, Math.max(0, t))
    const mix = (a: number, b: number): number => a + (b - a) * k
    sun.intensity = feel.lighting.sunIntensity * mix(from.sun, to.sun)
    sun.color.copy(mixColour(from.sunTint, to.sunTint, k))
    sunFrom.set(mix(from.sunFrom[0], to.sunFrom[0]), mix(from.sunFrom[1], to.sunFrom[1]), mix(from.sunFrom[2], to.sunFrom[2]))
    followShadow(sun.target.position)
    hemi.intensity = feel.lighting.hemiIntensity * mix(from.fill, to.fill)
    hemi.color.copy(mixColour(from.fillTint, to.fillTint, k))
    // The light thrown up from the ground warms into the sunset, then cools into night.
    hemi.groundColor.copy(
      level <= split
        ? mixColour(feel.lighting.hemiGround, glow.ground, k)
        : mixColour(glow.ground, night.ground, k),
    )
    haze.copy(mixColour(from.haze, to.haze, k))
    fog.color.copy(haze)
    sky.setColours(haze, mixColour(from.sky, to.sky, k).clone(), mixColour(from.cloud, to.cloud, k).clone())
  }

  const setLayoutMode = (active: boolean): void => {
    if (layoutMode === active) return
    layoutMode = active
    // Looking straight down, the cloud ring and haze can cover the entire
    // park. Leave a small tree at each trunk so its footprint is still clear.
    scene.background = active ? new THREE.Color(P.meadowDark) : haze
    scene.fog = active ? null : fog
    sky.root.visible = !active
    for (const tree of trees) tree.scale.setScalar(active ? 0.5 : 1)
    applyLight()
  }

  const setEvening = (level: number): void => {
    const next = Math.min(1, Math.max(0, level))
    if (next === eveningLevel) return
    eveningLevel = next
    applyLight()
  }

  const setDayPhase = (phase: DayPhase, coopEggsCollected?: boolean): void => {
    lightPhase = phase
    applyLight()
    // Rebuilding a fence or path can happen after the eggs have gone
    // into today's basket. Keep the new nest boxes in sync with that job.
    if (phase === 'morning' || coopEggsCollected !== undefined) {
      for (const n of nestBoxes) n.eggs.visible = !coopEggsCollected
    }
    if (phase === 'morning') {
      for (const refs of habitatRefs.values()) {
        refs.trough.feed.visible = false
        refs.trough.water.visible = false
      }
    }
  }

  const setGateLatched = (open: boolean): void => {
    gateLatched = open
  }

  /** Ease `now` toward `target` at the shared gate-swing rate. */
  const swingToward = (now: number, target: number, dt: number): number => {
    const step = dt / worldFeel.gateSwingSeconds
    return now < target ? Math.min(target, now + step) : Math.max(target, now - step)
  }

  const updateGate = (dt: number, passers: readonly Pt[] = []): void => {
    // Latched open, the gate stands open. Latched shut, it still opens for
    // anyone walking through it — a visitor already inside when the keeper
    // shuts the gate lets themselves out, and it closes behind them.
    const nearby =
      !gateLatched &&
      passers.some(
        (p) =>
          Math.hypot(p.x - landmarks.gate.x, p.z - landmarks.gate.z) <=
          worldFeel.entranceGateOpenRadiusM,
      )
    const target = gateLatched || nearby ? 1 : 0
    if (gateOpenNow === target) return
    gateOpenNow = swingToward(gateOpenNow, target, dt)
    const angle = gateOpenNow * (Math.PI / 2) * 0.9
    gate.doorL.rotation.y = -angle
    gate.doorR.rotation.y = angle
  }

  const updatePenGates = (dt: number, keeper: Pt): void => {
    for (const ref of penGates) {
      // One rule gives all three behaviours the design asks for: it opens as
      // the keeper walks up, closes once they are through and away from it,
      // and closes when they leave for somewhere else without going in.
      ref.openTarget =
        Math.hypot(keeper.x - ref.gate.x, keeper.z - ref.gate.z) <= worldFeel.penGateOpenRadiusM
          ? 1
          : 0
      if (ref.openNow === ref.openTarget) continue
      ref.openNow = swingToward(ref.openNow, ref.openTarget, dt)
      ref.pivot.rotation.y = ref.closedYaw + ref.openNow * ref.swing
    }
  }

  const setCleanliness = (byHabitat: Record<string, number>): void => {
    for (const [habitatId, refs] of habitatRefs) {
      const clean = byHabitat[habitatId] ?? 1
      const mess = 1 - Math.min(1, Math.max(0, clean))
      refs.messPatches.forEach((patch, i) => {
        patch.visible = mess > (i + 0.5) / refs.messPatches.length
      })
    }
  }

  // --- Decorations ---
  // `spinners` keeps its identity (the render loop holds a reference); its
  // contents rebuild from the two sources: legacy slot decorations and
  // freely placed items.
  // The breeze is one of them, unseen: the loop turns spinners only when motion
  // is wanted, so clouds and trees that take their time from it hold still for
  // anyone who asked for less.
  const breeze = new THREE.Object3D()
  const spinners: THREE.Object3D[] = [breeze]
  let slotSpinners: THREE.Object3D[] = []
  let placedSpinners: THREE.Object3D[] = []
  const rebuildSpinners = (): void => {
    spinners.length = 0
    spinners.push(breeze, ...slotSpinners, ...placedSpinners)
  }
  const setDecorations = (placed: Record<string, string>): void => {
    slotSpinners = []
    for (const g of slotGroups.values()) g.clear()
    for (const [itemId, slotId] of Object.entries(placed)) {
      const slot = slotGroups.get(slotId)
      if (!slot) continue
      const built = buildDecoration(itemId)
      if (!built) continue
      slot.add(built.root)
      if (built.spinner) slotSpinners.push(built.spinner)
    }
    rebuildSpinners()
  }

  // --- Freely placed items (buy → place anywhere → pick up and move) ---
  const placedGroup = new THREE.Group()
  placedGroup.name = 'placed-items'
  scene.add(placedGroup)
  const placedRefs = new Map<string, THREE.Group>()
  const setPlacedItems = (
    items: readonly { instanceId: string; itemId: string; x: number; z: number; rot: number }[],
  ): void => {
    placedGroup.clear()
    placedRefs.clear()
    placedSpinners = []
    for (const it of items) {
      const built = buildDecoration(it.itemId)
      if (!built) continue
      built.root.position.set(it.x, 0, it.z)
      built.root.rotation.y = it.rot
      built.root.name = `placed:${it.instanceId}`
      placedGroup.add(built.root)
      placedRefs.set(it.instanceId, built.root)
      if (built.spinner) placedSpinners.push(built.spinner)
    }
    rebuildSpinners()
  }

  scene.onBeforeRender = (_renderer, _scene, camera) => {
    if (grass) lookAtGrass(grass, camera)
    const seconds = breeze.rotation.z / SPINNER_RATE
    sky.drift((seconds / feel.lighting.cloudLapSeconds) * Math.PI * 2)
    const sway = (seconds / feel.lighting.breezeSeconds) * Math.PI * 2
    blowGrass(sway)
    trees.forEach((tree, i) => {
      tree.rotation.z = Math.sin(sway + i * 1.7) * feel.lighting.treeSwayRad
    })
  }

  return {
    scene,
    sun,
    hemi,
    gate,
    habitatRefs,
    nestBoxes,
    slotGroups,
    placedRefs,
    spinners,
    valueBoxCoinTarget: gate.coinTarget,
    staticInteractables,
    setDayPhase,
    setEvening,
    setLayoutMode,
    setCleanliness,
    setDecorations,
    setPlacedItems,
    eggCounter: stall.counter,
    brooder,
    setEggStall(project) {
      stall.counter.visible = !!project
      stall.sun.visible = project?.sign === 'sun'
      stall.clover.visible = project?.sign === 'clover'
      stall.carton.visible = project?.stage === 'stocked'
      stall.half.visible = project?.boxSize !== 12
      stall.dozen.visible = project?.boxSize === 12
    },
    setExpansionBuilt,
    applyGrassTier,
    setGateLatched,
    updateGate,
    updatePenGates,
    followShadow,
    setSunShadows: (on) => {
      sun.castShadow = on
      if (on) return
      sun.shadow.map?.dispose()
      sun.shadow.map = null
    },
    dispose: () => {
      // Full teardown: everything this scene allocated outside the shared
      // caches (ground plane + vertex-colour material, merged path/fence
      // geometries, cloned transparent materials, mess decals, grass) is
      // disposed here; World.destroy disposes the shared mat()/parts caches
      // afterwards. three.js dispose() is idempotent, so shared materials
      // met during the traversal are safe to dispose twice.
      scene.traverse((obj) => {
        if (obj instanceof THREE.InstancedMesh) obj.dispose()
        // Sprites share one three.js-internal geometry — leave it alone.
        if (obj instanceof THREE.Mesh) obj.geometry.dispose()
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
          const m = obj.material as THREE.Material | THREE.Material[]
          if (Array.isArray(m)) m.forEach(disposeSceneMaterial)
          else if (m) disposeSceneMaterial(m)
        }
      })
      scene.clear()
    },
  }
}

function disposeSceneMaterial(m: THREE.Material): void {
  const withMap = m as THREE.Material & { map?: THREE.Texture | null }
  withMap.map?.dispose()
  m.dispose()
}
