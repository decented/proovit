import { Scene } from 'three'
import { describe, expect, it } from 'vitest'
import { PathSweep, scrapIds } from './pathSweep'

describe('sweeping the entrance path', () => {
  it('keeps the tools together until picked up and restores the partly filled pan', () => {
    const sweep = new PathSweep(new Scene())
    sweep.restore([],false)
    const parked = sweep.position('pan').z
    sweep.setToolsReady(true)
    expect(sweep.position('pan').z).toBeGreaterThan(parked)
    const pan = sweep.position('pan')
    expect(sweep.stroke({x:-1.3,z:.68},{x:.8,z:.68})).toEqual([])
    for (const id of scrapIds) {
      const start = {...sweep.position(id)}
      expect(sweep.stroke(start,pan)).toContain(id)
    }
    sweep.restore(['cup'],true)
    expect(sweep.position('cup').x).toBeGreaterThan(.5)
    expect(sweep.position('wrapper').x).toBeLessThan(0)
    expect(sweep.stroke({...sweep.position('cup')},pan)).toEqual([])
  })
})

it('projects a scrap and brush stroke through the same farm camera, then restores the keeper’s zoom', async () => {
  const { CameraRig } = await import('./camera')
  const { Vector3 } = await import('three')
  const rig = new CameraRig()
  const keeper = new Vector3(0, 0, 24)
  rig.setViewport(390, 844)
  rig.zoomBy(2)
  rig.update(1 / 60, keeper, true)
  const before = rig.camera.position.clone()
  const path = new PathSweep(new Scene())
  rig.focusOnGround(path.root.position, true)
  rig.update(1 / 60, keeper, true)
  const bounds = {left:0,top:0,width:390,height:844} as DOMRect
  for (const id of [...scrapIds, 'pan'] as const) {
    const screen = path.screenAt(id,bounds,rig.camera)
    expect(screen.x).toBeGreaterThan(24)
    expect(screen.x).toBeLessThan(366)
    const hit = path.atPointer(screen.x,screen.y,bounds,rig.camera)
    expect(Math.abs(hit.x - path.position(id).x)).toBeLessThan(.10)
    expect(Math.abs(hit.z - path.position(id).z)).toBeLessThan(.10)
  }
  rig.focusOnGround(null,true)
  rig.update(1 / 60,keeper,true)
  expect(rig.camera.position.distanceTo(before)).toBeLessThan(.001)
})
