/** @vitest-environment jsdom */
import { beforeEach, expect, it, vi } from 'vitest';
import { lintCatalogue } from '@core/session/stringLint';
import { railwayJourneysStrings } from '@content/strings/en-GB/railwayJourneys';
import { journeyBook, journeyResult } from '@app/adventures/journeyBook';
import { arrive, depart, freshRailway, railwayState, setSignal } from '@core/session/railway';

const audio = {
  speak: vi.fn(async () => {}),
  speakText: vi.fn(async () => {}),
  cancel: vi.fn(),
  attachHoldToHear: vi.fn(),
};

beforeEach(() => {
  document.body.replaceChildren();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

it('adds a route with understandable time feedback, edits it and drives the same saved journey', () => {
  let rail = freshRailway();
  const opener = document.createElement('button');
  document.body.append(opener);
  const open = journeyBook(
    document.body,
    audio,
    () => rail,
    (next) => {
      rail = next;
    },
    () => opener.focus(),
  );
  open();
  const dialog = document.querySelector<HTMLDialogElement>('.journey-book')!;
  const control = (key: string) => dialog.querySelector<HTMLButtonElement>(`[data-book-control="${key}"]`)!;
  const result = () => dialog.querySelector('.journey-book-announcement')!.textContent!;
  const goal = () => dialog.querySelector<HTMLSelectElement>('select')!;
  expect(control('begin').disabled).toBe(true);
  expect(control('map-depot').disabled).toBe(true);
  control('map-farm').click();
  expect(result()).toContain('35 minutes');
  control('map-factory').click();
  expect(result()).toContain('35 + 60 = 95 minutes');
  expect(dialog.textContent).toContain('09:35');
  goal().value = '60';
  goal().dispatchEvent(new Event('change'));
  expect(dialog.textContent).toContain('35 minutes late');
  control('undo').click();
  control('map-village').click();
  expect(result()).toContain('35 + 15 = 50 minutes');
  expect(dialog.textContent).toContain('10 minutes to spare');
  expect(control('begin').closest('.journey-book-footer')).not.toBeNull();
  expect(control('close').closest('.journey-book-footer')).not.toBeNull();
  control('close').click();
  expect(document.activeElement).toBe(opener);
  open();
  expect(result()).toContain('50 minutes');
  control('begin').click();
  expect(rail.itinerary).toMatchObject({ origin: 'depot', stops: ['farm', 'village'], goal: 60 });
  expect(dialog.open).toBe(false);
  rail = arrive(depart(setSignal(rail, true)));
  rail = railwayState(structuredClone(rail));
  open();
  expect(result()).toBe('1 of 2 stops');
  expect(dialog.textContent).toContain('Visited');
  expect(control('resume').textContent).toContain('Village');
  control('resume').click();
  rail = arrive(depart(setSignal(rail, true)));
  expect(journeyResult(rail)).toBe('Journey complete! 10 minutes to spare.');
  open();
  expect(result()).toBe(journeyResult(rail));
  control('repeat').click();
  expect(result()).toContain('15 + 15 = 30 minutes');
  control('begin').click();
  expect(rail.itinerary).toMatchObject({
    origin: 'village',
    stops: ['farm', 'village'],
    next: 0,
    elapsed: 0,
  });
});

it('uses the project’s child-facing language and keeps the time aim optional', () => {
  expect(lintCatalogue(railwayJourneysStrings)).toEqual([]);
  const save = vi.fn();
  journeyBook(document.body, audio, freshRailway, save, () => {})();
  const dialog = document.querySelector<HTMLDialogElement>('.journey-book')!;
  dialog.querySelector<HTMLButtonElement>('[data-book-control="map-village"]')!.click();
  dialog.querySelector<HTMLButtonElement>('[data-book-control="begin"]')!.click();
  expect(save.mock.lastCall?.[0].itinerary?.goal).toBeUndefined();
});
