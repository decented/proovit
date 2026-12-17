/** Every model file unpacks into a sound mesh, in both its versions. */
import { describe, expect, it } from 'vitest'
import { sculptGeometry, type SculptData } from './index'

const files = import.meta.glob('./data/*.json', { eager: true, import: 'default' }) as Record<string, SculptData>

describe('model files', () => {
  it.each(Object.entries(files))('%s', (_, data) => {
    const [full, lite] = (['full', 'lite'] as const).map((detail) => sculptGeometry(data, { detail }))
    expect(lite!.index!.count).toBeLessThanOrEqual(full!.index!.count)
    data.lods.forEach((lod, i) => {
      const g = [full!, lite!][i]!
      expect(g.index!.count).toBe(lod.nt * 3)
      let top = 0
      for (let c = 0; c < g.index!.count; c++) top = Math.max(top, g.index!.getX(c))
      expect(top).toBe(lod.nv - 1)
      g.boundingBox!.min.toArray().forEach((v, k) => expect(v).toBeGreaterThanOrEqual(lod.min[k]! - 1e-3))
      g.boundingBox!.max.toArray().forEach((v, k) => expect(v).toBeLessThanOrEqual(lod.max[k]! + 1e-3))
      const weight = g.getAttribute('skinWeight')
      const bone = g.getAttribute('skinIndex')
      for (let v = 0; weight && v < lod.nv; v++) {
        const all = [0, 1, 2, 3].map((k) => weight.getComponent(v, k))
        if (Math.abs(all.reduce((a, b) => a + b) - 1) > 0.02) throw new Error(`vertex ${v} weights ${all}`)
        for (let k = 0; k < 4; k++) if (bone.getComponent(v, k) >= data.bones.length) throw new Error(`vertex ${v} bone`)
      }
    })
  })
})
