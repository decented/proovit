import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { gateApproach, planFarm, starterLayout } from './layout'
import { projectToSegment } from './layoutGeometry'
import { dist } from './steering'
import { FarmVolunteer } from './volunteer'

describe('the water volunteer', () => {
  it.each([false, true])('walks a real route and waters once, reduced motion %s', reduced => {
    for (const plan of [
      planFarm(['goat', 'chicken']),
      planFarm(['goat', 'chicken'], {}, starterLayout()),
      planFarm(['goat'], {}, { version: 1, homes: { goat: { x: 9, z: -7 } }, paths: [] }),
    ]) {
      const scene = new THREE.Scene()
      const helper = new FarmVolunteer(scene, plan)
      expect(helper.gateUser()).toBeNull()
      helper.setActive(true)
      expect(dist(helper.gateUser()!, gateApproach)).toBe(0)
      const segments = plan.paths.flatMap(line => line.slice(1).map((b, i) => [line[i]!, b] as const))
      let pours = 0
      let cameBack = false
      for (let frame = 1; frame <= 1800; frame++) {
        if (!pours) helper.setActive(true)
        const done = helper.update(1 / 30, reduced)
        const pos = helper.gateUser()
        if (!pos) continue
        if (frame % 10 === 0) {
          expect(segments.some(([a, b]) => dist(pos, projectToSegment(pos, a, b)) < .001)).toBe(true)
        }
        if (done) {
          expect(frame / 30).toBeGreaterThanOrEqual(15)
          expect(frame / 30).toBeLessThan(30)
          expect([...plan.homePaths.values()].some(line => dist(pos, line.at(-1)!) < .001)).toBe(true)
          pours++
          helper.setActive(false)
        }
        if (pours && dist(pos, gateApproach) < .25) cameBack = true
      }
      expect(pours).toBe(1)
      expect(cameBack).toBe(true)
      expect(helper.gateUser()).toBeNull()
      helper.dispose()
      expect(scene.children).toHaveLength(0)
    }
  })

  it('cancels a walk before the pour and starts fresh on the next activation', () => {
    const helper = new FarmVolunteer(new THREE.Scene(), planFarm(['goat']))
    helper.setActive(true)
    for (let i = 0; i < 60; i++) helper.update(.1, false)
    helper.setActive(false)
    expect(helper.gateUser()).toBeNull()
    helper.setActive(true)
    let completed = 0
    for (let i = 0; i < 900; i++) if (helper.update(.1, false)) completed++
    expect(completed).toBe(1)
    helper.dispose()
  })
})

it('takes a workshop carrier along the water route and finishes exactly once',()=>{
  const scene=new THREE.Scene()
  const round=new FarmVolunteer(scene,planFarm(['goat','chicken'],{},starterLayout()))
  const design={paint:2,stripe:false,tank:true}
  let pours=0
  for(let i=0;i<1800;i++){
    round.setActive(!pours,design)
    if(round.update(1/30,false)) pours++
  }
  expect(pours).toBe(1)
  expect(round.gateUser()).toBeNull()
  round.dispose()
  expect(scene.children).toHaveLength(0)
})
