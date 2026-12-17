/**
 * The "better voice" — a cached provider-TTS decorator over the OS voice.
 * Implements the unchanged `AudioPromptService` port, so nothing else in the
 * game (chores, minigames, the tour) can tell whether a key is configured;
 * it just calls `speak()`/`cancel()`/`attachHoldToHear()` exactly as before.
 *
 * The fallback ladder in `speak(key, slots)`:
 *   1. Not configured, or `betterVoice` off → `fallback.speak()`.
 *   2. Cache hit → `playBlob(blob, key)`.
 *   3. Resolve text via `audioTextFor`, call `synthesiseSpeech`; on a 2xx,
 *      cache the blob and play it.
 *   4. Anything else — throw, non-2xx, timeout — → `fallback.speak()`.
 *
 * Per docs/decisions.md B-1, `capabilities().betterVoice` does NOT imply a
 * key exists (the provider store no longer gates capabilities on
 * `isConfigured()`), so step 1 checks both `isConfigured()`/`get()` and
 * `capabilities().betterVoice` before ever attempting a provider call.
 *
 * Captions: `SpeechAudioPrompt.speak()` emits captions itself, but step 3
 * bypasses `fallback.speak()` entirely on the happy path, so the fallback's
 * caption listeners would never fire for a provider-voiced line. This
 * decorator owns its own caption emission — independent of which ladder
 * step actually produces audio — and fires it once, before the ladder runs,
 * so the visual (caption) route never depends on the audio route (style
 * guide D9). `onCaption` exists as a hook (same shape as
 * `SpeechAudioPrompt`'s) but has no production subscriber: `game.ts`'s
 * on-screen caption chip is driven entirely by its own explicit
 * `captions.caption()`/`captions.captionText()` calls at each call site
 * (`createCaptionLayer`, `@ui/overlays/toast`), never by listening to
 * either audio service. `onCaption` is exercised only by this module's own
 * tests today.
 */

import type { AudioPromptService } from '@core/ports'
import type { StringKey } from '@core/types'
import { audioTextFor } from '@content/strings/index'
import { cacheKeyFor } from './ttsCache'
import { synthesiseSpeech } from './voice'

export type CaptionListener = (key: StringKey, text: string) => void

/** The slice of `AiProviderConfig` this decorator reads. */
export interface AiAudioPromptProviderConfig {
  provider: string
  apiKey: string
  baseUrl: string
  model: string
  ttsVoice: string
}

/** The slice of `ProviderStore` this decorator needs. */
export interface AiAudioPromptProvider {
  get(): AiAudioPromptProviderConfig | null
  capabilities(): { betterVoice: boolean }
  isConfigured(): boolean
}

/** The slice of `TtsCache` this decorator needs. */
export interface AiAudioPromptCache {
  get(key: string): Promise<Blob | null>
  put(key: string, blob: Blob): Promise<void>
}

export interface AiAudioPromptDeps {
  /** The OS-voice service — used whenever the ladder can't or shouldn't reach the provider. */
  fallback: AudioPromptService
  provider: AiAudioPromptProvider
  cache: AiAudioPromptCache
  /** Plays a synthesised clip (cached or freshly fetched); resolves once playback ends. */
  playBlob: (blob: Blob, key: StringKey) => Promise<void>
  /**
   * Stops whatever `playBlob` currently has playing, if anything (decisions.md
   * B-2: `cancel()`'s coverage of "the provider clip" was left partial by
   * design boundary — this is the extension point that closes it). Optional:
   * a caller with no real stop handle (e.g. a test harness) simply
   * leaves `cancel()`'s provider-clip coverage as it always was — the
   * in-flight network abort and `fallback.cancel()` still run either way.
   */
  stopBlob?: () => void
  /**
   * Live captions gate — same check `SpeechAudioPrompt` makes before
   * notifying its listeners. Optional: production wiring supplies the same
   * `prefs` the fallback was built with; defaults to "captions on" so a
   * caller that hasn't wired one yet still sees captions rather than
   * silently losing them.
   */
  prefs?: () => { captions: boolean }
}

export interface AiAudioPromptService extends AudioPromptService {
  /** Caption chip hook, same shape as `SpeechAudioPrompt.onCaption`. */
  onCaption(listener: CaptionListener): () => void
}

export function createAiAudioPrompt(deps: AiAudioPromptDeps): AiAudioPromptService {
  const captionListeners = new Set<CaptionListener>()
  let inFlightAbort: AbortController | null = null

  function emitCaption(key: StringKey, slots?: Record<string, string | number>): void {
    const text = audioTextFor(key, slots)
    if (!text) return
    const captionsOn = deps.prefs ? deps.prefs().captions : true
    if (!captionsOn) return
    for (const listener of captionListeners) listener(key, text)
  }

  /** Same shape as `emitCaption`, for already-resolved text with no catalogue key. */
  function emitCaptionText(text: string): void {
    if (!text) return
    const captionsOn = deps.prefs ? deps.prefs().captions : true
    if (!captionsOn) return
    for (const listener of captionListeners) listener('', text)
  }

  async function speak(key: StringKey, slots?: Record<string, string | number>): Promise<void> {
    // Before the ladder: the caption must appear no matter which step below
    // ends up producing (or failing to produce) audio.
    emitCaption(key, slots)

    const config = deps.provider.get()
    const caps = deps.provider.capabilities()
    if (!deps.provider.isConfigured() || !config || !caps.betterVoice) {
      await deps.fallback.speak(key, slots)
      return
    }

    const cacheKey = cacheKeyFor(key, slots, config.ttsVoice, config.model)

    // Everything below — including the cache read and the eventual
    // `playBlob` call — sits inside the try: a rejection from EITHER used to
    // sit before this block and escape `speak()` as an unhandled rejection
    // instead of falling back to the OS voice like every other failure here.
    let controller: AbortController | undefined
    try {
      const cached = await deps.cache.get(cacheKey)
      if (cached) {
        await deps.playBlob(cached, key)
        return
      }

      const text = audioTextFor(key, slots)
      controller = new AbortController()
      inFlightAbort = controller
      let response: Response
      try {
        response = await synthesiseSpeech({
          provider: config.provider,
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
          text,
          voice: config.ttsVoice,
          signal: controller.signal,
        })
      } finally {
        if (inFlightAbort === controller) inFlightAbort = null
      }
      if (!response.ok) {
        await deps.fallback.speak(key, slots)
        return
      }
      const blob = await response.blob()
      await deps.cache.put(cacheKey, blob)
      await deps.playBlob(blob, key)
    } catch {
      // `cancel()` aborting this exact request rejects the SAME way a
      // network failure does — but re-speaking a line the child just
      // cancelled (a tour skip, a beat transition, session disposal) on the
      // OS voice is wrong, not a safe fallback. Only a REAL failure (thrown
      // network error, a rejecting cache/playBlob) degrades to the fallback
      // voice; a deliberate abort degrades to silence.
      if (controller?.signal.aborted) return
      await deps.fallback.speak(key, slots)
    }
  }

  /**
   * `speakText` — same fallback ladder as `speak`, for already-resolved text
   * with no catalogue key behind it (AI-rephrased hints). Mirrors
   * `speak`'s "caption once, before the ladder runs" shape: the cache key is
   * built from the text itself in place of a `StringKey` (`cacheKeyFor`
   * treats its first argument as an opaque string, so this is a legitimate
   * reuse, not a type-punning hack), and `playBlob`/`fallback.speakText` are
   * given an empty key since there is no catalogue key to report.
   */
  async function speakText(text: string): Promise<void> {
    if (!text) return

    emitCaptionText(text)

    const config = deps.provider.get()
    const caps = deps.provider.capabilities()
    if (!deps.provider.isConfigured() || !config || !caps.betterVoice) {
      await deps.fallback.speakText(text)
      return
    }

    const cacheKey = cacheKeyFor(text, undefined, config.ttsVoice, config.model)

    // See `speak()`'s matching comment: both the cache read and `playBlob`
    // belong inside the try, and a deliberate `cancel()` must not re-speak
    // the cancelled text on the OS voice.
    let controller: AbortController | undefined
    try {
      const cached = await deps.cache.get(cacheKey)
      if (cached) {
        await deps.playBlob(cached, '')
        return
      }

      controller = new AbortController()
      inFlightAbort = controller
      let response: Response
      try {
        response = await synthesiseSpeech({
          provider: config.provider,
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
          text,
          voice: config.ttsVoice,
          signal: controller.signal,
        })
      } finally {
        if (inFlightAbort === controller) inFlightAbort = null
      }
      if (!response.ok) {
        await deps.fallback.speakText(text)
        return
      }
      const blob = await response.blob()
      await deps.cache.put(cacheKey, blob)
      await deps.playBlob(blob, '')
    } catch {
      // Network throw, timeout, or a deliberate abort — only a REAL
      // failure degrades to the OS voice; an abort degrades to silence.
      if (controller?.signal.aborted) return
      await deps.fallback.speakText(text)
    }
  }

  function cancel(): void {
    // Stop an in-flight provider request (the "provider clip" not yet
    // played), a clip already handed to playBlob and mid-playback (when the
    // caller wired a stop handle — B-2), and anything the OS voice is doing.
    inFlightAbort?.abort()
    inFlightAbort = null
    deps.stopBlob?.()
    deps.fallback.cancel()
  }

  function attachHoldToHear(
    el: HTMLElement,
    key: StringKey,
    slots?: Record<string, string | number>,
  ): void {
    deps.fallback.attachHoldToHear(el, key, slots)
  }

  function onCaption(listener: CaptionListener): () => void {
    captionListeners.add(listener)
    return () => captionListeners.delete(listener)
  }

  return { speak, speakText, cancel, attachHoldToHear, onCaption }
}
