/**
 * Standalone world dev harness — The shell mounts this via a
 * `?worldDev` query param (wiring is the orchestrator's; this
 * file only exports the function). It drives the world with fixture animals
 * and cycling day phases so the 3D layer can be eyeballed in isolation.
 *
 * Keyboard controls (canvas only — no DOM UI, no strings on screen):
 *   1..5  day phase: morning / gatesOpen / settlement / spendSave / dayComplete
 *   C     cycle keeper costume (none → cap → wellies → straw hat → scarf → bee)
 *   V     cycle decoration sets (none → some → all)
 *   X     toggle cleanliness low/high
 *   F     showChoreOutcome('goat-pen', 'fed')   G: watered  H: cleaned  J: eggs
 *   M     toggle reduced motion
 *   O     toggle overlay blur/dim
 *   P     toggle setRunning
 *   WASD/arrows steer; tap/click ground walks; wheel/pinch zooms.
 * Events (proximity, interact, moments, tier) log to the console.
 */

import type { DayPhase } from '@core/types'
import type { AnimalView } from './contract'
import { createWorld, type LittleAcresWorld } from './index'

const FIXTURE_ANIMALS: readonly AnimalView[] = [
  // Fixed shared vocabulary: 4 goats, 5 rabbits, 6 chickens
  { animalId: 'goat-bramble', speciesId: 'goat', name: 'Bramble', mood: 'content', fedToday: false },
  { animalId: 'goat-clover', speciesId: 'goat', name: 'Clover', mood: 'curious', fedToday: false },
  { animalId: 'goat-nutmeg', speciesId: 'goat', name: 'Nutmeg', mood: 'peckish', fedToday: false },
  { animalId: 'goat-pip', speciesId: 'goat', name: 'Pip', mood: 'happy', fedToday: true },
  { animalId: 'rabbit-hazel', speciesId: 'rabbit', name: 'Hazel', mood: 'content', fedToday: false },
  { animalId: 'rabbit-biscuit', speciesId: 'rabbit', name: 'Biscuit', mood: 'curious', fedToday: false },
  { animalId: 'rabbit-moss', speciesId: 'rabbit', name: 'Moss', mood: 'peckish', fedToday: false },
  { animalId: 'rabbit-poppy', speciesId: 'rabbit', name: 'Poppy', mood: 'happy', fedToday: true },
  { animalId: 'rabbit-sage', speciesId: 'rabbit', name: 'Sage', mood: 'content', fedToday: false },
  { animalId: 'chicken-marigold', speciesId: 'chicken', name: 'Marigold', mood: 'content', fedToday: false },
  { animalId: 'chicken-pepper', speciesId: 'chicken', name: 'Pepper', mood: 'curious', fedToday: false },
  { animalId: 'chicken-dot', speciesId: 'chicken', name: 'Dot', mood: 'peckish', fedToday: false },
  { animalId: 'chicken-henny', speciesId: 'chicken', name: 'Henny', mood: 'happy', fedToday: true },
  { animalId: 'chicken-olive', speciesId: 'chicken', name: 'Olive', mood: 'content', fedToday: false },
  { animalId: 'chicken-peck', speciesId: 'chicken', name: 'Peck', mood: 'curious', fedToday: false },
]

const PHASES: readonly DayPhase[] = ['morning', 'gatesOpen', 'settlement', 'spendSave', 'dayComplete']
const COSTUMES: readonly (string | null)[] = [
  null,
  'costume-farmer-cap',
  'costume-yellow-wellies',
  'costume-straw-hat',
  'costume-rainbow-scarf',
  'costume-bee-suit',
]
const DECOR_SETS: readonly Record<string, string>[] = [
  {},
  { 'dec-bunting': 'slot-gate', 'dec-flowerbed': 'slot-green' },
  {
    'dec-bunting': 'slot-gate',
    'dec-flowerbed': 'slot-green',
    'dec-bench': 'slot-path-1',
    'dec-scarecrow': 'slot-path-2',
    'dec-windmill': 'slot-barn',
  },
]

export interface WorldDevHarness {
  world: LittleAcresWorld
  destroy(): void
}

export function mountWorldDevHarness(host: HTMLElement): WorldDevHarness {
  const world = createWorld()
  world.events = {
    onProximity: (t) => console.info('[worldDev] proximity', t),
    onInteract: (t) => console.info('[worldDev] interact', t),
    onMomentEnjoyed: (k) => console.info('[worldDev] moment', k),
    onQualityTierChanged: (tier) => console.info('[worldDev] quality tier', tier),
  }
  world.soundHook = (patchId) => console.info('[worldDev] sound cue', patchId)
  world.mount(host)
  world.setAnimals(FIXTURE_ANIMALS)
  world.setDayPhase('morning')
  world.setVisitors(6, 0.8, 20260803)
  world.setCleanliness({ 'goat-pen': 0.9, 'rabbit-run': 0.6, 'chicken-coop': 0.3 })

  let costumeIx = 0
  let decorIx = 0
  let cleanLow = true
  let reduced = false
  let overlay = false
  let running = true

  const onKey = (e: KeyboardEvent): void => {
    const digit = Number(e.key)
    if (digit >= 1 && digit <= PHASES.length) {
      const phase = PHASES[digit - 1]!
      console.info('[worldDev] phase', phase)
      world.setDayPhase(phase)
      return
    }
    switch (e.code) {
      case 'KeyC':
        costumeIx = (costumeIx + 1) % COSTUMES.length
        console.info('[worldDev] costume', COSTUMES[costumeIx])
        world.setKeeperCostume(COSTUMES[costumeIx] ?? null)
        break
      case 'KeyV':
        decorIx = (decorIx + 1) % DECOR_SETS.length
        console.info('[worldDev] decorations', DECOR_SETS[decorIx])
        world.setDecorations(DECOR_SETS[decorIx] ?? {})
        break
      case 'KeyX':
        cleanLow = !cleanLow
        world.setCleanliness(
          cleanLow
            ? { 'goat-pen': 0.9, 'rabbit-run': 0.6, 'chicken-coop': 0.3 }
            : { 'goat-pen': 1, 'rabbit-run': 1, 'chicken-coop': 1 },
        )
        break
      case 'KeyF':
        world.showChoreOutcome('goat-pen', 'fed')
        break
      case 'KeyG':
        world.showChoreOutcome('rabbit-run', 'watered')
        break
      case 'KeyH':
        world.showChoreOutcome('chicken-coop', 'cleaned')
        break
      case 'KeyJ':
        world.showChoreOutcome('chicken-coop', 'eggs')
        break
      case 'KeyM':
        reduced = !reduced
        console.info('[worldDev] reducedMotion', reduced)
        world.setReducedMotion(reduced)
        break
      case 'KeyO':
        overlay = !overlay
        console.info('[worldDev] overlayActive', overlay)
        world.setOverlayActive(overlay)
        break
      case 'KeyP':
        running = !running
        console.info('[worldDev] running', running)
        world.setRunning(running)
        break
      default:
        break
    }
  }
  window.addEventListener('keydown', onKey)

  return {
    world,
    destroy: () => {
      window.removeEventListener('keydown', onKey)
      world.destroy()
    },
  }
}
