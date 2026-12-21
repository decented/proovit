import { checkLayout } from './playtest-reading.mjs';
import { launchPlaytest } from './playtest-browser.mjs';
import { openDestinationTools } from './playtest-workflows.mjs';
import assert from 'node:assert/strict';

const browser = await launchPlaytest(false, false);
try {
  for (const phone of [false, true]) {
    const page = await browser.newPage({
      viewport: phone ? { width: 360, height: 820 } : { width: 1240, height: 900 },
      hasTouch: phone,
      reducedMotion: phone ? 'reduce' : 'no-preference',
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(35000);
    const click = async (name) => {
      const b = page.getByRole('button', { name, exact: true });
      if (phone) await b.tap();
      else await b.click();
    };
    const enter = async () => {
      await click('Choose a place');
      const press = target => phone ? target.tap() : target.click();
      await press(page.locator('[data-destination="robot-factory"]'));
      await openDestinationTools(page, 'robot-factory', press);
      await page.locator('.rf-yard-view canvas').waitFor();
    };
    await page.goto(process.env.YARD_TEST_URL ?? 'http://127.0.0.1:5413/');
    if (process.env.YARD_TEST_URL) {
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      await page.context().setOffline(true);
    }
    if (process.env.YARD_TEST_URL) await click('Keepers');
    await page.locator('input').first().fill('Robin');
    await enter();
    const status = page.locator('.rf-yard .rf-status');
    await page.screenshot({ path: '/tmp/first-' + phone + '.png' });
    await checkLayout(page, 'Factory yard');
    await click('Yard jobs');
    await click('Drive to Windmill');
    await click('Explore on my own');
    await click('Arrange yard');
    await click('Windmill');
    await click('Garden');
    await click('Bolts');
    await click('Gears');
    await click('Keep layout');
    const docks = page.locator('.rf-docks button');
    const expected = ['Garden', 'Railway', 'Windmill', 'Gears', 'Bolts', 'Lights'];
    assert.deepEqual(await docks.allTextContents(), expected);
    await click('Arrange yard');
    await click('Original layout');
    await click('Cancel changes');
    assert.deepEqual(await docks.allTextContents(), expected);
    await click('Sort a tray');
    const surface = page.locator('.rf-parts-surface canvas');
    await surface.waitFor();
    await checkLayout(page, 'Sorting a tray');
    await page.screenshot({ path: '/tmp/tray-' + phone + '.png' });
    const draft = await page.evaluate(async () => {
      const read = (req) =>
        new Promise((resolve, reject) => {
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
      const db = await read(indexedDB.open('little-acres'));
      const rows = await read(db.transaction('meta').objectStore('meta').getAll());
      db.close();
      return rows.find((row) => row.key.startsWith('journey.')).current.worlds['robot-factory'].active;
    });
    const { relation, variables: v } = draft;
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
    await page.locator('.rf-yard-view canvas').waitFor();
    assert.match(await status.innerText(), /Carrying Bolts/);
    const canvas = page.locator('.rf-yard-view canvas');
    const bounds = await canvas.boundingBox();
    await canvas.click({ position: { x: bounds.width * 0.82, y: bounds.height * 0.25 } });
    await click('Fit this part');
    assert.match(await status.innerText(), /Windmill/);
    await click('Repaint');
    await click('Find gears');
    await click('Load a spare');
    await click('Places');
    await page.reload();
    await enter();
    assert.match(await status.innerText(), /Carrying Gears/);
    assert.deepEqual(await docks.allTextContents(), expected);
    await click('Windmill');
    await click('Fit this part');
    await click('Find lights');
    await click('Load a spare');
    await click('Windmill');
    await click('Fit this part');
    assert.match(await status.innerText(), /Running/);
    await click('Pause machine');
    await click('Start machine');
    if (!phone) {
      for (const machine of ['Railway', 'Garden'])
        for (const part of ['Lights', 'Bolts', 'Gears']) {
          await click(part);
          await click('Load a spare');
          await click(machine);
          await click('Fit this part');
        }
    }
    if (!phone) {
      await click('Windmill');
      await click('Pack seeds');
      await click('Drive there');
      await click('Send by rail');
      await click('Drive there');
      await click('Grow plants');
      await click('Blossom');
      await click('Windmill');
      await click('Community projects');
      await page.locator('[data-project-focus="lamp-0"]').click();
      await click('In pairs');
      await click('Wind up the generator');
      await click('Visit Railway');
      await click('Places');
      await page.reload();
      await enter();
      await click('Community projects');
      await click('Hang the lanterns');
      await click('Robot band');
      await page.locator('[data-project-focus="robot-0"]').first().click();
      await click('Deliver the robots');
      await click('Visit Garden');
      await click('Community projects');
      await click('Open the bandstand');
      await page.screenshot({ path: '/tmp/factory-band.png' });
      await click('Back to yard');
      await page.screenshot({ path: '/tmp/factory-complete.png' });
      await click('Evening lights');
      await page.getByRole('button', { name: 'Evening lights', pressed: true }).waitFor();
      await page.screenshot({ path: '/tmp/factory-evening.png' });
      await click('Close view');
    }
    await page.screenshot({ path: '/tmp/yard-' + phone + '.png' });
    assert.equal(await page.locator('.rf-yard').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true);
    await click('Robot workshop');
    await click('Coral');
    await click('Forward');
    await page.locator('[data-key="robot.hint"]').click();
    await page.getByText(/Next step ·/).waitFor();
    await click('My garage');
    await click('Keep a copy');
    await click('Robot workshop');
    await click('Plum');
    await click('My garage');
    await click('Open Robot 1 in workshop');
    assert.equal(
      await page.getByRole('button', { name: 'Coral', exact: true }).getAttribute('aria-pressed'),
      'true',
    );
    await click('My garage');
    await page.locator('[data-build="1"]').waitFor();
    await checkLayout(page, 'Garage');
    await page.screenshot({ path: '/tmp/garage-' + phone + '.png' });
    assert.deepEqual(errors, []);
    await page.close();
    console.log('Yard passed', phone ? 'phone' : 'desktop');
  }
} finally {
  await browser.close();
}
