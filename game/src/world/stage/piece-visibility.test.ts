import * as THREE from 'three'
import {describe, expect, it} from 'vitest'
import {createChoreRoom} from './roomScene'
import {createGridStage} from './gridStage'
import {StageRenderer} from './stageRenderer'
import type {StagePropStyle} from './types'

/** Measure the silhouette of the complete piece, including the ends of a bale,
 * in CSS pixels from the real camera. A ground-plane gap can disappear on screen. */
function projectedPiece(mesh: THREE.Object3D, camera: THREE.Camera, width: number, height: number) {
  const bounds = new THREE.Box2()
  const vertex = new THREE.Vector3()
  mesh.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return
    const vertices = child.geometry.getAttribute('position')
    for (let i = 0; i < vertices.count; i++) {
      vertex.fromBufferAttribute(vertices, i).applyMatrix4(child.matrixWorld).project(camera)
      bounds.expandByPoint(new THREE.Vector2((1 + vertex.x) * width / 2, (1 - vertex.y) * height / 2))
    }
  })
  return bounds
}

describe.each([[390,844],[1024,768]])('counting from the %i × %i playing camera', (width,height) => {
  const cases: [StagePropStyle,string,number][] = [
    ['bowls','scoop',4], ['bowls','grain-handful',8], ['bowls','carrot-piece',5],
    ['buckets','water-scoop',6], ['buckets','jug',12], ['crates','bedding-bale',6],
    ['trays','egg',12], ['crates','token',12],
    // Added with the piece-art pass: every dressed kind in a second container style.
    ['crates','carrot-piece',12], ['crates','scoop',12], ['crates','grain-handful',12],
    ['crates','water-scoop',12], ['crates','jug',12], ['buckets','carrot-piece',12],
    ['buckets','scoop',8], ['bowls','jug',6], ['trays','straw-bundle',12],
  ]
  it.each(cases)('leaves visible space between pieces in %s (%s, %i)', (style,kind,count) => {
    const room = createChoreRoom('pen')
    room.resize(width,height)
    const renderer = new StageRenderer({room,canvas:null as never,reducedMotion:true})
    const units = Array.from({length:count}, (_,i) => ({id:'unit'+i, kind}))
    renderer.setLayout({units, containers:Array.from({length:4},(_,i) => ({id:'c'+i, capacity:count})),
      propStyle:style, sourceId:'s',leverId:'l'})
    renderer.sync({contents:{c0:units.map(u => u.id),c1:[],c2:[],c3:[]},source:[],latched:['c0'],grabbed:null},false)
    room.scene.updateMatrixWorld(true)
    const pieces = [...(renderer as unknown as {units:Map<string,THREE.Mesh>}).units.values()]
    for (const zoom of [null, 'c0']) {
      renderer.lookCloser(zoom)
      const bounds = pieces.map(p => projectedPiece(p,room.camera,width,height))
      for (let i = 0; i < bounds.length; i++) {
        const a = bounds[i]!
        expect(a.min.x).toBeGreaterThan(0)
        expect(a.max.x).toBeLessThan(width)
        expect(a.min.y).toBeGreaterThan(0)
        expect(a.max.y).toBeLessThan(height)
        for (const b of bounds.slice(i+1)) {
          const gap = Math.max(a.min.x-b.max.x,b.min.x-a.max.x,a.min.y-b.max.y,b.min.y-a.max.y)
          expect(gap, kind + ' at ' + (zoom ?? 'overview')).toBeGreaterThan(0.8)
        }
        // A front wall or latch must not cover a piece's centre.
        const centre = pieces[i]!.getWorldPosition(new THREE.Vector3()).project(room.camera)
        const ray = new THREE.Raycaster()
        ray.setFromCamera(new THREE.Vector2(centre.x,centre.y),room.camera)
        const first = ray.intersectObjects(room.props.children,true).find(hit => {
          let obj: THREE.Object3D | null = hit.object
          while (obj) { if (!obj.visible) return false; obj = obj.parent }
          return true
        })
        let hit = first?.object
        while (hit && hit !== pieces[i]) hit = hit.parent ?? undefined
        expect(hit === pieces[i], 'clear line of sight to ' + i).toBe(true)
      }
    }
    renderer.destroy()
    room.dispose()
  })
  it('keeps all 144 source eggs inside the basket and individually visible in close-up', () => {
    const room = createChoreRoom('coop')
    room.resize(width,height)
    const renderer = new StageRenderer({room,canvas:null as never,reducedMotion:false})
    const units = Array.from({length:144}, (_,i) => ({id:'u'+i,kind:'egg'}))
    const containers = Array.from({length:13}, (_,i) => ({id:'c'+i,capacity:12}))
    renderer.setLayout({units,containers,propStyle:'trays',sourceStyle:'basket',sourceId:'s',leverId:'l'})
    renderer.sync({contents:{},source:units.map(u=>u.id),latched:[],grabbed:null},true)
    renderer.tick(2)
    renderer.lookCloser('s')
    room.scene.updateMatrixWorld(true)
    const {units:meshes,source} = renderer as unknown as {units:Map<string,THREE.Mesh>,source:THREE.Group}
    const sourceOutline = projectedPiece(source,room.camera,width,height)
    const rows = [...meshes.values()].map(m => projectedPiece(m,room.camera,width,height))
    for (let i=0; i<rows.length; i++) {
      const a = rows[i]!
      expect(sourceOutline.containsBox(a)).toBe(true)
      expect(a.max.x-a.min.x).toBeGreaterThan(5)
      for (const b of rows.slice(i+1)) {
        if (a.intersectsBox(b)) throw new Error('Two source eggs run together in close-up')
      }
    }
    renderer.destroy()
    room.dispose()
  })

  it('keeps rows of eggs separate and restores the whole tray after looking closer', () => {
    const room = createChoreRoom('coop')
    room.resize(width,height)
    const canvas = {getBoundingClientRect:() => ({left:0,top:0,width,height})} as HTMLCanvasElement
    const grid = createGridStage({room,canvas,reducedMotion:true})
    grid.setLayout({rows:5,cols:6,kind:'egg',showCups:true,lidId:'lid'})
    grid.setCells(Array.from({length:5},()=>Array.from({length:6},()=>true)))
    room.scene.updateMatrixWorld(true)
    const items = room.props.children[0]!.children.filter(o => o instanceof THREE.Mesh && o.visible && o.geometry instanceof THREE.SphereGeometry)
    expect(items).toHaveLength(30)
    const ordinary = items.map(m => projectedPiece(m,room.camera,width,height))
    for (let i=0;i<ordinary.length;i++) for (const other of ordinary.slice(i+1)) expect(ordinary[i]!.intersectsBox(other)).toBe(false)
    const before = grid.rectOf('r0c0')!
    grid.inspection!.lookCloser('topLeft')
    expect(grid.rectOf('r0c0')!.w).toBeGreaterThan(before.w * 1.2)
    grid.inspection!.lookCloser(null)
    expect(grid.rectOf('r0c0')).toEqual(before)
    grid.destroy()
    room.dispose()
  })

  // Added with the piece-art pass: the egg tray draws every dressed kind, not only eggs.
  it.each(['carrot-piece','jug','water-scoop','grain-handful','scoop','straw-bundle'])(
    'keeps a filled %s array separate and inside the screen', (kind) => {
    const room = createChoreRoom('coop')
    room.resize(width,height)
    const canvas = {getBoundingClientRect:() => ({left:0,top:0,width,height})} as HTMLCanvasElement
    const grid = createGridStage({room,canvas,reducedMotion:true})
    grid.setLayout({rows:5,cols:6,kind,showCups:true,lidId:'lid'})
    grid.setCells(Array.from({length:5},()=>Array.from({length:6},()=>true)))
    room.scene.updateMatrixWorld(true)
    const items = room.props.children[0]!.children.filter(o => o instanceof THREE.Mesh && o.visible)
    expect(items).toHaveLength(30)
    const boxes = items.map(m => projectedPiece(m,room.camera,width,height))
    for (let i=0;i<boxes.length;i++) {
      const a = boxes[i]!
      expect(a.min.x).toBeGreaterThan(0)
      expect(a.max.x).toBeLessThan(width)
      for (const other of boxes.slice(i+1)) expect(a.intersectsBox(other), kind).toBe(false)
    }
    grid.destroy()
    room.dispose()
  })
})
