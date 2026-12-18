/**
 * The spoken prompt survives the browser faults that look like a dead button:
 * a jammed queue after a refresh, a voice that never starts, and a sentence
 * dropped because another was cancelled in the same instant.
 *
 * @vitest-environment jsdom
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SpeechAudioPrompt } from '@app/audio/prompt';
import { defaultPreferences } from '@app/shell/defaults';
import { learning } from '@tuning/index';

class FakeUtterance {
  lang = ''; rate = 1; volume = 1;
  voice: { voiceURI: string } | null = null;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  constructor(readonly text: string) {}
}

const voice = (voiceURI: string, lang: string, localService: boolean) => ({ voiceURI, name: voiceURI, lang, localService });
const { ttsRestartGapMs, ttsStartTimeoutMs, ttsMaxAttempts } = learning.accessibility;

let synth: {
  speaking: boolean; pending: boolean; spoken: FakeUtterance[]; voices: ReturnType<typeof voice>[];
  speak: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn>; resume: ReturnType<typeof vi.fn>;
  getVoices: () => ReturnType<typeof voice>[]; addEventListener: () => void;
};

beforeEach(() => {
  vi.useFakeTimers();
  synth = {
    speaking: false, pending: false, spoken: [],
    voices: [voice('online-gb', 'en-GB', false), voice('local-us', 'en-US', true), voice('local-gb', 'en-GB', true)],
    speak: vi.fn((u: FakeUtterance) => { synth.spoken.push(u); }),
    cancel: vi.fn(), resume: vi.fn(),
    getVoices: () => synth.voices, addEventListener: () => undefined,
  };
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const make = (onUnavailable = vi.fn()) => ({
  prompt: new SpeechAudioPrompt({ prefs: () => ({ ...defaultPreferences(), instructionSpeech: true }), onUnavailable }),
  onUnavailable,
});

describe('spoken prompts', () => {
  it('clears a queue the last page left jammed', () => {
    make();
    expect(synth.cancel).toHaveBeenCalled();
    expect(synth.resume).toHaveBeenCalled();
  });

  it('speaks at once when nothing is playing, with the voice on this computer', () => {
    const { prompt } = make();
    void prompt.speakText('Hello');
    expect(synth.spoken).toHaveLength(1);
    expect(synth.spoken[0]!.voice!.voiceURI).toBe('local-gb');
  });

  it('waits a moment after interrupting a sentence, then speaks the new one once', () => {
    const { prompt } = make();
    void prompt.speakText('One');
    synth.spoken[0]!.onstart!();
    synth.speaking = true;
    void prompt.speakText('Two');
    expect(synth.spoken).toHaveLength(1);
    synth.speaking = false;
    vi.advanceTimersByTime(ttsRestartGapMs);
    expect(synth.spoken.map((u) => u.text)).toEqual(['One', 'Two']);
  });

  it('resolves the interrupted sentence so nothing waits on it', async () => {
    const { prompt } = make();
    const first = prompt.speakText('One');
    prompt.cancel();
    await expect(first).resolves.toBeUndefined();
  });

  it('moves to another voice when one never starts', () => {
    const { prompt, onUnavailable } = make();
    void prompt.speakText('Hello');
    vi.advanceTimersByTime(ttsStartTimeoutMs + ttsRestartGapMs);
    expect(synth.spoken).toHaveLength(2);
    expect(synth.spoken[1]!.voice!.voiceURI).toBe('local-us');
    synth.spoken[1]!.onstart!();
    vi.advanceTimersByTime(ttsStartTimeoutMs * 3);
    expect(synth.spoken).toHaveLength(2);
    expect(onUnavailable).not.toHaveBeenCalled();
  });

  it('gives up after the last attempt, resolves, and says so only once', async () => {
    const { prompt, onUnavailable } = make();
    for (let i = 0; i < 2; i++) {
      const done = prompt.speakText('Hello');
      vi.advanceTimersByTime((ttsStartTimeoutMs + ttsRestartGapMs) * ttsMaxAttempts);
      await done;
      expect(prompt.speechUnavailable).toBe(true);
    }
    expect(onUnavailable).toHaveBeenCalledTimes(1);
  });

  it('does not blame the voice when the browser is waiting for a first touch', async () => {
    const { prompt, onUnavailable } = make();
    const done = prompt.speakText('Hello');
    synth.spoken[0]!.onerror!({ error: 'not-allowed' });
    await done;
    expect(prompt.speechUnavailable).toBe(true);
    void prompt.speakText('Again');
    expect(prompt.speechUnavailable).toBe(false);
    expect(synth.spoken[1]!.voice!.voiceURI).toBe('local-gb');
    expect(onUnavailable).not.toHaveBeenCalled();
  });

  it('ignores the late error of a sentence it cancelled itself', () => {
    const { prompt, onUnavailable } = make();
    void prompt.speakText('One');
    const old = synth.spoken[0]!;
    void prompt.speakText('Two');
    old.onerror!({ error: 'interrupted' });
    vi.advanceTimersByTime(ttsRestartGapMs);
    expect(synth.spoken.map((u) => u.text)).toEqual(['One', 'Two']);
    expect(onUnavailable).not.toHaveBeenCalled();
  });

  it('does not remember an empty voice list', () => {
    const voices = synth.voices;
    synth.voices = [];
    const { prompt } = make();
    void prompt.speakText('One');
    expect(synth.spoken[0]!.voice).toBeNull();
    synth.voices = voices;
    void prompt.speakText('Two');
    expect(synth.spoken[1]!.voice!.voiceURI).toBe('local-gb');
  });
});
