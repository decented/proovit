/**
 * Shell-local ports — minimal interfaces for seams owned by other modules.
 *
 *  1. `PrefsStore` (live AccessibilityPreferences store with subscribe) is
 *     implemented by the accessibility layer in `@app/accessibility`; the
 *     orchestrator injects that implementation here.
 *  2. A profile-independent meta key/value accessor (backing the parent PIN
 *     hash and display currency) is not on `SaveStore` in core/ports.ts, so
 *     `ShellMetaStore` is the local seam for it.
 */

import type { AccessibilityPreferences, ValuePledge } from '@core/types';

/** Live accessibility-preferences store (the accessibility layer implements it). */
export interface PrefsStore {
  get(): AccessibilityPreferences;
  set(patch: Partial<AccessibilityPreferences>): void;
  subscribe(listener: (prefs: AccessibilityPreferences) => void): () => void;
}

/** Profile-independent meta values (the persistence layer implements it over IDB `meta`). */
export interface ShellMetaStore {
  getParentPinHash(): Promise<string | null>;
  setParentPinHash(hash: string): Promise<void>;
  getDisplayCurrency(): Promise<string | null>;
  setDisplayCurrency(code: string): Promise<void>;
  /**
   * The household's value-for-value note. Household-wide on purpose (one
   * user type for now), so it sits beside the PIN in profile-independent
   * meta rather than inside any child's save.
   */
  getValuePledge(): Promise<unknown>;
  setValuePledge(pledge: ValuePledge): Promise<void>;
  /**
   * The quality tier this DEVICE proved it belongs on (G-4): 'low' once the
   * fps probe has ever dropped, else null. Device-wide on purpose — the
   * hardware is shared even when profiles are not — so no session re-pays
   * the probe window for a discovery already made.
   */
  getLearnedQualityTier(): Promise<'low' | null>;
  setLearnedQualityTier(tier: 'low'): Promise<void>;
  /** BYOK AI configuration. Lives in IndexedDB meta, never localStorage. */
  getAiConfig(): Promise<unknown>;
  setAiConfig(config: unknown): Promise<void>;
  /** Which AI capabilities a grown-up has switched on. */
  getAiCapabilities(): Promise<unknown>;
  setAiCapabilities(caps: unknown): Promise<void>;
}

/**
 * Proof that a grown-up is present. The AI settings depend on this interface
 * and never on the PIN pad, so a later verified-adult implementation drops in
 * without touching any AI code (spec §6.1).
 */
export interface AdultIdentity {
  kind: 'pin' | 'credential';
  /** A verified-adult credential's public identifier later; null for the PIN, which proves presence only. */
  id: string | null;
}

export interface AdultGate {
  prove(reason: 'ai-settings' | 'data' | 'value'): Promise<boolean>;
  identity(): AdultIdentity | null;
}
