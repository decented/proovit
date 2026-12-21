import { launchPlaytest, chromeOptions } from './playtest-browser.mjs';
import { chromium } from 'playwright-core';
import { checkLayout } from './playtest-reading.mjs';
import assert from 'node:assert/strict';
const base = process.env.YARD_TEST_URL ?? process.env.PLAYTEST_URL ?? 'http://127.0.0.1:5413/';
const browser = await launchPlaytest(false, false);
async function farm(page) {
  return page.evaluate(async () => {
    const read = (r) =>
      new Promise((resolve, reject) => {
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    const db = await read(indexedDB.open('little-acres'));
    try {
      return (await read(db.transaction('worlds').objectStore('worlds').getAll()))[0]?.current;
    } finally {
      db.close();
    }
  });
}
try {
  const viewports = process.env.VALLEY_PHONE_ONLY || process.argv.includes('--phone-only') ? [true] : [false, true];
  for (const phone of viewports) {
    const page = await browser.newPage({
      viewport: phone ? { width: 360, height: 810 } : { width: 1280, height: 800 },
      hasTouch: phone,
      reducedMotion: phone ? 'reduce' : 'no-preference',
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(100000);
    const button = (name) => page.getByRole('button', { name, exact: true });
    const press = (b) => (phone ? b.tap() : b.click());
    async function resumeFarm() {
      const jobs = button('Not now');
      await jobs.or(button('Farm menu')).first().waitFor();
      if (await jobs.isVisible()) await press(jobs);
      await button('Farm menu').waitFor();
    }
    const hit = (name) => press(button(name));
    const place = (id) => page.locator('.potter [data-land-target="' + id + '"]');
    async function home() {
      await place('factory').waitFor();
      assert.equal(await page.locator('.potter [data-land-target]:visible').count(), 8);
      await checkLayout(page, 'Countryside');
      const boxes = await page
        .locator('.potter [data-land-target]:visible')
        .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
      for (const [i, box] of boxes.entries()) {
        assert.ok(
          box.left >= -1 &&
            box.top >= 0 &&
            box.right <= page.viewportSize().width + 1 &&
            box.bottom <= page.viewportSize().height,
        );
        for (const other of boxes.slice(i + 1))
          assert.ok(
            box.right <= other.left ||
              other.right <= box.left ||
              box.bottom <= other.top ||
              other.bottom <= box.top,
            'Overlapping stops',
          );
      }
    }
    try {
      await page.goto(base);
      if (process.env.YARD_TEST_URL) {
        await page.waitForFunction(() => !!navigator.serviceWorker.controller);
        await page.context().setOffline(true);
      }
      await home();
      await hit('Keepers');
      await page.locator('input').first().fill('Lark');
      await hit('Straight into play');
      await home();
      await page.screenshot({ path: '/tmp/country-home-' + phone + '.png' });
      assert.equal(await farm(page), undefined);
      for (const id of ['builders-yard','wildwood','power-planet','moon-base']) {
        if(phone)await place(id).tap();else await place(id).press('Enter');
        await page.locator('.place-scene canvas').waitFor();
        await checkLayout(page,id);
        await hit('Actions');
        await page.locator('dialog[open] [data-action]').first().waitFor();
        await hit('Back to play');
        await hit('Zoom out');
        await home();
      }
      for (const id of ['village', 'depot', 'factory']) {
        if (phone) await place(id).tap();
        else await place(id).press('Enter');
        if (id === 'village') {
          await page.locator('.vs-land canvas').waitFor();
          const villagePlace = (id) => press(page.locator('.vs-land [data-land-target="' + id + '"]'));
          await page.locator('.vs-land [data-land-target="seeds"]').waitFor();
          assert.equal(await page.locator('.vs-land [data-land-target]:visible').count(), 4);
          const pins = await page.locator('.vs-land [data-land-target]:visible').evaluateAll(els => els.map(el => el.getBoundingClientRect().toJSON()));
          const intro = await page.locator('.vs-intro').boundingBox();
          for (const pin of pins) assert.ok(pin.bottom <= intro.y, 'Village place behind the hint');
          for (const [i, box] of pins.entries()) for (const other of pins.slice(i + 1))
            assert.ok(box.right <= other.left || other.right <= box.left || box.bottom <= other.top || other.bottom <= box.top, 'Overlapping village places');
          assert.equal(await page.locator('.vs-fallback-actions').isVisible(), false);
          const sceneBox = await page.locator('.vs-land').boundingBox();
          assert.ok(sceneBox.width >= page.viewportSize().width - 1 && sceneBox.height >= page.viewportSize().height - 1);
          await checkLayout(page, 'Village square');
          await page.screenshot({ path: '/tmp/village-square-' + phone + '.png' });
          const move = (action) => press(page.locator('[data-project-action="' + action + '"]'));
          // At 360 x 810 reduced motion, the gardener waits just below the beds.
          if (phone) await page.touchscreen.tap(90, 332);
          else await villagePlace('seeds');
          await hit('Help with an order');
          for (const bed of [0, 0, 0, 0, 1, 1]) await move('give-' + bed);
          await move('submit');
          await page.getByText(/Bed 1 has more than Bed 2/).waitFor();
          await move('take-0');
          await move('give-1');
          await move('submit');
          await move('view');
          await page.getByText(/Two beds are growing/).waitFor();
          await checkLayout(page, 'Village garden');
          await page.screenshot({ path: '/tmp/village-maths-' + phone + '.png' });
          await hit('Zoom out');
          await home();
          await page.reload();
          await home();
          await press(place('village'));
          await villagePlace('seeds');
          await page.getByText(/Two beds are growing/).waitFor();
          await hit('Help with an order');
          await move('next');
          await page.getByText(/Share 6 bean seeds equally between 3 garden beds/).waitFor();
          await page.getByText(/Try one in each place/).waitFor();
          await checkLayout(page, 'Return to garden');
          const festival = () => villagePlace('festival');
          const flag = (id) => press(page.locator('[data-festival-action="' + id + '"]'));
          await hit('Village square');
          await festival();
          await flag('colour-blue');
          await flag('check');
          await page
            .locator('.vs-festival .vs-project-feedback')
            .filter({ hasText: /hooks 5 and 1/ })
            .waitFor();
          for (let i = 0; i < 4; i++) {
            await flag('colour-red');
            await flag('colour-blue');
          }
          await flag('check');
          await flag('design');
          await flag('hook-1');
          await flag('colour-gold');
          await checkLayout(page, 'Custom bunting');
          await hit('Zoom out');
          await home();
          await page.reload();
          await home();
          await press(place('village'));
          await festival();
          await flag('design');
          assert.match(
            await page.locator('[data-festival-action="hook-1"]').getAttribute('aria-label'),
            /Gold fishtail/,
          );
          await flag('pattern');
          await flag('next');
          await checkLayout(page, 'New festival pattern');
        } else await page.locator('.potter-action').waitFor();
        await hit('Zoom out');
        await home();
      }
      assert.equal(await farm(page), undefined);
      await press(place('farm'));
      await button("I'll look round myself").press('Enter');
      await button('Go on').press('Enter');
      await hit('Zoom out');
      await home();
      console.log('Returning to the farm through the countryside');
      const first = await farm(page);
      assert.ok(first.dayState);
      await page.reload();
      await home();
      await press(place('farm'));
      await resumeFarm();
      await page.waitForTimeout(850);
      await page.screenshot({path:'/tmp/valley-farm-'+phone+'.png'});
      const garden = page.getByRole('dialog',{name:'Market garden'});
      for (const name of ['Today’s jobs','Market garden','Try a layout','Water the bed','Look for pods','Family · 2 baskets','Take to market']) await hit(name);
      await garden.locator('input').fill('8');
      await hit('Send baskets');
      await hit('Save one bean to plant');
      await hit('Save a flower for seed');
      await hit('Share between two homes');
      await hit('Swap the extras');
      await page.screenshot({path:'/tmp/valley-split-'+phone+'.png'});
      await hit('Send both shares');
      await hit('Plant another bed');
      await press(garden.locator('.la-overlay__exit'));
      await garden.waitFor({state:'detached'});
      await resumeFarm();
      await hit('Farm menu');
      await hit('Choose a place');
      await home();
      const again = await farm(page);
      assert.ok(again.garden.neighbourGrowing);
      assert.equal(again.garden.deliveries.neighbour.beans,7);
      assert.equal(again.garden.deliveries.pantry.beans,6);
      assert.equal(again.dayState.dayNumber, first.dayState.dayNumber);
      assert.equal(again.profileId, first.profileId);
      assert.equal(again.wallet.balanceMinor, first.wallet.balanceMinor);
      await hit('Keepers');
      await page.getByText('Lark', { exact: true }).first().waitFor();
      if (!phone) {
        for (const [id, label] of [
          ['robot-factory', 'Robot Factory'],
          ['railway-island', 'The Railway'],
          ['little-acres', 'Little Acres'],
        ]) {
          await page.goto(base + '?world=' + id);
          await hit('Visit ' + label);
          if (id === 'little-acres') await resumeFarm();
          else await page.locator('.potter-action').waitFor();
        }
      }
      assert.deepEqual(errors, []);
      console.log(phone ? 'Touch' : 'Desktop', 'all eight places and back, farm saved, keeper restored');
    } catch (e) {
      console.error(errors, (await page.locator('body').innerText()).slice(0, 800));
      await page.screenshot({ path: '/tmp/home-fail.png' });
      throw e;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
const basic = await chromium.launch(chromeOptions(['--disable-webgl']));
try {
  const page = await basic.newPage({ viewport: { width: 320, height: 740 } });
  await page.goto(base);
  await page.locator('.journey-atlas').waitFor();
  await page.getByRole('button', { name: 'Keepers' }).press('Enter');
  await page.locator('input').first().fill('Fern');
  await page.getByRole('button', { name: 'Straight into play' }).press('Enter');
  await page.locator('.journey-atlas').waitFor();
  for(const id of ['builders-yard','wildwood','power-planet','moon-base']){
    await page.locator('button[data-place="'+id+'"]').press('Enter');
    await page.locator('.place-fallback [data-action]').first().waitFor();
    await page.getByRole('button',{name:'Zoom out'}).press('Enter');
    await page.locator('.journey-atlas').waitFor();
  }
  await page.locator('[data-destination="robot-factory"]').press('Enter');
  await page.locator('.rf-yard-details').waitFor();
  await checkLayout(page, 'Non-WebGL chooser and tools');
  console.log('No WebGL keyboard fallback passed');
} finally {
  await basic.close();
}
