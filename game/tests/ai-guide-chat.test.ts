/**
 * Ask Pip tests — the four constraints that make free-form model output safe
 * to put in front of a seven-year-old.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createGuideChat } from '@app/ai/guideChat';

afterEach(() => {
  vi.unstubAllGlobals();
});

function reply(content: string) {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
}

function harness(over: { askPip?: boolean } = {}) {
  return createGuideChat({
    provider: {
      get: () => ({ provider: 'openai', apiKey: 'k', model: 'm', baseUrl: 'https://api.openai.com/v1', ttsVoice: 'nova' }),
      capabilities: () => ({ betterVoice: false, askPip: over.askPip ?? true, spokenHints: false, talkBack: false }),
      isConfigured: () => true,
    } as never,
    ethics: {
      vetoText: (text: string) => /wrong|hurry|clever|streak/i.test(text) || !text.trim(),
    } as never,
  });
}

const CONTEXT = { activeAnswer: null, dayPhase: 'morning' as const };

describe('ask Pip', () => {
  it('returns the canned line when the capability is off', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const chat = harness({ askPip: false });
    const res = await chat.ask('what do goats eat', CONTEXT);
    expect(res.kind).toBe('fallback');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns generated text when it passes the lint', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply('Goats like hay best.')));
    const chat = harness();
    const res = await chat.ask('what do goats eat', CONTEXT);
    expect(res).toEqual({ kind: 'text', text: 'Goats like hay best.' });
  });

  // The lint is a code gate on the display path, not a prompt request.
  it('falls back when the model says something the lint rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply('That is wrong, try again!')));
    const chat = harness();
    const res = await chat.ask('is this right', CONTEXT);
    expect(res.kind).toBe('fallback');
  });

  // The one thing an eager model would most readily destroy.
  it('refuses to hand over the answer to the task in play', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply('It is 12 altogether.')));
    const chat = harness();
    const res = await chat.ask('what is three fours', { activeAnswer: 12, dayPhase: 'morning' });
    expect(res.kind).toBe('fallback');
  });

  it('allows a number that is not the answer in play', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply('There are 4 goats in that pen.')));
    const chat = harness();
    const res = await chat.ask('how many goats', { activeAnswer: 12, dayPhase: 'morning' });
    expect(res.kind).toBe('text');
  });

  it('falls back on a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const chat = harness();
    expect((await chat.ask('hello', CONTEXT)).kind).toBe('fallback');
  });

  it('falls back on a non-2xx response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('no', { status: 429 })));
    const chat = harness();
    expect((await chat.ask('hello', CONTEXT)).kind).toBe('fallback');
  });

  it('falls back on an empty or malformed reply', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 200 })));
    const chat = harness();
    expect((await chat.ask('hello', CONTEXT)).kind).toBe('fallback');
  });

  it('caps how long a reply may be', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply('Hay. '.repeat(200))));
    const chat = harness();
    const res = await chat.ask('what do goats eat', CONTEXT);
    if (res.kind === 'text') expect(res.text.length).toBeLessThanOrEqual(220);
  });

  it('stops answering once the turns for the day are used up', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply('Hay is best.')));
    const chat = harness();
    for (let i = 0; i < 12; i += 1) await chat.ask('q', CONTEXT);
    const res = await chat.ask('one more', CONTEXT);
    expect(res.kind).toBe('fallback');
  });
});

// Review fix: `\b12\b` let a trailing letter through ("12kg", "the 12th
// egg") since a digit-to-letter transition is itself a word boundary. The
// filter now excludes digit neighbours only, on both sides, so a unit or
// ordinal suffix no longer hides the answer.
describe('answer-leak filter boundary cases', () => {
  it('still catches the plain standalone leak', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply('It is 12 altogether.')));
    const chat = harness();
    const res = await chat.ask('what is three fours', { activeAnswer: 12, dayPhase: 'morning' });
    expect(res.kind).toBe('fallback');
  });

  it('catches the answer immediately followed by a unit suffix', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply('The sack weighs 12kg today.')));
    const chat = harness();
    const res = await chat.ask('how heavy', { activeAnswer: 12, dayPhase: 'morning' });
    expect(res.kind).toBe('fallback');
  });

  it('catches the answer immediately followed by an ordinal suffix', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply('That was the 12th egg today.')));
    const chat = harness();
    const res = await chat.ask('which egg', { activeAnswer: 12, dayPhase: 'morning' });
    expect(res.kind).toBe('fallback');
  });

  it('catches a decimal that starts with the answer (the safe direction)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply('It comes to about 12.5 in total.')));
    const chat = harness();
    const res = await chat.ask('how much', { activeAnswer: 12, dayPhase: 'morning' });
    expect(res.kind).toBe('fallback');
  });

  it('does not catch the answer digits embedded inside a longer number', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply('There are 112 sheep on the hill.')));
    const chat = harness();
    const res = await chat.ask('how many sheep', { activeAnswer: 12, dayPhase: 'morning' });
    expect(res.kind).toBe('text');
  });

  it('does not catch an unrelated single digit embedded inside a longer number', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply('There are 14 goats in that pen.')));
    const chat = harness();
    const res = await chat.ask('how many goats', { activeAnswer: 4, dayPhase: 'morning' });
    expect(res.kind).toBe('text');
  });
});

// Review fix: the turn budget was spent BEFORE the network call, so a
// client-side timeout or network throw burned one of the day's 12 turns for
// a child who never got a real answer. A turn is now spent only once a
// response has actually come back — any status — never on a network-level
// failure.
describe('turn budget spend point', () => {
  it('does not spend a turn on a network-level failure', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', fetchMock);
    const chat = harness();
    // Far more attempts than the daily budget — none of them ever reach the
    // provider successfully, so none of them should count against it.
    for (let i = 0; i < 20; i += 1) {
      const res = await chat.ask('q', CONTEXT);
      expect(res.kind).toBe('fallback');
    }
    fetchMock.mockResolvedValue(reply('Hay is best.'));
    const res = await chat.ask('one more', CONTEXT);
    expect(res).toEqual({ kind: 'text', text: 'Hay is best.' });
  });

  it('spends a turn on a completed round trip that the lint then vetoes', async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply('That is wrong, try again!'));
    vi.stubGlobal('fetch', fetchMock);
    const chat = harness();
    for (let i = 0; i < 12; i += 1) {
      const res = await chat.ask('q', CONTEXT);
      expect(res.kind).toBe('fallback');
    }
    fetchMock.mockResolvedValue(reply('Hay is best.'));
    const res = await chat.ask('one more', CONTEXT);
    expect(res).toEqual({ kind: 'fallback', key: 'ai.pip.enoughForToday' });
  });
});
