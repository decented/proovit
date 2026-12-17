/**
 * Client-side AI transport for chat completions.
 *
 * Ported from decented/fathom (MIT). The upstream transport was itself
 * ported from the (now-removed) `/api/ai` SvelteKit server
 * proxy so that app could ship as a static bundle (no server) for the
 * Capacitor APK. Little Acres' AI calls are the same shape — BYOK, the
 * player's guardian supplies their own `apiKey`/`baseUrl` — so there is no
 * server secret to protect and the fetch can go straight from the client to
 * the provider.
 *
 * What's preserved from the upstream transport (itself preserved from the
 * server route `routes/api/ai/+server.ts` and its shared helpers
 * `routes/api/_security.ts`):
 *   - `validateBaseUrl` — the origin allowlist (SSRF protection). Ported
 *     verbatim; this is the one security property that must survive the
 *     move client-side, since a malicious/misconfigured `baseUrl` could
 *     otherwise be used to probe internal network endpoints in a webview.
 *   - Message sanitisation — role must be one of system/user/assistant
 *     (else coerced to 'user'), content must be a string (else '').
 *   - Numeric clamps — `max_tokens` <= 128,000, `temperature` in [0, 2].
 *   - A request timeout via AbortController (mirrors `fetchWithTimeout`).
 *
 * What's dropped (server-only, doesn't apply to a direct client call):
 *   - Per-IP rate limiting (`checkRateLimit`/`getClientIp`) — there's no
 *     shared server process to protect.
 *   - The pre-`request.json()` content-length guard — this call never goes
 *     through SvelteKit's request body parsing.
 *   - Upstream error-body scrubbing (`ssrfResponse`'s cousin, the
 *     `[ai upstream N]` log-and-generic-response branch) — that existed so
 *     the server wouldn't echo a provider's error body (which can include
 *     auth headers/internal hostnames) back to an arbitrary caller. Here the
 *     "caller" is the same guardian who owns the API key, so we return the
 *     raw Response and let them see the provider's real status/body.
 *
 * Also dropped, specific to the upstream app and not part of this port: Svelte
 * stores, the encrypted keystore, and provider sharing over a relay network. None of those
 * are security-relevant to the transport itself — they were the upstream
 * app's storage and sync layer around it.
 */

// ---------------------------------------------------------------------------
// URL allowlist — only these origins may be called directly.
// Kept in sync with the upstream `routes/api/_security.ts#ALLOWED_ORIGINS`.
// The grown-ups' settings screen offers only OpenAI and Groq; the other origins
// are inherited from the upstream list and are not reachable from the UI. They
// only decide where a key may be sent, never what is sent.
// ---------------------------------------------------------------------------

export const ALLOWED_ORIGINS = new Set([
	'https://api.openai.com',
	'https://api.groq.com',
	'https://api.anthropic.com',
	'https://generativelanguage.googleapis.com',
	'https://api.mistral.ai',
	'https://openrouter.ai',
	'https://api.together.xyz',
	'https://api.fireworks.ai',
	'https://api.perplexity.ai',
	'https://api.deepseek.com',
]);

/**
 * Validate that a base URL is on the allowlist.
 * Returns the validated input string, or null if disallowed.
 */
export function validateBaseUrl(baseUrl: string | null | undefined): string | null {
	if (!baseUrl) return null;

	let url: URL;
	try {
		url = new URL(baseUrl);
	} catch {
		return null;
	}

	// Must be HTTPS
	if (url.protocol !== 'https:') return null;

	// Reject any URL carrying credentials in the authority (`user:pass@host`).
	// `URL.origin` does not include userinfo, so without this check a baseUrl
	// like `https://attacker:pass@api.openai.com` would pass the allowlist
	// match.
	if (url.username !== '' || url.password !== '') return null;

	const origin = url.origin; // e.g. "https://api.openai.com"
	if (!ALLOWED_ORIGINS.has(origin)) return null;

	return baseUrl;
}

// ---------------------------------------------------------------------------
// Chat completions
// ---------------------------------------------------------------------------

const ALLOWED_ROLES = new Set(['system', 'user', 'assistant']);
const MAX_TOKENS_CEILING = 128_000;
const DEFAULT_TIMEOUT_MS = 30_000;

/**
 * Maximum total size of the sanitized messages JSON payload (characters).
 * Mirrors `MAX_MESSAGES_LENGTH` from the upstream (server-only)
 * `routes/api/_security.ts` — defined locally here so the client transport
 * doesn't import a server route file. This is the payload-size bound on the
 * actual forwarded messages array; it is distinct from the server route's
 * pre-parse `content-length` guard (which was server-only and is
 * intentionally not ported).
 */
const MAX_MESSAGES_LENGTH = 500_000;

export interface ChatCompletionMessage {
	role: string;
	content: string;
}

export interface CallChatCompletionsOpts {
	baseUrl: string;
	apiKey: string;
	model: string;
	messages: ChatCompletionMessage[];
	max_tokens?: number;
	temperature?: number;
	signal?: AbortSignal;
}

/**
 * Call `{baseUrl}/chat/completions` directly with the caller's own API key.
 *
 * Throws `Error('invalid_base_url')` if `baseUrl` fails the allowlist, before
 * any network request is made. Otherwise sanitises `messages` and clamps the
 * numeric fields, then returns the raw upstream `Response` — callers parse
 * the JSON body and handle non-OK statuses themselves (the provider's real
 * status/body is not rewritten, since the caller already owns the API key).
 */
export async function callChatCompletions(opts: CallChatCompletionsOpts): Promise<Response> {
	const validatedUrl = validateBaseUrl(opts.baseUrl);
	if (!validatedUrl) {
		throw new Error('invalid_base_url');
	}

	// Whitelist message fields before forwarding upstream — same rationale as
	// the server route: strip anything beyond role/content (e.g. tool_call_id,
	// function_call, name) that some providers interpret as protocol
	// extensions this app does not intend to permit.
	const sanitizedMessages = opts.messages.map((m) => {
		const role = typeof m?.role === 'string' && ALLOWED_ROLES.has(m.role) ? m.role : 'user';
		const content = typeof m?.content === 'string' ? m.content : '';
		return { role, content };
	});

	// Bound the actual forwarded payload. Ported from the server route's
	// post-sanitisation size check (`messagesJson.length > MAX_MESSAGES_LENGTH`
	// → 413). Throws before any network request is made.
	if (JSON.stringify(sanitizedMessages).length > MAX_MESSAGES_LENGTH) {
		throw new Error('messages_too_large');
	}

	const safeMaxTokens =
		typeof opts.max_tokens === 'number' && opts.max_tokens > 0
			? Math.min(opts.max_tokens, MAX_TOKENS_CEILING)
			: undefined;
	const safeTemperature =
		typeof opts.temperature === 'number' && opts.temperature >= 0 && opts.temperature <= 2
			? opts.temperature
			: undefined;

	// Timeout/abort — mirrors the server's `fetchWithTimeout`. Also honours a
	// caller-provided signal (e.g. a per-call cancellation) by aborting the
	// internal controller when it fires.
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
	if (opts.signal) {
		if (opts.signal.aborted) {
			controller.abort();
		} else {
			opts.signal.addEventListener('abort', () => controller.abort(), { once: true });
		}
	}

	try {
		return await fetch(`${validatedUrl}/chat/completions`, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${opts.apiKey}`,
			},
			body: JSON.stringify({
				model: opts.model,
				messages: sanitizedMessages,
				...(safeMaxTokens !== undefined && { max_tokens: safeMaxTokens }),
				...(safeTemperature !== undefined && { temperature: safeTemperature }),
			}),
			signal: controller.signal,
		});
	} finally {
		clearTimeout(timer);
	}
}

// ---------------------------------------------------------------------------
// Test connection — the AI settings screen's plain-language probe
// ---------------------------------------------------------------------------

/**
 * The plain-language outcomes the AI settings screen shows
 * (`ai.settings.testResult.*`), mapped from a probe round trip.
 */
export type TestConnectionError =
	| 'invalidKey'
	| 'rateLimited'
	| 'modelNotFound'
	| 'disallowedBaseUrl'
	| 'connectionFailed';

export interface TestConnectionResult {
	ok: boolean;
	error?: TestConnectionError;
}

/**
 * Probes a provider/key/model with the smallest possible round trip and maps
 * the result to a plain-language outcome. Message mapping ported from
 * the upstream `testConnection`: HTTP 401 →
 * `invalidKey`, 429 → `rateLimited`, 404 → `modelNotFound`, any other non-2xx
 * → `connectionFailed`. Two additions specific to this port: `baseUrl`
 * failing the allowlist (never a network call at all, thrown by
 * `callChatCompletions` before `fetch`) maps to `disallowedBaseUrl` — the upstream
 * folded that case into a generic `INVALID_BASE_URL` string; this project
 * gives it the settings screen's own dedicated line since a bad base URL and
 * a bad key are different things for a grown-up to go fix. A network throw,
 * abort or timeout (no response ever received) also maps to
 * `connectionFailed`, same as the upstream catch branch.
 */
export async function testConnection(opts: {
	baseUrl: string;
	apiKey: string;
	model: string;
}): Promise<TestConnectionResult> {
	let response: Response;
	try {
		response = await callChatCompletions({
			baseUrl: opts.baseUrl,
			apiKey: opts.apiKey,
			model: opts.model,
			messages: [{ role: 'user', content: 'Hello' }],
			max_tokens: 5,
		});
	} catch (err) {
		if (err instanceof Error && err.message === 'invalid_base_url') {
			return { ok: false, error: 'disallowedBaseUrl' };
		}
		// Any other throw — network failure, abort, timeout — is a connection
		// that never completed, not a judgement on the key or model.
		return { ok: false, error: 'connectionFailed' };
	}

	if (response.status === 401) return { ok: false, error: 'invalidKey' };
	if (response.status === 429) return { ok: false, error: 'rateLimited' };
	if (response.status === 404) return { ok: false, error: 'modelNotFound' };
	if (!response.ok) return { ok: false, error: 'connectionFailed' };
	return { ok: true };
}
