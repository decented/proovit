import assert from 'node:assert/strict';
import { preview } from 'vite';
import { launchPlaytest } from './playtest-browser.mjs';
import { checkLayout } from './playtest-reading.mjs';
import { openDestinationTools } from './playtest-workflows.mjs';
const firefox = process.argv.includes('--firefox');
const dev = process.argv.includes('--dev');
const server = dev ? null : await preview({ build: { outDir: 'dist-site' }, preview: { host: '127.0.0.1', port: 0 } });
const origin = dev ? 'http://127.0.0.1:5413/' : 'http://127.0.0.1:' + server.httpServer.address().port + '/play/';
const browser = await launchPlaytest(firefox, false);
try {
  for (const phone of [false, true]) {
    const context = await browser.newContext({
      viewport: phone ? { width: 320, height: 820 } : { width: 1200, height: 840 },
      hasTouch: phone,
      isMobile: phone && !firefox,
      reducedMotion: phone ? 'reduce' : 'no-preference',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(35000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    const press = (el) => (phone ? el.tap() : el.click());
    const click = (name) => press(page.getByRole('button', { name, exact: true }));
    const enter = async () => {
      await click('Choose a place');
      await page.evaluate(()=>document.fonts.ready);
      await press(page.locator('[data-destination="robot-factory"]'));
      await openDestinationTools(page, 'robot-factory', press);
      await click('Robot workshop');
    };
    try {
      await page.goto(origin);
      if (!dev) {
        await page.waitForFunction(() => !!navigator.serviceWorker.controller);
        await context.setOffline(true);
      }
      if (phone) {
        await click('Set up a group');
        for (const digit of '13791379') await click(digit);
        await page.getByRole('textbox', { name: 'Group name' }).fill('Oak');
        await page.getByRole('textbox', { name: /New keeper aliases/ }).fill('Finch\nWren');
        await page.getByRole('checkbox', { name: /Open the co-op/ }).check();
        await click('Save group and focus');
        await page.getByRole('heading', { name: 'Group practice note' }).waitFor();
        await click('Back');
        await press(page.locator('.la-tag').filter({ hasText: 'Finch' }));
      } else await page.locator('input').first().fill('Robin');
      await enter();
      const track=page.getByLabel('Change course');
      await track.selectOption({label:'My course'});
      await click('Add crate to square 9');
      await click('Add crate to square 14');
      await page.getByText(/blocks every route/).waitFor();
      await click('Turn right');
      await track.selectOption('0');
      await track.selectOption({label:'My course'});
      await page.getByRole('button',{name:'Remove crate from square 9'}).waitFor();
      assert.equal(await page.locator('.rf-path span').count(),1);
      await track.selectOption('0');
      assert.equal(await page.locator('.rf-path span').count(),0);
      await click('Teal');
      await click('Fit two wheels');
      await click('Fit two wheels');
      await checkLayout(page, 'factory');
      if (!firefox) await page.locator('.rf-board canvas').waitFor();
      await page.locator('.journey').evaluate(root=>root.scrollTop=0);
      await page.screenshot({ path: '/tmp/factory-' + (phone ? 'phone' : 'desktop') + '.png' });
      await click('Turn left');
      await click('Forward');
      await click('Run route');
      await page.getByText(/Blocked at step 2/).waitFor();
      await click('Clear');
      for (const command of ['Forward', 'Forward', 'Forward', 'Turn right', 'Forward', 'Forward'])
        await click(command);
      await click('Run route');
      await page.getByText(/Path swept/).waitFor();
      await click('Use on my farm');
      await click('Places');
      if (phone) {
        await click('Share a copy');
        await page.getByText('On the shelf', {exact:true}).waitFor();
        await click('Keepers');
        await press(page.locator('.la-tag').filter({ hasText: 'Wren' }));
        await click('Choose a place');
        await click('Use on my farm');
        await page.getByText('Send back to the factory').waitFor();
        await click('The village');
        await press(page.locator('[data-key="village.parts"]'));
        await press(page.locator('.vs-ledger summary'));
        await page.getByText('From the group shelf · 1').waitFor();
        await page.getByText('From your farm and factory · 0').waitFor();
        await page.getByText('One helper is ready for work.').waitFor();
        await click('Places');
        await press(page.locator('[data-destination="robot-factory"]'));
        await openDestinationTools(page, 'robot-factory', press);
        await click('Robot workshop');
        await page.getByText(/Wheels fitted · 0/).waitFor();
        await page.getByText(/On your farm · Teal/).waitFor();
        if (!firefox) {
          await click('Places');
          await press(page.locator('[data-destination="little-acres"]'));
          await click("I'll look round myself");
          await click('Go on');
          await click('Today’s jobs');
          await page.locator('.la-jobs-board').getByText(/On your farm · Teal Sweeper/).waitFor();
        }
      } else {
        await page.reload();
        await enter();
        await page.getByText(/On your farm · Teal/).waitFor();
        await click('Water carrier');
        await click('Run route');
        await page.getByText(/3 of 6 litres delivered/).waitFor();
        await click('Places');
        await page.reload();
        await enter();
        await page.getByText(/Delivered · 3 of 6/).waitFor();
        await click('Run route');
        await page.getByText(/Six litres delivered/).waitFor();
        await click('Use on my farm');
        await page.getByText(/On your farm · Teal Water carrier/).waitFor();
      }
      assert.deepEqual(errors, []);
      console.log(
        phone
          ? 'Two keepers, one shared design, independent machines'
          : 'Sweep and water, reload between trips',
      );
    } catch (e) {
      console.log(errors, (await page.locator('body').innerText()).slice(-850));
      throw e;
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
  await server?.close();
}
