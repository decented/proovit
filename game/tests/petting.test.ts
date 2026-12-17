// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPetting } from '@ui/overlays/petting'
import { pettingPortrait } from '@world/pettingPortrait'
import type { PettingView } from '@world/pettingScene'

/** Frames run by hand, so a test decides when time passes. */
let frames: FrameRequestCallback[] = []
let clock = 0
function runFrames(n = 1, stepMs = 100): void {
  for (let i = 0; i < n; i++) {
    clock += stepMs
    const due = frames
    frames = []
    for (const f of due) f(clock)
  }
}

beforeEach(() => {
  frames = []
  clock = 1000
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { frames.push(f); return frames.length })
  vi.stubGlobal('cancelAnimationFrame', () => { frames = [] })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.replaceChildren()
})

const audio = () => ({ speak: vi.fn(async () => {}), speakText: vi.fn(), cancel: vi.fn(), attachHoldToHear: vi.fn() })

/** A stand-in for the world's petting scene: each stroke is one call to giveStroke. */
function fakeScene(ready = true) {
  let strokes = 0
  const scene = {
    isReady: ready,
    ready: () => scene.isReady,
    railOnScreen: () => ({ x: 120, y: 30 }),
    touch: vi.fn(),
    nudge: vi.fn(),
    giveStroke: vi.fn(() => { if (scene.isReady) scene.onStroke?.(++strokes) }),
    onStroke: null as ((n: number) => void) | null,
    close: vi.fn(),
  }
  return scene satisfies PettingView
}

function mount(extra: Partial<Parameters<typeof createPetting>[0]> = {}) {
  const onStroke = vi.fn()
  const onClose = vi.fn()
  const sound = audio()
  const controls = createPetting({ name: 'Clover', speciesWord: 'goat', audio: sound, reducedMotion: false,
    explain: true, onStroke, onClose, ...extra })
  document.body.append(controls.el)
  return { controls, onStroke, onClose, sound, el: controls.el }
}

const buttonNamed = (el: HTMLElement, text: string) =>
  [...el.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.includes(text))

describe('petting in the farm', () => {
  it('waits for the animal to settle, then says once how it works', () => {
    const { controls, el, sound } = mount()
    const scene = fakeScene(false)
    controls.start(scene)
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Clover comes over to sniff your hand')
    expect(buttonNamed(el, 'Give a stroke')!.disabled).toBe(true)
    runFrames(3)
    expect(buttonNamed(el, 'Give a stroke')!.disabled).toBe(true)
    scene.isReady = true
    runFrames()
    expect(buttonNamed(el, 'Give a stroke')!.disabled).toBe(false)
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Drag gently')
    expect(sound.speak).toHaveBeenCalledWith('pet.how')
    controls.destroy()
  })

  it('keeps the first-stroke contract: one call per stroke, the first marked', () => {
    const { controls, el, onStroke } = mount()
    controls.start(fakeScene())
    runFrames()
    expect(onStroke).not.toHaveBeenCalled()
    buttonNamed(el, 'Give a stroke')!.click()
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Clover leans into your hand')
    buttonNamed(el, 'Give a stroke')!.click()
    expect(onStroke.mock.calls).toEqual([[true], [false]])
    controls.destroy()
  })

  it('turns a drag anywhere into the hand moving along the rail', () => {
    const { controls, el } = mount()
    const scene = fakeScene()
    controls.start(scene)
    runFrames()
    const area = el.querySelector<HTMLElement>('.la-petworld__area')!
    area.setPointerCapture = vi.fn()
    const pointer = (type: string, x: number, y = 50) =>
      area.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 7, button: 0, bubbles: true }))
    pointer('pointerdown', 100)
    expect(scene.touch).toHaveBeenLastCalledWith(true)
    pointer('pointermove', 160, 65) // with the rail: forwards
    pointer('pointermove', 100, 50) // against it: back
    const [forward, back] = scene.nudge.mock.calls.map(c => c[0] as number)
    expect(forward).toBeGreaterThan(0)
    expect(back).toBeLessThan(0)
    pointer('pointerup', 100)
    expect(scene.touch).toHaveBeenLastCalledWith(false)
    controls.destroy()
  })

  it('moves the hand with the arrow keys and strokes with Space', () => {
    const { controls, el } = mount()
    const scene = fakeScene()
    controls.start(scene)
    runFrames()
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    expect(scene.touch).toHaveBeenLastCalledWith(true)
    runFrames(2)
    expect(scene.nudge).toHaveBeenCalled()
    expect(scene.nudge.mock.calls.every(c => (c[0] as number) > 0)).toBe(true)
    el.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight', bubbles: true }))
    expect(scene.touch).toHaveBeenLastCalledWith(false)
    el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
    expect(scene.giveStroke).toHaveBeenCalledTimes(1)
    controls.destroy()
  })

  it('offers All done, the next resident, and a name once it is ready', async () => {
    const choose = vi.fn()
    let canName = false
    const save = vi.fn(async (v: string) => v)
    const { controls, el, onClose } = mount({
      residents: { current: 'goat-0', animals: [{ animalId: 'goat-0', name: 'Clover' }, { animalId: 'goat-1', name: 'Bramble' }], choose },
      naming: { ready: () => canName, save },
    })
    const scene = fakeScene()
    controls.start(scene)
    runFrames()
    expect(buttonNamed(el, 'Choose a name')).toBeUndefined()
    buttonNamed(el, 'Next goat')!.click()
    expect(choose).toHaveBeenCalledWith('goat-1')
    canName = true
    buttonNamed(el, 'Give a stroke')!.click()
    buttonNamed(el, 'Choose a name')!.click()
    const card = el.querySelector<HTMLElement>('.la-petworld__card')!
    expect(card.hidden).toBe(false)
    card.querySelector('input')!.value = 'Pip'
    card.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
    await vi.waitFor(() => expect(save).toHaveBeenCalledWith('Pip'))
    await vi.waitFor(() => expect(card.hidden).toBe(true))
    expect(el.querySelector('h2')?.textContent).toContain('Pip')
    buttonNamed(el, 'All done')!.click()
    expect(onClose).toHaveBeenCalledTimes(1)
    controls.destroy()
    expect(scene.close).toHaveBeenCalledTimes(1)
  })

  it('says Put down for an animal held on the lap', () => {
    const { controls, el } = mount({ held: true })
    controls.start(fakeScene())
    expect(el.querySelector('h2')?.textContent).toContain('Holding Clover')
    expect(buttonNamed(el, 'Put down')).toBeDefined()
    expect(buttonNamed(el, 'All done')).toBeUndefined()
    controls.destroy()
  })
})

it.each(['guinea-pig','rabbit'])('allows a stroke along the held %s and excludes the enclosure and bench', species => {
  const view = pettingPortrait(species, 3, 'keeper')
  for (const amount of [0,.25,.5,.75,1]) {
    const x = view.start.x + amount * (view.end.x - view.start.x)
    const y = view.start.y + amount * (view.end.y - view.start.y)
    expect(view.hitAnimal!(x,y)).toBe(true)
  }
  expect(view.hitAnimal!(.05,.05)).toBe(false)
  expect(view.hitAnimal!(.91,.72)).toBe(false)
})
