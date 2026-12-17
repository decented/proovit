/**
 * Props gallery — dev builds only (`?propsDev`).
 *
 * Mounts a real job room with the real playing camera and no keeper session, so
 * the piece and container art can be judged by eye:
 *
 *   ?propsDev                      one of every piece kind, large, in a row
 *   ?propsDev=<kind>               a realistic layout of that kind: the source
 *                                  holding 12 and three containers part-filled
 *   &room=barn|coop|pen            the room style (default barn)
 *   &view=gallery|layout|grid      force a view (grid = the egg-tray stage)
 *   &play=1                        (layout) a LIVE stage you can drag pieces on, motion on
 *   &play=1&step=1                 ... with the clock stopped: `window.__propsDev.step(dt)`
 *                                  advances it by a fixed dt and draws one frame
 *   &payoff=visit|drink|nest|bedding|cart   a finished job, ready to play (implies play):
 *                                  `window.__propsDev.payoff()` starts it, `.press()` pulls the
 *                                  commit control, `.skip()` jumps to its end; with &step=1 the
 *                                  clock is yours (`.step(0.016, 30)`)
 *   &n=3&each=3&animal=rabbit      how many containers, how many pieces in each, which animal
 *   &commit=bell|lever             which commit control stands on the bench
 *   &payoff=hen (with &view=grid)  the egg tray: lid, bounce, hen
 *
 * Keys: N / P next / previous kind, R next room, V next view.
 * Nothing here is shipped: main.ts only imports it when `import.meta.env.DEV`.
 */

import * as THREE from 'three'
import { createGridStage } from './gridStage'
import type { GridStage } from './gridStage'
import { buildPieceMesh, PIECE_KINDS } from './pieceArt'
import { createChoreRoom } from './roomScene'
import type { ChoreRoom, RoomStyle } from './roomScene'
import { StageRenderer } from './stageRenderer'
import { createChoreStage } from './index'
import type { LiveChoreStage } from './index'
import type { StagePropStyle } from './types'

type View = 'gallery' | 'layout' | 'grid'
const ROOMS: readonly RoomStyle[] = ['barn', 'coop', 'pen']
const VIEWS: readonly View[] = ['gallery', 'layout', 'grid']

/** What each kind is packed into in a real job (the props follow the words). */
const FICTION: Record<string, { prop: StagePropStyle; source: string }> = {
  'carrot-piece': { prop: 'bowls', source: 'basket' },
  scoop: { prop: 'bowls', source: 'bin' },
  'grain-handful': { prop: 'bowls', source: 'basket' },
  'water-scoop': { prop: 'buckets', source: 'barrel' },
  jug: { prop: 'buckets', source: 'barrel' },
  'straw-bundle': { prop: 'crates', source: 'barrow' },
  'bedding-bale': { prop: 'crates', source: 'barrow' },
  egg: { prop: 'trays', source: 'basket' },
  token: { prop: 'crates', source: 'basket' },
}

export interface PropsDevHarness {
  destroy(): void
}

export function mountPropsDev(host: HTMLElement): PropsDevHarness {
  const params = new URLSearchParams(location.search)
  const kindParam = params.get('propsDev') ?? ''
  const state = {
    kind: (PIECE_KINDS as readonly string[]).includes(kindParam) ? kindParam : 'carrot-piece',
    room: (ROOMS as readonly string[]).includes(params.get('room') ?? '') ? (params.get('room') as RoomStyle) : 'barn',
    view: (VIEWS as readonly string[]).includes(params.get('view') ?? '')
      ? (params.get('view') as View)
      : kindParam || params.has('payoff')
        ? params.get('payoff') === 'hen' ? 'grid' : 'layout'
        : 'gallery',
  }

  host.style.cssText = 'position:fixed;inset:0;margin:0'
  document.body.style.margin = '0'
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'width:100%;height:100%;display:block'
  host.appendChild(canvas)
  const label = document.createElement('div')
  label.style.cssText =
    'position:absolute;left:8px;top:6px;font:12px/1.3 system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.45);padding:3px 7px;border-radius:6px;pointer-events:none'
  host.appendChild(label)

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.outputColorSpace = THREE.SRGBColorSpace

  let room: ChoreRoom | null = null
  let stage: StageRenderer | null = null
  let grid: GridStage | null = null
  let live: LiveChoreStage | null = null
  let raf = 0
  let queued = false
  const payoffParam = params.get('payoff')
  const play = params.has('play') || (payoffParam !== null && state.view === 'layout')
  const stepped = params.has('step')

  const draw = (): void => {
    if (queued) return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      if (room) renderer.render(room.scene, room.camera)
    })
  }

  const frame = (): Promise<void> =>
    new Promise((resolve) => {
      requestAnimationFrame(() => {
        if (room) renderer.render(room.scene, room.camera)
        resolve()
      })
    })

  function teardown(): void {
    cancelAnimationFrame(raf)
    live?.destroy()
    live = null
    canvas.onpointerdown = canvas.onpointermove = canvas.onpointerup = null
    stage?.destroy()
    grid?.destroy()
    stage = null
    grid = null
    room?.dispose()
    room = null
  }

  function rebuild(): void {
    teardown()
    const w = Math.max(1, host.clientWidth)
    const h = Math.max(1, host.clientHeight)
    renderer.setPixelRatio(Math.min(4, Number(params.get('dpr')) || 1))
    renderer.setSize(w, h, false)
    room = createChoreRoom(state.room)
    room.resize(w, h)
    label.textContent = `${state.view} · ${state.kind} · ${state.room}  (N/P kind, R room, V view)`

    if (state.view === 'gallery') {
      const n = PIECE_KINDS.length
      const pitch = 0.95
      PIECE_KINDS.forEach((kind, i) => {
        const piece = buildPieceMesh(kind)
        const s = 3.0
        piece.scale.setScalar(s)
        const half = -piece.geometry.boundingBox!.min.y * s
        piece.position.set((i - (n - 1) / 2) * pitch, half, 0)
        room!.props.add(piece)
      })
      room.frameContent((n * pitch) / 2 + 0.2, 0.7, 0)
    } else if (state.view === 'layout') {
      const fiction = FICTION[state.kind] ?? { prop: 'crates' as StagePropStyle, source: 'basket' }
      // A finished job, ready to play: `n` containers each holding `each` pieces.
      const job = payoffParam !== null
      const n = Math.max(1, Number(params.get('n')) || 3)
      const each = Math.max(1, Number(params.get('each')) || 3)
      const left = Number(params.get('left') ?? (payoffParam === 'cart' ? 1 : 0))
      const placed = job ? Array.from({ length: n }, () => each) : [4, 2, 3]
      const total = job ? n * each + left : 12 + placed.reduce((a, b) => a + b, 0)
      const unitKind = job && payoffParam === 'nest' ? 'egg' : job && payoffParam === 'bedding' && !params.get('propsDev') ? 'straw-bundle' : state.kind
      const units = Array.from({ length: total }, (_, i) => ({ id: 'u' + i, kind: unitKind }))
      const containers = (job && payoffParam === 'cart' ? [...placed, 0] : placed).map((_, i) => ({ id: 'c' + i, capacity: each }))
      const bowlsJob = job && payoffParam !== 'cart'
      const layout = {
        units,
        containers,
        propStyle: bowlsJob ? ('bowls' as StagePropStyle) : fiction.prop,
        sourceStyle: fiction.source,
        sourceId: 's',
        leverId: 'l',
        ...(params.get('commit') === 'bell' || bowlsJob ? { commitStyle: 'bell' as const } : {}),
      }
      let next = 0
      const contents: Record<string, string[]> = {}
      placed.forEach((count, i) => {
        contents['c' + i] = units.slice(next, next + count).map((u) => u.id)
        next += count
      })
      if (play) {
        // A live stage: the real model, routes and renderer, with motion on.
        const liveStage = createChoreStage({ room, canvas, reducedMotion: params.get('play') === 'reduced' })
        liveStage.setLayout(layout, { contents, latched: [] })
        live = liveStage
        const at = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY })
        canvas.onpointerdown = (e) => liveStage.handlePointer({ type: 'down', ...at(e) })
        canvas.onpointermove = (e) => liveStage.handlePointer({ type: 'move', ...at(e) })
        canvas.onpointerup = (e) => liveStage.handlePointer({ type: 'up', ...at(e) })
        const sourceTop = units[total - 1]!.id
        const dev = {
          /** Advance the stage by a fixed dt (seconds) and draw one frame. */
          step: async (dt: number, count = 1) => {
            for (let i = 0; i < count; i++) liveStage.tick(dt)
            await frame()
          },
          rectOf: (id: string) => liveStage.rectOf(id),
          /** Start the finished job's payoff; resolves when it is over. */
          payoff: () => {
            const animal = params.get('animal') ?? ({ 'carrot-piece': 'rabbit', 'grain-handful': 'chicken' } as Record<string, string>)[state.kind] ?? 'goat'
            const full = containers.filter((c) => (contents[c.id]?.length ?? 0) >= each).map((c) => c.id)
            const spec =
              payoffParam === 'cart'
                ? ({ kind: 'cart', loadIds: full } as const)
                : payoffParam === 'bedding'
                  ? ({ kind: 'bedding' } as const)
                  : ({ kind: 'visit', modelId: payoffParam === 'nest' ? 'chicken' : animal, mode: payoffParam === 'nest' ? 'nest' : payoffParam === 'drink' ? 'drink' : 'eat' } as const)
            return liveStage.playOutcome!(spec)
          },
          press: () => liveStage.apply({ kind: 'pullLever' }),
          skip: () => liveStage.skipOutcome?.(),
          /** Draw calls of the last frame, for budgeting. */
          calls: () => renderer.info.render.calls,
          sourceTop,
          animating: () => liveStage.isAnimating(),
          handling: (id: string) => {
            const h = (liveStage as unknown as { inspection: StageRenderer }).inspection.handlingOf(id)
            return h ? { phase: h.phase, swingDeg: h.swingDeg, sloshDeg: h.sloshDeg, blend: h.blend } : null
          },
        }
        ;(window as unknown as { __propsDev: typeof dev }).__propsDev = dev
        if (!stepped) {
          let last = performance.now()
          const loop = (now: number): void => {
            liveStage.tick(Math.min(0.1, (now - last) / 1000))
            last = now
            if (room) renderer.render(room.scene, room.camera)
            raf = requestAnimationFrame(loop)
          }
          raf = requestAnimationFrame(loop)
        }
      } else {
        stage = new StageRenderer({ room, canvas, reducedMotion: true })
        stage.setLayout(layout)
        stage.sync({ contents, source: units.slice(next).map((u) => u.id), latched: [], grabbed: null }, false)
      }
    } else {
      const hen = payoffParam === 'hen'
      const gridStage = createGridStage({ room, canvas, reducedMotion: !hen || params.get('play') === 'reduced' })
      grid = gridStage
      gridStage.setLayout({ rows: 4, cols: 5, lidId: 'lid', showCups: false, kind: state.kind })
      const rows = Math.max(1, Number(params.get('rows')) || 3)
      const cols = Math.max(1, Number(params.get('cols')) || 4)
      gridStage.setCells(Array.from({ length: 4 }, (_, r) => Array.from({ length: 5 }, (_, c) => r < rows && c < cols)))
      if (hen) {
        const dev = {
          step: async (dt: number, count = 1) => {
            for (let i = 0; i < count; i++) gridStage.tick(dt)
            await frame()
          },
          payoff: () => gridStage.playOutcome!({ kind: 'hen', modelId: 'chicken' }),
          press: () => gridStage.pullLid('external'),
          skip: () => gridStage.skipOutcome?.(),
          animating: () => gridStage.isAnimating(),
        }
        ;(window as unknown as { __propsDev: typeof dev }).__propsDev = dev
        if (!stepped) {
          let last = performance.now()
          const loop = (now: number): void => {
            gridStage.tick(Math.min(0.1, (now - last) / 1000))
            last = now
            if (room) renderer.render(room.scene, room.camera)
            raf = requestAnimationFrame(loop)
          }
          raf = requestAnimationFrame(loop)
        }
      }
    }
    room.scene.updateMatrixWorld(true)
    draw()
  }

  const cycle = <T,>(list: readonly T[], cur: T, by: number): T =>
    list[(list.indexOf(cur) + by + list.length) % list.length] as T

  const onKey = (e: KeyboardEvent): void => {
    if (e.code === 'KeyN' || e.code === 'ArrowRight') state.kind = cycle(PIECE_KINDS, state.kind as (typeof PIECE_KINDS)[number], 1)
    else if (e.code === 'KeyP' || e.code === 'ArrowLeft') state.kind = cycle(PIECE_KINDS, state.kind as (typeof PIECE_KINDS)[number], -1)
    else if (e.code === 'KeyR') state.room = cycle(ROOMS, state.room, 1)
    else if (e.code === 'KeyV') state.view = cycle(VIEWS, state.view, 1)
    else if (e.code === 'Space' || e.code === 'KeyG') {
      // Play a finished job's payoff (needs &payoff=...); B pulls the commit control.
      ;(window as unknown as { __propsDev?: { payoff?: () => void } }).__propsDev?.payoff?.()
      return
    } else if (e.code === 'KeyB') {
      ;(window as unknown as { __propsDev?: { press?: () => void } }).__propsDev?.press?.()
      return
    } else return
    rebuild()
  }
  const onResize = (): void => rebuild()
  window.addEventListener('keydown', onKey)
  window.addEventListener('resize', onResize)
  rebuild()

  return {
    destroy: () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onResize)
      teardown()
      renderer.dispose()
      canvas.remove()
      label.remove()
    },
  }
}
