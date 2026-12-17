/**
 * IconLabel — the one way to render an action/object label (accessibility
 * brief D8): icon + short text + hold-to-hear, always together. Never
 * icon-only for actions; label presence is enforced at construction.
 */

import type { AudioPromptService } from '@core/ports'
import type { StringKey } from '@core/types'
import { catalogue, t } from '@content/strings/index'
import { iconElement } from './icons'

export interface IconLabelOptions {
  key: StringKey
  slots?: Record<string, string | number>
  /** Defaults to the catalogue entry's iconId. */
  iconId?: string
  /** 'button' (interactive, default) or 'label' (inert span). */
  kind?: 'button' | 'label'
  onActivate?: () => void
  /** When provided, wires hold-to-hear on the element (D7). */
  audio?: AudioPromptService
  /** Extra class names, space-separated. */
  className?: string
  iconSizePx?: number
  doc?: Document
}

/**
 * Builds `<button class="icon-label">[svg][text]</button>` (or a span for
 * inert labels). Throws in dev if the resolved label text is empty — an
 * icon with no visible text is an accessibility-floor violation.
 */
export function createIconLabel(options: IconLabelOptions): HTMLElement {
  const doc = options.doc ?? document
  const text = t(options.key, options.slots)
  if (!text.trim()) {
    throw new Error(`IconLabel requires visible text; string key "${options.key}" is empty`)
  }
  const iconId = options.iconId ?? catalogue[options.key]?.iconId
  if (!iconId) {
    // D8: every label has an icon. Unknown ids fall back to a circle, but a
    // MISSING id is an authoring error we surface loudly in dev.
    throw new Error(`IconLabel requires an iconId for "${options.key}" (none in catalogue or options)`)
  }

  const kind = options.kind ?? 'button'
  const el = doc.createElement(kind === 'button' ? 'button' : 'span')
  el.className = `icon-label${kind === 'button' ? ' focusable' : ''}${
    options.className ? ` ${options.className}` : ''
  }`
  if (el instanceof HTMLButtonElement) el.type = 'button'

  el.appendChild(iconElement(iconId, options.iconSizePx ?? 24, doc))
  const textSpan = doc.createElement('span')
  textSpan.className = 'icon-label-text'
  textSpan.textContent = text
  el.appendChild(textSpan)

  if (options.onActivate && kind === 'button') {
    // click covers pointer release AND keyboard Enter/Space on a real button;
    // pointer cancellation (drag out → no activate) is native click semantics.
    el.addEventListener('click', () => options.onActivate?.())
  }
  options.audio?.attachHoldToHear(el, options.key, options.slots)
  return el
}
