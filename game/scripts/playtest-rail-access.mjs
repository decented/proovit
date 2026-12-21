/** Run against the local dev server with node scripts/playtest-rail-access.mjs.
 * A fresh keeper uses the village and railway through the keyboard at 320px,
 * with the largest text, stronger colours, and software-only map controls.
 * Saved data is read to verify UI actions. The test never writes to storage.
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
const destination = page.locator('[data-destination="railway-island"]');
const railway = page.locator('.local-railway');
const village = page.locator('.vs-page');
const position = railway.locator('.rail-position');
const controls = railway.locator('.rail-controls');
const railControl = (key) => controls.locator('[data-rail-control="' + key + '"]');
const panel = (key) => railway.locator('.rail-nav [data-rail-control="' + key + '"]');
const place = (key) => village.locator('[data-key="village.' + key + '"]');
const ledger = village.locator('.vs-ledger');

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

async function readSave() {
  return page.evaluate(async () => {
    const read = (request) =>
      new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const db = await read(indexedDB.open('little-acres'));
    try {
      const tx = db.transaction(['meta', 'evidence']);
      const [rows, evidence] = await Promise.all(
        ['meta', 'evidence'].map((name) => read(tx.objectStore(name).getAll())),
      );
      const log = rows.find((row) => row.key.startsWith('journey.'))?.current;
      return { railway: log?.railway, village: log?.village, evidence };
    } finally {
      db.close();
    }
  });
}

async function savedWhen(predicate) {
  const deadline = Date.now() + 10000;
  let state;
  do {
    state = await readSave();
    if (predicate(state)) return state;
    await new Promise((resolve) => setTimeout(resolve, 50));
  } while (Date.now() < deadline);
  assert.fail('Expected save did not reach the database: ' + JSON.stringify(state));
}

async function enterRailway() {
  await activate(destination);
  await railway.waitFor();
  await railway.locator('.rail-fallback').waitFor({ state: 'visible' });
}

async function reloadToWorlds() {
  await press('Places');
  await press('Keepers');
  await button('Choose a place').waitFor();
  await page.reload();
  await page.locator('.journey-atlas').waitFor();
  await page.locator('.high-contrast .journey').waitFor();
}

async function arriveAt(name) {
  // Reduced motion can complete the journey immediately. Wait for the actual
  // destination to be announced instead of depending on intermediate frames.
  await page.waitForFunction(
    (stop) => document.querySelector('.rail-position')?.textContent === 'At ' + stop,
    name,
  );
  assert.equal(await position.innerText(), 'At ' + name);
}

let where = 'village first with reading aids';
try {
  await page.goto(process.env.PLAYTEST_URL ?? 'http://127.0.0.1:5413/');
  await page.locator('.journey-atlas').waitFor();
  await press('Keepers');
  await button('Choose a place').waitFor();
  assert.equal(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), false);
  await press('Choose a place');
  const originalFontSize = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  await enlargeText(page, activate);
  const largeFontSize = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  assert.ok(parseFloat(largeFontSize) > parseFloat(originalFontSize));
  await press('The village');
  await village.waitFor();
  await checkLayout(page, where);
  assert.deepEqual((await readSave()).evidence, []);

  where = 'build a village helper using local supplies';
  await activate(place('parts'));
  await activate(place('parts.add'), 'Space');
  assert.match(await village.locator('.vs-status').innerText(), /One helper/);
  await activate(ledger.locator('summary'));
  assert.match(await ledger.innerText(), /From the village store · 1/);
  assert.match(await ledger.innerText(), /By train · 0/);
  await activate(place('remove'));
  assert.match(await village.locator('.vs-status').innerText(), /room for three helpers/);
  await activate(place('parts.add'));
  const initialVillage = (await savedWhen((s) => s.village?.displays.parts === 1)).village;
  await checkLayout(page, where);

  where = 'return to the atlas and find the railway';
  await press('Places');
  await enterRailway();
  await arriveAt('Railway depot');
  await checkLayout(page, where);

  where = 'choose a route on the non-WebGL map';
  await activate(railway.locator('[data-rail-control="fallback-farm"]'));
  assert.match(await controls.innerText(), /Route set for Little Acres/);
  assert.match(await controls.locator('.rail-signal').innerText(), /Stop[\s\S]*Little Acres/);
  assert.match(
    await controls.locator('[data-rail-control="stop.farm"]').innerText(),
    /35 min[\s\S]*Through Village/,
  );
  await checkLayout(page, where);

  where = 'look after the engine in the depot';
  await activate(panel('depot'));
  for (const task of ['water', 'oil', 'clean']) {
    await activate(railControl('care.' + task), 'Space');
    assert.equal(await railControl('care.' + task).isDisabled(), true);
  }
  assert.match(await controls.innerText(), /Engine ready for the next journey!/);
  await activate(railControl('paint.2'));
  assert.equal(await railControl('paint.2').getAttribute('aria-pressed'), 'true');
  await checkLayout(page, where);

  where = 'edit a scheduled service with the keyboard';
  await activate(panel('timetable'));
  const departure = controls.getByRole('combobox', { name: 'Departure for service 2', exact: true });
  const stop = controls.getByRole('combobox', { name: 'Stop for service 2', exact: true });
  assert.equal(await departure.inputValue(), '600');
  await activate(departure, 'ArrowDown');
  assert.equal(await departure.inputValue(), '660');
  await activate(stop, 'End');
  assert.equal(await stop.inputValue(), 'factory');
  await checkLayout(page, where);

  where = 'load two crates and prepare the scheduled service';
  await activate(panel('goods'));
  await activate(railControl('crates-2'), 'Space');
  assert.match(await controls.innerText(), /2 of 4 spaces/);
  await activate(railControl('load'));
  assert.match(await railway.locator('.rail-load').innerText(), /2 crates · Parts/);
  await activate(panel('timetable'));
  await activate(railControl('prepare-1'));
  assert.match(await controls.innerText(), /Leave 11:00 · Arrive 11:25/);
  assert.equal(await railControl('depart').count(), 0);
  await activate(railControl('signalClear'));
  assert.match(await controls.locator('.rail-signal').innerText(), /Clear/);
  await activate(railControl('signalStop'));
  assert.equal(await railControl('depart').count(), 0);
  assert.match(await controls.locator('.rail-signal').innerText(), /Stop/);
  await checkLayout(page, where);
  const pendingRailway = (await savedWhen((s) => s.railway?.service === 1 && s.railway.green === false))
    .railway;
  assert.deepEqual(pendingRailway.cargo, { kind: 'parts', count: 2 });
  assert.deepEqual(pendingRailway.care, ['water', 'oil', 'clean']);
  assert.equal(pendingRailway.caredFor, 1);
  assert.equal(pendingRailway.colour, 2);
  assert.deepEqual(pendingRailway.services[1], { time: 660, to: 'factory', done: false });

  where = 'reload locally with a prepared service and loaded wagon';
  await reloadToWorlds();
  await enterRailway();
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), largeFontSize);
  const restored = await readSave();
  assert.deepEqual(restored.railway, pendingRailway);
  assert.deepEqual(restored.village, initialVillage);
  assert.deepEqual(restored.evidence, []);
  await activate(panel('signals'));
  assert.match(await controls.locator('.rail-signal').innerText(), /Stop[\s\S]*Robot Factory/);
  await checkLayout(page, where);

  where = 'drive to the factory and unload the delivery';
  await activate(railControl('signalClear'), 'Space');
  await activate(railControl('depart'));
  await arriveAt('Robot Factory');
  await activate(panel('goods'));
  await activate(railControl('unload'));
  assert.match(await railway.locator('.rail-load').innerText(), /Wagon empty/);
  const delivered = (await savedWhen((s) => s.railway?.delivered.parts === 2)).railway;
  assert.equal(delivered.cargo, undefined);
  assert.equal(delivered.trips, 1);
  assert.equal(delivered.clock, 685);
  assert.equal(delivered.services[1].done, true);
  assert.deepEqual(delivered.care, []);
  await activate(panel('timetable'));
  assert.equal(await departure.isDisabled(), true);
  assert.match(await controls.locator('.rail-service').nth(1).innerText(), /Ran this service/);
  await checkLayout(page, where);

  where = 'carry passengers back to the village';
  await activate(panel('station'));
  await activate(railControl('passengers-2'));
  await activate(railControl('board'));
  assert.match(await railway.locator('.rail-load').innerText(), /2 on board · Village/);
  assert.match(await controls.locator('.rail-signal').innerText(), /Stop[\s\S]*Village/);
  await activate(railControl('signalClear'));
  await activate(railControl('depart'));
  await arriveAt('Village');
  await activate(panel('station'));
  await activate(railControl('alight'));
  await checkLayout(page, where);
  const finished = (await savedWhen((s) => s.railway?.passengers === 2)).railway;
  assert.equal(finished.tickets, undefined);
  assert.equal(finished.trips, 2);

  where = 'see railway contributions from the village and restore them after reload';
  await activate(railControl('visit'));
  await village.waitFor();
  await activate(place('parts'));
  assert.match(await village.locator('.vs-status').innerText(), /whole repair crew/);
  if (!(await ledger.evaluate((el) => el.open))) await activate(ledger.locator('summary'));
  assert.match(await ledger.innerText(), /By train · 2/);
  assert.match(await ledger.innerText(), /From the village store · 1/);
  assert.equal(await place('parts.add').isDisabled(), true);
  await checkLayout(page, where);
  await reloadToWorlds();
  await press('The village');
  await village.waitFor();
  await activate(place('parts'));
  if (!(await ledger.evaluate((el) => el.open))) await activate(ledger.locator('summary'));
  assert.match(await village.locator('.vs-status').innerText(), /whole repair crew/);
  assert.match(await ledger.innerText(), /By train · 2/);
  assert.match(await ledger.innerText(), /From the village store · 1/);
  await activate(place('travelMenu'));
  await activate(place('rail'));
  await railway.waitFor();
  await arriveAt('Village');
  const result = await readSave();
  assert.deepEqual(result.village, initialVillage);
  assert.deepEqual(result.railway, finished);
  assert.deepEqual(result.evidence, [], 'Free building and travel must not generate maths outcomes');
  assert.deepEqual(errors, []);
  await checkLayout(page, where);
  where = 'pack a seed order with reading aids after returning to the railway';
  await activate(panel('goods'));
  await activate(railControl('packOrder'));
  const sheet = page.locator('.freight-order');
  await sheet.locator('.fr-wagon').waitFor();
  await press('A clue');
  await press('Show me');
  const total = Number((await sheet.innerText()).match(/Load (\d+) parcels? altogether/)[1]);
  const limit = Number((await sheet.locator('.fr-guide').innerText()).match(/up to (\d+)/)[1]);
  await checkLayout(page, where);
  await page.screenshot({ path: '/tmp/freight-zoom.png' });
  assert.ok(await sheet.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'order must fit narrow screens');
  for (let i = 0; i < total; i++) {
    await activate(sheet.locator('[data-bay="' + Math.floor(i / limit) + '"]'), 'Space');
  }
  await page.screenshot({ path: '/tmp/freight-keyboard.png' });
  await press('Send this load');
  await sheet.locator('.journey-answer').waitFor();
  const assisted = await savedWhen(s => s.evidence.length === 1);
  assert.equal(assisted.evidence[0].support.workedSolutionShown, true);
  assert.equal(assisted.evidence[0].response.finalResponse, total);
  assert.equal(assisted.railway.cargo?.units ?? 0, total);
  await press('Carry on');
  assert.deepEqual(errors, []);
  console.log(
    '320px village and railway keyboard play: no WebGL, reading aids, care, timetable edits, signals, delivery, passengers, contributions and reloads',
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
    ).slice(-1800),
  );
  throw error;
} finally {
  await context.close();
  await browser.close();
}
