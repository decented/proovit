/**
 * Ask Pip — a bounded, lint-gated chat for when a household has brought its
 * own key. `ask()` is the whole surface: build a pinned system prompt, call
 * the model, and run its reply through two independent safety filters
 * before it can ever reach a child. Any failure at any step — capability
 * off, no key, budget spent, network error, malformed body, an answer-leak,
 * or a lint veto — resolves to the SAME shape of canned fallback line
 * (`GuideChatReply` with `kind: 'fallback'`), so nothing about *why* Pip
 * declined is ever visible to the child (see `ai.pip.*` in
 * `content/strings/en-GB/ai.ts`).
 *
 * Order of checks, all load-bearing:
 *   1. Not configured, or `askPip` off → fallback. Per docs/decisions.md
 *      B-1, `capabilities().askPip` can read true with no key configured —
 *      this is the call site that must gate on both.
 *   2. The day's turn budget (`learning.ai.askTurnsPerDayMax`) is spent →
 *      `ai.pip.enoughForToday`. This is the only fallback with its own key;
 *      every other failure below is indistinguishable from the outside.
 *   3. Build messages: a system prompt pinning Pip's persona, the farm as
 *      the only subject, en-GB, the style guide §3 voice rules, and the
 *      hard "never state the answer" / "two sentences" constraints. The
 *      child's question is the user message, sent verbatim (the lint is a
 *      gate on the OUTPUT, never a request to the model to police itself).
 *   4. `callChatCompletions` with the `learning.ai` bounds.
 *   5. Extract `choices[0].message.content`; empty/missing/malformed →
 *      fallback.
 *   6. Answer-leak filter: if a task is in play (`context.activeAnswer`
 *      non-null) and that number appears as a standalone number in the
 *      reply, discard it — the model doesn't get to do the child's
 *      thinking for them.
 *   7. Lint gate: `ethics.vetoText` — the same banned-lexeme/
 *      school-register check every catalogue string is held to, run
 *      against free text nothing in the catalogue can vouch for.
 *   8. Truncate to `learning.ai.replyMaxChars` at a sentence boundary.
 *
 * Turn budget shape: turns are counted per "day" via an injected `day()`
 * accessor rather than the wall clock, because the farm's day is a game
 * concept, not a calendar one. `deps.day` defaults to a constant key, so
 * without a real accessor the budget simply never resets (correct for this
 * module's own test, which asks within a single day). The code that wires the
 * settings screen and therefore the rest of the session should pass the
 * game's own day counter here.
 *
 * Turn budget SPEND point (docs/decisions.md B-3): the budget is CHECKED at
 * step 2, before anything is sent, but a turn is only SPENT once a response
 * has actually come back from the provider — any status, including non-2xx,
 * an empty/malformed body, an answer-leak discard, or a lint veto all spend
 * a turn, because a real request was made regardless of what came of it. A
 * network throw, abort, or timeout — no response at all — spends nothing:
 * a child on an unreliable connection must not lose the day's Ask Pip
 * budget to connection failures without a single real answer.
 */

import type { DayPhase, StringKey } from '@core/types';
import { learning } from '@tuning/index';
import { containsStandaloneNumber } from './answerLeak';
import { callChatCompletions, type ChatCompletionMessage } from './transport';

/** The slice of `ProviderStore` this chat needs. */
export interface GuideChatProvider {
  get(): { apiKey: string; baseUrl: string; model: string } | null;
  capabilities(): { askPip: boolean };
  isConfigured(): boolean;
}

/** The slice of `EthicsGuard` this chat needs. */
export interface GuideChatEthics {
  vetoText(text: string): boolean;
}

export interface GuideChatDeps {
  provider: GuideChatProvider;
  ethics: GuideChatEthics;
  /**
   * Identifies "today" for the turn-budget reset. The game's own day
   * counter, not a wall-clock date — left unset, the budget never resets.
   */
  day?: () => string | number;
}

export interface GuideChatContext {
  /** The correct answer to the task currently in play, or null when none is. */
  activeAnswer: number | null;
  dayPhase: DayPhase;
}

export type GuideChatReply = { kind: 'text'; text: string } | { kind: 'fallback'; key: StringKey };

export interface GuideChat {
  ask(question: string, context: GuideChatContext): Promise<GuideChatReply>;
}

const FALLBACK_CANNOT_ANSWER: StringKey = 'ai.pip.cannotAnswer';
const FALLBACK_NOT_THE_ANSWER: StringKey = 'ai.pip.notTheAnswer';
const FALLBACK_ENOUGH_FOR_TODAY: StringKey = 'ai.pip.enoughForToday';

/** Pinned persona/register/safety instructions — never the child's to see or edit. */
const SYSTEM_PROMPT = [
  "You are Pip, the farm hand at a small children's farm called Little Acres.",
  'You are talking to a child aged about seven to nine. Use plain, warm, specific British English (en-GB).',
  'Only ever talk about the farm itself — the animals, the chores, the visitors, the plants, the weather. Nothing else.',
  'Never mention that you are an AI, a model, an assistant, or a computer program.',
  'The child may be in the middle of working something out. Never state the answer to it — describe things, or ask a question back, but never give the number.',
  'Never use the words wrong, incorrect, hurry, quick, streak, clever or genius.',
  'Reply in at most two short sentences.',
].join(' ');

/** Truncates to at most `max` characters, preferring the last sentence boundary within that span. */
function truncateAtSentence(text: string, max: number): string {
  if (text.length <= max) return text;
  const slice = text.slice(0, max);
  const lastEnd = Math.max(slice.lastIndexOf('.'), slice.lastIndexOf('!'), slice.lastIndexOf('?'));
  const cut = lastEnd > 0 ? slice.slice(0, lastEnd + 1) : slice;
  return cut.trim();
}

/** Pulls `choices[0].message.content` out of a parsed chat-completions body; '' if anything is missing or the wrong shape. */
function extractContent(body: unknown): string {
  if (typeof body !== 'object' || body === null) return '';
  const choices = (body as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return '';
  const first = choices[0] as { message?: { content?: unknown } } | undefined;
  const content = first?.message?.content;
  return typeof content === 'string' ? content : '';
}

export function createGuideChat(deps: GuideChatDeps): GuideChat {
  const turnsUsedByDay = new Map<string, number>();

  function dayKey(): string {
    return String(deps.day ? deps.day() : 'default');
  }

  function turnsUsedToday(): number {
    return turnsUsedByDay.get(dayKey()) ?? 0;
  }

  function spendTurn(): void {
    const key = dayKey();
    turnsUsedByDay.set(key, (turnsUsedByDay.get(key) ?? 0) + 1);
  }

  async function ask(question: string, context: GuideChatContext): Promise<GuideChatReply> {
    // 1. Capability check. B-1: `capabilities().askPip` can read true with
    // no key configured — this call site must check both.
    const config = deps.provider.get();
    const caps = deps.provider.capabilities();
    if (!deps.provider.isConfigured() || !config || !caps.askPip) {
      return { kind: 'fallback', key: FALLBACK_CANNOT_ANSWER };
    }

    // 2. Turn budget. Checked here, but NOT spent yet — see the spend point
    // below, after a response is actually received (decisions.md B-3).
    if (turnsUsedToday() >= learning.ai.askTurnsPerDayMax) {
      return { kind: 'fallback', key: FALLBACK_ENOUGH_FOR_TODAY };
    }

    // 3. Messages.
    const messages: ChatCompletionMessage[] = [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: question },
    ];

    // 4. Call the model, bounded by learning.ai and its own request timeout.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), learning.ai.requestTimeoutMs);
    let response: Response;
    try {
      try {
        response = await callChatCompletions({
          baseUrl: config.baseUrl,
          apiKey: config.apiKey,
          model: config.model,
          messages,
          max_tokens: learning.ai.maxTokens,
          temperature: learning.ai.temperature,
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Network throw, timeout, or abort — no response was ever received,
      // so no turn is spent (decisions.md B-3): a child on bad wifi must not
      // lose the day's budget to connection failures with zero real answers.
      return { kind: 'fallback', key: FALLBACK_CANNOT_ANSWER };
    }

    // A response came back — the request was actually made and (if the
    // provider bills per-call) actually cost something, whatever its status
    // or content. Spend the turn now, before looking at it any further.
    spendTurn();

    if (!response.ok) {
      return { kind: 'fallback', key: FALLBACK_CANNOT_ANSWER };
    }

    // 5. Extract content; empty/missing/malformed → fallback.
    let reply: string;
    try {
      const body: unknown = await response.json();
      reply = extractContent(body).trim();
    } catch {
      reply = '';
    }
    if (!reply) {
      return { kind: 'fallback', key: FALLBACK_CANNOT_ANSWER };
    }

    // 6. Answer-leak filter.
    if (context.activeAnswer !== null && containsStandaloneNumber(reply, context.activeAnswer)) {
      return { kind: 'fallback', key: FALLBACK_NOT_THE_ANSWER };
    }

    // 7. Lint gate — the one path nothing generated may bypass.
    if (deps.ethics.vetoText(reply)) {
      return { kind: 'fallback', key: FALLBACK_CANNOT_ANSWER };
    }

    // 8. Truncate and return.
    return { kind: 'text', text: truncateAtSentence(reply, learning.ai.replyMaxChars) };
  }

  return { ask };
}
