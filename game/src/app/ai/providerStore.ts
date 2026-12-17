/**
 * BYOK provider config store — the grown-up's own API key, model and base
 * URL, held in IndexedDB meta (never localStorage) via `ShellMetaStore`.
 *
 * Two invariants this store exists to hold:
 *  - `set()` never lets an unusable base URL reach storage: it runs
 *    `validateBaseUrl` (the SSRF allowlist from @app/ai/transport) first and
 *    rejects the config outright on failure.
 *  - Capabilities default to all-false, and `clear()` turns every capability
 *    off along with the key — every capability is a separate, deliberate act
 *    by a grown-up (brief B2). This store does NOT gate `capabilities()`/
 *    `setCapabilities()` on `isConfigured()` (see docs/decisions.md B-1 for
 *    why); every caller that acts on a capability (Tasks 3, 5, 6, 7) must
 *    check `isConfigured()`/`get()` itself first — the store will report a
 *    capability "on" even with no key configured.
 */

import type { ShellMetaStore } from '@app/shell/ports';
import { validateBaseUrl } from './transport';

export interface AiProviderConfig {
  provider: string;
  apiKey: string;
  model: string;
  baseUrl: string;
  ttsVoice: string;
}

export interface AiCapabilities {
  betterVoice: boolean;
  askPip: boolean;
  spokenHints: boolean;
  talkBack: boolean;
}

const DEFAULT_CAPABILITIES: AiCapabilities = {
  betterVoice: false,
  askPip: false,
  spokenHints: false,
  talkBack: false,
};

export interface ProviderStore {
  /** Reads the persisted config and capabilities into memory. */
  load(): Promise<void>;
  get(): AiProviderConfig | null;
  /** Validates `baseUrl` and persists; throws (never stores) on failure. */
  set(config: AiProviderConfig): Promise<void>;
  /** Removes the key and turns every capability off. */
  clear(): Promise<void>;
  /** All-false until a grown-up switches one on via `setCapabilities`. */
  capabilities(): AiCapabilities;
  setCapabilities(caps: AiCapabilities): Promise<void>;
  isConfigured(): boolean;
}

/** The slice of ShellMetaStore this store needs — nothing profile-specific. */
export type AiMetaStore = Pick<
  ShellMetaStore,
  'getAiConfig' | 'setAiConfig' | 'getAiCapabilities' | 'setAiCapabilities'
>;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isAiProviderConfig(v: unknown): v is AiProviderConfig {
  if (!isRecord(v)) return false;
  return (
    typeof v['provider'] === 'string' &&
    typeof v['apiKey'] === 'string' &&
    typeof v['model'] === 'string' &&
    typeof v['baseUrl'] === 'string' &&
    typeof v['ttsVoice'] === 'string'
  );
}

function isAiCapabilities(v: unknown): v is AiCapabilities {
  if (!isRecord(v)) return false;
  return (
    typeof v['betterVoice'] === 'boolean' &&
    typeof v['askPip'] === 'boolean' &&
    typeof v['spokenHints'] === 'boolean' &&
    typeof v['talkBack'] === 'boolean'
  );
}

export function createProviderStore(meta: AiMetaStore): ProviderStore {
  let config: AiProviderConfig | null = null;
  let caps: AiCapabilities = { ...DEFAULT_CAPABILITIES };

  function isConfigured(): boolean {
    return config !== null;
  }

  async function load(): Promise<void> {
    const rawConfig = await meta.getAiConfig();
    config = isAiProviderConfig(rawConfig) ? rawConfig : null;
    const rawCaps = await meta.getAiCapabilities();
    caps = isAiCapabilities(rawCaps) ? rawCaps : { ...DEFAULT_CAPABILITIES };
  }

  function get(): AiProviderConfig | null {
    return config;
  }

  async function set(next: AiProviderConfig): Promise<void> {
    if (!validateBaseUrl(next.baseUrl)) {
      throw new Error('invalid_base_url');
    }
    // Write first, mutate in-memory state only once the write has actually
    // landed — a rejected meta write must never leave in-memory state ahead
    // of what is durably stored.
    await meta.setAiConfig(next);
    config = next;
  }

  async function clear(): Promise<void> {
    const resetCaps = { ...DEFAULT_CAPABILITIES };
    await meta.setAiConfig(null);
    await meta.setAiCapabilities(resetCaps);
    config = null;
    caps = resetCaps;
  }

  function capabilities(): AiCapabilities {
    return caps;
  }

  async function setCapabilities(next: AiCapabilities): Promise<void> {
    await meta.setAiCapabilities(next);
    caps = next;
  }

  return { load, get, set, clear, capabilities, setCapabilities, isConfigured };
}

/**
 * Masks an API key for display: `'***'` under 8 characters (never reveal a
 * short key at all), else the first 4 and last 4 characters.
 */
export function maskKey(key: string): string {
  if (key.length < 8) return '***';
  return `${key.slice(0, 4)}...${key.slice(-4)}`;
}
