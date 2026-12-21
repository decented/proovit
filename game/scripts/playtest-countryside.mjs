import { launchPlaytest } from './playtest-browser.mjs';
import { checkLayout } from './playtest-reading.mjs';
import { openDestinationTools } from './playtest-workflows.mjs';
import assert from 'node:assert/strict';
const browser = await launchPlaytest(false, false);
async function records(page, store = 'meta') {
  return page.evaluate(async (name) => {
    const wait = (req) =>
      new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    const db = await wait(indexedDB.open('little-acres'));
    try {
      return await wait(db.transaction(name).objectStore(name).getAll());
    } finally {
      db.close();
    }
  }, store);
}
async function saved(page) {
  return (await records(page)).find((r) => r.key.startsWith('journey.'))?.current;
}
try {
  for (const phone of [false, true]) {
    const page = await browser.newPage({
      viewport: phone ? { width: 360, height: 820 } : { width: 1360, height: 880 },
      hasTouch: phone,
      reducedMotion: phone ? 'reduce' : 'no-preference',
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(45000);
    let step = 'open';
    const press = (b) => (phone ? b.tap() : b.click());
    const click = (name) => press(page.getByRole('button', { name, exact: true }));
    const nav = (id) => press(page.locator('.rail-nav [data-rail-control="' + id + '"]'));
    const control = (id) => press(page.locator('.rail-controls [data-rail-control="' + id + '"]'));
    const village = async (id) => {
      if (id === 'rail') await press(page.locator('.vs-page [data-key="village.travelMenu"]'));
      await press(page.locator('.vs-page [data-key="village.' + id + '"]'));
    };
    const rail = async () => {
      await click('Choose a place');
      await press(page.locator('[data-destination="railway-island"]'));
      await openDestinationTools(page, 'railway-island', press);
      await page.locator('.rail-world canvas').waitFor();
    };
    const stop = async (name) => {
      await page.waitForFunction(
        (n) => document.querySelector('.rail-position')?.textContent === 'At ' + n,
        name,
      );
    };
    const shot = async (label) => {
      await checkLayout(page, label);
      await page.locator('.journey').evaluate((e) => (e.scrollTop = 0));
      await page.screenshot({ path: '/tmp/proovit-' + label + '-' + phone + '.png' });
    };
    const drive = async (name) => {
      await nav('signals');
      await control('signalClear');
      await control('depart');
      await stop(name);
    };
    try {
      await page.goto(process.env.YARD_TEST_URL ?? process.env.PLAYTEST_URL ?? 'http://127.0.0.1:5413/');
      if (process.env.YARD_TEST_URL) {
        await page.waitForFunction(() => !!navigator.serviceWorker.controller);
        await page.context().setOffline(true);
      }
      await click('Keepers');
      await page.locator('input').first().fill('Sage');
      await rail();
      await shot('map');
      step = 'prepare engine';
      await nav('depot');
      for (const task of ['water', 'oil', 'clean']) await control('care.' + task);
      await control('paint.1');
      await shot('engine');
      await nav('timetable');
      await page.locator('[data-rail-control="time-0"]').selectOption({ label: '09:00' });
      await nav('goods');
      await control('crates-2');
      await control('load');
      await nav('signals');
      await control('signalClear');
      await control('depart');
      step = 'interrupt train';
      if (!phone) {
        await page.locator('[data-rail-control="finishJourney"]').waitFor();
        await page.screenshot({ path: '/tmp/proovit-moving.png' });
        await page.reload();
        await rail();
      }
      await stop('Robot Factory');
      await nav('goods');
      await control('unload');
      await nav('station');
      await control('visit');
      await openDestinationTools(page, 'robot-factory', press);
      await page.locator('.rf-yard-view canvas').waitFor();
      await click('Take a railway spare');
      await page.getByText(/Carrying Bolts/).waitFor();
      step = 'village from factory';
      await click('The village');
      await page.locator('.vs-land canvas').waitFor();
      await shot('square');
      await village('parts');
      assert.match(await page.locator('.vs-status').innerText(), /Two helpers/);
      await village('parts.add');
      await shot('helpers');
      await village('rail');
      await openDestinationTools(page, 'railway-island', press);
      await page.locator('.rail-world canvas').waitFor();
      await nav('station');
      await control('board');
      await drive('Village');
      await control('alight');
      await nav('goods');
      await control('crates-1');
      await control('load');
      step = 'farm delivery';
      await drive('Little Acres');
      await control('unload');
      await control('crates-2');
      await control('load');
      await nav('station');
      await control('visit');
      await click("I'll look round myself");
      await page.getByRole('button', { name: 'Go on', exact: true }).press('Enter');
      await click('Farm menu');
      await click('Market garden');
      await click('Plant beans from the train');
      await click('Back');
      await click('The village');
      await page.locator('.vs-land canvas').waitFor();
      await village('rail');
      await openDestinationTools(page, 'railway-island', press);
      await page.locator('.rail-world canvas').waitFor();
      step = 'market delivery';
      await drive('Village');
      await control('unload');
      await nav('station');
      await control('visit');
      await village('produce');
      await page.locator('.vs-land canvas').waitFor();
      await shot('market');
      await village('rail');
      await openDestinationTools(page, 'railway-island', press);
      await page.locator('.rail-world canvas').waitFor();
      step = 'maths';
      await press(page.locator('[data-mission="harbour"]'));
      await page.locator('.journey-typed input').waitFor();
      const { relation, variables: v } = (await saved(page)).worlds['railway-island'].active;
      const answer =
        relation === 'grouping'
          ? v.groups
          : relation === 'equal-sharing'
            ? v.perGroup
            : (v.left ?? v.missing ?? v.total);
      await page.locator('.journey-typed input').fill(String(answer));
      await page.locator('.journey-typed button').click();
      await page.locator('.journey-answer').waitFor();
      await page.locator('.journey-tools button').click();
      await page.locator('.rail-world canvas').waitFor();
      await click('Places');
      await page.reload();
      await rail();
      const log = await saved(page);
      assert.deepEqual(log.railway.delivered, { parts: 2, seeds: 1, produce: 2 });
      assert.equal(log.railway.passengers, 4);
      assert.equal(log.railway.trips, 4);
      assert.equal(log.railway.colour, 1);
      assert.equal(log.railway.services[0].time, 540);
      assert.equal(log.village.displays.parts, 1);
      assert.equal(log.workshop.yard.cargo, 'bolt');
      assert.equal(log.worlds['railway-island'].visits.harbour, 1);
      assert.equal((await records(page, 'evidence')).length, 1);
      assert.ok((await records(page, 'worlds'))[0].current.garden.bed.includes('beans'));
      assert.deepEqual(errors, []);
      console.log(
        phone ? 'Touch' : 'Desktop',
        'all train deliveries, travel, village, farm, factory, maths and reload passed',
      );
    } catch (e) {
      console.error(step, errors, (await page.locator('body').innerText()).slice(0, 900));
      await page.screenshot({ path: '/tmp/proovit-failed.png' });
      throw e;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
