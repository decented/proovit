import assert from 'node:assert/strict';
import { launchPlaytest } from './playtest-browser.mjs';
const browser = await launchPlaytest(false, false);
try {
  for (const [width, height] of [
    [800, 620],
    [360, 800],
  ]) {
    const phone = width < 500;
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: phone,
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(60000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const press = (b) => (phone ? b.tap() : b.click());
    const button = (name) => page.getByRole('button', { name, exact: true });
    const book = (id) => page.locator('[data-book-control="' + id + '"]');
    const act = (key) => press(page.locator('.potter-action[data-key="' + key + '"]'));
    const enter = async () => {
      await press(button('Choose a place'));
      await press(page.locator('[data-destination="railway-island"]'));
      await page.locator('.potter-land canvas').waitFor();
    };
    await page.goto(process.env.YARD_TEST_URL ?? 'http://127.0.0.1:5429/');
    if (process.env.YARD_TEST_URL) {
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      await page.context().setOffline(true);
    }
    await press(button('Keepers'));
    await page.locator('input').first().fill('Bee');
    await enter();
    await press(page.locator('.potter-foot [data-key="journey.book"]'));
    await press(book('map-village'));
    await press(book('map-farm'));
    await book('goal').selectOption('30');
    await page.getByText(/5 minutes late/).waitFor();
    await book('goal').scrollIntoViewIfNeeded();
    for (const id of ['begin', 'close']) {
      const box = await book(id).boundingBox();
      assert.ok(
        box && box.y >= 0 && box.y + box.height <= height && box.x >= 0 && box.x + box.width <= width,
      );
    }
    const dialog = page.locator('.journey-book[open]');
    assert.equal(await dialog.evaluate((d) => d.scrollWidth > d.clientWidth + 1), false);
    await page.screenshot({ path: '/tmp/journey-layout-' + width + '.png' });
    await book('goal').selectOption('45');
    await press(book('begin'));
    await act('play.signal');
    await act('play.depart');
    await page.locator('.potter-action[data-key="journey.next"]').waitFor();
    await press(button('Zoom out'));
    await page.reload();
    await enter();
    await act('journey.next');
    await act('play.signal');
    await act('play.depart');
    await page
      .getByText(/10 minutes to spare/)
      .first()
      .waitFor();
    assert.match(await page.locator('.rail-journey-clock').innerText(), /08:35/);
    await press(page.locator('.potter-foot [data-key="journey.book"]'));
    await press(book('repeat'));
    await book('begin').waitFor();
    assert.deepEqual(errors, []);
    console.log(width, 'goal, saved leg, clock, repeat passed');
    await page.close();
  }
} finally {
  await browser.close();
}
