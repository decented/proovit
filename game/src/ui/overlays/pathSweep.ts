import type { AudioPromptService } from '@core/ports'
import type { ScrapId } from '@core/session/paths'
import type { Pt } from '@world/layout'
import type { SweepView } from '@world/index'
import { t } from '@content/strings'
import { button, h, iconLabel, installOverlayFocus } from './dom'

interface Options {
  audio: AudioPromptService
  litter: readonly ScrapId[]
  reducedMotion: boolean
  onCollect(ids: readonly ScrapId[]): void
  onClose(): void
}

/** Transparent controls over the entrance path. Drag the brush, hold and
 * slide the pan with another finger, or tap a piece for a guided stroke. */
export function createPathSweep(opts: Options) {
  const root = h('div', 'la-sweep')
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-label', t('session.optional.tidy'))
  const area = h('div', 'la-sweep-area')
  const exit = button({key:'common.action.back', audio:opts.audio, onPress:opts.onClose})
  const hint = iconLabel({key:'sweep.guide',audio:opts.audio,tag:'p',className:'la-sweep-guide'})
  root.append(area, exit, hint)
  installOverlayFocus(root)
  let view: SweepView | null = null
  let frame = 0
  let closing = false
  let slide: number | null = null
  let brush: { pointer: number; last: Pt; start: Pt; target?: ScrapId; dragging: boolean } | null = null
  const targets = new Map<ScrapId | 'pan', HTMLButtonElement>()

  const seen = new Set(opts.litter)
  function draw() {
    if (!view) return
    for (const [id, mesh] of view.path.pieces) {
      if (mesh.visible && !seen.has(id)) {
        seen.add(id)
        addTarget(id)
      }
    }
    const bounds = view.bounds(), rect = area.getBoundingClientRect()
    for (const [id, el] of targets) {
      const screen = view.path.screenAt(id, bounds, view.camera)
      el.style.left = screen.x - rect.left + 'px'
      el.style.top = screen.y - rect.top + 'px'
    }
  }

  function stroke(from: Pt, to: Pt) {
    if (!view || closing) return
    const caught = view.path.stroke(from, to)
    if (caught.length) {
      opts.onCollect(caught)
      for (const id of caught) {
        targets.get(id)?.remove()
        targets.delete(id)
      }
      if (targets.size === 1) {
        closing = true
        frame = requestAnimationFrame(opts.onClose)
      }
    }
    draw()
  }

  function assist(id: ScrapId) {
    if (!view || closing || frame) return
    const from = { ...view.path.position(id) }
    const pan = view.path.position('pan')
    let last = from
    const start = performance.now()
    const glide = (now: number) => {
      const t = opts.reducedMotion ? 1 : Math.min(1, (now - start) / 420)
      const next = { x: from.x + (pan.x - from.x) * t, z: from.z + (pan.z - from.z) * t }
      frame = 0
      stroke(last, next)
      last = next
      if (!closing && t < 1 && targets.has(id)) frame = requestAnimationFrame(glide)
    }
    frame = requestAnimationFrame(glide)
  }

  for (const id of [...opts.litter, 'pan'] as const) addTarget(id)
  function addTarget(id: ScrapId | 'pan') {
    const el = h('button', 'la-sweep-target')
    el.type = 'button'
    el.setAttribute('aria-label', t('sweep.' + id))
    el.addEventListener('click', event => {
      if (!event.detail && id !== 'pan') assist(id)
    })
    el.addEventListener('keydown', event => {
      if (id !== 'pan' || !['ArrowLeft','ArrowRight'].includes(event.key)) return
      event.preventDefault()
      if (view) view.path.slidePan(view.path.position('pan').z + (event.key === 'ArrowLeft' ? -.12 : .12))
    })
    area.append(el)
    targets.set(id, el)
  }
  function point(e: PointerEvent, scene: SweepView) {
    return scene.path.atPointer(e.clientX, e.clientY, scene.bounds(), scene.camera)
  }
  area.addEventListener('pointerdown', e => {
    if (!view || closing || frame || e.button !== 0) return
    const target = [...targets].find(([, el]) => el === e.target)?.[0]
    const start = point(e, view)
    if (target === 'pan') slide = e.pointerId
    else if (!brush) brush = { pointer:e.pointerId, start, last:start, dragging:false, target }
    area.setPointerCapture(e.pointerId)
  })
  function move(e: PointerEvent) {
    if (!view || closing || frame) return
    const p = point(e, view)
    if (slide === e.pointerId) view.path.slidePan(p.z)
    if (!brush || brush.pointer !== e.pointerId) return
    if (!brush.dragging && Math.hypot(p.x - brush.start.x, p.z - brush.start.z) < .04) return
    brush.dragging = true
    stroke(brush.last, p)
    brush.last = p
  }
  area.addEventListener('pointermove', move)
  area.addEventListener('pointerup', e => {
    move(e)
    if (brush?.pointer === e.pointerId && !brush.dragging && brush.target) assist(brush.target)
  })
  area.addEventListener('lostpointercapture', e => {
    if (slide === e.pointerId) slide = null
    if (brush?.pointer === e.pointerId) brush = null
  })
  return {
    el: root,
    start(scene: SweepView) { view = scene; view.onFrame(draw); draw() },
    destroy() { cancelAnimationFrame(frame); view?.close(); view = null; root.remove() },
  }
}
