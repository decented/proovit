/**
 * AccessibilityPreferences store (brief D3: explicit preferences are
 * authoritative until the user changes them; stored separately from
 * proficiency data — they live in `Profile.settings`, persisted via the
 * SaveStore by the injected callback).
 *
 * Root application (D6, D10): text scale via root font-size, plus
 * `easier-reading` / `high-contrast` / `reduced-motion` classes that the
 * global stylesheet (styles.ts) gives meaning to.
 */

import type { AccessibilityPreferences } from '@core/types'
import { feel, learning } from '@tuning/index'

export const PREFERENCES_SCHEMA_VERSION = 1

/** `prefers-reduced-motion` detection, safe in non-DOM environments. */
export function detectPrefersReducedMotion(): boolean {
  if (typeof matchMedia !== 'function') return false
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

export function defaultPreferences(): AccessibilityPreferences {
  return {
    schemaVersion: PREFERENCES_SCHEMA_VERSION,
    instructionSpeech: true, // available, not forced (D7)
    captions: true, // D9
    textScale: 1.0,
    easierReading: false,
    highContrast: false,
    reducedMotion: detectPrefersReducedMotion(), // D10 default
    musicVolume: feel.sound.musicDefault,
    effectsVolume: feel.sound.effectsDefault,
    speechVolume: feel.sound.speechDefault,
    inputMode: 'auto',
    virtualJoystick: false,
    tapToPlace: false,
    muteAll: false,
    lowStressMode: false,
    visualQuality: 'auto',
  }
}

export type PreferencesListener = (prefs: AccessibilityPreferences) => void

export class PreferencesStore {
  private prefs: AccessibilityPreferences
  private listeners = new Set<PreferencesListener>()
  private root: HTMLElement | null = null

  constructor(
    initial?: Partial<AccessibilityPreferences>,
    /** Persists into Profile.settings via the SaveStore (wired by the orchestrator). */
    private readonly persist?: (prefs: AccessibilityPreferences) => Promise<void>,
  ) {
    this.prefs = { ...defaultPreferences(), ...initial }
  }

  get(): AccessibilityPreferences {
    return this.prefs
  }

  /** Explicit changes always win over inference (D5) — this IS the explicit path. */
  set(partial: Partial<AccessibilityPreferences>): void {
    this.prefs = { ...this.prefs, ...partial, schemaVersion: PREFERENCES_SCHEMA_VERSION }
    this.applyToRoot()
    for (const listener of this.listeners) listener(this.prefs)
    void this.persist?.(this.prefs)?.catch(() => {
      // Persistence hiccups must never disturb play; prefs stay live in memory.
    })
  }

  /** Replace wholesale (profile switch) without persisting back. */
  load(prefs: AccessibilityPreferences): void {
    this.prefs = { ...defaultPreferences(), ...prefs }
    this.applyToRoot()
    for (const listener of this.listeners) listener(this.prefs)
  }

  subscribe(listener: PreferencesListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Attach the document root; classes + text scale apply immediately and on changes. */
  attachRoot(root: HTMLElement): void {
    this.root = root
    this.applyToRoot()
  }

  private applyToRoot(): void {
    if (!this.root) return
    const p = this.prefs
    // Text scale via root font-size so every rem-based measure reflows (D6).
    this.root.style.fontSize = `${learning.accessibility.textBasePx * p.textScale}px`
    this.root.classList.toggle('easier-reading', p.easierReading)
    this.root.classList.toggle('high-contrast', p.highContrast)
    this.root.classList.toggle('reduced-motion', p.reducedMotion)
  }
}
