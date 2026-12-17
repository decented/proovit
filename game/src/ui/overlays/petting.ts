/**
 * Petting controls (N-52). The petting itself happens in the farm view; this
 * is only the small HUD over it: drag anywhere to move the keeper's hand
 * along the animal's back, arrow keys do the same, and Space or "Give a
 * stroke" gives one gentle stroke for anyone who cannot drag.
 */
import type { AudioPromptService } from '@core/ports'
import { t } from '@content/strings/index'
import { feel } from '@tuning/index'
import type { PettingView } from '@world/pettingScene'
import { dragAlongRail } from '@world/pettingLogic'
import { button, h, iconLabel } from './dom'

interface PettingOptions {
  name: string
  /** The species, as a word for "Next {species}". */
  speciesWord: string
  audio: AudioPromptService
  held?: boolean
  naming?: { ready(): boolean; save(value: string): Promise<string | null> }
  residents?: { current: string; animals: readonly { animalId: string; name: string }[]; choose(id: string): void }
  visitorTurns?: { key: string; open(): void }
  reducedMotion: boolean
  /** Say how it works, once: the first petting of the visit. */
  explain: boolean
  onStroke(first: boolean): void
  onClose(): void
}

const KEY_DIRECTIONS: Record<string, { x: number; y: number }> = {
  ArrowRight: { x: 1, y: 0 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
}

export function createPetting(opts: PettingOptions) {
  const slots = { name: opts.name }
  const titleKey = opts.held ? 'pet.heldTitle' : 'pet.title'
  const root = h('div', 'la-overlay la-petworld')
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-label', t(titleKey, slots))
  root.tabIndex = -1
  const top = h('div', 'la-petworld__top')
  let title = iconLabel({ key: titleKey, slots, audio: opts.audio, tag: 'h2', className: 'la-petworld__title' })
  const status = h('div', 'la-petworld__status')
  status.setAttribute('role', 'status')
  status.setAttribute('aria-live', 'polite')
  top.append(title, status)
  const area = h('div', 'la-petworld__area')
  const card = h('div', 'la-panel la-petworld__card')
  card.hidden = true
  const bar = h('div', 'la-petworld__bar')
  root.append(top, area, card, bar)

  let view: PettingView | null = null
  let enjoyed = false
  let ready = false
  let frame = 0
  let last = 0
  let editing = false
  let pointer: { id: number; x: number; y: number } | null = null
  const keys = new Set<string>()

  const say = (key: string) => status.replaceChildren(iconLabel({ key, slots, tag: 'p', audio: opts.audio }))
  say('pet.coming')

  const done = button({ key: opts.held ? 'pet.putDown' : 'pet.done', kind: 'primary', audio: opts.audio, onPress: () => opts.onClose() })
  const stroke = button({ key: 'pet.assist', audio: opts.audio, onPress: () => view?.giveStroke() })
  stroke.disabled = true
  const naming = h('span', 'la-petworld__naming')
  bar.append(done, stroke, naming)
  if (opts.residents && opts.residents.animals.length > 1) {
    const residents = opts.residents
    bar.append(button({ key: 'pet.next', slots: { species: opts.speciesWord }, audio: opts.audio, onPress: () => {
      const list = residents.animals
      const at = list.findIndex((a) => a.animalId === residents.current)
      residents.choose(list[(at + 1) % list.length]!.animalId)
    } }))
  }
  if (opts.visitorTurns) bar.append(button({ key: opts.visitorTurns.key, audio: opts.audio, onPress: opts.visitorTurns.open }))

  function refreshNaming(): void {
    if (!opts.naming || editing) return
    naming.replaceChildren()
    if (!opts.naming.ready()) return
    naming.append(button({ key: 'pet.chooseName', audio: opts.audio, onPress: openNaming }))
  }

  /** The small naming form, as a card over the farm. */
  function openNaming(): void {
    if (!opts.naming) return
    editing = true
    const form = h('form')
    const label = h('label', 'la-pet-picker', t('pet.newName'))
    const input = h('input')
    input.required = true
    input.value = slots.name
    label.append(input)
    const send = h('button', 'la-btn la-btn--primary', t('pet.saveName'))
    send.type = 'submit'
    const cancel = button({ key: 'common.action.back', kind: 'quiet', audio: opts.audio, onPress: closeNaming })
    const reply = h('p')
    reply.setAttribute('role', 'status')
    form.append(label, send, cancel, reply)
    form.addEventListener('submit', async (e) => {
      e.preventDefault()
      if (send.disabled) return
      send.disabled = true
      try {
        const saved = await opts.naming!.save(input.value)
        if (!saved) { reply.textContent = t('pet.nameInvalid'); return }
        slots.name = saved
        const renamed = iconLabel({ key: titleKey, slots, audio: opts.audio, tag: 'h2', className: 'la-petworld__title' })
        title.replaceWith(renamed)
        title = renamed
        root.setAttribute('aria-label', t(titleKey, slots))
        say('pet.nameSaved')
        closeNaming()
      } catch { reply.textContent = t('care.board.saveFailed') }
      finally { send.disabled = false }
    })
    card.replaceChildren(form)
    card.hidden = false
    input.focus()
    input.select()
  }

  function closeNaming(): void {
    editing = false
    card.hidden = true
    card.replaceChildren()
    refreshNaming()
    naming.querySelector('button')?.focus()
  }
  refreshNaming()

  function stroked(): void {
    const first = !enjoyed
    enjoyed = true
    if (first) say('pet.enjoyed')
    opts.onStroke(first)
    refreshNaming()
  }

  /** Along the rail, as the rail lies on the screen: a drag, or an arrow key. */
  function railShare(dx: number, dy: number): number {
    return view ? dragAlongRail(dx, dy, view.railOnScreen()) : 0
  }

  function tick(now: number): void {
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
    last = now
    if (view && !ready && view.ready()) {
      ready = true
      stroke.disabled = false
      if (opts.explain) { say('pet.how'); void opts.audio.speak('pet.how') }
      else status.replaceChildren()
    }
    if (view && ready && keys.size) {
      let x = 0, y = 0
      for (const k of keys) { x += KEY_DIRECTIONS[k]!.x; y += KEY_DIRECTIONS[k]!.y }
      const rail = view.railOnScreen()
      const along = Math.sign(x * rail.x + y * rail.y)
      view.nudge(along * feel.petting.keyRailPerS * dt)
    }
    frame = requestAnimationFrame(tick)
  }

  area.addEventListener('pointerdown', (e) => {
    if (!view || pointer || e.button !== 0) return
    e.preventDefault()
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY }
    area.setPointerCapture?.(e.pointerId)
    view.touch(true)
  })
  area.addEventListener('pointermove', (e) => {
    if (!view || pointer?.id !== e.pointerId) return
    view.nudge(railShare(e.clientX - pointer.x, e.clientY - pointer.y))
    pointer.x = e.clientX
    pointer.y = e.clientY
  })
  const release = (e: PointerEvent) => {
    if (pointer?.id !== e.pointerId) return
    pointer = null
    view?.touch(false)
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) area.addEventListener(type, release)

  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation()
      if (editing) closeNaming()
      else opts.onClose()
      return
    }
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement
    if (e.key in KEY_DIRECTIONS && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault()
      if (!keys.size) view?.touch(true)
      keys.add(e.key)
    } else if (e.key === ' ' && !typing) {
      e.preventDefault()
      view?.giveStroke()
    }
  })
  root.addEventListener('keyup', (e) => {
    if (!keys.delete(e.key)) return
    if (!keys.size) view?.touch(false)
  })

  return {
    el: root,
    /** Hand over the world's petting scene once the overlay is up. */
    start(scene: PettingView): void {
      view = scene
      view.onStroke = stroked
      frame = requestAnimationFrame(tick)
      root.focus({ preventScroll: true })
    },
    destroy(): void {
      cancelAnimationFrame(frame)
      if (view) { view.onStroke = null; view.close() }
      view = null
      root.remove()
    },
  }
}
