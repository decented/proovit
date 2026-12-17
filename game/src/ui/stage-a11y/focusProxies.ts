/**
 * Focus proxies — the accessible route into a 3D chore stage.
 *
 * A `<canvas>` has no focus tree, no labels and no keyboard semantics, so every
 * interactive stage object gets a real `<button>` positioned over it. The
 * proxies are transparent but NOT hidden: `visibility: hidden`, `display: none`
 * and `aria-hidden` would all remove them from the focus order, which is the
 * one thing they exist to provide.
 *
 * Keyboard input is fed through the SAME route adapter the pointer uses, so
 * both produce identical intents and the mathematics cannot differ by route.
 */

import { feel } from '@tuning/index'
import { createKeyboardRoute } from '@world/stage/routes'
import type { ChoreStage, StageLayout } from '@world/stage/types'

const STYLE_ID = 'stage-proxy-styles'

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return
  const p = feel.palette
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
.stage-proxy-layer { position: fixed; inset: 0; pointer-events: none; }
.stage-proxy {
  /* Fixed, because stage.rectOf() reports viewport coordinates. Positioning
     these against a containing block meant one wrong ancestor put every proxy
     a thousand pixels off the screen. */
  position: fixed; margin: 0; padding: 0; border: 0; background: none;
  min-width: ${feel.interaction.proxyMinTargetPx}px;
  min-height: ${feel.interaction.proxyMinTargetPx}px;
  opacity: 0; border-radius: 12px;
  /* Focus targets only. The canvas owns all pointing — dragging AND
     tap-to-place — so these must never swallow a pointer event. */
  pointer-events: none;
}
/* Focus must read over 3D content, so the ring is drawn by the proxy itself
   with a paper halo behind it rather than relying on the scene beneath. */
.stage-proxy:focus-visible {
  opacity: 1;
  outline: 3px solid ${p.uiDoorFocus};
  outline-offset: 2px;
  box-shadow: 0 0 0 8px ${p.uiPanel};
}
.stage-proxy[aria-pressed='true'] {
  opacity: 1;
  outline: 3px dashed ${p.uiDoorAction};
  outline-offset: 2px;
  box-shadow: 0 0 0 8px ${p.uiPanel};
}
/* Pressed and focused at once: the ring stays solid on paper, with the pressed
   mark inside it. */
.stage-proxy[aria-pressed='true']:focus-visible {
  outline-style: solid; outline-color: ${p.uiDoorFocus};
  box-shadow: inset 0 0 0 3px ${p.uiDoorAction}, 0 0 0 8px ${p.uiPanel};
}
`
  document.head.appendChild(style)
}

export interface FocusProxyDeps {
  stage: ChoreStage
  layout: StageLayout
  root: HTMLElement
  /** Accessible name for an object id. */
  label(id: string): string
  /** Which route the child actually used, for the evidence record. */
  noteMode?(via: 'tapToPlace' | 'keyboard'): void
}

export interface FocusProxies {
  /** Re-read rects and labels. Call on stage change, not every frame. */
  refresh(): void
  destroy(): void
}

export function mountFocusProxies(deps: FocusProxyDeps): FocusProxies {
  ensureStyles()
  const { stage, layout, root, label, noteMode } = deps

  const layer = document.createElement('div')
  layer.className = 'stage-proxy-layer'
  root.appendChild(layer)

  const route = createKeyboardRoute({
    sourceId: layout.sourceId,
    leverId: layout.leverId,
    containerIds: layout.containers.map((c) => c.id),
    order: stage.focusOrder(),
  })

  const buttons = new Map<string, HTMLButtonElement>()
  let held: string | null = null

  const run = (events: Parameters<typeof route.handle>[0][]): void => {
    for (const e of events) {
      for (const intent of route.handle(e)) {
        const outcome = stage.apply(intent)
        if (!outcome.accepted) continue
        if (intent.kind === 'grab') held = intent.unitId
        if (intent.kind === 'drop' || intent.kind === 'cancelGrab') held = null
      }
    }
    refresh()
  }

  for (const id of stage.focusOrder()) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'stage-proxy'
    b.dataset.stageId = id
    b.addEventListener('focus', () => run([{ type: 'focus', id }]))
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault() // click would fire a second confirm
        noteMode?.('keyboard')
        run([{ type: 'focus', id }, { type: 'confirm' }])
      } else if (e.key === 'Escape') {
        e.preventDefault()
        run([{ type: 'cancel' }])
      }
    })
    layer.appendChild(b)
    buttons.set(id, b)
  }

  function refresh(): void {
    if (held && stage.snapshot().grabbed !== held) {
      route.handle({type:'cancel'})
      held = null
    }
    const min = feel.interaction.proxyMinTargetPx
    for (const [id, b] of buttons) {
      const r = stage.rectOf(id)
      if (!r) {
        b.hidden = true
        continue
      }
      b.hidden = false
      // Expand to the accessibility floor around the object's centre: the touch
      // target grows, the art does not.
      const w = Math.max(min, r.w)
      const h = Math.max(min, r.h)
      b.style.left = `${r.x + r.w / 2 - w / 2}px`
      b.style.top = `${r.y + r.h / 2 - h / 2}px`
      b.style.width = `${w}px`
      b.style.height = `${h}px`
      b.setAttribute('aria-label', label(id))
      b.setAttribute('aria-pressed', String(held === id))
    }
  }

  /**
   * Objects tween into place over ~180ms. Refreshing once, immediately, put
   * every proxy at a mid-flight position it then never corrected — so after the
   * first move the targets no longer matched what was drawn. Track them until
   * everything has settled.
   */
  let raf: number | null = null
  function trackUntilSettled(): void {
    if (raf !== null) return
    const step = (): void => {
      refresh()
      raf = stage.isAnimating() ? requestAnimationFrame(step) : null
    }
    raf = requestAnimationFrame(step)
  }

  root.addEventListener('benchviewchange', refresh)
  refresh()

  return {
    refresh(): void {
      refresh()
      trackUntilSettled()
    },
    destroy(): void {
      root.removeEventListener('benchviewchange', refresh)
      if (raf !== null) cancelAnimationFrame(raf)
      raf = null
      layer.remove()
      buttons.clear()
    },
  }
}
