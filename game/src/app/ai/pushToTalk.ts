/**
 * Push-to-talk STT — the mic opens only while a grown-up is holding the
 * button down (`begin()`), closes the instant they let go (`end()`) or
 * change their mind (`cancel()`), and is NEVER ambient or voice-activated.
 * There is no third way for the mic to be live: `isRecording()` is `true`
 * for exactly the span between a successful `begin()` and the matching
 * `end()`/`cancel()`, and every media track is stopped in a `finally` so a
 * throw mid-flight (a `MediaRecorder` glitch, a `transcribeAudio` network
 * failure) can never leave it open.
 *
 * `begin()` is guarded SYNCHRONOUSLY, before the `await getUserMedia(...)` —
 * an `opening` flag is set in the same tick the guard is checked, not after
 * the browser's permission prompt settles. The prompt can sit open for
 * seconds while a child mashes the hold-to-talk button; without this, two
 * overlapping `begin()` calls would both pass a `recording`-only guard
 * (still `false` mid-await) and both open a stream, orphaning the first.
 * With the guard: a second `begin()` while the first is still opening is a
 * no-op (`getUserMedia` is called at most once per open), and a rejected
 * `getUserMedia` (e.g. permission denied) resets the guard via `finally` so
 * a retry can proceed cleanly.
 *
 * Two more ways a `begin()` in flight could otherwise leak a live stream,
 * both closed the same way — nothing keeps a stream around once `begin()`
 * decides not to (or can't) hand it to the caller as a recording:
 *   - `getUserMedia` can succeed but `new MediaRecorder(stream)` / `.start()`
 *     can still throw (`NotSupportedError`, `InvalidStateError`, ...). That
 *     throw is caught, every track of the just-opened stream is stopped,
 *     `stream`/`recorder`/`recording` are left/reset clean, and only then is
 *     the error rethrown to the caller.
 *   - `cancel()`/`end()` arriving while a `begin()` is still awaiting
 *     `getUserMedia` (the child let go, or the turn ended, before the
 *     permission prompt settled) bump a `generation` counter. `begin()`
 *     captures the generation it started with and checks it again once
 *     `getUserMedia` resolves; a mismatch means "no longer wanted" — the
 *     freshly-opened stream is stopped immediately and `recording` is never
 *     set, so the mic can never silently open after the child has already
 *     let go.
 *
 * The captured clip is sent to `transcribeAudio` (`./voice`) exactly
 * once and then dropped — there is deliberately no cache dependency here
 * (contrast `AiAudioPromptCache` in `./aiAudioPrompt.ts`, which caches
 * OUTPUT speech clips): recorded speech is the child's own voice, and it is
 * never written to IndexedDB or anywhere else, cached or otherwise. `end()`
 * holds the blob only in a local variable for the lifetime of the request.
 *
 * Per docs/decisions.md B-1, `capabilities().talkBack` can read `true` with
 * no key configured — `begin()` checks `isConfigured()`/`get()` as well,
 * same as every other capability call site (Tasks 3, 5, 6).
 */

import { transcribeAudio } from './voice';

/** The slice of `ProviderStore` this module needs. */
export interface PushToTalkProvider {
  get(): { provider: string; apiKey: string; baseUrl: string } | null;
  capabilities(): { talkBack: boolean };
  isConfigured(): boolean;
}

export interface PushToTalkDeps {
  provider: PushToTalkProvider;
}

export interface PushToTalk {
  /**
   * Opens the mic — a no-op (never calls `getUserMedia`) unless `talkBack`
   * is on and a key is configured, and also a no-op if a `begin()` is
   * already open or in flight (holds a "no third way for the mic to be
   * live" invariant against overlapping calls).
   *
   * UNLIKE every other method here, `begin()` CAN reject — specifically
   * when `getUserMedia` itself rejects (most commonly the grown-up denying
   * the mic permission prompt). This is deliberate: a `transcribeAudio`
   * network failure degrades silently (never a broken game), but a denied
   * mic permission is something the child/grown-up needs to see and act on
   * (e.g. re-grant it in the browser), so it is surfaced rather than
   * swallowed. The caller MUST catch this rejection and show its own
   * "microphone blocked" message — wiring this is the caller's job, not this
   * module's. A rejection ALWAYS leaves `isRecording()` false and no track
   * live: whether `getUserMedia` itself failed (nothing was ever opened) or
   * it succeeded but the `MediaRecorder` failed to construct/start (the
   * stream that briefly existed is stopped before the error reaches the
   * caller) — either way there is nothing left running, and the internal
   * guard resets so a retry can proceed cleanly.
   */
  begin(): Promise<void>;
  /** Closes the mic, posts the captured audio once, and returns the transcript — `null` on any failure, never a throw. */
  end(): Promise<string | null>;
  /** Closes the mic and discards the captured audio; nothing is ever posted. */
  cancel(): void;
  /** For the caller's own visible recording indicator — this module never surfaces one itself. */
  isRecording(): boolean;
}

export function createPushToTalk(deps: PushToTalkDeps): PushToTalk {
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let recording = false;
  // Set synchronously, before the `await getUserMedia(...)` below, so a
  // second `begin()` arriving while the permission prompt is still pending
  // sees it in the SAME tick the first call set it — not after the await
  // resolves, by which point two overlapping calls would both have already
  // passed a `recording`-only guard. Always reset in `finally`, so a
  // rejected `getUserMedia` (denied permission) never leaves `begin()`
  // permanently stuck refusing to try again.
  let opening = false;
  // Bumped by `cancel()`/`end()` to invalidate any `begin()` still awaiting
  // `getUserMedia` — see the header doc comment.
  let generation = 0;

  /** Stops every track on the current stream — safe to call any number of times. */
  function stopTracks(): void {
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
    }
    stream = null;
  }

  async function begin(): Promise<void> {
    if (recording || opening) return; // already open, or already opening — begin() is not a re-arm

    const config = deps.provider.get();
    const caps = deps.provider.capabilities();
    if (!deps.provider.isConfigured() || !config || !caps.talkBack) {
      return;
    }

    opening = true;
    const myGeneration = generation;
    let openedStream: MediaStream | null = null;
    try {
      openedStream = await navigator.mediaDevices.getUserMedia({ audio: true });

      if (myGeneration !== generation) {
        // `cancel()`/`end()` ran while the permission prompt was pending —
        // the child already let go (or the turn ended). Never open the mic
        // for a `begin()` that is no longer wanted.
        for (const track of openedStream.getTracks()) track.stop();
        return;
      }

      chunks = [];
      const active = new MediaRecorder(openedStream);
      active.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) chunks.push(event.data);
      };
      active.start();
      // Only now, once the recorder has actually started, does this
      // become "the" stream — `stream`/`recorder`/`recording` are set
      // together, and only on the fully-successful path.
      stream = openedStream;
      recorder = active;
      recording = true;
    } catch (err) {
      // `getUserMedia` rejected (nothing was ever opened — `openedStream`
      // is still null), or it resolved but `new MediaRecorder(...)`/
      // `.start()` threw (`NotSupportedError`, `InvalidStateError`, ...) —
      // in which case the stream IS live at this point and must be closed
      // before the throw propagates, or it orphans exactly like the
      // begin()/begin() race this guard already closes.
      if (openedStream) {
        for (const track of openedStream.getTracks()) track.stop();
      }
      stream = null;
      recorder = null;
      recording = false;
      throw err;
    } finally {
      opening = false;
    }
  }

  async function end(): Promise<string | null> {
    // Invalidate a `begin()` that might still be awaiting `getUserMedia` —
    // see the header doc comment and `cancel()` below.
    generation++;

    if (!recording || !recorder) {
      // Nothing to close — but stop any stray track anyway, just in case.
      stopTracks();
      return null;
    }

    const activeRecorder = recorder;
    const config = deps.provider.get();
    recording = false;
    recorder = null;

    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        activeRecorder.onstop = () => {
          resolve(new Blob(chunks, { type: activeRecorder.mimeType || 'audio/webm' }));
        };
        activeRecorder.onerror = () => reject(new Error('recorder_error'));
        activeRecorder.stop();
      });
      chunks = [];

      if (!config) return null;

      let response: Response;
      try {
        response = await transcribeAudio({
          provider: config.provider,
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
          audio: blob,
        });
      } catch {
        // Network throw, timeout, or an unsupported/misconfigured provider —
        // never a broken game, same invariant as every other AI call site.
        return null;
      }
      if (!response.ok) return null;

      let body: unknown;
      try {
        body = await response.json();
      } catch {
        return null;
      }
      const text = (body as { text?: unknown } | null)?.text;
      return typeof text === 'string' && text.length > 0 ? text : null;
    } catch {
      return null;
    } finally {
      // Mid-flight throw or not, the mic is closed here — never left live.
      chunks = [];
      stopTracks();
    }
  }

  function cancel(): void {
    // Invalidate a `begin()` that might still be awaiting `getUserMedia` —
    // without this, the pending `begin()` would complete after `cancel()`
    // returns and silently re-open the mic the child just let go of.
    generation++;

    if (recorder) {
      try {
        recorder.stop();
      } catch {
        // Recorder may already be inactive — nothing left to do.
      }
    }
    recorder = null;
    recording = false;
    chunks = [];
    stopTracks();
  }

  function isRecording(): boolean {
    return recording;
  }

  return { begin, end, cancel, isRecording };
}
