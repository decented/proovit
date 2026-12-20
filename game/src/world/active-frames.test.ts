// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { feel } from '@tuning/index'
import { GraphicsUnavailable, RendererCore } from './renderer'
import { createWorld } from './index'
import { itemProblem, landmarks, planFarm, starterLayout, type Pt } from './layout'

// Run the farm and the real render loop without a GPU.
let lastScene: THREE.Scene
let lastCamera: THREE.Camera
const draw = vi.fn()
const capture = vi.fn()
const resizeBuffer = vi.fn()
vi.mock('three', async (original) => ({
  ...await original<typeof import('three')>(),
  WebGLRenderer: class {
    readonly domElement: HTMLCanvasElement
    constructor({ canvas }: { canvas: HTMLCanvasElement }) { this.domElement = canvas }
    shadowMap = {}
    setDrawingBufferSize(w: number, h: number, ratio: number) { resizeBuffer(w, h, ratio) }
    render(scene: THREE.Scene, camera: THREE.Camera) {
      if (scene.getObjectByName('ground')) lastScene = scene
      lastCamera = camera
      draw()
    }
    copyFramebufferToTexture() { capture() }
    dispose() {}
    forceContextLoss() {}
  },
}))

let next: FrameRequestCallback
let observeSize: () => void
let now = 0
function tick(ms: number) {
  now += ms
  next(now)
}
beforeEach(() => {
  now = 1
  resizeBuffer.mockClear()
  draw.mockClear()
  capture.mockClear()
  vi.stubGlobal('WebGL2RenderingContext', class {})
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { next = cb; return 1 })
  vi.stubGlobal('ResizeObserver', class {
    constructor(cb: () => void) { observeSize = cb }
    observe() {}
    disconnect() {}
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('leaves the host clean for a retry if the browser has no 3D context', () => {
  vi.stubGlobal('WebGL2RenderingContext', undefined)
  const host = document.createElement('div')
  expect(() => new RendererCore(host)).toThrow(GraphicsUnavailable)
  expect(host.childElementCount).toBe(0)
  vi.stubGlobal('WebGL2RenderingContext', class {})
  const renderer = new RendererCore(host)
  expect(host.childElementCount).toBe(1)
  renderer.dispose()
})

it('starts Simple at the lower resolution and resizes only when the buffer changes', () => {
  vi.stubGlobal('devicePixelRatio', 2.5)
  const host = document.createElement('div')
  let width = 1024
  Object.defineProperty(host, 'clientWidth', { get: () => width })
  Object.defineProperty(host, 'clientHeight', { value: 768 })
  const world = createWorld()
  world.setQualityPolicy('low', false)
  world.mount(host)
  try {
    observeSize()
    expect(resizeBuffer.mock.calls).toEqual([[1024, 768, feel.quality.maxPixelRatioLow]])
    world.setQualityPolicy('high', false)
    expect(resizeBuffer).toHaveBeenLastCalledWith(1024, 768, feel.quality.maxPixelRatioHigh)
    width = 896
    observeSize()
    expect(resizeBuffer).toHaveBeenLastCalledWith(896, 768, feel.quality.maxPixelRatioHigh)
    expect(resizeBuffer).toHaveBeenCalledTimes(3)
  } finally {
    world.destroy()
  }
})

it('keeps watching screen changes while the effective resolution is capped', () => {
  let change: () => void
  const watch = vi.fn(() => ({
    addEventListener(_event: string, listener: () => void) { change = listener },
    removeEventListener() {},
  }))
  vi.stubGlobal('matchMedia', watch)
  vi.stubGlobal('devicePixelRatio', 2)
  const renderer = new RendererCore(document.createElement('div'), {tier:'low', probing:false})
  try {
    vi.stubGlobal('devicePixelRatio', 3)
    change!()
    expect(watch).toHaveBeenLastCalledWith('(resolution: 3dppx)')
    expect(resizeBuffer).toHaveBeenCalledTimes(1)
    vi.stubGlobal('devicePixelRatio', 0.75)
    change!()
    expect(resizeBuffer).toHaveBeenLastCalledWith(1, 1, 0.75)
  } finally {
    renderer.dispose()
  }
})

it('waits for a full window of active frames even after an extended pause', () => {
  const renderer = new RendererCore(document.createElement('div'))
  try {
    const windowMs = 1000 * feel.quality.tierProbeSeconds
    const dropped = vi.fn()
    renderer.onTierChanged = dropped
    tick(windowMs * 2)
    expect(dropped).not.toHaveBeenCalled()
    for (let i = 0; i < 10; i++) tick(50)
    renderer.setOverlayActive(true)
    tick(windowMs * 2)
    renderer.setOverlayActive(false)
    tick(20)
    expect(dropped).not.toHaveBeenCalled()
    for (let i = 0; i < windowMs / 50; i++) tick(50)
    expect(dropped).toHaveBeenCalledExactlyOnceWith('low')
    renderer.setQualityPolicy('high', false)
    for (let i = 0; i < windowMs / 50; i++) tick(50)
    expect(renderer.qualityTier).toBe('high')
  } finally {
    renderer.dispose()
  }
})

it('does not wait for sixty frames on a device drawing just one per second', () => {
  const renderer = new RendererCore(document.createElement('div'))
  try {
    for (let i = 0; i < feel.quality.tierProbeSeconds; i++) tick(1000)
    expect(renderer.qualityTier).toBe('low')
  } finally {
    renderer.dispose()
  }
})

it('keeps Simple graphics when a new home changes the layout after an automatic drop', () => {
  const world = createWorld()
  world.setFarmPlan(planFarm(['goat', 'chicken']))
  world.setQualityPolicy('high', true)
  const shadows = () => lastScene.children.find(o => o instanceof THREE.DirectionalLight)!.castShadow
  world.mount(document.createElement('div'))
  try {
    tick(50)
    expect(shadows()).toBe(true)
    for (let i = 0; i < 20 * feel.quality.tierProbeSeconds + 2; i++) tick(50)
    expect(shadows()).toBe(false)
    world.setFarmPlan(planFarm(['goat', 'chicken', 'rabbit']))
    tick(50)
    expect(shadows()).toBe(false)
    world.setQualityPolicy('high', false)
    tick(50)
    expect(shadows()).toBe(true)
  } finally {
    world.destroy()
  }
})

it('reports real foreground intervals, excluding hidden, paused and first frames', () => {
  const renderer = new RendererCore(document.createElement('div'))
  const measured = vi.fn()
  const update = vi.fn()
  renderer.setQualityPolicy('high', false)
  renderer.onFrameInterval = measured
  renderer.update = update
  try {
    tick(200)
    tick(350)
    expect(update).toHaveBeenLastCalledWith(0.1)
    renderer.setRunning(false)
    tick(5000)
    renderer.setRunning(true)
    tick(2000)
    renderer.setOverlayActive(true)
    tick(1000)
    renderer.setOverlayActive(false)
    tick(1000)
    const visible = vi.spyOn(document, 'visibilityState', 'get')
    for (const state of ['hidden', 'visible'] as const) {
      visible.mockReturnValue(state)
      document.dispatchEvent(new Event('visibilitychange'))
      tick(5000)
    }
    tick(19)
    renderer.setQualityPolicy('low', false)
    tick(9000)
    tick(24)
    expect(measured.mock.calls).toEqual([[350, 'high'], [19, 'high'], [24, 'low']])
  } finally {
    renderer.dispose()
  }
})

it('pauses play for sharp layout frames, including through a move and undo, then resumes the same camera', async () => {
  const world = createWorld()
  const frame = vi.fn()
  const species = ['goat', 'chicken']
  const layout = starterLayout()
  const plan = planFarm(species, {}, layout)
  world.setFarmPlan(plan)
  world.events.onFrameInterval = frame
  world.setQualityPolicy('low', false)
  const host = document.createElement('div')
  world.mount(host)
  try {
    const canvas = host.querySelector('canvas')!
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1080, 780))
    world.setEvening(1)
    tick(17)
    const playerCamera = lastCamera
    const night = lastScene.fog!.color.clone()
    const position = playerCamera.position.clone()
    world.setOverlayActive(true)
    const editor = world.beginFarmEdit()
    editor.resize({ left: 230, top: 64, width: 850, height: 658 })
    editor.zoom(2)
    editor.pan(-40, 38)
    const at = editor.screen(layout.homes.goat!)!
    editor.preview({ selected: { kind: 'pen', species: 'goat' } })
    tick(17)
    const overview = lastCamera
    expect(overview).toBeInstanceOf(THREE.OrthographicCamera)
    expect(canvas.style.filter).toBe('')
    expect(lastScene.fog).toBeNull()
    expect(lastScene.getObjectByName('farm-editor')).toBeDefined()
    expect(capture).toHaveBeenCalledOnce()
    for (const x of [-6, -8, -10]) {
      editor.preview({ ghost: { kind: 'pen', species: 'goat', at: { x, z: 0 }, valid: true } })
      tick(17)
    }
    expect(capture).toHaveBeenCalledOnce()
    draw.mockClear()
    world.setJoystickVector({ x: 1, y: 0 })
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 100 }))
    await expect(world.walkTo('barn')).resolves.toBe(false)
    tick(250)
    tick(250)
    expect(draw).not.toHaveBeenCalled()
    for (const fresh of [
      planFarm(species, {}, { ...layout, homes: { ...layout.homes, goat: { x: -14, z: 5 } } }),
      plan,
    ]) {
      const old = lastScene
      world.setFarmPlan(fresh)
      world.setDayPhase('gatesOpen')
      world.setEvening(1)
      const item = { itemId: 'dec-bunting', instanceId: 'flags', rot: Math.PI / 2 }
      const spot = world.findFreeSpot(item.itemId, item.rot, item.instanceId)!
      expect(spot).toBeTruthy()
      expect(itemProblem(fresh, { ...item, ...spot })).toBeNull()
      world.setPlacedItems([{ ...item, ...spot }])
      tick(17)
      expect(lastCamera).toBe(overview)
      expect(lastScene).not.toBe(old)
      expect(lastScene.getObjectByName('placed:flags')?.position.x).toBeCloseTo(spot.x)
      expect(lastScene.getObjectByName('farm-editor')).toBeDefined()
      expect(lastScene.fog).toBeNull()
      expect(editor.screen(layout.homes.goat!)).toEqual(at)
      expect(host.querySelector('canvas')).toBe(canvas)
      world.setPlacedItems([])
      tick(17)
      expect(lastScene.getObjectByName('placed:flags')).toBeUndefined()
    }
    expect(capture).toHaveBeenCalledTimes(5)
    expect(frame).not.toHaveBeenCalled()
    editor.close()
    expect(canvas.style.filter).toContain('blur')
    world.setOverlayActive(false)
    tick(17)
    tick(17)
    expect(lastCamera).toBe(playerCamera)
    expect(playerCamera.position.distanceTo(position)).toBeCloseTo(0)
    expect(lastScene.getObjectByName('farm-editor')).toBeUndefined()
    expect(lastScene.fog!.color.equals(night)).toBe(true)
    expect(frame).toHaveBeenCalledOnce()
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 100 }))
    tick(17)
    expect(playerCamera.position.distanceTo(position)).toBeGreaterThan(0)
  } finally {
    world.destroy()
  }
})

it('keeps the tour at the moved gate even when Pip is closer to the keeper', async () => {
  const world = createWorld()
  const layout = starterLayout()
  layout.homes.goat = { x: -15, z: 4 }
  world.setFarmPlan(planFarm(['goat', 'chicken'], {}, layout))
  world.setQualityPolicy('low', false)
  world.mount(document.createElement('div'))
  const proximity = vi.fn()
  world.events.onProximity = proximity
  try {
    const gate = 'habitat:goat-pen'
    const pip = world.guideLeadTo(gate)
    const keeper = world.walkTo(gate)
    tick(16)
    expect(proximity).not.toHaveBeenCalledWith(gate)
    for (let i = 0; i < 260; i++) tick(100)
    await expect(pip).resolves.toBe(true)
    await expect(keeper).resolves.toBe(true)
    expect(proximity).toHaveBeenLastCalledWith(gate)
    world.guideFaceKeeper()
    tick(16)
    expect(proximity).toHaveBeenLastCalledWith('guide')
  } finally {
    world.destroy()
  }
})

it('continues an interrupted tour towards the moved gate and still lets the child skip ahead', async () => {
  const world = createWorld()
  const species = ['goat', 'chicken']
  const layout = starterLayout()
  const plan = planFarm(species, {}, layout)
  const moved = planFarm(species, {}, { ...layout, homes: { ...layout.homes, goat: { x: -14, z: 4 } } })
  const near = (p: Pt) => {
    const at = world.guidePosition()!
    expect(Math.hypot(at.x - p.x, at.y - p.z)).toBeLessThanOrEqual(feel.guide.standOffM + .01)
  }
  world.setFarmPlan(plan)
  world.setQualityPolicy('low', false)
  world.mount(document.createElement('div'))
  try {
    const reached = vi.fn()
    const walking = world.guideLeadTo('habitat:goat-pen').then(reached)
    for (let i = 0; i < 10; i++) tick(100)
    const editor = world.beginFarmEdit()
    world.setFarmPlan(moved)
    await Promise.resolve()
    expect(reached).not.toHaveBeenCalled()
    editor.close()
    for (let i = 0; i < 55; i++) tick(100)
    const midWalk = world.guidePosition()!
    const pot = {
      itemId: 'farm-planter', instanceId: 'flowers', rot: 0,
      x: Math.round(2 * midWalk.x) / 2, z: Math.round(2 * midWalk.y) / 2,
    }
    expect(itemProblem(moved, pot)).toBeNull()
    const items = world.beginFarmEdit()
    world.setPlacedItems([pot])
    items.close()
    for (let i = 0; i < 200; i++) {
      tick(100)
      const at = world.guidePosition()!
      expect(Math.hypot(at.x - pot.x, at.y - pot.z)).toBeGreaterThan(.65)
    }
    await walking
    expect(reached).toHaveBeenCalledExactlyOnceWith(true)
    near(moved.bySpecies.get('goat')!.gate)
    const interrupted = world.guideLeadTo('barn')
    const again = world.beginFarmEdit()
    world.setFarmPlan(plan)
    const home = world.guideGoHome()
    again.close()
    await expect(interrupted).resolves.toBe(false)
    for (let i = 0; i < 200; i++) tick(100)
    await expect(home).resolves.toBe(true)
    near(landmarks.guideHome)
  } finally {
    world.destroy()
  }
})

it('parks just one borrowed sweeper on clear grass without adding a shop item',()=>{
  const world=createWorld()
  world.setFarmPlan(planFarm(['goat','chicken'],{},starterLayout()))
  world.mount(document.createElement('div'))
  try {
    const bot={paint:1,stripe:true,tank:false}
    world.setHelpers([],false,bot)
    tick(30)
    const parked=lastScene.getObjectByName('factory-guest')!
    expect(parked).toBeDefined()
    world.setPlacedItems([])
    world.setHelpers([],false,bot)
    tick(30)
    expect(lastScene.getObjectByName('factory-guest')).toBe(parked)
    expect(lastScene.children.filter(m=>m.name==='factory-guest')).toHaveLength(1)
    const {x}=parked.position
    const sweep=vi.fn()
    world.events.onRobotSweep=sweep
    world.setDayPhase('gatesOpen')
    world.setGateOpen(true)
    world.setPathLitter(['cup'],{cup:{visitorId:'v5',x:landmarks.green.x,z:landmarks.green.z}})
    for(let frame=0;frame<600;frame++)tick(40)
    expect(sweep).toHaveBeenCalledExactlyOnceWith('cup')
    expect(parked.position.x).toBeCloseTo(x)
  } finally { world.destroy() }
})
