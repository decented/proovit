/**
 * Input adapter (brief D12): mathematical logic consumes ABSTRACT actions,
 * never raw pointer events. Minigame views translate DOM interaction into
 * these actions; models subscribe. This is also where Control Mode is
 * resolved (auto/touch/keyboardMouse per pointerType, with manual override).
 */

import type { AccessibilityPreferences } from '@core/types'

export type AbstractAction =
  | { kind: 'selectItem'; itemId: string }
  | { kind: 'placeItem'; itemId: string; targetId: string }
  | { kind: 'adjustQuantity'; delta: number }
  | { kind: 'confirmAnswer' }
  | { kind: 'requestHint' }
  | { kind: 'replayInstruction' }
  | { kind: 'undo' }
  | { kind: 'exit' }

export type ControlMode = 'touch' | 'keyboardMouse'

/**
 * Manual override wins; 'auto' resolves from the most recent pointer type
 * (touch → touch UI affordances; mouse/pen or keyboard → keyboardMouse).
 */
export function resolveControlMode(
  preference: AccessibilityPreferences['inputMode'],
  lastPointerType: string | null,
): ControlMode {
  if (preference === 'touch') return 'touch'
  if (preference === 'keyboardMouse') return 'keyboardMouse'
  return lastPointerType === 'touch' ? 'touch' : 'keyboardMouse'
}

export type ActionListener = (action: AbstractAction) => void
export type ControlModeListener = (mode: ControlMode) => void

export class InputAdapter {
  private actionListeners = new Set<ActionListener>()
  private modeListeners = new Set<ControlModeListener>()
  private lastPointerType: string | null = null
  private preference: AccessibilityPreferences['inputMode'] = 'auto'
  private mode: ControlMode = 'keyboardMouse'

  get controlMode(): ControlMode {
    return this.mode
  }

  /** Views dispatch; models subscribe. */
  dispatch(action: AbstractAction): void {
    for (const listener of this.actionListeners) listener(action)
  }

  subscribe(listener: ActionListener): () => void {
    this.actionListeners.add(listener)
    return () => this.actionListeners.delete(listener)
  }

  onControlModeChange(listener: ControlModeListener): () => void {
    this.modeListeners.add(listener)
    return () => this.modeListeners.delete(listener)
  }

  /** Called by the prefs store on change (manual override path). */
  setPreference(preference: AccessibilityPreferences['inputMode']): void {
    this.preference = preference
    this.refreshMode()
  }

  /** Shell wires this to a root-level pointerdown listener (auto resolution). */
  notePointerType(pointerType: string): void {
    this.lastPointerType = pointerType
    this.refreshMode()
  }

  /** Keyboard use in auto mode implies keyboardMouse affordances. */
  noteKeyboardUse(): void {
    this.lastPointerType = 'mouse'
    this.refreshMode()
  }

  private refreshMode(): void {
    const next = resolveControlMode(this.preference, this.lastPointerType)
    if (next === this.mode) return
    this.mode = next
    for (const listener of this.modeListeners) listener(next)
  }

  /**
   * Convenience wiring: dispatch an action when `el` is activated.
   * Native button click semantics give pointer cancellation for free
   * (D11: actions fire on release; dragging out cancels).
   */
  bindActivate(el: HTMLElement, action: AbstractAction | (() => AbstractAction)): void {
    el.addEventListener('click', () => {
      this.dispatch(typeof action === 'function' ? action() : action)
    })
  }
}
