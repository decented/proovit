/**
 * Physical mucking, world side: scatter the piles,
 * lean the shovel by the pen gate, and render MuckSceneLogic's state — this
 * wrapper owns no game state and plays no sound (events go up; the shell
 * cues). The shovel comes first: piles only become interactable once it is
 * in hand, so "get the shovel" is the door to the act rather than a rule to
 * remember.
 */

import * as THREE from 'three'
import { feel } from '@tuning/index'
import type { InteractableId } from './contract'
import type { InteractablesSystem } from './interactables'
import type { KeeperSystem } from './keeper'
import { habitatById, outwardGatePoint, type ObstacleCircle } from './layout'
import { buildMuckPile, buildShovel } from './models/muck'
import { scatterMuckPiles } from './muckScatter'
import { MuckSceneLogic, type MuckSceneEvents } from './muckSceneLogic'

export interface MuckSceneOpts {
  habitatId: string
  count: number
  seed: string | number
  events?: MuckSceneEvents
}

/** What the shell/minigame view may drive; the child drives the rest by
 *  walking and pressing the contextual button. */
export interface MuckSceneApi {
  readonly count: number
  shovelHeld(): boolean
  gone(): readonly number[]
  remaining(): number
  /** View-driven (demonstrations, resume): pile leaves the floor, no event. */
  scoopVisual(index: number): void
  /** View-driven (slip restore): pile back on the floor, no event. */
  restore(index: number): void
  end(): void
}

export class MuckSceneSystem implements MuckSceneApi {
  readonly count: number
  private readonly logic: MuckSceneLogic
  private readonly piles: THREE.Group[] = []
  private readonly leaningShovel: THREE.Group
  private readonly root = new THREE.Group()
  private ended = false

  constructor(
    private readonly scene: THREE.Scene,
    private readonly interactables: InteractablesSystem,
    private readonly keeper: KeeperSystem,
    obstacles: readonly ObstacleCircle[],
    opts: MuckSceneOpts,
    private readonly onEnded: () => void,
    homes = habitatById,
  ) {
    const m = feel.world.muck
    this.count = opts.count
    this.logic = new MuckSceneLogic(opts.count, {
      onShovelTaken: () => opts.events?.onShovelTaken?.(),
      onPileScooped: (i) => opts.events?.onPileScooped?.(i),
    })

    const habitat = homes.get(opts.habitatId) ?? [...homes.values()][0]!
    const spots = scatterMuckPiles({ habitat, count: opts.count, seed: opts.seed, obstacles, homes: [...homes.values()] })
    for (let i = 0; i < spots.length; i++) {
      const pile = buildMuckPile()
      pile.position.set(spots[i]!.x, 0, spots[i]!.z)
      // Deterministic variety, never random (same idiom as the DOM scene).
      pile.rotation.y = ((i * 47) % 21) / 4
      pile.scale.setScalar(0.9 + ((i * 29) % 19) / 100)
      this.root.add(pile)
      this.piles.push(pile)
    }

    const gate = outwardGatePoint(habitat, m.shovelFromGateM)
    this.leaningShovel = buildShovel()
    this.leaningShovel.position.set(gate.x, 0, gate.z)
    this.leaningShovel.rotation.z = 0.28 // leant, not planted
    this.root.add(this.leaningShovel)
    scene.add(this.root)

    this.interactables.register({
      id: 'muck-shovel',
      object: this.leaningShovel,
      rangeM: m.shovelRangeM,
      anchorHeightM: m.shovelAnchorHeightM,
    })
    // Piles wait for the shovel (registered in handleInteract).
    this.interactables.setPriorityPrefix('muck')
  }

  /** Range-checked child interaction from World.fireInteract. */
  handleInteract(id: InteractableId): void {
    if (this.ended) return
    if (id === 'muck-shovel') {
      if (!this.logic.interactShovel()) return
      this.leaningShovel.visible = false
      this.interactables.unregister('muck-shovel')
      this.keeper.setHeldTool('shovel')
      const m = feel.world.muck
      for (let i = 0; i < this.piles.length; i++) {
        if (this.logic.gone().includes(i)) continue
        this.interactables.register({
          id: `muck-pile:${i}`,
          object: this.piles[i]!,
          rangeM: m.pileRangeM,
          anchorHeightM: m.pileAnchorHeightM,
        })
      }
      return
    }
    if (id.startsWith('muck-pile:')) {
      const i = Number(id.slice('muck-pile:'.length))
      if (!this.logic.interactPile(i)) return
      this.hidePile(i)
    }
  }

  private hidePile(i: number): void {
    const pile = this.piles[i]
    if (pile) pile.visible = false
    this.interactables.unregister(`muck-pile:${i}`)
  }

  shovelHeld(): boolean {
    return this.logic.shovelHeld()
  }

  gone(): readonly number[] {
    return this.logic.gone()
  }

  remaining(): number {
    return this.logic.remaining()
  }

  scoopVisual(index: number): void {
    if (this.logic.markGone(index)) this.hidePile(index)
  }

  restore(index: number): void {
    if (!this.logic.restore(index)) return
    const pile = this.piles[index]
    if (pile) pile.visible = true
    if (this.logic.shovelHeld()) {
      const m = feel.world.muck
      this.interactables.register({
        id: `muck-pile:${index}`,
        object: this.piles[index]!,
        rangeM: m.pileRangeM,
        anchorHeightM: m.pileAnchorHeightM,
      })
    }
  }

  end(): void {
    if (this.ended) return
    this.ended = true
    this.logic.end()
    this.interactables.setPriorityPrefix(null)
    this.interactables.unregister('muck-shovel')
    this.interactables.unregisterByPrefix('muck-pile:')
    this.keeper.setHeldTool(null)
    // Shared cached geometries/materials — remove, never dispose.
    this.root.removeFromParent()
    this.onEnded()
  }
}
