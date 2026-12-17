/**
 * Hint voice tests — wording-only rephrasing of an already-planned hint. The
 * planner decides whether/what/when (not exercised here); this only checks
 * that a rephrase failure degrades to the plan's own keys, unchanged, and
 * that a successful rephrase is still subject to the answer-leak filter and
 * lint gate.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createHintVoice } from '@app/ai/hintVoice';
import type { FeedbackPlan } from '@core/types';

afterEach(() => {
  vi.unstubAllGlobals();
});

function reply(content: string) {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
}

function harness(over: { spokenHints?: boolean; activeAnswer?: number | null } = {}) {
  return createHintVoice({
    provider: {
      get: () => ({ apiKey: 'k', model: 'm', baseUrl: 'https://api.openai.com/v1' }),
      capabilities: () => ({ spokenHints: over.spokenHints ?? true }),
      isConfigured: () => true,
    } as never,
    ethics: {
      vetoText: (text: string) => /wrong|hurry|clever|streak/i.test(text) || !text.trim(),
    } as never,
    activeAnswer: () => over.activeAnswer ?? null,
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

describe('hint voice', () => {
  it('returns the plan keys unchanged when the capability is off', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const hv = harness({ spokenHints: false });
    const res = await hv.rephrase(PLAN, 'learning');
    expect(res).toEqual([{ kind: 'key', key: 'feedback.ladder.strategic-hint' }]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns the plan keys unchanged on a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const hv = harness();
    const res = await hv.rephrase(PLAN, 'learning');
    expect(res).toEqual([{ kind: 'key', key: 'feedback.ladder.strategic-hint' }]);
  });

  it('returns the plan keys unchanged when the lint vetoes the reply', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply('That is wrong, try again!')));
    const hv = harness();
    const res = await hv.rephrase(PLAN, 'learning');
    expect(res).toEqual([{ kind: 'key', key: 'feedback.ladder.strategic-hint' }]);
  });

  it('returns the generated wording when it passes every gate', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(reply('Try counting the groups you already made.')),
    );
    const hv = harness();
    const res = await hv.rephrase(PLAN, 'learning');
    expect(res).toEqual([{ kind: 'text', text: 'Try counting the groups you already made.' }]);
  });

  it('never calls the model when the plan has no stringKeys', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const hv = harness();
    const emptyPlan: FeedbackPlan = { ...PLAN, stringKeys: [] };
    const res = await hv.rephrase(emptyPlan, 'learning');
    expect(res).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('discards a reply that leaks the active task answer', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply('It is 12 altogether.')));
    const hv = harness({ activeAnswer: 12 });
    const res = await hv.rephrase(PLAN, 'learning');
    expect(res).toEqual([{ kind: 'key', key: 'feedback.ladder.strategic-hint' }]);
  });

  it('allows a number that is not the active task answer', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply('There are 4 groups to count.')));
    const hv = harness({ activeAnswer: 12 });
    const res = await hv.rephrase(PLAN, 'learning');
    expect(res).toEqual([{ kind: 'text', text: 'There are 4 groups to count.' }]);
  });

  // Misconception `.notice`/`.prompt` keys (the primary "intervene" path,
  // core/feedback/planner.ts) routinely carry `{slot}` placeholders. The
  // model must see the RESOLVED text, never the raw template.
  const SLOTTED_PLAN: FeedbackPlan = {
    timing: 'immediate',
    ladderStage: 4,
    stringKeys: ['feedback.mc.count-on.prompt'],
    showSymbolCaption: false,
    followUps: [],
  };

  it('resolves slots into the hint text sent to the model', async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValue(reply('Where do you end up if you start at that number?'));
    vi.stubGlobal('fetch', fetchSpy);
    const hv = harness();
    const res = await hv.rephrase(SLOTTED_PLAN, 'learning', { a: 5 });
    expect(res).toEqual([
      { kind: 'text', text: 'Where do you end up if you start at that number?' },
    ]);
    const body = JSON.parse(fetchSpy.mock.calls[0]![1].body as string) as {
      messages: Array<{ role: string; content: string }>;
    };
    const userMessage = body.messages.find((m) => m.role === 'user')!.content;
    expect(userMessage).toContain('Start at 5');
    expect(userMessage).not.toContain('{a}');
  });

  it('refuses to send an unresolved slot placeholder to the model', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const hv = harness();
    // No slots passed — 'feedback.mc.count-on.prompt' resolves to literal
    // "Start at {a} — where do you land?".
    const res = await hv.rephrase(SLOTTED_PLAN, 'learning');
    expect(res).toEqual([{ kind: 'key', key: 'feedback.mc.count-on.prompt' }]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns the plan keys unchanged when not configured, even with the capability on', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const hv = createHintVoice({
      provider: {
        get: () => null,
        capabilities: () => ({ spokenHints: true }),
        isConfigured: () => false,
      } as never,
      ethics: { vetoText: () => false } as never,
      activeAnswer: () => null,
    });
    const res = await hv.rephrase(PLAN, 'learning');
    expect(res).toEqual([{ kind: 'key', key: 'feedback.ladder.strategic-hint' }]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
