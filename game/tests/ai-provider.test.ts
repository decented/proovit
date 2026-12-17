/**
 * Provider store tests — config round-trips through the meta store, the key
 * is masked for display, and every capability is off until switched on.
 */

import { describe, expect, it } from 'vitest';

import { createProviderStore, maskKey } from '@app/ai/providerStore';

function fakeMeta() {
  const values = new Map<string, unknown>();
  return {
    getAiConfig: async () => values.get('ai') ?? null,
    setAiConfig: async (v: unknown) => void values.set('ai', v),
    getAiCapabilities: async () => values.get('caps') ?? null,
    setAiCapabilities: async (v: unknown) => void values.set('caps', v),
  };
}

describe('provider store', () => {
  it('reports not configured when nothing is set', async () => {
    const store = createProviderStore(fakeMeta() as never);
    await store.load();
    expect(store.isConfigured()).toBe(false);
    expect(store.get()).toBeNull();
  });

  it('round-trips a config', async () => {
    const store = createProviderStore(fakeMeta() as never);
    await store.load();
    await store.set({
      provider: 'openai',
      apiKey: 'sk-abcd1234efgh',
      model: 'gpt-4o-mini',
      baseUrl: 'https://api.openai.com/v1',
      ttsVoice: 'nova',
    });
    expect(store.isConfigured()).toBe(true);
    expect(store.get()?.model).toBe('gpt-4o-mini');
  });

  // Every capability is a separate, deliberate act by a grown-up.
  it('has every capability off by default even once a key exists', async () => {
    const store = createProviderStore(fakeMeta() as never);
    await store.load();
    await store.set({
      provider: 'openai',
      apiKey: 'sk-x',
      model: 'm',
      baseUrl: 'https://api.openai.com/v1',
      ttsVoice: 'nova',
    });
    const caps = store.capabilities();
    expect(caps.betterVoice).toBe(false);
    expect(caps.askPip).toBe(false);
    expect(caps.spokenHints).toBe(false);
    expect(caps.talkBack).toBe(false);
  });

  it('turns capabilities on independently', async () => {
    const store = createProviderStore(fakeMeta() as never);
    await store.load();
    await store.setCapabilities({ betterVoice: true, askPip: false, spokenHints: false, talkBack: false });
    expect(store.capabilities().betterVoice).toBe(true);
    expect(store.capabilities().askPip).toBe(false);
  });

  it('clearing removes the key and turns every capability off', async () => {
    const store = createProviderStore(fakeMeta() as never);
    await store.load();
    await store.set({
      provider: 'openai',
      apiKey: 'sk-x',
      model: 'm',
      baseUrl: 'https://api.openai.com/v1',
      ttsVoice: 'nova',
    });
    await store.setCapabilities({ betterVoice: true, askPip: true, spokenHints: true, talkBack: true });
    await store.clear();
    expect(store.isConfigured()).toBe(false);
    expect(store.capabilities().betterVoice).toBe(false);
  });
});

describe('maskKey', () => {
  it('shows only the ends of a key', () => {
    expect(maskKey('sk-abcd1234efgh')).toBe('sk-a...efgh');
  });

  it('never reveals a short key at all', () => {
    expect(maskKey('short')).toBe('***');
    expect(maskKey('')).toBe('***');
  });
});
