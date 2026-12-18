// @vitest-environment jsdom
import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { InputSystem } from './input'

describe('walking and zoom on a hybrid device', () => {
  let input: InputSystem
  function mount() {
    const canvas = document.createElement('canvas')
    const onZoom = vi.fn()
    const onInteractableTap = vi.fn(() => true)
    input = new InputSystem(canvas, new THREE.PerspectiveCamera(), new THREE.Object3D(), {
      onZoom, onInteractableTap, onGroundTap: vi.fn(),
    })
    const pointer = (type: string, pointerId: number, clientX: number) =>
      canvas.dispatchEvent(new PointerEvent('pointer' + type, { pointerId, clientX, pointerType: 'touch' }))
    return { canvas, pointer, onZoom, onInteractableTap }
  }
  afterEach(() => input.dispose())

  it.each(['up', 'cancel'])('never treats a resting finger as a tap after a pinch ends with %s', end => {
    const { pointer, onZoom, onInteractableTap } = mount()
    pointer('down', 1, 10)
    pointer('down', 2, 80)
    pointer('move', 2, 95)
    expect(onZoom.mock.calls[0]![0]).toBeLessThan(0)
    pointer(end, 2, 95)
    pointer('up', 1, 10)
    expect(onInteractableTap).not.toHaveBeenCalled()
    // A fresh tap immediately after the pinch still works.
    pointer('down', 1, 10)
    pointer('up', 1, 10)
    expect(onInteractableTap).toHaveBeenCalledExactlyOnceWith(10, 0)
  })

  it('rejects a drag that returns to its origin, even with a third contact during zoom', () => {
    const { pointer, onInteractableTap, onZoom } = mount()
    pointer('down', 1, 10)
    pointer('move', 1, 80)
    pointer('up', 1, 10)
    expect(onInteractableTap).not.toHaveBeenCalled()
    pointer('down', 1, 10)
    pointer('down', 2, 50)
    pointer('down', 3, 100)
    pointer('up', 1, 10)
    pointer('move', 3, 105)
    expect(onZoom.mock.calls[0]![0]).toBeLessThan(0)
    pointer('up', 3, 105)
    pointer('up', 2, 50)
    expect(onInteractableTap).not.toHaveBeenCalled()
  })

  it('releases held keys and fingers on focus loss and accepts wheel and keys again', () => {
    const { canvas, pointer, onInteractableTap, onZoom } = mount()
    const left = () => document.body.dispatchEvent(new KeyboardEvent('keydown', {code:'ArrowLeft', bubbles:true}))
    left()
    expect(input.getSteerVector().x).toBe(-1)
    pointer('down', 1, 80)
    window.dispatchEvent(new Event('blur'))
    pointer('up', 1, 80)
    expect(input.getSteerVector().x).toBe(0)
    expect(onInteractableTap).not.toHaveBeenCalled()
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 10 }))
    expect(onZoom.mock.calls[0]![0]).toBeGreaterThan(0)
    left()
    expect(input.getSteerVector().x).toBe(-1)
  })
})
