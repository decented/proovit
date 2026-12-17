/**
 * Hint voice — rephrases an already-decided feedback hint in the child's own
 * words. WORDING only: the feedback planner (`core/feedback/planner.ts`) has
 * already decided *whether* to hint, *what* ladder stage/misconception line
 * to show, and *when* (immediate vs deferred) — this module never sees that
 * decision, only its resolved OUTPUT (`plan.stringKeys`) and the child's
 * current mastery tier. It sends the RESOLVED hint text plus the tier to the
 * model and asks for the same meaning in different words.
 *
 * Every failure — capability off, no key, network error, an answer-leak, or
 * a lint veto — returns the plan's own keys unchanged (as `{ kind: 'key' }`
 * entries, one per `stringKeys` entry, same order), so a rephrase failure
 * degrades to exactly what speaking the plan's keys directly already does
 * (the behaviour before hint rephrasing existed). Nothing about *why* the rephrase didn't happen is
 * ever visible to the child, same principle as Ask Pip's fallback.
 *
 * Guard: `rephrase` returns the plan's (possibly empty) keys immediately
 * when `plan.stringKeys` is empty, before any capability or network check —
 * the model is never invoked to decide *whether* to hint at all; an empty
 * plan means "say nothing", and that is the planner's call alone.
 *
 * The answer-leak filter and lint gate are the same shape as the ones in
 * `@app/ai/guideChat`; the standalone-number regex itself is shared via
 * `@app/ai/answerLeak` rather than duplicated (docs/decisions.md B-3 covers
 * its boundary rationale).
 */

import type { FeedbackPlan, StringKey } from '@core/types';
import { learning } from '@tuning/index';
import { audioTextFor } from '@content/strings/index';
import { containsStandaloneNumber } from './answerLeak';
import { callChatCompletions, type ChatCompletionMessage } from './transport';

export type StringOrText = { kind: 'key'; key: StringKey } | { kind: 'text'; text: string };

/** The slice of `ProviderStore` this module needs. */
export interface HintVoiceProvider {
  get(): { apiKey: string; baseUrl: string; model: string } | null;
  capabilities(): { spokenHints: boolean };
  isConfigured(): boolean;
}

/** The slice of `EthicsGuard` this module needs. */
export interface HintVoiceEthics {
  vetoText(text: string): boolean;
}

export interface HintVoiceDeps {
  provider: HintVoiceProvider;
  ethics: HintVoiceEthics;
  /**
   * The correct answer to the task currently in play, or null when none is —
   * read once, synchronously, at the start of each `rephrase` call (before
   * any network await), mirroring the live-accessor pattern `GuideChat`
   * uses for its own turn-day boundary. Reading it up front means a later
   * call updating this accessor's underlying state can never affect an
   * in-flight rephrase.
   */
  activeAnswer: () => number | null;
}

export interface HintVoice {
  /**
   * `slots` should be the SAME slots the caller would otherwise pass to
   * `audio.speak(key, slots)` for these keys (e.g. `instance.promptSlots`) —
   * misconception `.notice`/`.prompt` keys routinely carry `{a}`/`{total}`/
   * `{price}`-style placeholders, and the resolved text is what the model
   * needs to see, never the raw template.
   */
  rephrase(
    plan: FeedbackPlan,
    tier: string,
    slots?: Record<string, string | number>,
  ): Promise<readonly StringOrText[]>;
}

/** Pinned persona/register/safety instructions — never the child's to see or edit. */
const SYSTEM_PROMPT = [
  "You are Pip, the farm hand at a small children's farm called Little Acres.",
  'A child aged about seven to nine is partway through a task and has just been given a hint.',
  'Say the SAME hint again in your own plain, warm British English (en-GB).',
  'Never add new information, never make it more specific than the hint already is, and never state a numeric answer.',
  "You will be told the child's mastery level as one word: someone still learning may need the fuller sense of the hint kept; someone consolidating or fluent needs only a light nudge.",
  'Reply in at most one short sentence.',
].join(' ');

/** Pulls `choices[0].message.content` out of a parsed chat-completions body; '' if anything is missing or the wrong shape. */
function extractContent(body: unknown): string {
  if (typeof body !== 'object' || body === null) return '';
  const choices = (body as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return '';
  const first = choices[0] as { message?: { content?: unknown } } | undefined;
  const content = first?.message?.content;
  return typeof content === 'string' ? content : '';
}

/** Truncates to at most `max` characters, preferring the last sentence boundary within that span. */
function truncateAtSentence(text: string, max: number): string {
  if (text.length <= max) return text;
  const slice = text.slice(0, max);
  const lastEnd = Math.max(slice.lastIndexOf('.'), slice.lastIndexOf('!'), slice.lastIndexOf('?'));
  const cut = lastEnd > 0 ? slice.slice(0, lastEnd + 1) : slice;
  return cut.trim();
}

export function createHintVoice(deps: HintVoiceDeps): HintVoice {
  async function rephrase(
    plan: FeedbackPlan,
    tier: string,
    slots?: Record<string, string | number>,
  ): Promise<readonly StringOrText[]> {
    const originalKeys: readonly StringOrText[] = plan.stringKeys.map(
      (key) => ({ kind: 'key', key }) as const,
    );

    // The planner decides whether to hint at all. An empty plan means
    // nothing to say, and the model is never consulted about that.
    if (plan.stringKeys.length === 0) return originalKeys;

    // Captured now, before any await — see the doc comment on `activeAnswer`.
    const answer = deps.activeAnswer();

    // Capability check. B-1: `capabilities().spokenHints` can read true with
    // no key configured — this call site must check both.
    const config = deps.provider.get();
    const caps = deps.provider.capabilities();
    if (!deps.provider.isConfigured() || !config || !caps.spokenHints) {
      return originalKeys;
    }

    // The RESOLVED hint text — what would actually be spoken today — is
    // what the model rephrases, never a key or template.
    const hintText = plan.stringKeys
      .map((key) => audioTextFor(key, slots))
      .filter((text) => text.length > 0)
      .join(' ');
    if (!hintText) return originalKeys;
    // Belt-and-braces: a `{slot}` the caller's `slots` didn't cover (or a
    // caller that passed none at all) must never reach the model as literal
    // template syntax — it would be an odd thing to ask a model to rephrase
    // and a worse thing to have it echo back to a child.
    if (hintText.includes('{')) return originalKeys;

    const messages: ChatCompletionMessage[] = [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: `Mastery: ${tier}\nHint: ${hintText}` },
    ];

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
      // Network throw, timeout, or abort — degrade to the plan's own keys.
      return originalKeys;
    }

    if (!response.ok) return originalKeys;

    let reply: string;
    try {
      const body: unknown = await response.json();
      reply = extractContent(body).trim();
    } catch {
      reply = '';
    }
    if (!reply) return originalKeys;

    // Answer-leak filter — the one thing an eager model would most readily
    // destroy: never hand over the number the child is meant to work out.
    if (answer !== null && containsStandaloneNumber(reply, answer)) {
      return originalKeys;
    }

    // Lint gate — the one path nothing generated may bypass.
    if (deps.ethics.vetoText(reply)) return originalKeys;

    return [{ kind: 'text', text: truncateAtSentence(reply, learning.ai.replyMaxChars) }];
  }

  return { rephrase };
}
