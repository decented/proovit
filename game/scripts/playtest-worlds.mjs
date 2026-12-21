/** Disposable local browser profiles. Exercise the packaged map with the
 * network disabled and the UI as the only writer. */
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { launchPlaytest } from './playtest-browser.mjs';
import { preview } from 'vite';
import { checkLayout, enlargeText } from './playtest-reading.mjs';
import { backup, directions, openDestinationTools, practice, school } from './playtest-workflows.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const large = process.argv.includes('--large');
const dev = process.argv.includes('--dev');
const useFirefox = process.argv.includes('--firefox');
const server = dev ? null : await preview({ root, build: { outDir: 'dist-site' }, preview: { host: '127.0.0.1', port: 0 } });
const origin = dev ? 'http://127.0.0.1:5413/' : 'http://127.0.0.1:' + server.httpServer.address().port + '/play/';
const browser = await launchPlaytest(useFirefox, process.argv.includes('--gpu'));

async function read(page, store) {
  return page.evaluate(async name => {
    const wait = request => new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const db = await wait(indexedDB.open('little-acres'));
    try { return await wait(db.transaction(name).objectStore(name).getAll()); }
    finally { db.close(); }
  }, store);
}

const worlds = async page => (await read(page, 'meta')).find(row => row.key.startsWith('journey.'))?.current.worlds ?? {};
const farm = async page => (await read(page, 'worlds'))[0]?.current;
const active = async (page, id) => (await worlds(page))[id].active;

async function run(mode, width, height) {
  const touch = mode === 'first';
  const context = await browser.newContext({
    viewport: { width, height }, hasTouch: touch, isMobile: touch && !useFirefox,
    reducedMotion: touch ? 'reduce' : 'no-preference',
  });
  const page = await context.newPage();
  const errors = [];
  page.setDefaultTimeout(dev ? 12000 : 45000);
  page.on('pageerror', err => errors.push(err.message));
  const btn = name => page.getByRole('button', { name, exact: true });
  const press = target => touch ? target.tap() : target.click();
  const click = name => press(btn(name));
  const card = world => page.locator('[data-destination="' + world + '"]');
  const mission = id => page.locator('[data-mission="' + id + '"]');
  const scene = page.locator('.journey-scene');
  const job = page.locator('.journey-job');
  const typed = job.getByRole('textbox');
  const finish = async () => {
    await job.locator('.journey-answer').waitFor();
    await press(job.locator('.journey-tools button'));
    await scene.waitFor();
  };
  try {
    await page.goto(origin);
    await btn('Choose a place').waitFor();
    if (!dev) {
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      await context.setOffline(true);
    }
    await page.locator('input').first().fill('Robin');
    if (mode === 'first') {
      await click('Choose a place');
      await card('starbase').waitFor();
      if (large) await enlargeText(page);
      await checkLayout(page, 'World map');
      const ids = await page.locator('[data-destination]').evaluateAll(cards => cards.map(el => el.dataset.destination));
      assert.equal(new Set(ids).size, ids.length);
      assert.ok(ids.includes('little-acres'));
      const destinations = ids.filter(id => id !== 'little-acres');
      for (const world of destinations) {
        await press(card(world));
        await openDestinationTools(page, world, press);
        await scene.waitFor();
        await checkLayout(page, world);
        const places = await page.locator('[data-mission]').evaluateAll(buttons => buttons.map(el => el.dataset.mission));
        assert.ok(places.length >= 3, world);
        for (const [i, place] of places.entries()) {
          await press(mission(place));
          await job.waitFor();
          await checkLayout(page, world + '/' + place);
          const before = await active(page, world);
          if (i === 0) {
            await typed.fill('999');
            await click('Check');
            await click('A clue');
            await click('Save for later');
            await click('Places');
            await page.reload();
            await click('Choose a place');
            await press(card(world));
            await openDestinationTools(page, world, press);
            await press(page.locator('.journey-invite button').first());
            await job.waitFor();
            assert.equal(await typed.inputValue(), '999');
            const restored = await active(page, world);
            assert.equal(restored.seed, before.seed);
            assert.equal(restored.misses, 1);
            assert.equal(restored.hints.length, 1);
          }
          const answer = before.variables[{
            count: 'total', 'missing-part': 'missing', addition: 'total', subtraction: 'left',
            grouping: 'groups', 'equal-sharing': 'perGroup', 'equal-groups': 'total',
          }[before.relation]];
          assert.equal(typeof answer, 'number');
          await typed.fill(String(answer));
          await click('Check');
          await finish();
          const progress = (await worlds(page))[world];
          assert.equal(progress.visits[place], 1);
          assert.equal(progress.completed, i + 1);
          assert.equal(progress.active, undefined);
          const records = await read(page, 'evidence');
          const record = records.at(-1);
          assert.equal(record.task.worldId, world);
          assert.equal(record.response.firstResponse, i === 0 ? 999 : answer);
          assert.equal(record.support.hints.length, i === 0 ? 1 : 0);
          assert.equal(record.support.usedManipulative, false);
          assert.equal(record.task.equivalenceKey, before.equivalenceKey);
          assert.ok(record.task.atomIds.length, 'Credited atom in ' + place);
          assert.notEqual(record.task.transferDistance, 'cross-context');
        }
        await click('Places');
        console.log('Played ' + places.length + ' places in ' + world + ', including saved help and reload');
      }
      assert.equal((await read(page, 'worlds')).length, 0);
      const rows = await read(page, 'evidence');
      assert.deepEqual(rows.map(r => r.seq), rows.map((_, index) => index));
      assert.equal((await read(page, 'learners')).length, 1);
      assert.equal(Object.keys(await worlds(page)).length, destinations.length);
      await click('My scrapbook');
      await checkLayout(page, 'Scrapbook');
      assert.equal(await page.locator('.journey-print').count(), destinations.length);
      const heart = btn('Favourite place · Starbase');
      await press(heart);
      await page.waitForSelector('.journey-book-actions [aria-pressed=true]');
      await click('Places');
      await card('starbase').locator('.journey-favourite').waitFor();
      const cdp = useFirefox ? null : await context.newCDPSession(page);
      const listeners = async () => (await cdp?.send('Runtime.evaluate', {
        expression: 'getEventListeners(document).fullscreenchange?.length ?? 0',
        includeCommandLineAPI: true, returnByValue: true,
      }))?.result.value;
      const beforeSettings = await listeners();
      await click('Settings');
      await btn('Text size 1.5').waitFor();
      if (cdp) assert.equal(await listeners(), beforeSettings + 1);
      await click('Back');
      await card('starbase').locator('.journey-favourite').waitFor();
      if (cdp) {
        assert.equal(await listeners(), beforeSettings, 'Closed settings retained a document listener');
        await cdp.detach();
      }
      await click('Keepers');
      await click('New keeper');
      await page.locator('input').first().fill('Rae');
      await click('Choose a place');
      await card('starbase').waitFor();
      assert.equal(await page.locator('.journey-favourite').count(), 0);
      await click('My scrapbook');
      await page.locator('.journey-empty').waitFor();
      await click('Places');
      await press(card('starbase'));
      assert.equal(await page.locator('.journey-invite').count(), 0);
      assert.equal(await page.locator('.is-visited').count(), 0);
      console.log('One learner history, independent local projects, separate keepers');
    } else {
      await click('Grown-ups: choose practice first');
      for (const digit of '13791379') await click(digit);
      const table = page.getByRole('combobox', { name: 'Times table or number bonds' });
      await table.selectOption('9');
      await click('Practise this table on the farm');
      await page.getByRole('status').filter({ hasText: 'Robin is practising' }).waitFor();
      await click('Back');
      await click('Play');
      await click("I'll look round myself");
      await click('Go on');
      await click('Today’s jobs');
      const jobs = page.getByRole('table', { name: 'Today’s jobs' });
      await press(jobs.getByRole('button').first());
      const answer = page.locator('form.mg-answer input');
      await answer.fill('90');
      await answer.press('Enter');
      await btn('Save and finish for now').waitFor();
      await click('Not now');
      await click('Farm menu');
      await click('Choose a place');
      await card('starbase').waitFor();
      const before = await farm(page);
      const first = (await read(page,'evidence')).at(-1);
      assert.equal(first.task.worldId, 'little-acres');
      assert.equal(first.task.atomIds[0], 'mult.fact.9x10');
      assert.equal(first.response.firstResponse, 90);
      await press(card('starbase'));
      await click('Have a go');
      await job.waitFor();
      const solar = await active(page, 'starbase');
      assert.equal(solar.missionId, 'array');
      assert.equal(solar.equivalenceKey, first.task.equivalenceKey);
      const banks = page.locator('.sb-bank');
      assert.equal(await banks.count(), solar.variables.groups);
      await banks.first().press('Enter');
      await click('Save for later');
      await click('Places');
      await page.reload();
      await click('Choose a place');
      await press(card('starbase'));
      await press(page.locator('.journey-invite button').first());
      await job.waitFor();
      assert.equal(await banks.first().getAttribute('aria-pressed'), 'true');
      for (let i = 1; i < await banks.count(); i++) await banks.nth(i).press('Space');
      await click('Send power');
      await finish();
      await click('Places');
      const second = (await read(page,'evidence')).at(-1);
      assert.equal(second.task.probeSource.seq, first.seq);
      assert.equal(second.task.cueItemId, first.task.cueItemId);
      assert.equal(second.task.transferDistance, 'cross-context');
      assert.equal(second.response.firstResponse, 90);
      assert.equal(second.support.usedManipulative, true);
      assert.equal(second.selection.lowEvidentialWeight, true);
      assert.equal(second.selection.delayedRecallOpportunity, false);
      assert.deepEqual(await farm(page), before);
      const after = (await read(page,'items')).find(row => row.cueItemId === first.task.cueItemId);
      await click('My scrapbook');
      await page.locator('.journey-echo summary').first().click();
      const pair = await page.locator('.journey-echo[open]').innerText();
      assert.match(pair, /Little Acres/);
      assert.match(pair, /Starbase/);
      assert.match(pair, /= 90/);
      await click('Places');
      await press(card('little-acres'));
      await jobs.waitFor();
      assert.deepEqual((await farm(page)).dayState.chores, before.dayState.chores);
      assert.deepEqual((await farm(page)).wallet, before.wallet);
      assert.deepEqual((await read(page,'items')).find(row => row.cueItemId === first.task.cueItemId), after);
      await press(jobs.getByRole('button').first());
      await answer.waitFor();
      const next = (await farm(page)).dayState.resumePoint.taskInstance;
      assert.notEqual(next.instanceId, first.task.instanceId);
      await answer.fill(String(next.canonicalAnswer));
      await answer.press('Enter');
      await btn('Save and finish for now').waitFor();
      const third = (await read(page,'evidence')).at(-1);
      assert.equal(third.seq, second.seq + 1);
      assert.equal(third.task.worldId, 'little-acres');
      assert.equal((await worlds(page)).starbase.visits.array, 1);
      console.log('Farm to solar array and back, with the same keeper, review, wallet and day');
    }
    assert.deepEqual(errors, []);
  } catch (err) {
    console.error((await page.locator('body').innerText({ timeout: 1000 }).catch(() => '')).slice(0, 850));
    if (errors.length) console.error(errors);
    throw err;
  } finally { await context.close(); }
}

try {
  const modes = process.argv.filter(s => s.endsWith('-only'));
  const runMode = id => !modes.length || modes.includes('--' + id + '-only');
  if (runMode('links')) await directions(browser, origin, read);
  if (runMode('farm')) await run('farm', 1024, 768);
  if (runMode('map')) await run('first', large ? 320 : 360, 820);
  if (runMode('practice')) await practice(browser, origin, read);
  if (runMode('school')) await school(browser, origin, read);
  if (runMode('backup')) await backup(browser, origin, read);
} finally {
  await browser.close();
  await server?.close();
}
