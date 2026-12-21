import assert from 'node:assert/strict';
import { launchPlaytest } from './playtest-browser.mjs';
import { checkLayout } from './playtest-reading.mjs';

const browser = await launchPlaytest(false, false);
const page = await browser.newPage({
  viewport: { width: 950, height: 680 },
  hasTouch: true,
  reducedMotion: 'reduce',
});
const shot = async (name) => {
  await page.waitForTimeout(440);
  await checkLayout(page, name);
  await page.screenshot({ path: '/tmp/view-' + name + '.png' });
  console.log(name);
};
page.setDefaultTimeout(30000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const btn = (name) => page.getByRole('button', { name, exact: true });
const tap = (name) => btn(name).tap();
const stick = page.locator('.place-stick:visible');
const markers = page.locator('.place-pins button:visible');
async function steer(name) {
  const box = await stick.boundingBox();
  assert(box);
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - box.height * 0.37);
  await page.waitForTimeout(640);
  await page.mouse.up();
  await shot(name + '-moving');
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(420);
  await page.keyboard.up('ArrowRight');
  await shot(name + '-turned');
}
try {
  await page.goto(process.env.YARD_TEST_URL ?? 'http://127.0.0.1:5429/');
  if (process.env.YARD_TEST_URL) {
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.context().setOffline(true);
    await page.reload();
  }
  for (const name of ['builders-yard', 'wildwood', 'power-planet', 'moon-base']) {
    await page.locator('[data-land-target="' + name + '"]').tap();
    await stick.waitFor();
    assert.equal(await markers.count(), 1);
    await shot(name);
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(name + '-phone');
    if (name === 'moon-base') {
      await tap('Launch to Moon');
      await tap('Land at Moon Base');
      await stick.waitFor();
      await shot('lunar-phone');
      await page.setViewportSize({ width: 950, height: 680 });
      await shot('lunar');
      await tap('Wide view');
      await tap('Drive the rover');
      await btn('Route map').waitFor();
      await tap('Walk close');
      await shot('rolling');
      await steer('rover');
      await tap('Wide view');
      await tap('Drive to Basalt ridge');
      await btn('Collect Basalt ridge sample').waitFor();
      await tap('Walk close');
      await page.keyboard.press('e');
      await page.locator('.place-message').filter({ hasText: 'basalt sample' }).waitFor();
      await shot('collected');
      await tap('Back to Moon Base');
      await tap('Return to Earth');
      await tap('Land on Earth');
    } else {
      if (name === 'power-planet') {
        await page.keyboard.press('e');
        await btn('Solar 1 × 2').waitFor();
        await shot('panel');
      }
      if (name === 'wildwood') {
        // Visible fox beside the keeper in the opening portrait frame.
        await page.touchscreen.tap(128, 401);
        await page.locator('.place-message').filter({ hasText: 'fox sniffs' }).waitFor();
        await shot('fox');
      }
      await steer(name);
      await tap('Wide view');
      assert.ok((await markers.count()) > 1);
      await tap('Walk close');
      await stick.waitFor();
      await page.setViewportSize({ width: 950, height: 680 });
    }
    await tap('Zoom out');
    await page.locator('[data-land-target="farm"]').waitFor();
  }
  // Walk around the glasshouse in normal motion. The panel is behind it
  // from the opening path. Record the approach and verify the second tap.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await page.locator('[data-land-target="power-planet"]').tap();
  await btn('Solar 1 × 2').waitFor();
  await shot('glasshouse-start');
  await tap('Solar 1 × 2');
  await page.waitForTimeout(470);
  await page.screenshot({ path: '/tmp/view-glasshouse-corner.png' });
  await btn('Solar 2 × 2').waitFor();
  await shot('glasshouse-panel');
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(900);
  await page.keyboard.up('ArrowUp');
  await shot('panel-edge');
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(650);
  await page.keyboard.up('ArrowDown');
  await shot('leave-edge');
  await tap('Send power');
  await page.locator('.place-message').filter({ hasText: 'Stored 1' }).waitFor();
  await tap('Zoom out');
  await page.locator('[data-land-target="farm"]').waitFor();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
