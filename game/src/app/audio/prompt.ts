/**
 * AudioPromptService — spoken instructions via Web Speech (accessibility
 * brief D7), with a recorded-clip override door: if the (currently empty)
 * clip manifest maps a string key to an audio URL, the clip plays instead of
 * TTS, so core instructions can be upgraded to recordings without code change.
 *
 * - en-GB voice preferred; rate from `tuning.learning.accessibility.ttsRate`.
 * - `attachHoldToHear`: press-and-hold ≥ holdToHearMs on any label speaks it;
 *   a short tap does nothing. Works with keyboard too (hold Enter).
 * - Caption hook: every speak()/speakText() emits (key, text) to
 *   `onCaption` listeners — but nothing subscribes to it in production.
 *   `game.ts`'s on-screen caption chip is driven entirely by its own
 *   explicit `captions.caption()`/`captions.captionText()` calls at each
 *   call site (`createCaptionLayer`, `@ui/overlays/toast`), independent of
 *   whichever `AudioPromptService` implementation is speaking (D9: the
 *   visual route must never depend on the audio route). `onCaption` is
 *   exercised only by this module's own tests.
 */

import type { AudioPromptService } from '@core/ports'
import type { AccessibilityPreferences, StringKey } from '@core/types'
import { audioTextFor } from '@content/strings/index'
import { learning } from '@tuning/index'

/**
 * Recorded-clip override manifest: string key → audio URL. Empty in v1
 * (decisions.md A-6: all audio procedural/TTS); it may be populated later.
 */
export const CLIP_MANIFEST: Readonly<Record<string, string>> = {}

export type CaptionListener = (key: StringKey, text: string) => void

export interface SpeechAudioPromptOptions {
  /** Live preferences read on every call (volume, speech on/off, mute). */
  prefs: () => AccessibilityPreferences
  clipManifest?: Readonly<Record<string, string>>
  /**
   * Called at most once, when every voice on this computer has been tried
   * and none of them started. The shell shows a caption, so a silent "Say it
   * again" is explained rather than looking broken.
   */
  onUnavailable?: () => void
  /**
   * Speech has started (true) or every sentence has finished, been
   * cancelled or failed (false). The music dips under it (N-84). Covers
   * hold-to-hear too, which speaks from inside this service.
   */
  onSpeaking?: (speaking: boolean) => void
}

export class SpeechAudioPrompt implements AudioPromptService {
  private captionListeners = new Set<CaptionListener>()
  private voice: SpeechSynthesisVoice | null = null
  private voiceResolved = false
  private currentClip: HTMLAudioElement | null = null
  /** The request being spoken. Held so the browser cannot drop it mid-sentence. */
  private active: { utterance: SpeechSynthesisUtterance | null; finish: () => void } | null = null
  /** A voice that failed to start is not tried first again this session. */
  private readonly failedVoices = new Set<string>()
  private reportedUnavailable = false
  private lastUnavailable = false
  /** Sentences in flight; the music comes back when this is zero. */
  private speakingCount = 0

  /** A text-only screen can explain a failed read even if a different
   * screen already received the one-time unavailable callback. */
  get speechUnavailable(): boolean {
    const prefs = this.options.prefs()
    return this.lastUnavailable || !prefs.instructionSpeech || prefs.muteAll || prefs.speechVolume <= 0
  }

  constructor(private readonly options: SpeechAudioPromptOptions) {
    if (typeof speechSynthesis === 'undefined') return
    // Voices load asynchronously in most browsers.
    speechSynthesis.addEventListener?.('voiceschanged', () => {
      this.voiceResolved = false
    })
    // The speech queue belongs to the browser, not the page: a refresh in the
    // middle of a sentence can leave it jammed or paused, and every later
    // sentence then waits behind one that never ends. Start with it clear,
    // and leave it clear on the way out.
    speechSynthesis.cancel()
    speechSynthesis.resume?.()
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => speechSynthesis.cancel())
    }
  }

  /** Caption chip hook — the shell subscribes and renders when captions are on. */
  onCaption(listener: CaptionListener): () => void {
    this.captionListeners.add(listener)
    return () => this.captionListeners.delete(listener)
  }

  private pickVoice(): SpeechSynthesisVoice | null {
    if (this.voiceResolved) return this.voice
    this.voice = null
    if (typeof speechSynthesis === 'undefined') return null
    const all = speechSynthesis.getVoices()
    // An empty list usually means "not loaded yet", so do not remember it.
    this.voiceResolved = all.length > 0
    const voices = all.filter((v) => !this.failedVoices.has(v.voiceURI))
    // A voice on this computer beats an online one, which needs a connection.
    this.voice =
      voices.find((v) => v.lang === 'en-GB' && v.localService) ??
      voices.find((v) => v.lang.startsWith('en') && v.localService) ??
      voices.find((v) => v.lang === 'en-GB') ??
      voices.find((v) => v.lang.startsWith('en')) ??
      null
    return this.voice
  }

  speak(key: StringKey, slots?: Record<string, string | number>): Promise<void> {
    const text = audioTextFor(key, slots)
    if (!text) return Promise.resolve()

    // Captions are emitted whether or not speech itself plays — the visual
    // equivalent must not depend on the audio route (D9).
    const prefs = this.options.prefs()
    if (prefs.captions) {
      for (const listener of this.captionListeners) listener(key, text)
    }
    if (!prefs.instructionSpeech || prefs.muteAll || prefs.speechVolume <= 0) {
      return Promise.resolve()
    }

    this.cancel()

    const clipUrl = (this.options.clipManifest ?? CLIP_MANIFEST)[key]
    if (clipUrl && typeof Audio !== 'undefined') {
      return this.playClip(clipUrl, prefs.speechVolume)
    }
    return this.speakTts(text, prefs)
  }

  /**
   * Speaks already-resolved text with no catalogue key behind it (T6:
   * AI-rephrased hints). Mirrors `speak()`'s caption-then-speech shape
   * exactly, minus the key lookup and the recorded-clip override (there is
   * no key to look a clip up by) — generated text is always TTS.
   */
  speakText(text: string): Promise<void> {
    if (!text) return Promise.resolve()

    // Captions are emitted whether or not speech itself plays — the visual
    // equivalent must not depend on the audio route (D9). Generated text
    // carries no catalogue key, so listeners receive an empty key; the text
    // itself is exactly what will be spoken.
    const prefs = this.options.prefs()
    if (prefs.captions) {
      for (const listener of this.captionListeners) listener('', text)
    }
    if (!prefs.instructionSpeech || prefs.muteAll || prefs.speechVolume <= 0) {
      return Promise.resolve()
    }

    this.cancel()
    return this.speakTts(text, prefs)
  }

  private playClip(url: string, volume: number): Promise<void> {
    return new Promise((resolve) => {
      const clip = new Audio(url)
      this.currentClip = clip
      clip.volume = volume
      clip.onended = () => resolve()
      clip.onerror = () => resolve() // a missing clip must never block play
      void clip.play().catch(() => resolve())
    })
  }

  /**
   * Speaks through the browser's own voices. Three browser faults are handled
   * here, because each one looks to a child like a dead button: a sentence
   * asked for in the same instant another is cancelled can be dropped, a
   * paused queue stays paused, and a chosen voice can simply never start.
   */
  private speakTts(text: string, prefs: AccessibilityPreferences): Promise<void> {
    this.lastUnavailable = false
    if (typeof speechSynthesis === 'undefined') {
      this.reportUnavailable()
      return Promise.resolve()
    }
    const { ttsRate, ttsRestartGapMs, ttsStartTimeoutMs, ttsMaxAttempts, ttsEndBackstopBaseMs, ttsEndBackstopMsPerChar } = learning.accessibility
    return new Promise((resolve) => {
      let watchdog: ReturnType<typeof setTimeout> | null = null
      const stopWatching = (): void => {
        if (watchdog !== null) clearTimeout(watchdog)
        watchdog = null
      }
      let finished = false
      const request = {
        utterance: null as SpeechSynthesisUtterance | null,
        finish: (): void => {
          stopWatching()
          if (this.active === request) this.active = null
          // Finish can be reached twice (cancel, then the browser's own end).
          if (!finished) {
            finished = true
            this.speechEnded()
          }
          resolve()
        },
      }
      this.active = request
      this.speechStarted()

      const attempt = (n: number): void => {
        if (this.active !== request) return
        const voice = this.pickVoice()
        const utterance = new SpeechSynthesisUtterance(text)
        request.utterance = utterance
        utterance.lang = voice?.lang ?? 'en-GB'
        utterance.rate = ttsRate
        utterance.volume = prefs.speechVolume
        if (voice) utterance.voice = voice
        // Events from a replaced attempt or a cancelled request are ignored.
        const current = (): boolean => this.active === request && request.utterance === utterance
        const failed = (): void => {
          stopWatching()
          if (voice) this.failedVoices.add(voice.voiceURI)
          this.voiceResolved = false
          if (n >= ttsMaxAttempts) {
            speechSynthesis.cancel()
            this.reportUnavailable()
            request.finish()
            return
          }
          request.utterance = null
          speechSynthesis.cancel()
          watchdog = setTimeout(() => attempt(n + 1), ttsRestartGapMs)
        }
        utterance.onstart = () => {
          if (!current()) return
          stopWatching()
          // Some browsers never fire onend. The music dips while speech plays,
          // so finish the request anyway once the line has had ample time.
          watchdog = setTimeout(() => {
            if (current()) request.finish()
          }, (ttsEndBackstopBaseMs + text.length * ttsEndBackstopMsPerChar) / ttsRate)
        }
        utterance.onend = () => {
          if (current()) request.finish()
        }
        utterance.onerror = (event) => {
          if (!current()) return
          // Before the first touch the browser refuses to speak at all. That
          // is not a broken voice, and the next press will work.
          if (event.error === 'not-allowed') {
            this.lastUnavailable = true
            request.finish()
          }
          else failed()
        }
        watchdog = setTimeout(() => {
          if (!current()) return
          if (typeof navigator !== 'undefined' && navigator.userActivation?.hasBeenActive === false) {
            speechSynthesis.cancel()
            request.finish()
          } else failed()
        }, ttsStartTimeoutMs)
        speechSynthesis.resume?.()
        speechSynthesis.speak(utterance)
      }

      // `speak()` has just cancelled whatever was playing. If the browser was
      // busy, give it a moment before asking again.
      if (this.cancelledBusy) {
        this.cancelledBusy = false
        watchdog = setTimeout(() => attempt(1), ttsRestartGapMs)
      } else attempt(1)
    })
  }

  private cancelledBusy = false

  private speechStarted(): void {
    this.speakingCount += 1
    if (this.speakingCount === 1) this.options.onSpeaking?.(true)
  }

  private speechEnded(): void {
    this.speakingCount = Math.max(0, this.speakingCount - 1)
    if (this.speakingCount === 0) this.options.onSpeaking?.(false)
  }

  private reportUnavailable(): void {
    this.lastUnavailable = true
    if (this.reportedUnavailable) return
    this.reportedUnavailable = true
    this.options.onUnavailable?.()
  }

  cancel(): void {
    if (typeof speechSynthesis !== 'undefined') {
      // Kept until the next sentence uses it: a caller may cancel first, and
      // `speak()` then cancels again with nothing left to see.
      if (speechSynthesis.speaking || speechSynthesis.pending) this.cancelledBusy = true
      const request = this.active
      this.active = null
      speechSynthesis.cancel()
      request?.finish()
    }
    if (this.currentClip) {
      this.currentClip.pause()
      this.currentClip = null
    }
  }

  /**
   * Hold-to-hear (D7): pointer down held ≥ holdToHearMs speaks the label;
   * releasing earlier does nothing (short taps stay taps). Keyboard: holding
   * Enter for the same duration speaks; a quick press activates as normal.
   */
  attachHoldToHear(
    el: HTMLElement,
    key: StringKey,
    slots?: Record<string, string | number>,
  ): void {
    const holdMs = learning.accessibility.holdToHearMs
    let holdHandle: ReturnType<typeof setTimeout> | null = null
    let held = false

    const beginHold = (): void => {
      cancelHold()
      held = false
      holdHandle = setTimeout(() => {
        held = true
        holdHandle = null
        void this.speak(key, slots)
      }, holdMs)
    }
    const cancelHold = (): void => {
      if (holdHandle !== null) {
        clearTimeout(holdHandle)
        holdHandle = null
      }
    }

    el.addEventListener('pointerdown', beginHold)
    el.addEventListener('pointerup', cancelHold)
    el.addEventListener('pointerleave', cancelHold)
    el.addEventListener('pointercancel', cancelHold)
    // Suppress the click that follows a completed hold, so holding a button
    // to hear it never also activates it.
    el.addEventListener(
      'click',
      (event) => {
        if (held) {
          event.stopImmediatePropagation()
          event.preventDefault()
          held = false
        }
      },
      { capture: true },
    )
    el.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.repeat) beginHold()
    })
    el.addEventListener('keyup', (event) => {
      if (event.key === 'Enter') cancelHold()
    })
    el.setAttribute('data-hold-to-hear', key)
  }
}
