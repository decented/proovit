/**
 * Parent-panel tests — time, purchases and progress-with-examples, per Task
 * 3 of the C plan. The absence rules (spec §17) are asserted as hard
 * guarantees here because enriched detail is exactly where they are most
 * likely to erode: no percentage sign, no score/level/accuracy/age/percent/
 * average language anywhere, time is always retrospective ("this week",
 * never a countdown), and purchases list most-recent-first with what was
 * paid.
 *
 * @vitest-environment jsdom
 */

import { describe, expect, it } from 'vitest';

import { createTimePanel } from '@app/shell/parent/timePanel';
import { createPurchasesPanel } from '@app/shell/parent/purchasesPanel';
import { createProgressPanel } from '@app/shell/parent/progressPanel';
import type { PlaySession } from '@core/session/playHistory';
import type { PurchaseRecord } from '@core/economy/purchaseLog';
import type { AudioPromptService } from '@core/ports';
import type { ParentSummary } from '@core/types';
import { feel } from '@tuning/index';

function fakeAudio(): AudioPromptService {
  return {
    speak: () => Promise.resolve(),
    speakText: () => Promise.resolve(),
    cancel: () => undefined,
    attachHoldToHear: (el, key) => el.setAttribute('data-hold-to-hear', key),
  };
}

// The absence rules apply to every rendered panel, so one shared fixture
// bundle exercises all three at once for the "never renders X" tests.
const MIN = 60_000;
const DAY_MS = 24 * 60 * 60_000;

function richPlayHistory(nowUtc: number): readonly PlaySession[] {
  return [
    // Outside the week window — must not count toward "this week".
    { startedUtc: nowUtc - 20 * DAY_MS, endedUtc: nowUtc - 20 * DAY_MS + 30 * MIN, dayNumber: 1 },
    // Inside the window: 22 + 18 = 40 minutes, rounds to 40 (already a
    // multiple of five) — chosen so the rounding assertion is unambiguous.
    { startedUtc: nowUtc - 2 * DAY_MS, endedUtc: nowUtc - 2 * DAY_MS + 22 * MIN, dayNumber: 6 },
    { startedUtc: nowUtc - 1 * DAY_MS, endedUtc: nowUtc - 1 * DAY_MS + 18 * MIN, dayNumber: 7 },
  ];
}

function richPurchaseLog(): readonly PurchaseRecord[] {
  return [
    { itemId: 'costume-straw-hat', kind: 'shop', priceMinor: 120, dayNumber: 2, atUtc: 1_000 },
    { itemId: 'dec-bunting', kind: 'shop', priceMinor: 90, dayNumber: 5, atUtc: 5_000 },
    { itemId: 'duck', kind: 'expansion', priceMinor: 800, dayNumber: 6, atUtc: 9_000 },
  ];
}

function richSummary(): ParentSummary {
  return {
    perDomain: [
      {
        domain: 'counting',
        labelKey: 'parent.domain.counting',
        secure: ['parent.summary.counting.secure'],
        growing: ['parent.summary.counting.growing'],
        findingHard: ['parent.summary.counting.findingHard'],
        secureExamples: ['parent.example.counting.secure'],
        growingExamples: ['parent.example.counting.growing'],
        findingHardExamples: ['parent.example.counting.findingHard'],
      },
    ],
    sessionsThisWeek: 2,
    restingDomains: ['parent.domain.mult'],
  };
}

function renderAllPanels(nowUtc: number): HTMLElement {
  const audio = fakeAudio();
  const root = document.createElement('div');

  const time = createTimePanel({ audio });
  time.render(richPlayHistory(nowUtc), nowUtc);
  root.appendChild(time.el);

  const purchases = createPurchasesPanel({ audio, formatMoney: (m) => `£${(m / 100).toFixed(2)}` });
  purchases.render(richPurchaseLog(), 4_560);
  root.appendChild(purchases.el);

  const progress = createProgressPanel({ audio });
  progress.render(richSummary());
  root.appendChild(progress.el);

  return root;
}

describe('parent panels hold the line (spec §17)', () => {
  const nowUtc = Date.parse('2026-08-05T12:00:00Z');

  it('never renders a percentage', () => {
    const root = renderAllPanels(nowUtc);
    expect(root.textContent ?? '').not.toContain('%');
  });

  it('never renders an accuracy, score, level, age, percent or average', () => {
    const root = renderAllPanels(nowUtc);
    const text = root.textContent ?? '';
    expect(/score|level|accuracy|age|percent|average/i.test(text)).toBe(false);
  });

  it('never renders a countdown or timer word', () => {
    const root = renderAllPanels(nowUtc);
    const text = root.textContent ?? '';
    expect(/\b(countdown|timer|time left|remaining|seconds left)\b/i.test(text)).toBe(false);
  });
});

describe('time panel', () => {
  const nowUtc = Date.parse('2026-08-05T12:00:00Z');

  it('shows total time as a plain retrospective figure, rounded to the nearest five minutes', () => {
    const panel = createTimePanel({ audio: fakeAudio() });
    panel.render(richPlayHistory(nowUtc), nowUtc);
    expect(panel.el.textContent).toContain('40');
    // 40 is already a multiple of the rounding step (sanity-checks the fixture).
    expect(40 % feel.parentDetail.minuteRoundingStep).toBe(0);
  });

  it('reports short visits and labels farm time separately across worlds', () => {
    const panel = createTimePanel({ audio: fakeAudio() });
    panel.render(richPlayHistory(nowUtc), nowUtc, undefined, {
      profileId: 'local', schemaVersion: 1, worlds: {
        starbase: { completed: 0, visits: {}, playDays: { '2026-08-04': 23000 } },
        'railway-island': { completed: 1, visits: {}, playDays: { '2026-08-03': 6 * MIN, '2026-06-03': 60 * MIN } },
        'dragon-academy': { completed: 1, visits: {}, playDays: { '2026-06-03': 6 * MIN } },
      },
    });
    expect(panel.el.textContent).toContain('Little Acres · about 40 minutes');
    expect(panel.el.textContent).toContain('Starbase · a short visit');
    expect(panel.el.textContent).toContain('Railway Island · about 5 minutes');
    expect(panel.el.textContent).not.toContain('Dragon Academy');
  });

  it('rounds an awkward total to the nearest five rather than reporting it exactly', () => {
    const history: readonly PlaySession[] = [
      { startedUtc: nowUtc - 1 * DAY_MS, endedUtc: nowUtc - 1 * DAY_MS + 23 * MIN, dayNumber: 7 },
    ];
    const panel = createTimePanel({ audio: fakeAudio() });
    panel.render(history, nowUtc);
    // 23 minutes rounds to 25 at a five-minute step; the exact 23 never appears.
    expect(panel.el.textContent).toContain('25');
    expect(panel.el.textContent).not.toMatch(/\b23\b/);
  });

  it('reports days on the farm as a lifetime count, not just the week window', () => {
    const panel = createTimePanel({ audio: fakeAudio() });
    panel.render(richPlayHistory(nowUtc), nowUtc);
    // Three distinct dayNumbers recorded across the whole fixture (1, 6, 7) —
    // including the session outside the week window, which the "this week"
    // minutes figure correctly excludes.
    const paragraphs = [...panel.el.querySelectorAll('p')].map((p) => p.textContent ?? '');
    expect(paragraphs.some((text) => /\b3 days\b/.test(text))).toBe(true);
  });

  it('renders a calm zero state for a child with no recorded history, not an error', () => {
    const panel = createTimePanel({ audio: fakeAudio() });
    expect(() => panel.render(undefined, nowUtc)).not.toThrow();
    expect(panel.el.textContent).toContain('0');
  });
});

describe('purchases panel', () => {
  it('lists purchases most-recent-first, with the item name and the price paid', () => {
    const panel = createPurchasesPanel({ audio: fakeAudio(), formatMoney: (m) => `£${(m / 100).toFixed(2)}` });
    panel.render(richPurchaseLog(), 4_560);
    const items = [...panel.el.querySelectorAll('li')].map((li) => li.textContent ?? '');
    expect(items.length).toBe(3);
    // The expansion purchase (atUtc 9000) was most recent — it must lead.
    expect(items[0]).toContain('£8.00');
    expect(items[2]).toContain('£1.20');
  });

  it('names the item bought, not just its internal id', () => {
    const panel = createPurchasesPanel({ audio: fakeAudio(), formatMoney: (m) => `£${(m / 100).toFixed(2)}` });
    panel.render(richPurchaseLog(), 0);
    // Raw ids never leak into the reading parents see.
    expect(panel.el.textContent).not.toContain('costume-straw-hat');
    expect(panel.el.textContent).not.toContain('dec-bunting');
  });

  it('shows the wallet total alongside the purchase history', () => {
    const panel = createPurchasesPanel({ audio: fakeAudio(), formatMoney: (m) => `£${(m / 100).toFixed(2)}` });
    panel.render(richPurchaseLog(), 4_560);
    expect(panel.el.textContent).toContain('£45.60');
  });

  it('shows a calm empty state when nothing has been bought yet', () => {
    const panel = createPurchasesPanel({ audio: fakeAudio(), formatMoney: (m) => `£${(m / 100).toFixed(2)}` });
    expect(() => panel.render(undefined, 0)).not.toThrow();
    expect(panel.el.querySelectorAll('li').length).toBe(0);
  });
});

describe('progress panel', () => {
  it('shows a concrete example alongside each secure/growing label, not a bare topic', () => {
    const panel = createProgressPanel({ audio: fakeAudio() });
    panel.render(richSummary());
    // Both the topic label and its concrete example text are present.
    expect(panel.el.textContent).toContain('Counts a set one by one');
    expect(panel.el.textContent).toContain('For example');
  });

  it('renders the existing empty state when there is no evidence yet', () => {
    const panel = createProgressPanel({ audio: fakeAudio() });
    panel.render(null);
    expect(panel.el.textContent).toContain("Nothing recorded yet");
  });

  it('shows the current curriculum message only when the learner summary confirms it', () => {
    const panel = createProgressPanel({ audio: fakeAudio() });
    const message = 'The maths currently available on the farm looks secure.';
    panel.render(richSummary());
    expect(panel.el.textContent).not.toContain(message);
    panel.render({ ...richSummary(), currentContentSecure: true });
    expect(panel.el.textContent).toContain(message);
  });

  it('shows the finding-tricky bucket with its concrete example', () => {
    const panel = createProgressPanel({ audio: fakeAudio() });
    panel.render(richSummary());
    // Title, summary line and example all present, worded as opportunity.
    expect(panel.el.textContent).toContain('Finding tricky just now');
    expect(panel.el.textContent).toContain('losing the thread');
    expect(panel.el.textContent).toContain('For example');
  });

  it('lists topics set aside after a "not today", as a fact not a fault', () => {
    const panel = createProgressPanel({ audio: fakeAudio() });
    panel.render(richSummary());
    expect(panel.el.textContent).toContain('Set aside for now');
    expect(panel.el.textContent).toContain('Times tables and groups');
  });

  it('shows how many visits the child made this week', () => {
    const panel = createProgressPanel({ audio: fakeAudio() });
    panel.render(richSummary());
    expect(panel.el.textContent).toContain('this week: 2');
    expect(panel.el.textContent?.toLowerCase()).toContain('visit');
  });
});
