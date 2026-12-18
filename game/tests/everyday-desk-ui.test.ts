/** @vitest-environment jsdom */
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { everydayDesk } from '@app/everyday';
import { EVERYDAY_ID } from '@app/everyday/state';
import { IdbSaveStore } from '@app/persistence/saveStore';
import { IdbEvidenceStore } from '@app/persistence/evidenceStore';
import { everydayTopics } from '@content/everydayTopics';
import { t } from '@content/strings';
import { fixedClock } from '@core/clock';

let store: IdbSaveStore;
let clock: ReturnType<typeof fixedClock>;

beforeEach(async () => {
  clock = fixedClock(Date.UTC(2026, 11, 16, 12));
  store = await IdbSaveStore.open({ factory: new IDBFactory(), tabGuard: {
    isReadOnly: false, subscribe: () => () => {}, dispose() {},
  } });
});
afterEach(() => {
  document.body.replaceChildren();
  store.close();
  vi.unstubAllGlobals();
});

async function setup(speakText = vi.fn(async (_text: string) => {})) {
  const back = vi.fn();
  const audio = { speakText, cancel: vi.fn(), speechUnavailable: false };
  const page = await everydayDesk({ clock, audio, saveStore: store, appVersion: 'test', contentVersion: 'desk', onBack: back });
  document.body.append(page);
  const press = (key: string) => {
    const button = [...page.querySelectorAll('button')].find(el => !el.hidden && el.textContent === t(key));
    if (!button) throw new Error('Missing action ' + key);
    button.click();
  };
  const open = (topic: string) => page.querySelector<HTMLButtonElement>('[data-topic="' + topic + '"]')!.click();
  const entry = () => page.querySelector('input')!;
  const type = (text: string) => {
    entry().value = text;
    entry().dispatchEvent(new Event('input'));
  };
  const leave = async () => {
    press('desk.topics');
    press('desk.back');
    await vi.waitFor(() => expect(back).toHaveBeenCalledOnce());
  };
  return { page, audio, press, open, entry, type, leave };
}

describe('Everyday desk feedback and spoken examples', () => {
  it('announces distinct corrections, restores an invalid field and removes stale guidance after an edit', async () => {
    const { page, open, entry, press, type, leave } = await setup();
    const feedback = () => page.querySelector('#desk-feedback')!;
    const messages = new Set<string>();
    for (const { id } of everydayTopics) {
      open(id);
      type('0');
      press('desk.check');
      expect(feedback().getAttribute('role')).toBe('status');
      expect(document.activeElement).toBe(entry());
      expect(entry().getAttribute('aria-invalid')).toBe('true');
      expect(entry().getAttribute('aria-describedby')).toBe('desk-prompt desk-feedback');
      const message = feedback().textContent!;
      expect(message).not.toMatch(/[{}]|⟦/);
      messages.add(message);
      press('desk.hint');
      expect(entry().getAttribute('aria-describedby')).toContain('desk-hint');
      press('desk.topics');
      open(id);
      expect(feedback().textContent).toBe(message);
      expect(entry().getAttribute('aria-invalid')).toBe('true');
      type('2');
      press('desk.topics');
      open(id);
      expect(feedback().textContent).toBe('');
      expect(entry().hasAttribute('aria-invalid')).toBe(false);
      press('desk.topics');
    }
    expect(messages.size).toBe(everydayTopics.length);
    open('everyday.rate');
    await leave();
  });

  it('keeps arithmetic feedback when speech is absent, fails, or recovers', async () => {
    const { page, open, audio, type, press, leave } = await setup();
    open('everyday.bill');
    type('0');
    press('desk.check');
    press('desk.hint');
    const status = () => page.querySelector('#desk-audio')!.textContent;
    vi.stubGlobal('speechSynthesis', undefined);
    press('desk.read');
    expect(status()).toBe(t('desk.noAudio'));
    expect(audio.speakText).not.toHaveBeenCalled();
    vi.stubGlobal('speechSynthesis', {});
    vi.stubGlobal('SpeechSynthesisUtterance', class {});
    audio.speakText.mockRejectedValueOnce(new Error('unavailable'));
    press('desk.read');
    await vi.waitFor(() => expect(status()).toBe(t('desk.noAudio')));
    audio.speechUnavailable = true;
    press('desk.read');
    await vi.waitFor(() => expect(status()).toBe(t('desk.noAudio')));
    audio.speechUnavailable = false;
    press('desk.read');
    await vi.waitFor(() => expect(page.querySelector('.desk-listen')!.textContent).toBe(t('desk.read')));
    const line = audio.speakText.mock.calls.at(-1)![0];
    expect(line).toContain('minus £');
    expect(line).toContain(t('desk.retry.everyday.bill'));
    expect(line).toContain(t('everyday.bill.hint'));
    expect(line).not.toContain('balance due on this bill is');
    expect(status()).toBe('');
    expect(page.querySelector('#desk-feedback')!.textContent).toBe(t('desk.retry.everyday.bill'));
    await leave();
  });

  it('excludes only overlapping speech once and records no independent credit for a reveal', async () => {
    vi.stubGlobal('speechSynthesis', {});
    vi.stubGlobal('SpeechSynthesisUtterance', class {});
    let end!: () => void;
    const speaking = vi.fn((_text: string) => new Promise<void>(resolve => { end = resolve; }));
    const { page, open, type, press, leave } = await setup(speaking);
    open('everyday.pay-hours');
    clock.advance(500);
    press('desk.read');
    expect(speaking.mock.calls[0]![0]).toMatch(/hours \d+ minutes/);
    clock.advance(900);
    type('1');
    clock.advance(700);
    press('desk.show');
    end();
    await vi.waitFor(() => expect(page.querySelector('.desk-working')).not.toBeNull());
    const records = [];
    for await (const row of new IdbEvidenceStore(store.database).iterate(EVERYDAY_ID)) records.push(row);
    const record = records[0]!;
    expect(record.interaction.latency).toMatchObject({ decisionMs: 500, executionMs: 0, excludedMs: 1600 });
    expect(record.response).toMatchObject({ scored: false, evidenceCredit: 0, firstResponse: null, finalResponse: null });
    expect(record.support.workedSolutionShown).toBe(true);
    press('desk.read');
    expect(speaking.mock.calls.at(-1)![0]).toMatch(/times.+divided by/);
    end();
    await leave();
  });
});
