/** node scripts/playtest-boards.mjs [--dev] [--phone]
 * Visit every non-farm project with a keyboard. Only the UI writes.
 * --phone uses only touch, including the step controls beside sliders.
 * --no-3d prevents the browser from creating WebGL contexts.
 * Without --dev, use the already packaged site and go offline after install. */
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { chromeOptions } from './playtest-browser.mjs';
import { preview } from 'vite';
import { checkLayout, enlargeText } from './playtest-reading.mjs';
import { openDestinationTools } from './playtest-workflows.mjs';

const large = process.argv.includes('--large');
const no3d = process.argv.includes('--no-3d');
const dev = process.argv.includes('--dev');
const phone = process.argv.includes('--phone');
const root = fileURLToPath(new URL('../', import.meta.url));
const server = dev ? null : await preview({ root, build: { outDir: 'dist-site' }, preview: { host: '127.0.0.1', port: 0 } });
const origin = dev ? 'http://127.0.0.1:5413/' : 'http://127.0.0.1:' + server.httpServer.address().port + '/play/';
const browser = await chromium.launch(chromeOptions(no3d ? ['--disable-webgl'] : []));
const context = await browser.newContext({
  viewport: { width: large ? 320 : phone ? 360 : 960, height: 800 }, hasTouch: phone, isMobile: phone, reducedMotion: 'reduce',
});
const page = await context.newPage();
const errors = [];
// Listen to the page across reloads. The service worker separately
// downloads every world to make the complete installation available.
const farmAssets = [];
if (no3d && !dev) page.on('request', request => {
  const path = new URL(request.url()).pathname;
  if (/\/(three|farm-models|keeper-models|world)-[^/]+\.js$/.test(path)) farmAssets.push(path);
});
page.setDefaultTimeout(12000);
page.on('pageerror', error => errors.push(error.message));
const board = page.locator('.journey-stage > :first-child');
const button = name => page.getByRole('button', { name, exact: true });
const card = id => page.locator(`[data-destination="${id}"]`);
const mission = id => page.locator(`[data-mission="${id}"]`);
const commit = board.locator('.sb-commit, .da-commit, .ri-go, .dx-commit, .mh-main, .rf-commit');
// Sending a key directly to a locator can focus an unreachable button.
// Traverse the real tab order, including after a board repaints its tools.
async function pressKey(target, key) {
  await target.waitFor();
  const limit = await page.locator('button,input,select,textarea,summary,a[href],[tabindex]').count() + 3;
  for (let i = 0; i < limit; i++) {
    if (await target.evaluate(el => el === document.activeElement)) {
      await page.keyboard.press(key);
      return;
    }
    await page.keyboard.press('Tab');
  }
  assert.fail('Unreachable by Tab: ' + target);
}
const activate = target => phone ? target.tap() : pressKey(target, 'Enter');

async function saved() {
  return page.evaluate(async () => {
    const wait = request => new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const db = await wait(indexedDB.open('little-acres'));
    try {
      const stores = ['meta', 'evidence', 'items'];
      const tx = db.transaction(stores);
      const [rows, evidence, items] = await Promise.all(stores.map(name => wait(tx.objectStore(name).getAll())));
      const last = items.find(item => item.cueItemId === evidence.at(-1)?.task.cueItemId);
      return { worlds: rows.find(row => row.key.startsWith('journey.'))?.current.worlds,
        evidence, outcome: last?.recentOutcomes.at(-1) };
    } finally { db.close(); }
  });
}

// Match each physical tool to the givens. The game can replace a control
// after every move, so locate the next available object afresh.
async function arrange(world, { missionId: id, relation, variables: v }) {
  const act = target => phone ? target.tap() : pressKey(target, 'Space');
  const slide = name => phone ? button(name).tap() : pressKey(board.getByRole('slider'), 'ArrowRight');
  const next = selector => act(board.locator(selector + '[aria-disabled=false]').first());
  async function repeat(n, step) {
    assert.ok(Number.isInteger(n) && n >= 0 && n <= 20, 'Invalid move count ' + n);
    for (let i = 0; i < n; i++) await step();
  }
  const loose = v.taken ?? v.missing ?? v.b ?? v.total;
  const sharing = relation === 'equal-sharing', grouping = relation === 'grouping', product = relation === 'equal-groups';
  switch (world) {
    case 'robot-factory':
      if (sharing) return repeat(v.perGroup, () => act(button('One in every tray')));
      if (grouping) return repeat(v.groups, async () => {
        await act(button('Fill the tray')); await act(button('Pack this tray'));
      });
      if (product) return repeat(v.groups, () => act(board.locator('button:enabled').filter({hasText:/^Tray /}).first()));
      return repeat(loose, () => act(button(relation === 'subtraction' ? 'Take one' : 'Add one')));
    case 'starbase':
      if (sharing) return repeat(v.perGroup, () => act(button('One each')));
      if (grouping) return repeat(v.groups, async () => {
        await act(button('Fill the rover')); await act(button('Drive to the lab'));
      });
      if (product || (id === 'array' && relation === 'addition')) return repeat(v.groups ?? 2, () => next('.sb-bank'));
      return repeat(loose, () => next('.sb-slot'));
    case 'dragon-academy':
      if (id === 'alchemy') return repeat(v.taken ?? v.total, () => next('.da-vial'));
      if (sharing) return repeat(v.perGroup, () => act(button('One plum in each')));
      if (grouping) return repeat(v.groups, async () => {
        await repeat(v.perGroup, () => next('[data-thread="1"]'));
        await next('[data-thread="-1"]');
      });
      return repeat(v.groups ?? loose, () => next(product ? '.da-seed' : '.da-unit'));
    case 'railway-island':
      await act(board.locator(`.ri-switch[data-control="${id}"]`));
      if (sharing) return repeat(v.perGroup, () => next('[data-control="each"]'));
      if (grouping) return repeat(v.groups, async () => {
        await next('[data-control="fill"]'); await next('[data-control="trip"]');
      });
      return repeat(v.groups ?? loose, () => next(product ? '.ri-bank' : '.ri-slot'));
    case 'dinosaur-expedition':
      if (id === 'dig') return repeat(loose, () => next('.dx-stone'));
      if (id === 'trail') return repeat(loose, () => slide('Forward'));
      if (id === 'survey') {
        for (const slider of await board.getByRole('slider').all()) {
          for (let i = 0; i < 25; i++) {
            const cue = await slider.getAttribute('aria-valuetext');
            if (cue === 'Lined up') break;
            if (phone) await button(cue).tap();
            else await pressKey(slider, cue.endsWith('right.') ? 'ArrowRight' : 'ArrowLeft');
          }
          assert.equal(await slider.getAttribute('aria-valuetext'), 'Lined up');
        }
        return;
      }
      if (id === 'lab') return repeat(loose, async () => {
        const fossil = await board.locator('.dx-under-lens').getAttribute('aria-label');
        const trace = ['Footprint', 'Burrow', 'Trackway'].includes(fossil);
        await act(board.getByRole('button', { name: trace ? /^Trace fossil/ : /^Body fossil/ }));
      });
      if (id === 'gallery' && (sharing || grouping))
        return repeat(sharing ? v.perGroup : v.groups, () => next('.dx-tools .dx-tool'));
      return repeat(v.groups ?? loose, async () => {
        const shape = await board.locator('.dx-hint .dx-piece').getAttribute('aria-label');
        await act(button(id === 'gallery' && shape === 'Bone cast' ? 'Bone' : shape));
      });
    case 'monster-hotel':
      if (id === 'reception') await act(button('Quiet room'));
      if (id === 'laundry') return repeat(v.taken ?? v.total, () => slide('Slide one along'));
      if (sharing) return repeat(v.perGroup, async () => {
        await act(button('Fill the pan')); await act(button('Serve the tables'));
      });
      if (id === 'breakfast') return repeat(loose, () => act(button('Flip one')));
      if (grouping) await repeat(v.groups, () => act(button('Add a table')));
      if (product || grouping) return repeat(v.perGroup, () => act(button(product ? 'Pump once' : 'One per table with room')));
      return repeat(loose, () => next('.mh-object'));
    default: assert.fail(world);
  }
}

async function resumeAndUndo() {
  const slot = board.locator('.sb-slot[aria-disabled=false]').first();
  await activate(slot);
  await activate(button('Save for later'));
  await activate(button('Places'));
  await page.reload();
  await activate(button('Choose a place'));
  await activate(card('starbase'));
  await activate(page.locator('.journey-invite button').first());
  await board.locator('.sb-slot[aria-pressed=true]').waitFor();
  const { worlds, evidence } = await saved();
  assert.equal(evidence.length, 0);
  assert.deepEqual(worlds.starbase.active.modes, [phone ? 'tapToPlace' : 'keyboard']);
  assert.equal(worlds.starbase.active.pieces.length, 1);
  await activate(button('Undo'));
  assert.equal(await board.locator('.sb-slot[aria-pressed=true]').count(), 0);
}

function checkEvidence(record, draft, world, seq) {
  const { task, support, response, interaction } = record;
  const { relation, variables: v } = draft;
  const answer = relation === 'grouping' ? v.groups : relation === 'equal-sharing' ? v.perGroup : v.left ?? v.missing ?? v.total;
  assert.equal(record.seq, seq);
  assert.equal(task.worldId, world);
  assert.equal(task.templateId, `${world}-${draft.missionId}-${relation}`);
  assert.equal(task.constructId, relation);
  assert.ok(task.mechanicId && task.mechanicId !== 'world-mission');
  assert.equal(task.equivalenceKey, draft.equivalenceKey);
  assert.equal(task.interactionDemand, 'tap');
  assert.equal(task.transferDistance, 'none');
  assert.equal(support.usedManipulative, true);
  assert.equal(support.assistLevel, 0);
  assert.equal(support.workedSolutionShown, false);
  assert.deepEqual(support.hints, []);
  assert.deepEqual(response.strategyObservations, ['arrange-' + relation]);
  assert.equal(response.completionState, 'completed');
  assert.equal(response.firstResponse, answer);
  assert.equal(response.finalResponse, answer);
  assert.equal(response.selfCorrected, false);
  assert.equal(response.correct, true);
  assert.equal(response.scored, true);
  assert.equal(response.evidenceCredit, 1);
  assert.equal(interaction.undoCount, seq === 0 ? 1 : 0);
  if (seq === 0) assert.equal(interaction.latency.interrupted, true);
  return relation === 'count' ? answer + ' altogether' : '= ' + answer;
}

let where = 'welcome';
try {
  await page.goto(origin);
  await button('Choose a place').waitFor();
  if (no3d) assert.equal(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), false);
  if (!dev) {
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await context.setOffline(true);
  }
  await activate(button('Choose a place'));
  await card('starbase').waitFor();
  if (large) await enlargeText(page, activate);
  const ids = (selector, key) => page.locator(selector).evaluateAll((nodes, prop) => nodes.map(node => node.dataset[prop]), key);
  const destinations = (await ids('[data-destination]', 'destination')).filter(id => id !== 'little-acres');
  let count = 0;
  for (const world of destinations) {
    await activate(card(world));
    await openDestinationTools(page, world, activate);
    await page.locator('.journey-mission').first().waitFor();
    const projects = await ids('[data-mission]', 'mission');
    for (const [i, id] of projects.entries()) {
      where = world + '/' + id;
      await activate(mission(id));
      await board.waitFor();
      await checkLayout(page, where);
      const draft = (await saved()).worlds[world].active;
      assert.equal(draft.missionId, id);
      where += ' ' + draft.relation + ' ' + JSON.stringify(draft.variables);
      if (!count) await resumeAndUndo();
      await arrange(world, draft);
      assert.equal(await page.locator('.journey-typed input').inputValue(), '');
      await checkLayout(page, where + ' ready');
      await activate(commit);
      await page.locator('.journey-answer').waitFor();
      const { worlds, evidence, outcome } = await saved();
      assert.equal(worlds[world].completed, i + 1);
      assert.equal(worlds[world].visits[id], 1);
      assert.equal(worlds[world].active, undefined);
      assert.equal(evidence.length, count + 1);
      assert.equal(outcome.independent, true);
      const suffix = checkEvidence(evidence.at(-1), draft, world, count++);
      assert.ok((await page.locator('.journey-answer').innerText()).endsWith(suffix));
      await activate(page.locator('.journey-tools button'));
      await page.locator('.journey-success').waitFor();
      assert.match(await mission(id).getAttribute('class'), /is-visited/);
    }
    await activate(button('Places'));
    console.log(world, projects.join(', '));
  }
  assert.ok(!destinations.includes('monster-hotel'));
  assert.equal(count, 21);
  const before = await saved();
  await page.reload();
  await activate(button('Choose a place'));
  await card('starbase').waitFor();
  const after = await saved();
  assert.deepEqual(after.evidence, before.evidence);
  for (const id of destinations) assert.deepEqual(after.worlds[id].visits, before.worlds[id].visits);

  // A repair is physical too, but cannot be an independent first try.
  where = 'repair on a return visit';
  await activate(card('starbase'));
  await activate(mission('launch'));
  await board.waitFor();
  const draft = (await saved()).worlds.starbase.active;
  await activate(commit);
  await page.locator('.journey-feedback').filter({ hasText: /\S/ }).waitFor();
  assert.equal((await saved()).evidence.length, count);
  await arrange('starbase', draft);
  await activate(commit);
  await page.locator('.journey-answer').waitFor();
  const repaired = await saved();
  assert.equal(repaired.evidence.length, count + 1);
  assert.equal(repaired.evidence.at(-1).response.selfCorrected, true);
  assert.equal(repaired.evidence.at(-1).support.usedManipulative, true);
  assert.equal(repaired.outcome.independent, false);
  assert.deepEqual(farmAssets, []);
  assert.deepEqual(errors, []);
  console.log(count, 'physical first-try completions persisted across reload, plus one separate repair');
} catch (error) {
  console.error(where, errors, (await page.locator('body').innerText().catch(() => '')).slice(0, 600));
  throw error;
} finally {
  await browser.close();
  await server?.close();
}
