// Run after build:site. Drive the packaged editor as an ordinary keeper, then
// inspect its local checkpoint. All data lives in disposable browser contexts.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { launchPlaytest } from './playtest-browser.mjs';
import { preview } from 'vite';

const useFirefox = process.argv.includes('--firefox');
const root = fileURLToPath(new URL('../', import.meta.url));
const server = await preview({ root, build: { outDir: 'dist-site' }, preview: { host: '127.0.0.1', port: 0 } });
const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/play/';
let browser;
try {
  browser = await launchPlaytest(useFirefox, true);
  for (const touch of [false, true]) {
    const context = await browser.newContext({
      hasTouch: touch || !useFirefox, isMobile: touch && !useFirefox, reducedMotion: touch ? 'reduce' : 'no-preference',
      viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    try {
      await exercise(page, touch);
    } catch (e) {
      console.error(await page.locator('body').innerText().catch(() => ''));
      throw e;
    } finally {
      await context.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
}

async function read(page) {
  return page.evaluate(async () => {
    const request = op => new Promise((resolve, reject) => {
      op.onsuccess = () => resolve(op.result);
      op.onerror = () => reject(op.error);
    });
    const db = await request(indexedDB.open('little-acres'));
    try {
      const [row] = await request(db.transaction('worlds').objectStore('worlds').getAll());
      return row.current;
    } finally { db.close(); }
  });
}

async function exercise(page, touch) {
  const issues = [];
  page.on('pageerror', e => issues.push(e.message));
  const button = name => page.getByRole('button', { name, exact: true });
  const press = el => touch ? el.tap() : el.click();
  const click = name => press(button(name));
  const ui = page.getByRole('dialog', { name: 'Arrange the farm' });
  const map = ui.getByRole('application');
  const tile = id => ui.locator('[data-id="' + id + '"]');
  const picked = async id => assert.equal(await tile(id).getAttribute('aria-pressed'), 'true', id);
  const point = async (x, z) => {
    // Same parallel projection as the camera at "Show the whole farm".
    const r = await map.boundingBox();
    const down = Math.sin(70 * Math.PI / 180);
    const scale = Math.min(r.width, r.height / down) / 56;
    return { x: r.x + r.width / 2 + x * scale, y: r.y + r.height / 2 + z * scale * down };
  };
  async function at(x, z) {
    const p = await point(x, z);
    await (touch ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y));
  }
  async function dragTile(id, x, z) {
    const r = await tile(id).boundingBox();
    const from = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    const to = await point(x, z);
    if (touch) {
      const cdp = await page.context().newCDPSession(page);
      const event = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
      await event('touchStart', from);
      await event('touchMove', { ...from, y: from.y - 36 });
      await event('touchMove', { ...to, y: to.y + 24 });
      await event('touchMove', to);
      await event('touchEnd');
      await cdp.detach();
    } else {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 9 });
      await page.mouse.up();
    }
  }
  async function open() {
    await map.waitFor();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const r = await map.boundingBox();
    assert.ok(r.width >= 230 && r.height >= 200, JSON.stringify(r));
  }
  async function checkpoint(matches) {
    const start = Date.now();
    let farm;
    do {
      farm = await read(page);
      if (matches(farm)) return farm;
      await page.waitForTimeout(90);
    } while (Date.now() - start < 3000);
    assert.fail(JSON.stringify({ layout: farm.farmLayout, items: farm.inventory.placedItems }));
  }

  await page.goto(url);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.locator('input').nth(0).fill('Robin');
  await page.locator('input').nth(1).fill('Apple Farm');
  await click('Off to the farm');
  await button('Show me round').waitFor();
  await click('Layout');
  await open();
  assert.ok(await page.locator('.la-guide-bubble').isHidden(), 'the tour stays out of the map');
  await click('Cancel');
  await click("I'll look round myself");
  await click('Go on');
  await page.context().setOffline(true);
  await click('Farm menu');
  await click('Arrange the farm');
  await open();
  const first = await read(page);
  assert.equal(first.dayState.phase, 'morning');
  const { goat, chicken } = first.farmLayout.homes;
  assert.ok(chicken.x - goat.x <= 17 && Math.abs(goat.z - chicken.z) < 2);
  assert.equal(await button('Undo').isDisabled(), true);
  if (!touch || !useFirefox) {
    await dragTile('goat', -15, 4);
    assert.ok(await button('Undo').isEnabled(), 'drag a pen from the shelf');
    await click('Undo');
  }
  await at(goat.x, goat.z);
  await picked('goat');
  await at(-25, -24);
  assert.equal(await button('Undo').isDisabled(), true, 'a blocked move never enters history');
  assert.match(await ui.getByRole('status').innerText(), /inside|clear|gap/i);
  await at(-15, 4);
  await click('Undo');
  assert.equal(await button('Undo').isDisabled(), true);
  await click('Redo');
  await click('Group pens');
  assert.match(await ui.getByRole('status').innerText(), /close together/);
  await click('Undo');
  assert.ok(await button('Undo').isEnabled(), 'grouping is one step');
  assert.deepEqual((await read(page)).farmLayout, first.farmLayout, 'a draft stays out of autosaves');
  await click('Cancel');
  await click('Layout');
  await open();
  await at(goat.x, goat.z);
  await picked('goat');
  if (touch) await at(-15, 4);
  else {
    const from = await point(goat.x, goat.z), to = await point(-15, 4);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 6 });
    await page.mouse.up();
  }
  await click('Items');
  await press(tile('farm-planter'));
  const picture = tile('farm-planter').locator('img');
  const original = await picture.getAttribute('src');
  await click('Turn');
  assert.ok((await picture.getAttribute('src')) !== original, 'turn the picture before placing the item');
  if (!touch || !useFirefox) await dragTile('farm-planter', 6, -6);
  else await at(6, -6);
  await picked('farm-planter');
  await click('Put away');
  assert.match(await tile('farm-planter').textContent(), /shed/);
  await click('Undo');
  const marker = ui.locator('.fe-handles span');
  await marker.waitFor();
  const beforeZoom = await marker.boundingBox();
  await click('Zoom in');
  const afterZoom = await marker.boundingBox();
  assert.ok(afterZoom.x > beforeZoom.x + 5);
  if (!touch) {
    const r = await map.boundingBox();
    const centre = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    await page.mouse.move(centre.x, centre.y);
    await page.mouse.down();
    await page.mouse.move(centre.x - 50, centre.y + 30, { steps: 5 });
    await page.mouse.up();
    const afterPan = await marker.boundingBox();
    assert.ok(Math.abs(afterPan.x - afterZoom.x + 50) < 2);
    assert.ok(Math.abs(afterPan.y - afterZoom.y - 30) < 2);
    await page.mouse.wheel(0, -260);
    await page.waitForFunction(x => document.querySelector('.fe-handles span').getBoundingClientRect().x > x + 5, afterPan.x);
  }
  await click('Show the whole farm');
  if (touch && !useFirefox) {
    const r = await map.boundingBox();
    const centre = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    const cdp = await page.context().newCDPSession(page);
    const pinch = (type, apart) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: apart
      ? [-1, 1].map((side, id) => ({ x: centre.x + side * apart, y: centre.y, id })) : [] });
    await pinch('touchStart', 35);
    await pinch('touchMove', 62);
    await pinch('touchEnd', 0);
    const pinched = await marker.boundingBox();
    assert.ok(pinched.x > beforeZoom.x + 5);
    assert.equal(await tile('farm-planter').getAttribute('aria-pressed'), 'false');
    await click('Show the whole farm');
  }
  await at(6, -6);
  await picked('farm-planter');
  await at(7, -7);
  const still = await map.boundingBox();
  await click('Paths');
  await at(-10, 11);
  assert.deepEqual(await map.boundingBox(), still, 'starting a path must not move the map');
  await at(0, 11);
  await click('Move path');
  await at(-6, 11);
  await at(-6, 12);
  await click('Remove path');
  await at(-5, 12);
  assert.ok(await button('Remove path').isDisabled());
  await click('Undo');
  await click('Done');
  const saved = await checkpoint(w => w.farmLayout?.paths.length === 1);
  assert.deepEqual(saved.farmLayout.homes.goat, { x: -15, z: 4 });
  assert.deepEqual(saved.farmLayout.paths, [{ from: { x: -10, z: 12 }, to: { x: 0, z: 12 } }]);
  assert.deepEqual(saved.inventory.placedItems.map(({ itemId, x, z, rot }) => [itemId, x, z, rot]),
    [['farm-planter', 7, -7, Math.PI / 4]]);
  assert.deepEqual(saved.wallet, first.wallet);
  assert.deepEqual(saved.dayState.chores, first.dayState.chores);

  await page.reload();
  await click('Play');
  await click('Not now');
  await click('Layout');
  await open();
  await at(-15, 4);
  await picked('goat');
  await click('Items');
  await at(7, -7);
  await picked('farm-planter');
  await click('Paths');
  assert.ok(await button('Remove path').isEnabled());
  await click('Pens');
  await press(tile('goat'));
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Enter');
  await click('Done');
  await checkpoint(w => w.farmLayout.homes.goat.x === -13);
  await click('Today’s jobs');
  await click('Feeding at the goat pen');
  await page.locator('form.mg-answer').waitFor();
  assert.deepEqual(issues, []);
  console.log('Passed layout, pens, items, paths, undo, cancel, offline reload and feeding with ' + (touch ? 'touch' : 'mouse and keyboard'));

  // Back at the lobby, replace this disposable keeper with a pre-editor
  // fixture. Use a real day and inventory, then exercise the paid shop flow.
  async function openSavedKeeper(save) {
    await page.reload();
    await button('Play').waitFor();
    await page.evaluate(async fixture => {
      const request = op => new Promise((resolve, reject) => {
        op.onsuccess = () => resolve(op.result);
        op.onerror = () => reject(op.error);
      });
      const db = await request(indexedDB.open('little-acres'));
      try {
        const tx = db.transaction('worlds', 'readwrite');
        const table = tx.objectStore('worlds');
        const row = await request(table.get(fixture.profileId));
        await request(table.put({ ...row, current: fixture }));
      } finally { db.close(); }
    }, save);
    await click('Play');
  }
  const legacy = structuredClone(first);
  delete legacy.farmLayout;
  legacy.homeSites = { chick: 'far' };
  legacy.dayState.phase = 'dayComplete';
  legacy.dayState.chores = legacy.dayState.chores.map(c => ({ ...c, status: 'done' }));
  legacy.wallet.balanceMinor = 5000;
  legacy.inventory.owned = ['dec-bench'];
  legacy.inventory.placedItems = [{ itemId: 'dec-bench', instanceId: 'bench-old', x: 20, z: 4, rot: 0 }];
  await openSavedKeeper(legacy);
  await click('Layout');
  await open();
  await at(10, -12);
  await picked('chicken');
  await click('Cancel');
  await click('Layout');
  assert.equal((await read(page)).farmLayout, undefined, 'opening an older farm should preserve its layout');
  await click('Group pens');
  await at(chicken.x, chicken.z);
  await picked('chicken');
  await click('Items');
  await at(20, 4);
  await picked('dec-bench');
  await at(20, 2);
  await click('Save and visit shop');
  const regrouped = await checkpoint(w => w.farmLayout && w.inventory.placedItems[0].z === 2);
  assert.equal(regrouped.homeSites.chick, 'far');
  assert.deepEqual(regrouped.farmLayout.homes, first.farmLayout.homes);
  assert.equal(regrouped.inventory.placedItems[0].instanceId, 'bench-old');
  await click('Back to layout');
  await pickedTab('Items');
  await click('Save and visit shop');
  const row = page.locator('.la-fitrow').filter({ hasText: 'Flower bed' });
  const price = (await row.locator('.la-price-chip').innerText()).match(/[0-9]+\.[0-9]{2}/)[0];
  await press(row.getByRole('button', { name: 'Buy it' }));
  const entry = page.locator('form.mg-answer input');
  await entry.fill(price);
  await click('Check');
  await click('Hand it over');
  await open();
  await picked('dec-flowerbed');
  await click('Cancel');
  const purchased = await checkpoint(w => w.inventory.owned.includes('dec-flowerbed'));
  assert.equal(purchased.wallet.balanceMinor, 5000 - Math.round(Number(price) * 100));
  assert.equal(purchased.inventory.placedItems.length, 1);
  await click('Layout');
  await click('Items');
  await press(tile('dec-flowerbed'));
  await at(-20, 4);
  await click('Done');
  const placed = await checkpoint(w => w.inventory.placedItems.length === 2);
  assert.equal(placed.wallet.balanceMinor, purchased.wallet.balanceMinor);
  assert.deepEqual(placed.inventory.placedItems.map(i => i.itemId), ['dec-bench', 'dec-flowerbed']);
  assert.deepEqual(issues, []);
  console.log('Passed older farm, grouping, paid purchase, shed and re-placement');

  // A much older keeper already has a home for every species.
  const mature = structuredClone(placed);
  delete mature.farmLayout;
  mature.homeSites = { chick: 'far', duck: 'sunrise', rabbit: 'hill', sheep: 'sunset' };
  for (const speciesId of ['rabbit', 'guinea-pig', 'sheep', 'donkey', 'duck', 'chick', 'cockerel']) {
    mature.unlockedSpecies.push(speciesId);
    const count = speciesId === 'chick' ? 10 : 1;
    for (let i = 0; i < count; i++) {
      const animalId = speciesId + '-' + i;
      mature.animals.push({ ...mature.animals[0], speciesId, animalId, name: animalId });
    }
  }
  await openSavedKeeper(mature);
  await click('Layout');
  await open();
  assert.equal(await ui.locator('.fe-tile').count(), 7);
  if (!touch) {
    const fits = await ui.locator('.fe-options').evaluate(e => e.scrollHeight <= e.clientHeight + 1);
    assert.ok(fits, 'all seven home pictures should fit on the laptop shelf');
  }
  await click('Group pens');
  assert.match(await ui.getByRole('status').innerText(), /close together/);
  await click('Done');
  const full = await checkpoint(w => Object.keys(w.farmLayout?.homes ?? {}).length === 7);
  assert.equal(full.homeSites.chick, 'far');
  assert.deepEqual(full.inventory.placedItems, mature.inventory.placedItems);
  assert.deepEqual(full.animals.map(a => a.animalId), mature.animals.map(a => a.animalId));
  await page.reload();
  await click('Play');
  await click('Layout');
  await open();
  for (const [id, centre] of Object.entries(full.farmLayout.homes)) {
    await at(centre.x, centre.z);
    await picked(id);
  }
  assert.equal(await button('Undo').isDisabled(), true);
  assert.deepEqual(issues, []);
  console.log('Passed all seven homes, attached brooder, retained items and picking after reload');

  async function pickedTab(name) {
    assert.equal(await ui.getByRole('button', { name, exact: true }).getAttribute('aria-pressed'), 'true');
  }
}
