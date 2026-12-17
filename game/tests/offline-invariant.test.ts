/**
 * The offline invariant.
 *
 * Little Acres is offline-first and community-owned. Every AI capability is
 * an optional decorator; none of them may become load-bearing. This test
 * stubs fetch to throw and drives the parts of the game that the AI layer
 * touches, asserting that a child would notice nothing.
 *
 * If this test ever needs weakening to pass, the change that broke it is
 * wrong, not this test.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createAiAudioPrompt } from '@app/ai/aiAudioPrompt';
import { createGuideChat } from '@app/ai/guideChat';
import { createHintVoice } from '@app/ai/hintVoice';
import { createPushToTalk } from '@app/ai/pushToTalk';
import { catalogue } from '@content/strings/index';
import type { FeedbackPlan } from '@core/types';

/** Same harness shape as tests/ai-voice.test.ts — a configured provider with
 * betterVoice on, so every speak() actually attempts the ladder's network
 * step rather than short-circuiting at capability-off. */
function audioHarness() {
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
      get: async (k: string) => cache.get(k) ?? null,
      put: async (k: string, b: Blob) => void cache.set(k, b),
      clear: async () => cache.clear(),
    } as never,
    playBlob: async (_blob: Blob, key: string) => void played.push(key),
  });
  return { prompt, fallbackSpoken, played };
}

/** Same harness shape as tests/ai-guide-chat.test.ts. */
function guideChatHarness() {
  return createGuideChat({
    provider: {
      get: () => ({
        provider: 'openai',
        apiKey: 'k',
        model: 'm',
        baseUrl: 'https://api.openai.com/v1',
        ttsVoice: 'nova',
      }),
      capabilities: () => ({ betterVoice: false, askPip: true, spokenHints: false, talkBack: false }),
      isConfigured: () => true,
    } as never,
    ethics: { vetoText: () => false } as never,
  });
}

/** Same harness shape as tests/ai-hint-voice.test.ts. */
function hintVoiceHarness() {
  return createHintVoice({
    provider: {
      get: () => ({ apiKey: 'k', model: 'm', baseUrl: 'https://api.openai.com/v1' }),
      capabilities: () => ({ spokenHints: true }),
      isConfigured: () => true,
    } as never,
    ethics: { vetoText: () => false } as never,
    activeAnswer: () => null,
  });
}

// A real catalogue key so `audioTextFor` resolves to non-empty text.
const PLAN: FeedbackPlan = {
  timing: 'immediate',
  ladderStage: 4,
  stringKeys: ['feedback.ladder.strategic-hint'],
  showSymbolCaption: false,
  followUps: [],
};

/** Same fake-media-device shapes as tests/ai-push-to-talk.test.ts, so
 * begin()/end()/cancel() can be driven without a real browser. */
function fakeStream() {
  const tracks = [{ stop: vi.fn() }, { stop: vi.fn() }];
  return { getTracks: () => tracks, tracks };
}
type FakeStream = ReturnType<typeof fakeStream>;

class FakeMediaRecorder {
  stream: FakeStream;
  mimeType = 'audio/webm';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(stream: FakeStream) {
    this.stream = stream;
  }
  start(): void {
    // no-op — matches the fixture's minimal stand-in
  }
  stop(): void {
    this.ondataavailable?.({ data: new Blob(['chunk']) });
    this.onstop?.();
  }
}

function pushToTalkHarness() {
  const stream = fakeStream();
  const getUserMedia = vi.fn().mockResolvedValue(stream);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  vi.stubGlobal('MediaRecorder', FakeMediaRecorder as unknown as typeof MediaRecorder);
  return createPushToTalk({
    provider: {
      get: () => ({ provider: 'openai', apiKey: 'k', baseUrl: 'https://api.openai.com/v1' }),
      capabilities: () => ({ talkBack: true }),
      isConfigured: () => true,
    } as never,
  });
}

describe('the game never depends on the network', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        throw new Error('network disabled for this test');
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('speaks every catalogue line without a network', async () => {
    const { prompt, fallbackSpoken, played } = audioHarness();
    const keys = Object.keys(catalogue);
    // Sanity: the merged catalogue is really loaded, not an empty stub.
    expect(keys.length).toBeGreaterThan(500);

    for (const key of keys) {
      fallbackSpoken.length = 0;
      // No slots are passed. `audioTextFor` tolerates a missing slot by
      // leaving the literal `{slot}` in the resolved text (content/strings/
      // index.ts) rather than throwing — the decorator's own ladder never
      // validates slot completeness, it only needs non-throwing text to send
      // to the (here, unreachable) provider. This exercises every key,
      // slotted or not, the same way the decorator itself would with an
      // unfilled slot.
      await expect(prompt.speak(key)).resolves.toBeUndefined();
      // Every key falls all the way down the ladder to the OS voice, because
      // the provider is configured and betterVoice is on, but fetch throws.
      expect(fallbackSpoken).toEqual([key]);
    }

    // The provider clip path was never reached for any key — nothing was
    // ever handed to playBlob.
    expect(played).toEqual([]);
  });

  it('answers a question to Pip with the canned line', async () => {
    const chat = guideChatHarness();
    const context = { activeAnswer: null, dayPhase: 'morning' as const };

    const res = await chat.ask('what do goats eat', context);
    expect(res.kind).toBe('fallback');
    if (res.kind === 'fallback') {
      expect(typeof res.key).toBe('string');
      expect(res.key.length).toBeGreaterThan(0);
    }

    // Never rejects, however many times it's asked — a network throw must
    // never surface as an unhandled promise to the caller.
    await expect(chat.ask('another question', context)).resolves.toMatchObject({
      kind: 'fallback',
    });
  });

  it('delivers planned hints as their catalogue keys', async () => {
    const hv = hintVoiceHarness();
    const res = await hv.rephrase(PLAN, 'learning');
    expect(res).toEqual([{ kind: 'key', key: 'feedback.ladder.strategic-hint' }]);
  });

  it('never leaves an unhandled rejection behind', async () => {
    const rejections: unknown[] = [];
    const onRejection = (err: unknown) => rejections.push(err);
    process.on('unhandledRejection', onRejection);

    // Every AI entry point the shell can reach, all under the throwing
    // fetch stubbed in beforeEach.
    const { prompt } = audioHarness();
    const chat = guideChatHarness();
    const hv = hintVoiceHarness();
    const pushToTalk = pushToTalkHarness();

    await prompt.speak('onboarding.hello.line1');
    await prompt.speakText('Try counting the groups.');
    await chat.ask('what do goats eat', { activeAnswer: null, dayPhase: 'morning' as const });
    await hv.rephrase(PLAN, 'learning');

    // Push-to-talk: getUserMedia is stubbed to resolve (it never touches
    // fetch), but end() posts the recording via transcribeAudio, which does
    // — and that's the throwing fetch from beforeEach.
    await pushToTalk.begin();
    await pushToTalk.end();
    await pushToTalk.begin();
    pushToTalk.cancel();

    // Let anything still in flight (a rejected promise nobody awaited)
    // reach the unhandledRejection handler before asserting.
    await new Promise((r) => setTimeout(r, 0));

    process.off('unhandledRejection', onRejection);
    expect(rejections).toEqual([]);
  });
});
