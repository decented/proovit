/**
 * Focus proxies for the grid room.
 *
 * Same contract as the packing-stage proxies: transparent but focusable,
 * pointer-events none so the canvas owns all pointing, positioned in viewport
 * coordinates, and tracked until objects settle.
 *
 * A grid is simpler than a stage — there is nothing to carry, so confirming a
 * cell just toggles it. Both routes therefore reach the same model call, which
 * is what keeps the mathematics identical however the child works.
 */

import { feel } from '@tuning/index'
import type { GridStage } from '@world/stage/gridStage'
import { parseCell } from '@world/stage/gridStage'

const STYLE_ID = 'grid-proxy-styles'

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return
  const p = feel.palette
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
.grid-proxy-layer { position: fixed; inset: 0; pointer-events: none; }
.grid-proxy {
  position: fixed; margin: 0; padding: 0; border: 0; background: none;
  min-width: ${feel.interaction.proxyMinTargetPx}px;
  min-height: ${feel.interaction.proxyMinTargetPx}px;
  opacity: 0; border-radius: 10px; pointer-events: none;
}
.grid-proxy:focus-visible {
  opacity: 1;
  outline: 3px solid ${p.uiDoorFocus};
  outline-offset: 2px;
  box-shadow: 0 0 0 8px ${p.uiPanel};
}
`
  document.head.appendChild(style)
}

export interface GridProxyDeps {
  grid: GridStage
  root: HTMLElement
  label(id: string): string
  noteMode?(via: 'tapToPlace' | 'keyboard'): void
}

export interface GridProxies {
  refresh(): void
  destroy(): void
}

export function mountGridProxies(deps: GridProxyDeps): GridProxies {
  ensureStyles()
  const { grid, root, label, noteMode } = deps

  const layer = document.createElement('div')
  layer.className = 'grid-proxy-layer'
  root.appendChild(layer)

  const buttons = new Map<string, HTMLButtonElement>()

  for (const id of grid.focusOrder()) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'grid-proxy'
    b.dataset.gridId = id
    b.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return
      e.preventDefault()
      noteMode?.('keyboard')
      const cell = parseCell(id)
      if (cell) grid.toggleAt(cell.row, cell.col, 'external')
      else grid.pullLid('external')
    })
    layer.appendChild(b)
    buttons.set(id, b)
  }

  function refresh(): void {
    const min = feel.interaction.proxyMinTargetPx
    for (const [id, b] of buttons) {
      const r = grid.rectOf(id)
      if (!r) {
        b.hidden = true
        continue
      }
      b.hidden = false
      const w = Math.max(min, r.w)
      const h = Math.max(min, r.h)
      b.style.left = `${r.x + r.w / 2 - w / 2}px`
      b.style.top = `${r.y + r.h / 2 - h / 2}px`
      b.style.width = `${w}px`
      b.style.height = `${h}px`
      b.setAttribute('aria-label', label(id))
    }
  }

  let raf: number | null = null
  function trackUntilSettled(): void {
    if (raf !== null) return
    const step = (): void => {
      refresh()
      raf = grid.isAnimating() ? requestAnimationFrame(step) : null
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
