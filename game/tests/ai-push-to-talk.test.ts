/**
 * Push-to-talk tests — the mic must open only while a grown-up is holding
 * the button down, and never linger after. `navigator.mediaDevices` and
 * `MediaRecorder` don't exist in this suite's `node` test environment (see
 * vite.config.ts), so both are stubbed with `vi.stubGlobal`, same technique
 * `ai-voice.test.ts` uses for `fetch`.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createPushToTalk } from '@app/ai/pushToTalk';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** One fake track per fake stream, each with its own `stop` spy so a test
 * can assert every track (not just the first) was stopped. */
function fakeStream() {
  const tracks = [{ stop: vi.fn() }, { stop: vi.fn() }];
  return { getTracks: () => tracks, tracks };
}
type FakeStream = ReturnType<typeof fakeStream>;

/** Minimal `MediaRecorder` stand-in: `start()` flips a flag, `stop()` fires
 * one `dataavailable` chunk followed by `onstop`, matching the real API's
 * "final chunk on stop" behaviour closely enough for this module's use. */
class FakeMediaRecorder {
  stream: FakeStream;
  mimeType = 'audio/webm';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  started = false;
  stopped = false;
  constructor(stream: FakeStream) {
    this.stream = stream;
  }
  start(): void {
    this.started = true;
  }
  stop(): void {
    this.stopped = true;
    this.ondataavailable?.({ data: new Blob(['chunk']) });
    this.onstop?.();
  }
}

/** A `MediaRecorder` stand-in whose constructor always throws — stands in
 * for a real `NotSupportedError`/`InvalidStateError` from the browser. */
class ThrowingMediaRecorder {
  constructor() {
    throw new Error('NotSupportedError');
  }
}

function harness(
  over: { talkBack?: boolean; configured?: boolean; deferGetUserMedia?: boolean } = {},
) {
  const stream = fakeStream();
  // With `deferGetUserMedia`, `getUserMedia()` returns a promise this test
  // controls the settling of — `resolveGetUserMedia`/`rejectGetUserMedia`
  // below settle whichever call was most recently made.
  let settlers: { resolve: (s: FakeStream) => void; reject: (e: Error) => void } | undefined;
  const getUserMedia = over.deferGetUserMedia
    ? vi.fn(
        () =>
          new Promise<FakeStream>((resolve, reject) => {
            settlers = { resolve, reject };
          }),
      )
    : vi.fn().mockResolvedValue(stream);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  vi.stubGlobal('MediaRecorder', FakeMediaRecorder as unknown as typeof MediaRecorder);
  // Stands in for every storage path in the app (docs/architecture.md: the
  // one IndexedDB database, `little-acres`) — a spy here is the strongest
  // available proof that a recorded clip never reaches disk.
  const idbOpen = vi.fn();
  vi.stubGlobal('indexedDB', { open: idbOpen });

  const pushToTalk = createPushToTalk({
    provider: {
      get: () =>
        over.configured === false
          ? null
          : { provider: 'openai', apiKey: 'k', baseUrl: 'https://api.openai.com/v1' },
      capabilities: () => ({ talkBack: over.talkBack ?? true }),
      isConfigured: () => over.configured !== false,
    } as never,
  });

  return {
    pushToTalk,
    getUserMedia,
    stream,
    idbOpen,
    resolveGetUserMedia: () => settlers?.resolve(stream),
    rejectGetUserMedia: (err: Error) => settlers?.reject(err),
  };
}

function transcript(text: string) {
  return new Response(JSON.stringify({ text }), { status: 200 });
}

describe('push to talk', () => {
  it('never touches getUserMedia when the capability is off', async () => {
    const h = harness({ talkBack: false });
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await h.pushToTalk.begin();
    expect(h.getUserMedia).not.toHaveBeenCalled();
    expect(h.pushToTalk.isRecording()).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('never touches getUserMedia when not configured, even with the capability on', async () => {
    const h = harness({ configured: false });
    await h.pushToTalk.begin();
    expect(h.getUserMedia).not.toHaveBeenCalled();
    expect(h.pushToTalk.isRecording()).toBe(false);
  });

  it('begin() opens the mic; end() posts the audio once and returns the transcript', async () => {
    const h = harness();
    const fetchSpy = vi.fn().mockResolvedValue(transcript('seven plus five'));
    vi.stubGlobal('fetch', fetchSpy);

    await h.pushToTalk.begin();
    expect(h.getUserMedia).toHaveBeenCalledTimes(1);
    expect(h.pushToTalk.isRecording()).toBe(true);

    const text = await h.pushToTalk.end();
    expect(text).toBe('seven plus five');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(h.pushToTalk.isRecording()).toBe(false);
  });

  it('cancel() stops the recorder and posts nothing', async () => {
    const h = harness();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    await h.pushToTalk.begin();
    h.pushToTalk.cancel();

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(h.pushToTalk.isRecording()).toBe(false);
  });

  it('stops every media track after end()', async () => {
    const h = harness();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(transcript('x')));

    await h.pushToTalk.begin();
    await h.pushToTalk.end();

    for (const track of h.stream.tracks) {
      expect(track.stop).toHaveBeenCalledTimes(1);
    }
  });

  it('stops every media track after cancel()', async () => {
    const h = harness();

    await h.pushToTalk.begin();
    h.pushToTalk.cancel();

    for (const track of h.stream.tracks) {
      expect(track.stop).toHaveBeenCalledTimes(1);
    }
  });

  it('stops every track even when the transcription request throws — a mid-flight failure can never leave the mic live', async () => {
    const h = harness();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    await h.pushToTalk.begin();
    const text = await h.pushToTalk.end();

    expect(text).toBeNull();
    for (const track of h.stream.tracks) {
      expect(track.stop).toHaveBeenCalledTimes(1);
    }
  });

  it('a network failure returns null rather than throwing', async () => {
    const h = harness();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    await h.pushToTalk.begin();
    await expect(h.pushToTalk.end()).resolves.toBeNull();
  });

  it('no audio blob is ever written to storage', async () => {
    const h = harness();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(transcript('x')));

    await h.pushToTalk.begin();
    await h.pushToTalk.end();

    expect(h.idbOpen).not.toHaveBeenCalled();
  });

  it('end() with nothing recording returns null and never calls the network', async () => {
    const h = harness();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const text = await h.pushToTalk.end();
    expect(text).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  // A child mashing the hold-to-talk button while the browser's permission
  // prompt is still open is a realistic double-`begin()` — the guard against
  // it must be synchronous (set before the `await getUserMedia`), or two
  // overlapping calls both slip past a `recording`-only check and both open
  // a stream, orphaning the first (no path ever stops its tracks).
  it('a second begin() while the first is still opening the mic is a no-op — no orphaned stream', async () => {
    const h = harness({ deferGetUserMedia: true });

    const first = h.pushToTalk.begin();
    const second = h.pushToTalk.begin();

    // Both calls have run to their first `await` synchronously by this
    // point — the second must never have reached `getUserMedia` at all.
    expect(h.getUserMedia).toHaveBeenCalledTimes(1);

    h.resolveGetUserMedia();
    await first;
    await second;

    expect(h.getUserMedia).toHaveBeenCalledTimes(1);
    expect(h.pushToTalk.isRecording()).toBe(true);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(transcript('x')));
    await h.pushToTalk.end();
    // Only the one real stream was ever opened, so this is exhaustive.
    for (const track of h.stream.tracks) {
      expect(track.stop).toHaveBeenCalledTimes(1);
    }
  });

  // Unlike every other path here, `begin()` is allowed to reject — a denied
  // mic permission is something the caller must surface, not swallow (see
  // the doc comment on `PushToTalk.begin`). Pin that the rejection still
  // leaves no stream live, and that the internal "opening" guard resets so
  // a retry (granting permission on a second prompt) can proceed.
  it('begin() rejects on mic-permission denial, leaving isRecording() false and no track live', async () => {
    const h = harness({ deferGetUserMedia: true });

    const attempt = h.pushToTalk.begin();
    h.rejectGetUserMedia(new Error('NotAllowedError'));
    await expect(attempt).rejects.toThrow('NotAllowedError');

    expect(h.pushToTalk.isRecording()).toBe(false);
    for (const track of h.stream.tracks) {
      expect(track.stop).not.toHaveBeenCalled();
    }

    // The guard must not be stuck "opening" after a rejection.
    const retry = h.pushToTalk.begin();
    h.resolveGetUserMedia();
    await retry;
    expect(h.getUserMedia).toHaveBeenCalledTimes(2);
    expect(h.pushToTalk.isRecording()).toBe(true);
  });

  // Round 2 finding 1 (residual leak): `getUserMedia` can succeed while the
  // `MediaRecorder` itself fails to construct/start. The stream IS live at
  // that point — the throw must not be allowed to propagate before every
  // track on it is stopped.
  it('stops the opened stream when MediaRecorder fails to construct, and a later begin() still works', async () => {
    const h = harness();
    vi.stubGlobal('MediaRecorder', ThrowingMediaRecorder as unknown as typeof MediaRecorder);

    await expect(h.pushToTalk.begin()).rejects.toThrow('NotSupportedError');
    expect(h.pushToTalk.isRecording()).toBe(false);
    for (const track of h.stream.tracks) {
      expect(track.stop).toHaveBeenCalledTimes(1);
    }

    // A working recorder on the next attempt must not be blocked by any
    // leftover "opening"/"recording" state from the failed one.
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder as unknown as typeof MediaRecorder);
    await h.pushToTalk.begin();
    expect(h.pushToTalk.isRecording()).toBe(true);
  });

  // Round 2 finding 3: cancel() while a begin() is still awaiting
  // getUserMedia must invalidate that begin() — otherwise it completes
  // afterwards and silently re-opens the mic the child already let go of.
  it('cancel() during a pending begin() stops the late-arriving stream instead of opening it', async () => {
    const h = harness({ deferGetUserMedia: true });

    const pending = h.pushToTalk.begin();
    h.pushToTalk.cancel();
    h.resolveGetUserMedia();
    await pending;

    expect(h.pushToTalk.isRecording()).toBe(false);
    for (const track of h.stream.tracks) {
      expect(track.stop).toHaveBeenCalledTimes(1);
    }

    // No recorder was ever started for the invalidated attempt — confirm
    // via a fresh, successful begin()/end() cycle that the module is left
    // fully usable, not stuck on leftover "opening" state.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(transcript('x')));
    const retry = h.pushToTalk.begin();
    h.resolveGetUserMedia();
    await retry;
    expect(h.pushToTalk.isRecording()).toBe(true);
    await expect(h.pushToTalk.end()).resolves.toBe('x');
  });
});
