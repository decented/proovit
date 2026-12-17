import type { AudioPromptService } from '@core/ports'
import { t } from '@content/strings/index'
import type { Pt } from '@world/layout'
import type { SweepView } from '@world/index'
import { scrapIds, type ScrapId } from '@world/pathSweep'
import { button, h, overlay } from './dom'

interface Options {
  audio: AudioPromptService
  collected: readonly string[]
  reducedMotion: boolean
  toolsReady: boolean
  onPickup(): void
  onCollect(ids: readonly ScrapId[]): void
  onFinish(): void
  onClose(): void
}

export function createPathSweep(opts: Options) {
  const {root, body} = overlay({titleKey:'session.optional.tidy',audio:opts.audio,onExit:opts.onClose})
  root.classList.add('la-sweep')
  root.setAttribute('aria-label',t('session.optional.tidy'))
  const guide = h('p','la-sweep-guide')
  const area = h('div','la-sweep-area')
  const footer = h('div','la-sweep-foot')
  const count = h('span')
  count.setAttribute('role','status')
  guide.setAttribute('aria-live','polite')
  const empty = button({key:'sweep.empty',audio:opts.audio,onPress:finish})
  const pickup = button({key:'sweep.pickup',audio:opts.audio,kind:'primary',onPress:takeTools})
  footer.append(count,pickup,empty)
  body.append(guide,area,footer)

  const collected = new Set(scrapIds.filter(id => opts.collected.includes(id)))
  let view: SweepView | null = null
  let selected: ScrapId | null = null
  let ready = opts.toolsReady
  let finished = false
  let frame = 0
  let pointer: { id:number; x:number; y:number; last:Pt; dragged:boolean; target:Target | null } | null = null
  type Target = ScrapId | 'pan'
  const targets = new Map<Target,HTMLButtonElement>()
  for (const id of [...scrapIds,'pan'] as const) {
    const el = h('button','la-sweep-target')
    el.type = 'button'
    el.setAttribute('aria-label',t('sweep.'+id))
    el.addEventListener('click',e => { if (!e.detail) activate(id) })
    area.append(el)
    targets.set(id,el)
  }

  function draw() {
    if (!view) return
    pickup.disabled = !view.framed()
    area.style.pointerEvents = view.framed() ? '' : 'none'
    const bounds = view.bounds(), rect = area.getBoundingClientRect()
    for (const [id,el] of targets) {
      const p = view.path.screenAt(id,bounds,view.camera)
      el.style.left = (p.x-rect.left)+'px'
      el.style.top = (p.y-rect.top)+'px'
    }
  }
  function refresh() {
    const full = collected.size === scrapIds.length
    guide.textContent = t(!ready ? 'sweep.toolsHint' : finished ? 'sweep.done' : full ? 'sweep.full' : selected ? 'sweep.selected' : 'sweep.guide')
    pickup.hidden = ready
    count.textContent = !ready || finished ? '' : t('sweep.count',{count:collected.size,total:scrapIds.length})
    empty.hidden = !full || finished
    for (const [id,el] of targets) {
      el.disabled = finished || (id !== 'pan' && (!ready || collected.has(id)))
      if (id === 'pan') el.setAttribute('aria-label', t(ready ? 'sweep.pan' : 'sweep.pickup'))
      if (id !== 'pan') el.setAttribute('aria-pressed',String(selected===id))
    }
  }
  function takeTools() {
    if (!view || ready) return
    ready = true
    view.path.setToolsReady(true)
    opts.onPickup()
    refresh()
    draw()
    targets.get('cup')?.focus({preventScroll:true})
  }
  function stroke(from: Pt,to: Pt) {
    if (!view) return
    const caught = view.path.stroke(from,to)
    if (caught.length) {
      for (const id of caught) collected.add(id)
      selected = null
      opts.onCollect(caught)
      refresh()
      if (collected.size === scrapIds.length) empty.focus({preventScroll:true})
    }
    draw()
  }
  function activate(id: Target) {
    if (!view || frame || finished) return
    if (!ready) { if (id === 'pan') takeTools(); return }
    if (id !== 'pan') {
      if (collected.has(id)) return
      selected = id
      view.path.placeBrush(view.path.position(id))
      refresh()
      draw()
      return
    }
    if (collected.size === scrapIds.length) { finish(); return }
    if (!selected) return
    const moving = selected
    const p = view.path.position(moving)
    const from = {x:p.x,z:p.z}, pan = view.path.position('pan')
    let last = from
    const start = performance.now()
    const glide = (now:number) => {
      const t = opts.reducedMotion ? 1 : Math.min(1,(now-start)/400)
      const next = {x:from.x+(pan.x-from.x)*t,z:from.z+(pan.z-from.z)*t}
      stroke(last,next)
      last = next
      frame = t<1 && !collected.has(moving) ? requestAnimationFrame(glide) : 0
    }
    frame = requestAnimationFrame(glide)
  }
  function finish() {
    if (finished || collected.size !== scrapIds.length) return
    finished = true
    cancelAnimationFrame(frame)
    frame = 0
    if (view) view.path.root.visible = false
    opts.onFinish()
    refresh()
    draw()
    root.querySelector<HTMLButtonElement>('.la-overlay__exit')?.focus()
  }

  area.addEventListener('pointerdown',e => {
    if (!view || pointer || frame || finished || e.button!==0) return
    const target = [...targets].find(([,el]) => el === e.target)?.[0] ?? null
    const last = view.path.atPointer(e.clientX,e.clientY,view.bounds(),view.camera)
    pointer = {id:e.pointerId,x:e.clientX,y:e.clientY,last,dragged:false,target}
    area.setPointerCapture(e.pointerId)
  })
  function move(e:PointerEvent) {
    if (!view || !ready || !pointer || pointer.id !== e.pointerId) return
    if (!pointer.dragged && Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)<5) return
    if (!pointer.dragged) { selected = null; refresh() }
    pointer.dragged = true
    const p = view.path.atPointer(e.clientX,e.clientY,view.bounds(),view.camera)
    stroke(pointer.last,p)
    pointer.last = p
  }
  area.addEventListener('pointermove',move)
  area.addEventListener('pointerup',e => {
    if (!pointer || e.pointerId !== pointer.id) return
    move(e)
    const {dragged,target} = pointer
    pointer = null
    if (!dragged && target) activate(target)
  })
  area.addEventListener('lostpointercapture',() => { pointer=null })
  refresh()
  return {
    el:root,
    start(scene:SweepView) { view=scene; view.onFrame(draw); draw() },
    destroy() { cancelAnimationFrame(frame); view?.close(); view=null; root.remove() },
  }
}
