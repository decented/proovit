/**
 * Voice tests — the decorator's fallback ladder and the cache that makes BYOK
 * affordable. The interface is unchanged AudioPromptService, so nothing else
 * in the game can tell whether a key is present.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createAiAudioPrompt } from '@app/ai/aiAudioPrompt';

afterEach(() => {
  vi.unstubAllGlobals();
});

function harness(over: { configured?: boolean; betterVoice?: boolean } = {}) {
  const fallbackSpoken: string[] = [];
  const cache = new Map<string, Blob>();
  const played: string[] = [];
  const fallback = {
    speak: (key: string) => {
      fallbackSpoken.push(key);
      return Promise.resolve();
    },
    speakText: (text: string) => {
      fallbackSpoken.push(text);
      return Promise.resolve();
    },
    cancel: () => undefined,
    attachHoldToHear: () => undefined,
  };
  const prompt = createAiAudioPrompt({
    fallback: fallback as never,
    provider: {
      get: () => (over.configured === false ? null : { provider: 'openai', apiKey: 'k', model: 'm', baseUrl: 'https://api.openai.com/v1', ttsVoice: 'nova' }),
      capabilities: () => ({ betterVoice: over.betterVoice ?? true, askPip: false, spokenHints: false, talkBack: false }),
      isConfigured: () => over.configured !== false,
    } as never,
    cache: {
      get: async (k: string) => cache.get(k) ?? null,
      put: async (k: string, b: Blob) => void cache.set(k, b),
      clear: async () => cache.clear(),
    } as never,
    playBlob: async (_blob: Blob, key: string) => void played.push(key),
  });
  return { prompt, fallbackSpoken, cache, played };
}

describe('ai audio prompt', () => {
  it('uses the OS voice when no key is configured', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const h = harness({ configured: false });
    await h.prompt.speak('onboarding.hello.line1');
    expect(h.fallbackSpoken).toEqual(['onboarding.hello.line1']);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('uses the OS voice when better voice is switched off', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const h = harness({ betterVoice: false });
    await h.prompt.speak('onboarding.hello.line1');
    expect(h.fallbackSpoken).toEqual(['onboarding.hello.line1']);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  // The invariant: a network failure is never a broken game.
  it('falls back to the OS voice when the network throws', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const h = harness();
    await h.prompt.speak('onboarding.hello.line1');
    expect(h.fallbackSpoken).toEqual(['onboarding.hello.line1']);
  });

  it('falls back to the OS voice on a non-2xx response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('nope', { status: 401 })));
    const h = harness();
    await h.prompt.speak('onboarding.hello.line1');
    expect(h.fallbackSpoken).toEqual(['onboarding.hello.line1']);
  });

  // Both `cache.get` and `playBlob` used to sit BEFORE the try/catch — a
  // rejection from either escaped speak() as an unhandled rejection instead
  // of degrading to the OS voice like every other failure in this ladder.
  it('falls back to the OS voice when the cache read itself throws', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const fallbackSpoken: string[] = [];
    const fallback = {
      speak: (key: string) => {
        fallbackSpoken.push(key);
        return Promise.resolve();
      },
      speakText: (text: string) => {
        fallbackSpoken.push(text);
        return Promise.resolve();
      },
      cancel: () => undefined,
      attachHoldToHear: () => undefined,
    };
    const prompt = createAiAudioPrompt({
      fallback: fallback as never,
      provider: {
        get: () => ({
          provider: 'openai',
          apiKey: 'k',
          model: 'm',
          baseUrl: 'https://api.openai.com/v1',
          ttsVoice: 'nova',
        }),
        capabilities: () => ({ betterVoice: true, askPip: false, spokenHints: false, talkBack: false }),
        isConfigured: () => true,
      } as never,
      cache: {
        get: async () => {
          throw new Error('idb read failed');
        },
        put: async () => undefined,
      } as never,
      playBlob: async () => undefined,
    });
    await expect(prompt.speak('onboarding.hello.line1')).resolves.toBeUndefined();
    expect(fallbackSpoken).toEqual(['onboarding.hello.line1']);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  // cancel() aborting an in-flight synthesiseSpeech() request rejects the
  // SAME way a network failure does — indistinguishable to a plain `catch`.
  // Without detecting the abort specifically, every cancel (a tour beat
  // transition, a skip, session disposal) re-spoke the just-cancelled line
  // on the OS voice.
  it('does not re-speak the cancelled line on the OS voice when cancel() aborts mid-flight', async () => {
    let capturedSignal: AbortSignal | undefined;
    const fetchSpy = vi.fn().mockImplementation((_url: string, init: RequestInit) => {
      capturedSignal = init.signal as AbortSignal;
      return new Promise((_resolve, reject) => {
        capturedSignal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      });
    });
    vi.stubGlobal('fetch', fetchSpy);
    const h = harness();
    const speaking = h.prompt.speak('onboarding.hello.line1');
    await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    h.prompt.cancel();
    await speaking;
    expect(h.fallbackSpoken).toEqual([]);
  });

  it('synthesises once and serves the cache thereafter', async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValue(new Response(new Blob(['audio']), { status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);
    const h = harness();
    await h.prompt.speak('onboarding.hello.line1');
    await h.prompt.speak('onboarding.hello.line1');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(h.played.length).toBe(2);
  });

  it('caches per slot values, so a different number is a different clip', async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValue(new Response(new Blob(['audio']), { status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);
    const h = harness();
    await h.prompt.speak('shell.lobby.day', { day: 1 });
    await h.prompt.speak('shell.lobby.day', { day: 2 });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('sends only the catalogue text — never a key, name or learner state', async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValue(new Response(new Blob(['audio']), { status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);
    const h = harness();
    await h.prompt.speak('onboarding.hello.line1');
    const body = JSON.parse(fetchSpy.mock.calls[0]![1].body as string);
    expect(Object.keys(body).sort()).toEqual(['input', 'model', 'voice']);
  });

  // The brief's own invariant (D9): the caption route must never depend on
  // whether the audio route is OS voice, provider voice, or nothing at all.
  // Step 3 of the ladder bypasses `fallback.speak()` on the happy path, and
  // `fallback.speak()` is where captions used to be emitted — so without a
  // fix, a provider-voiced line would never caption. The decorator emits its
  // own caption, once, before the ladder runs, regardless of outcome.
  it('emits a caption before the ladder runs, even when the provider voice plays', async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValue(new Response(new Blob(['audio']), { status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);
    const captions: Array<{ key: string; text: string }> = [];
    const h = harness();
    h.prompt.onCaption((key, text) => captions.push({ key, text }));
    await h.prompt.speak('onboarding.hello.line1');
    expect(captions).toHaveLength(1);
    expect(captions[0]!.key).toBe('onboarding.hello.line1');
    expect(captions[0]!.text.length).toBeGreaterThan(0);
    // The happy path never touches the fallback at all — proof that the
    // caption did not ride along on `fallback.speak()`.
    expect(h.fallbackSpoken).toEqual([]);
  });

  it('still emits exactly one caption when the ladder falls back to the OS voice', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const captions: Array<{ key: string; text: string }> = [];
    const h = harness();
    h.prompt.onCaption((key, text) => captions.push({ key, text }));
    await h.prompt.speak('onboarding.hello.line1');
    expect(captions).toHaveLength(1);
    expect(h.fallbackSpoken).toEqual(['onboarding.hello.line1']);
  });

  // T6: speakText is the same fallback ladder as speak(), for already-
  // resolved text (e.g. an AI-rephrased hint) that carries no catalogue key.
  describe('speakText', () => {
    it('uses the OS voice when no key is configured', async () => {
      const fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);
      const h = harness({ configured: false });
      await h.prompt.speakText('Try counting the groups.');
      expect(h.fallbackSpoken).toEqual(['Try counting the groups.']);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('falls back to the OS voice when the network throws', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
      const h = harness();
      await h.prompt.speakText('Try counting the groups.');
      expect(h.fallbackSpoken).toEqual(['Try counting the groups.']);
    });

    it('emits exactly one caption before the ladder runs, with no fallback double-fire', async () => {
      const fetchSpy = vi
        .fn()
        .mockResolvedValue(new Response(new Blob(['audio']), { status: 200 }));
      vi.stubGlobal('fetch', fetchSpy);
      const captions: Array<{ key: string; text: string }> = [];
      const h = harness();
      h.prompt.onCaption((key, text) => captions.push({ key, text }));
      await h.prompt.speakText('Try counting the groups.');
      expect(captions).toEqual([{ key: '', text: 'Try counting the groups.' }]);
      expect(h.fallbackSpoken).toEqual([]);
    });

    it('caches per exact text, so different generated wording is a different clip', async () => {
      // A fresh Response per call: `.blob()` may only be read once per
      // instance, and this test (unlike the others above) asserts on
      // `played`, which would silently under-count if a second real
      // synthesis reused an already-consumed Response.
      const fetchSpy = vi
        .fn()
        .mockImplementation(async () => new Response(new Blob(['audio']), { status: 200 }));
      vi.stubGlobal('fetch', fetchSpy);
      const h = harness();
      await h.prompt.speakText('Try counting the groups.');
      await h.prompt.speakText('Try counting the groups.');
      await h.prompt.speakText('Count them again, slowly.');
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(h.played.length).toBe(3);
    });
  });
});
