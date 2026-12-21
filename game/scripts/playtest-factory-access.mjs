/** Run against the local dev server with node scripts/playtest-factory-access.mjs.
 * A new keeper visits Robot Factory first, using the keyboard at 320px with
 * reading aids enabled and WebGL unavailable. Only the UI writes saved data.
 */
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { chromeOptions } from './playtest-browser.mjs';
import { checkLayout, enlargeText } from './playtest-reading.mjs';

const browser = await chromium.launch(chromeOptions(['--disable-webgl']));
const context = await browser.newContext({ viewport: { width: 320, height: 820 }, reducedMotion: 'reduce' });
const page = await context.newPage();
page.setDefaultTimeout(15000);
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const button = (name) => page.getByRole('button', { name, exact: true });
const destination = page.locator('[data-destination="robot-factory"]');
const bench = page.locator('.rf-bench');
const status = page.locator('.rf-yard .rf-status');

// Traverse the actual tab order even when a control is replaced after a move.
async function activate(target, key = 'Enter') {
  await target.waitFor({ state: 'visible' });
  const limit = (await page.locator('button,input,select,textarea,summary,a[href],[tabindex]').count()) + 3;
  for (let i = 0; i < limit; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) {
      await page.keyboard.press(key);
      return;
    }
    await page.keyboard.press('Tab');
  }
  assert.fail('Unreachable by Tab: ' + target);
}

const press = (name) => activate(button(name));
const move = (name) => () => activate(button(name), 'Space');

async function saved() {
  return page.evaluate(async () => {
    const read = (request) =>
      new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const db = await read(indexedDB.open('little-acres'));
    try {
      const tx = db.transaction(['meta', 'evidence', 'items']);
      const [rows, evidence, items] = await Promise.all(
        ['meta', 'evidence', 'items'].map((name) => read(tx.objectStore(name).getAll())),
      );
      const log = rows.find((row) => row.key.startsWith('journey.'))?.current;
      const item = items.find((item) => item.cueItemId === evidence.at(-1)?.task.cueItemId);
      return {
        factory: log?.worlds['robot-factory'],
        yard: log?.workshop?.yard,
        evidence,
        outcome: item?.recentOutcomes.at(-1),
      };
    } finally {
      db.close();
    }
  });
}

// Choose keyboard-operated physical moves according to the generated prompt.
// Reading the draft lets this playthrough work for any supported relation.
function movesFor({ relation, variables: v }) {
  const repeat = (count, ...steps) => {
    assert.ok(Number.isInteger(count) && count > 0 && count <= 20, 'Unexpected move count ' + count);
    return Array.from({ length: count }, () => steps).flat();
  };
  switch (relation) {
    case 'equal-sharing':
      return repeat(v.perGroup, move('One in every tray'));
    case 'grouping':
      return repeat(v.groups, move('Fill the tray'), move('Pack this tray'));
    case 'equal-groups':
      return repeat(v.groups, () =>
        activate(
          bench
            .locator('button:enabled')
            .filter({ hasText: /^Tray / })
            .first(),
          'Space',
        ),
      );
    case 'subtraction':
      return repeat(v.taken, move('Take one'));
    default:
      return repeat(v.missing ?? v.b ?? v.total, move('Add one'));
  }
}

async function enterFactory() {
  await press('Choose a place');
  await activate(destination);
  await status.waitFor();
}

let where = 'factory first';
try {
  await page.goto('http://127.0.0.1:5413/');
  await button('Choose a place').waitFor();
  assert.equal(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), false);
  await press('Choose a place');
  const originalFontSize = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  await enlargeText(page, activate);
  const largeFontSize = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  assert.ok(parseFloat(largeFontSize) > parseFloat(originalFontSize));
  await activate(destination);
  await status.waitFor();
  await checkLayout(page, where);
  assert.deepEqual((await saved()).evidence, []);

  where = 'start a hands-on tray';
  await press('Sort a tray');
  await bench.waitFor();
  await checkLayout(page, where);
  const draft = (await saved()).factory.active;
  assert.equal(draft.missionId, 'bolt');
  const steps = movesFor(draft);
  await steps[0]();
  await press('Save for later');
  await page.locator('.journey-invite button').waitFor();
  const partial = await saved();
  assert.equal(partial.factory.active.pieces.length, 1);
  assert.deepEqual(partial.factory.active.modes, ['keyboard']);
  assert.deepEqual(partial.evidence, []);

  where = 'reload with a paused tray';
  await press('Places');
  await press('Keepers');
  await button('Choose a place').waitFor();
  await page.reload();
  await enterFactory();
  await page.locator('.high-contrast .journey').waitFor();
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), largeFontSize);
  await activate(page.locator('.journey-invite button').first());
  await bench.waitFor();
  await checkLayout(page, where);
  assert.deepEqual((await saved()).factory.active, partial.factory.active);
  assert.ok(await button('Undo').isEnabled(), 'The restored move must remain undoable');
  await press('Undo');
  assert.ok(await button('Undo').isDisabled());

  where = 'complete the physical arrangement';
  for (const step of steps) await step();
  assert.equal(await page.locator('.journey-typed input').inputValue(), '');
  await checkLayout(page, where);
  await activate(bench.locator('.rf-commit'));
  await page.locator('.journey-answer').waitFor();
  const completed = await saved();
  const { relation, variables: v } = draft;
  const answer =
    relation === 'grouping'
      ? v.groups
      : relation === 'equal-sharing'
        ? v.perGroup
        : (v.left ?? v.missing ?? v.total);
  assert.equal(completed.evidence.length, 1);
  const record = completed.evidence[0];
  assert.equal(record.task.worldId, 'robot-factory');
  assert.equal(record.task.equivalenceKey, draft.equivalenceKey);
  assert.equal(record.task.interactionDemand, 'tap');
  assert.equal(record.response.firstResponse, answer);
  assert.equal(record.response.finalResponse, answer);
  assert.equal(record.response.correct, true);
  assert.equal(record.response.scored, true);
  assert.equal(record.response.evidenceCredit, 1);
  assert.deepEqual(record.response.strategyObservations, ['arrange-' + relation]);
  assert.equal(record.support.usedManipulative, true);
  assert.equal(record.support.assistLevel, 0);
  assert.equal(record.support.workedSolutionShown, false);
  assert.equal(record.interaction.undoCount, 1);
  assert.equal(record.interaction.latency.interrupted, true);
  assert.equal(completed.outcome.independent, true);
  assert.equal(completed.factory.active, undefined);
  assert.equal(completed.factory.visits.bolt, 1);

  where = 'build and operate a windmill without another maths outcome';
  await activate(page.locator('.journey-tools button'));
  await status.waitFor();
  assert.match(await status.innerText(), /Carrying Bolts/);
  assert.match(await page.locator('[data-mission="bolt"]').getAttribute('class'), /is-visited/);
  await press('Windmill');
  await press('Fit this part');
  for (const part of ['Find gears', 'Find lights']) {
    await press(part);
    await press('Load a spare');
    await press('Windmill');
    await press('Fit this part');
  }
  assert.match(await status.innerText(), /Running/);
  await press('Pause machine');
  assert.match(await status.innerText(), /Ready to start/);
  await press('Start machine');
  where = 'use mill power for a light trail with the keyboard';
  await press('Light trail');
  await page.locator('.lt-cell').first().waitFor();
  await checkLayout(page, where);
  for (const id of [0, 4, 9]) await activate(page.locator('[data-tile="' + id + '"]'));
  await press('Drive');
  await page.getByText(/All stars lit in 6 steps/).waitFor();
  await page.screenshot({ path: '/tmp/yard-keyboard-lights.png' });
  await press('Back to yard');
  assert.match(await status.innerText(), /Running/);
  await checkLayout(page, where);
  await press('Places');
  await press('Keepers');
  await button('Choose a place').waitFor();
  await page.reload();
  await enterFactory();
  assert.match(await status.innerText(), /Running/);
  const finished = await saved();
  assert.deepEqual(finished.yard.lights.lit, [5, 0, 1, 2, 3, 4, 9]);
  assert.deepEqual(finished.yard.installed.mill, ['bolt', 'cog', 'lamp']);
  assert.deepEqual(finished.evidence, completed.evidence);
  assert.equal(finished.factory.completed, 1);
  assert.deepEqual(errors, []);
  console.log(
    'Factory-first 320px keyboard play: reading aids, no WebGL, paused physical tray, one evidence outcome, free building persisted',
  );
} catch (error) {
  console.error(
    where,
    errors,
    (
      await page
        .locator('body')
        .innerText()
        .catch(() => '')
    ).slice(-1000),
  );
  throw error;
} finally {
  await context.close();
  await browser.close();
}
