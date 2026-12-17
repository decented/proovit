/**
 * Transport tests — the security properties ported from decented/fathom (MIT). The origin
 * allowlist is the one property that must survive moving the call
 * client-side: a misconfigured baseUrl could otherwise probe internal
 * network endpoints from inside a webview.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { callChatCompletions, testConnection, validateBaseUrl } from '@app/ai/transport';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('validateBaseUrl', () => {
  it('accepts allowlisted https origins', () => {
    expect(validateBaseUrl('https://api.openai.com/v1')).toBe('https://api.openai.com/v1');
    expect(validateBaseUrl('https://api.groq.com/openai/v1')).toBe('https://api.groq.com/openai/v1');
  });

  it('rejects a non-allowlisted origin', () => {
    expect(validateBaseUrl('https://evil.example.com/v1')).toBeNull();
  });

  it('rejects plain http', () => {
    expect(validateBaseUrl('http://api.openai.com/v1')).toBeNull();
  });

  it('rejects localhost and private ranges', () => {
    expect(validateBaseUrl('http://127.0.0.1:8000/v1')).toBeNull();
    expect(validateBaseUrl('https://192.168.1.1/v1')).toBeNull();
  });

  // URL.origin drops userinfo, so without an explicit check this would pass.
  it('rejects credentials smuggled into the authority', () => {
    expect(validateBaseUrl('https://attacker:pass@api.openai.com/v1')).toBeNull();
  });

  it('rejects rubbish and empties', () => {
    expect(validateBaseUrl('not a url')).toBeNull();
    expect(validateBaseUrl('')).toBeNull();
    expect(validateBaseUrl(null)).toBeNull();
    expect(validateBaseUrl(undefined)).toBeNull();
  });
});

describe('callChatCompletions', () => {
  it('throws before any network request when the base URL is disallowed', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await expect(
      callChatCompletions({
        baseUrl: 'https://evil.example.com/v1',
        apiKey: 'k',
        model: 'm',
        messages: [{ role: 'user', content: 'hello' }],
      }),
    ).rejects.toThrow('invalid_base_url');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('strips message fields beyond role and content', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);
    await callChatCompletions({
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'k',
      model: 'm',
      messages: [
        { role: 'user', content: 'hello', tool_call_id: 'x', name: 'y' } as never,
      ],
    });
    const body = JSON.parse(fetchSpy.mock.calls[0]![1].body as string);
    expect(body.messages[0]).toEqual({ role: 'user', content: 'hello' });
  });

  it('coerces an unknown role to user', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);
    await callChatCompletions({
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'k',
      model: 'm',
      messages: [{ role: 'system-override', content: 'hi' } as never],
    });
    const body = JSON.parse(fetchSpy.mock.calls[0]![1].body as string);
    expect(body.messages[0].role).toBe('user');
  });

  it('sends the key as a bearer token', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);
    await callChatCompletions({
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-test',
      model: 'm',
      messages: [{ role: 'user', content: 'hello' }],
    });
    expect(fetchSpy.mock.calls[0]![1].headers.Authorization).toBe('Bearer sk-test');
  });

  it('rejects an oversized message payload before the request', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await expect(
      callChatCompletions({
        baseUrl: 'https://api.openai.com/v1',
        apiKey: 'k',
        model: 'm',
        messages: [{ role: 'user', content: 'x'.repeat(600_000) }],
      }),
    ).rejects.toThrow('messages_too_large');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

// The AI settings screen's plain-language probe — message mapping
// ported from the upstream `testConnection`.
describe('testConnection', () => {
  const probe = { baseUrl: 'https://api.openai.com/v1', apiKey: 'k', model: 'm' };

  it('reports success on a 2xx response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 200 })));
    await expect(testConnection(probe)).resolves.toEqual({ ok: true });
  });

  it('maps 401 to an invalid key', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('no', { status: 401 })));
    await expect(testConnection(probe)).resolves.toEqual({ ok: false, error: 'invalidKey' });
  });

  it('maps 429 to rate limited', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('no', { status: 429 })));
    await expect(testConnection(probe)).resolves.toEqual({ ok: false, error: 'rateLimited' });
  });

  it('maps 404 to model not found', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('no', { status: 404 })));
    await expect(testConnection(probe)).resolves.toEqual({ ok: false, error: 'modelNotFound' });
  });

  it('maps any other non-2xx status to connection failed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('no', { status: 500 })));
    await expect(testConnection(probe)).resolves.toEqual({ ok: false, error: 'connectionFailed' });
  });

  it('maps a disallowed base URL, never making a network request', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await expect(testConnection({ ...probe, baseUrl: 'https://evil.example.com/v1' })).resolves.toEqual({
      ok: false,
      error: 'disallowedBaseUrl',
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('maps a network throw to connection failed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await expect(testConnection(probe)).resolves.toEqual({ ok: false, error: 'connectionFailed' });
  });
});
