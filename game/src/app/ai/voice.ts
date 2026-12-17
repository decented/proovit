/**
 * Client-side voice transport for STT (speech-to-text) and TTS
 * (text-to-speech).
 *
 * Ported from decented/fathom (MIT), whose voice transport was itself
 * ported from the (now-removed) `/api/stt` and `/api/tts` SvelteKit server
 * proxies so the app can ship as a static bundle (no server). Little Acres'
 * calls are the same shape as the original's — BYOK, the grown-up supplies their
 * own `apiKey`/`baseUrl` — so there is no server secret to protect and the
 * fetch can go straight from the client to the provider, same rationale as
 * `transport.ts`'s `callChatCompletions`.
 *
 * What's preserved from the upstream transport (and, before that, the server routes
 * `routes/api/stt/+server.ts`, `routes/api/tts/+server.ts` and their shared
 * helpers `routes/api/_security.ts`):
 *   - `validateBaseUrl` (imported from `./transport`, this repo's port of
 *     the upstream `ai-transport.ts`, not re-implemented) — but only consulted
 *     for the `openai` branch, exactly as the server routes did: `groq`
 *     always hits a fixed endpoint and never looks at `baseUrl` at all.
 *   - The provider allowlist (`openai`/`groq` only).
 *   - The payload-size caps: 25MB audio (`MAX_AUDIO_SIZE`, OpenAI's own
 *     limit) and 5,000 characters of TTS text (`MAX_TTS_TEXT_LENGTH`).
 *   - The exact provider request shapes: STT posts multipart form data with
 *     field `file` (always named literally `audio.webm`, matching the old
 *     route's hardcoded filename — the route never actually forwarded the
 *     caller's real file extension upstream, so this is a byte-for-byte
 *     match of what the provider received before, not a regression) and
 *     `model` (`whisper-large-v3-turbo` for groq, `whisper-1` for openai);
 *     TTS posts a JSON body with `model`/`input`/`voice` (`response_format:
 *     'wav'` additionally for groq).
 *   - A request timeout via AbortController — 60s for STT, 30s for TTS
 *     (mirrors the server's `fetchWithTimeout` defaults/overrides), which
 *     also honours a caller-supplied `signal`.
 *
 * What's dropped (server-only, doesn't apply to a direct client call):
 *   - Per-IP rate limiting (`checkRateLimit`/`getClientIp`).
 *   - The pre-parse `content-length` guard (STT) / pre-`request.json()` size
 *     guard (TTS) — neither call goes through SvelteKit's request parsing.
 *   - Upstream error-body scrubbing and the 504-with-generic-message
 *     reshaping on network failure/timeout — both functions return the raw
 *     upstream `Response` (or let a network/abort rejection propagate
 *     as-is), same as `callChatCompletions`. The "caller" is the same
 *     grown-up who owns the API key, so there's no one left to hide the
 *     provider's real status/body/error from.
 *
 * Spelling note: exported as `synthesiseSpeech` (en-GB), not the upstream
 * `synthesizeSpeech` — matches this project's house spelling everywhere
 * else in the string catalogue and docs.
 */

import { validateBaseUrl } from './transport'

const ALLOWED_PROVIDERS = new Set(['openai', 'groq'])

/** Maximum audio file size for STT (bytes) — 25 MB (OpenAI limit). Mirrors
 * `MAX_AUDIO_SIZE` from the upstream (server-only) `routes/api/_security.ts`. */
const MAX_AUDIO_SIZE = 25 * 1024 * 1024

/** Maximum TTS text length (characters). Mirrors `MAX_TTS_TEXT_LENGTH` from
 * the upstream `routes/api/_security.ts`. */
const MAX_TTS_TEXT_LENGTH = 5_000

const STT_TIMEOUT_MS = 60_000 // STT can take longer — matches the server route's override
const TTS_TIMEOUT_MS = 30_000 // matches the server's fetchWithTimeout default

/**
 * Combine an internal timeout with an optional caller-supplied AbortSignal,
 * mirroring the pattern in `transport.ts#callChatCompletions`.
 */
function makeController(timeoutMs: number, callerSignal?: AbortSignal) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort()
    } else {
      callerSignal.addEventListener('abort', () => controller.abort(), { once: true })
    }
  }
  return { signal: controller.signal, cancel: () => clearTimeout(timer) }
}

// ---------------------------------------------------------------------------
// STT — transcribeAudio
// ---------------------------------------------------------------------------

export interface TranscribeAudioOpts {
  provider: string
  apiKey: string
  /** Only consulted when `provider === 'openai'`; groq always uses its fixed endpoint. */
  baseUrl?: string | null
  audio: Blob
  signal?: AbortSignal
}

/**
 * Transcribe an audio blob via the user's own Whisper-capable provider
 * (groq or openai), calling the provider directly with the user's own
 * `apiKey`.
 *
 * Throws before any network request on: an unsupported `provider`, a
 * missing `apiKey`, an oversized `audio` blob, or (openai only) a `baseUrl`
 * that fails `validateBaseUrl`. Otherwise returns the raw upstream
 * `Response` — callers parse the JSON body (`{ text }`) and handle
 * non-OK statuses themselves, same as they did with the old proxy response.
 */
export async function transcribeAudio(opts: TranscribeAudioOpts): Promise<Response> {
  if (!opts.provider || !ALLOWED_PROVIDERS.has(opts.provider)) {
    throw new Error('unsupported_provider')
  }
  if (!opts.apiKey) {
    throw new Error('missing_api_key')
  }
  if (!opts.audio) {
    throw new Error('missing_audio')
  }
  if (opts.audio.size > MAX_AUDIO_SIZE) {
    throw new Error('audio_too_large')
  }

  let url: string
  let model: string

  if (opts.provider === 'groq') {
    url = 'https://api.groq.com/openai/v1/audio/transcriptions'
    model = 'whisper-large-v3-turbo'
  } else {
    // openai — validate custom baseUrl if provided
    if (opts.baseUrl) {
      const validated = validateBaseUrl(opts.baseUrl)
      if (!validated) throw new Error('invalid_base_url')
      url = `${validated.replace(/\/+$/, '')}/audio/transcriptions`
    } else {
      url = 'https://api.openai.com/v1/audio/transcriptions'
    }
    model = 'whisper-1'
  }

  const form = new FormData()
  form.append('file', opts.audio, 'audio.webm')
  form.append('model', model)

  const { signal, cancel } = makeController(STT_TIMEOUT_MS, opts.signal)
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${opts.apiKey}` },
      body: form,
      signal,
    })
  } finally {
    cancel()
  }
}

// ---------------------------------------------------------------------------
// TTS — synthesiseSpeech
// ---------------------------------------------------------------------------

export interface SynthesiseSpeechOpts {
  provider: string
  apiKey: string
  /** Only consulted when `provider === 'openai'`; groq always uses its fixed endpoint. */
  baseUrl?: string | null
  text: string
  voice?: string
  signal?: AbortSignal
}

/**
 * Synthesise speech audio via the user's own TTS-capable provider (groq or
 * openai), calling the provider directly with the user's own `apiKey`.
 *
 * Throws before any network request on: an unsupported `provider`, a
 * missing `apiKey`, `text` over 5,000 characters, or (openai only) a
 * `baseUrl` that fails `validateBaseUrl`. Otherwise returns the raw upstream
 * `Response` — callers call `.blob()`/`.arrayBuffer()` and handle non-OK
 * statuses themselves, same as they did with the old proxy response.
 */
export async function synthesiseSpeech(opts: SynthesiseSpeechOpts): Promise<Response> {
  if (!opts.provider || !ALLOWED_PROVIDERS.has(opts.provider)) {
    throw new Error('unsupported_provider')
  }
  if (!opts.apiKey) {
    throw new Error('missing_api_key')
  }
  if (!opts.text) {
    throw new Error('missing_text')
  }
  if (opts.text.length > MAX_TTS_TEXT_LENGTH) {
    throw new Error('text_too_large')
  }

  let url: string
  let body: Record<string, unknown>

  if (opts.provider === 'groq') {
    url = 'https://api.groq.com/openai/v1/audio/speech'
    body = {
      model: 'canopylabs/orpheus-v1-english',
      input: opts.text,
      voice: opts.voice || 'hannah',
      response_format: 'wav',
    }
  } else {
    // openai — validate custom baseUrl if provided
    if (opts.baseUrl) {
      const validated = validateBaseUrl(opts.baseUrl)
      if (!validated) throw new Error('invalid_base_url')
      url = `${validated.replace(/\/+$/, '')}/audio/speech`
    } else {
      url = 'https://api.openai.com/v1/audio/speech'
    }
    body = {
      model: 'tts-1',
      input: opts.text,
      voice: opts.voice || 'nova',
    }
  }

  const { signal, cancel } = makeController(TTS_TIMEOUT_MS, opts.signal)
  try {
    return await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${opts.apiKey}`,
      },
      body: JSON.stringify(body),
      signal,
    })
  } finally {
    cancel()
  }
}
