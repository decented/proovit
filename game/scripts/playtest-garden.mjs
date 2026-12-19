// Exercise a mixed bed through an offline return, in a disposable browser.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { launchPlaytest } from './playtest-browser.mjs';
import { preview } from 'vite';

const useFirefox = process.argv.includes('--firefox');
const large = process.argv.includes('--large');
const root = fileURLToPath(new URL('../', import.meta.url));
const server = await preview({ root, build: { outDir: 'dist-site' }, preview: { host: '127.0.0.1', port: 0 } });
const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/play/';
let browser;
try {
  browser = await launchPlaytest(useFirefox, true);
  for (const touch of [false, true]) {
    const context = await browser.newContext({
      hasTouch: touch || !useFirefox, isMobile: touch && !useFirefox, reducedMotion: touch ? 'reduce' : 'no-preference',
      viewport: touch ? { width: large ? 320 : 390, height: 844 } : { width: 1280, height: 800 },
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

async function read(page, store = 'worlds') {
  return page.evaluate(async name => {
    const request = op => new Promise((resolve, reject) => {
      op.onsuccess = () => resolve(op.result);
      op.onerror = () => reject(op.error);
    });
    const db = await request(indexedDB.open('little-acres'));
    try {
      const rows = await request(db.transaction(name).objectStore(name).getAll());
      return name === 'worlds' ? rows[0].current : rows;
    } finally { db.close(); }
  }, store);
}

async function exercise(page, touch) {
  const issues = [];
  page.on('pageerror', e => issues.push(e.message));
  const button = name => page.getByRole('button', { name, exact: true });
  const press = el => touch ? el.tap() : el.click();
  const click = name => press(button(name));
  page.on('pageerror', e => console.error(e));
  const garden = page.getByRole('dialog', { name: 'Market garden' });
  const image = async name => {
    if (name !== 'farm') {
      const fits = await garden.locator('.la-overlay__panel').evaluate(el => el.scrollWidth <= el.clientWidth + 1);
      assert.ok(fits, name + ' has horizontal overflow');
    }
    if (process.env.GARDEN_SHOTS) {
      await page.locator('.la-door--opening').waitFor({ state: 'hidden' });
      await page.screenshot({ path: process.env.GARDEN_SHOTS + '/' + name + (touch ? '-phone' : '') + '.png' });
    }
  };
  async function saved(stage, match = () => true) {
    for (let i = 0; i < 80; i++) {
      const current = await read(page);
      if (current?.garden?.stage === stage && match(current.garden)) return current;
      await page.waitForTimeout(75);
    }
    assert.fail(JSON.stringify((await read(page))?.garden));
  }
  async function open() {
    await click('Today’s jobs');
    await click('Market garden');
    await garden.waitFor();
  }
  async function resume() {
    await page.reload();
    await click('Play');
    await click('Not now');
    await open();
  }
  await page.goto(url);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  if (process.argv.includes('--paper')) {
    await page.context().setOffline(true);
    await page.goto(url + 'family/first-visits.html');
    const follow = name => press(page.getByRole('link', { name, exact: true }));
    const heading = name => page.getByRole('heading', { name, exact: true }).waitFor();
    async function checkPieces(counts) {
      for (const [piece, count] of Object.entries(counts)) {
        const tokens = page.locator('use[href="#' + piece + '"]');
        assert.equal(await tokens.count(), count, piece);
        assert.ok(await tokens.evaluateAll(els => els.every(el => el.getBBox().width > 0)), piece);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await follow('Printable village lunch');
    await heading('Two more for lunch');
    await page.reload();
    await heading('Two more for lunch');
    await checkPieces({ bean: 12, lettuce: 2, flower: 2, plate: 6 });
    assert.equal(await page.locator('tbody td').count(), 15);
    await follow('printable market activity');
    await heading('Market day at the kitchen table');
    await checkPieces({ bean: 22, lettuce: 4, flower: 8 });
    assert.equal(await page.locator('.coins span').count(), 6);
    await follow('printable village lunch');
    await heading('Two more for lunch');
    await follow('First visits');
    await follow('Printable market activity');
    await heading('Market day at the kitchen table');
    assert.deepEqual(issues, []);
    console.log('Offline market and lunch sheets, counters and links passed', touch ? 'touch' : 'desktop');
    return;
  }
  await page.locator('input').nth(0).fill('Robin');
  await page.locator('input').nth(1).fill('Apple Farm');
  await click('Off to the farm');
  await click("I'll look round myself");
  if (large) {
    await click('Go on');
    await click('Farm menu');
    await click('Settings');
    for (const name of ['Text size 1.5', 'Easier reading', 'Stronger colours']) {
      await click(name);
      assert.equal(await button(name).getAttribute('aria-pressed'), 'true', name);
    }
    await click('Back');
  }
  if (process.argv.includes('--border')) {
    await click('Today’s jobs');
    await click('Mucking out at the goat pen');
    const form = page.locator('form.mg-answer');
    await form.waitFor();
    let task;
    for (let i = 0; i < 60 && !task; i++) {
      task = (await read(page)).dayState.resumePoint?.taskInstance;
      if (!task) await page.waitForTimeout(100);
    }
    assert.ok(task);
    if (task.unknownSlot === 'moreSide') {
      await press(form.locator('button').nth(task.canonicalAnswer > 0 ? 0 : task.canonicalAnswer === 0 ? 1 : 2));
    } else {
      await form.locator('input').fill(String(task.canonicalAnswer));
      await form.locator('input').press('Enter');
    }
    await click('Market garden');
    await click('Rain & compost');
    await page.locator('.la-caption-chip').first().waitFor({ state: 'hidden' });
    await image('heap');
    await click('Take old bedding');
    await click('Catch the rain');
    const pots = garden.locator('.border-pot');
    await press(pots.first());
    await press(pots.nth(1));
    const half = await saved('plant', g => g.border?.litres[1] === 1);
    assert.equal(half.garden.bedding, 0);
    assert.equal(half.garden.border.source, 'bedding');
    await page.context().setOffline(true);
    await resume();
    assert.match(await garden.innerText(), /4 litres in the barrel/);
    await image('pots');
    const sunflower = garden.getByLabel('Litres for Sunflower');
    await sunflower.fill('8');
    assert.equal(await sunflower.inputValue(), '0');
    await sunflower.fill('3');
    await press(pots.nth(1));
    await image('flowering');
    await click('Cut two for market');
    await click('Leave all three');
    await click('Cut two for market');
    await click('Back to the bed');
    const patches = garden.locator('button.garden-patch');
    for (const [seed, positions] of [['Beans',[0,2]], ['Flowers',[1]], ['Lettuce',[3,4]]]) {
      await click(seed);
      for (const i of positions) await press(patches.nth(i));
    }
    assert.match(await garden.innerText(), /Enough for 3 baskets/);
    for (const name of ['Water the bed','Look for pods','Take to market']) await click(name);
    await garden.locator('input').fill('12');
    await click('Send baskets');
    await click('Take to the picnic');
    const last = await saved('done');
    assert.deepEqual(last.garden.deliveries.picnic, { beans: 8, lettuce: 1, flowers: 0 });
    await click('Plant another bed');
    await click('Rain & compost');
    await click('Take fallen leaves');
    await click('Catch the rain');
    const fresh = await saved('plant', g => g.border?.source === 'leaves' && g.border.caught);
    assert.deepEqual(fresh.garden.border.litres, [0,0,0]);
    assert.deepEqual(fresh.wallet, half.wallet);
    assert.equal((await read(page, 'evidence')).length, 2);
    assert.deepEqual(issues, []);
    console.log('Pen to compost, rain, three pots, extra order, picnic and fresh bed passed', touch ? 'touch' : 'desktop');
    return;
  }
  await open();
  if (process.argv.includes('--lunch')) {
    for (const name of ['Try a layout', 'Water the bed', 'Look for pods', 'Family · 2 baskets', 'Take to market']) await click(name);
    await garden.locator('input').fill('8');
    for (const name of ['Send baskets', 'Save one bean to plant', 'Save a flower for seed',
      'Share between two homes', 'Swap the extras', 'Send both shares']) await click(name);
    const before = await saved('done');
    const records = await read(page, 'evidence');
    assert.equal(records.length, 1);
    await click('Village lunch');
    const rolls = garden.locator('.lunch-roll');
    const table = garden.locator('.lunch-sources tbody');
    const serve = button('Serve lunch');
    const place = async el => {
      if (touch) return el.tap();
      // Use the dialog's real tab order on desktop.
      for (let i = 0; i < 16; i++) {
        if (await el.evaluate(node => node === document.activeElement)) return page.keyboard.press('Space');
        await page.keyboard.press('Tab');
      }
      assert.fail('Cannot reach ' + el);
    };
    const checkTable = async expected => {
      if (large) assert.ok(await garden.evaluate(el => getComputedStyle(el).fontSize === getComputedStyle(document.documentElement).fontSize));
      const cells = await table.locator('tr').evaluateAll(rows => rows.map(r => [...r.cells].map(c => c.textContent)));
      assert.deepEqual(cells, expected);
      const small = await garden.locator('.garden-lunch button:visible').evaluateAll(buttons =>
        buttons.filter(b => b.offsetWidth < 48 || b.offsetHeight < 48).map(b => b.outerHTML.slice(0, 100)));
      assert.deepEqual(small, []);
      assert.doesNotMatch(await garden.innerText(), /⟦|\{\w+\}|\bNaN\b|\bundefined\b/);
    };
    assert.equal(await rolls.count(), 4);
    await place(button('2 guests'));
    await checkTable([['Both homes', '4', '1'], ['Village garden', '0', '0'], ['For 2 rolls', '4', '1']]);
    assert.match(await garden.innerText(), /Left for later · 8 beans · 1 lettuce · 1 flower/);
    await place(rolls.first());
    assert.equal(await rolls.first().getAttribute('aria-label'), 'Roll 1. 1 bean. Add a bean.');
    await place(rolls.first());
    await place(rolls.first());
    assert.match(await garden.innerText(), /0 of 4 beans/);
    await place(rolls.first());
    await click('6 guests');
    await saved('done', g => g.lunch?.plates.length === 6 && g.lunch.plates[0] === 1);
    await page.context().setOffline(true);
    // A family can switch to paper mid-activity and come back to the same roll.
    const sheet = await page.context().newPage();
    await sheet.goto(url + 'family/village-lunch.html');
    await sheet.getByRole('heading', { name: 'Two more for lunch' }).waitFor();
    await sheet.close();
    await resume();
    assert.equal(await button('6 guests').getAttribute('aria-pressed'), 'true');
    assert.match(await garden.innerText(), /1 of 12 beans/);
    assert.ok(await serve.isDisabled());
    const six = [['Both homes', '12', '2'], ['Village garden', '0', '1'], ['For 6 rolls', '12', '3']];
    await checkTable(six);
    await image('lunch');
    for (let i = 0; i < 6; i++) {
      if (i) await place(rolls.nth(i));
      await place(rolls.nth(i));
    }
    assert.ok(await serve.isEnabled());
    await place(serve);
    await saved('done', g => g.lunch?.served);
    // Straight after serving, with no Back, the walk is offered once the save has put the table on the grass.
    await button('Walk to our table').waitFor();
    await click('Walk to our table');
    await garden.waitFor({ state: 'detached' });
    // The meal opens by itself on arrival; Done leaves the chip to open it again.
    await page.getByRole('dialog', { name: 'Lunch for 6' }).waitFor();
    await click('Done');
    await page.getByRole('button', { name: 'See our lunch', exact: true }).waitFor();
    await resume();
    assert.equal(await rolls.count(), 0);
    assert.match(await garden.innerText(), /6 rolls × 2 beans = 12 beans/);
    assert.match(await garden.innerText(), /Pip cut 3 lettuces into 6 halves/);
    assert.match(await garden.innerText(), /In the jug · 2 flowers/);
    assert.equal(await garden.locator('.lunch-plate').count(), 6);
    assert.equal(await garden.locator('.lunch-flower').count(), 2);
    await checkTable(six);
    await image('served');
    await click('Back to deliveries');
    assert.ok(await button('See our lunch').evaluate(b => b === document.activeElement));
    await click('Practise change');
    await click('Back to deliveries');
    await click('See our lunch');
    assert.equal(await serve.count(), 0);
    await checkTable(six);
    const after = await saved('done', g => g.lunch?.open && g.lunch.served);
    assert.deepEqual(after.wallet, before.wallet);
    assert.deepEqual(after.garden.deliveries, before.garden.deliveries);
    // Walk to the table on the grass, look at the meal and leave everything as it was.
    const coins = garden.locator('.garden-till button');
    const chip = page.getByRole('button', { name: 'See our lunch', exact: true });
    const snap = async () => JSON.stringify({ garden: (await read(page)).garden, wallet: (await read(page)).wallet, evidence: await read(page, 'evidence') });
    const farmShot = async name => {
      if (!process.env.GARDEN_SHOTS) return;
      await page.locator('.la-door--opening').waitFor({ state: 'hidden' });
      // The world un-blurs a moment after a meal closes.
      if (name.startsWith('table')) await page.waitForFunction(() => [...document.querySelectorAll('canvas')].every(c => getComputedStyle(c).filter === 'none'));
      await page.waitForTimeout(800);
      await page.screenshot({ path: process.env.GARDEN_SHOTS + '/' + name + (touch ? '-phone' : '') + '.png' });
    };
    const visitTable = async tag => {
      const meal = page.getByRole('dialog', { name: 'Lunch for 6' });
      const lookAtMeal = async () => {
        await meal.waitFor();
        assert.equal(await meal.locator('.lunch-plate').count(), 6);
        assert.equal(await meal.locator('.lunch-flower').count(), 2);
        assert.equal(await meal.locator('.garden-walk-table, .garden-open-lunch, .lunch-roll').count(), 0);
        assert.ok(await meal.locator('.la-overlay__panel').evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'meal overflows');
        assert.ok(await button('Done').isVisible());
      };
      const state = await snap();
      await click('Walk to our table');
      await garden.waitFor({ state: 'detached' });
      // Arrival opens the meal on its own, with no menu in between.
      await lookAtMeal();
      await farmShot('meal-' + tag);
      await click('Done');
      await meal.waitFor({ state: 'detached' });
      await chip.waitFor();
      await farmShot('table-' + tag);
      // The chip sits wholly on screen and clear of the music and volume buttons.
      const clear = await page.evaluate(() => {
        const box = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
        const chipEl = [...document.querySelectorAll('.la-hud__interact')].find(e => !e.hidden);
        const c = box(chipEl);
        const sounds = [...document.querySelectorAll('.la-hud__sound')].map(box);
        return {
          c, sounds, vw: window.innerWidth, vh: window.innerHeight,
          label: chipEl.querySelector('span').innerText,
          oneLine: chipEl.querySelector('span').getBoundingClientRect().height < parseFloat(getComputedStyle(chipEl).fontSize) * 1.8,
        };
      });
      assert.ok(clear.c.l >= 0 && clear.c.t >= 0 && clear.c.r <= clear.vw && clear.c.b <= clear.vh, 'chip off screen ' + JSON.stringify(clear));
      assert.equal(clear.sounds.length, 2, 'music and volume buttons');
      for (const s of clear.sounds) {
        assert.ok(clear.c.r <= s.l || clear.c.l >= s.r || clear.c.b <= s.t || clear.c.t >= s.b, 'chip covers a sound button ' + JSON.stringify(clear));
      }
      assert.equal(clear.label, 'See our lunch');
      assert.ok(clear.oneLine, 'label wrapped ' + JSON.stringify(clear));
      assert.equal(await snap(), state, 'walking to the table changed the save');
      await press(chip);
      await lookAtMeal();
      await click('Done');
      await meal.waitFor({ state: 'detached' });
      assert.equal(await snap(), state, 'visiting the table changed the save');
    };
    assert.equal(await chip.count(), 0);
    const kept = await snap();
    await visitTable('online');
    assert.equal(await snap(), kept);
    // Offline reload: reopen the garden, walk to the table again.
    await page.context().setOffline(true);
    await resume();
    assert.ok(await button('Walk to our table').isVisible());
    await visitTable('offline');
    assert.equal(await snap(), kept);
    // A half-counted till survives a reload and leaves the meal alone.
    await open();
    await click('Back to deliveries');
    await click('Practise change');
    await press(coins.first());
    const tray = await saved('done', g => g.changeCoins?.length === 1 && g.lunch?.served);
    const trayState = await snap();
    await page.context().setOffline(true);
    await resume();
    assert.equal(await coins.first().getAttribute('aria-pressed'), 'true');
    assert.equal(await snap(), trayState);
    assert.deepEqual(tray.wallet, before.wallet);
    await image('till');
    await click('Back to deliveries');
    await click('See our lunch');
    await visitTable('after-till');
    await open();
    await click('Back to deliveries');
    await click('Plant another bed');
    const fresh = await saved('plant');
    assert.equal(fresh.garden.lunch, undefined);
    assert.deepEqual(fresh.garden.bed, ['flowers', 'beans', null, null, null, null]);
    assert.ok(fresh.garden.neighbourGrowing && fresh.garden.neighbourFlowers);
    assert.deepEqual(await read(page, 'evidence'), records);
    await press(garden.locator('.la-overlay__exit'));
    await garden.waitFor({ state: 'detached' });
    await click('Not now');
    assert.equal(await chip.count(), 0);
    await farmShot('replanted');
    assert.deepEqual(issues, []);
    console.log('Lunch, guest changes, offline return, one meal and two gardens passed', touch ? 'touch' : 'desktop');
    return;
  }
  if (process.argv.includes('--compare')) {
    for (const name of ['Try a layout', 'Compare beds', 'Try a layout']) await click(name);
    const before = await saved('plant', g => g.comparison && g.bed[5] === null);
    await page.context().setOffline(true);
    await resume();
    const plans = garden.locator('.garden-plans > div');
    assert.equal(await plans.count(), 2);
    assert.equal(await garden.locator('.garden-plans').getAttribute('role'), 'group');
    assert.equal(await button('Swap beds').locator('svg').count(), 1);
    assert.match(await plans.first().innerText(), /Bee visits · 2\s+Beans · 12/);
    assert.match(await plans.last().innerText(), /Bee visits · 3\s+Beans · 22/);
    await click('Swap beds');
    await saved('plant', g => g.comparison[5] === null);
    await plans.last().scrollIntoViewIfNeeded();
    await image('compare');
    await click('Undo planting');
    assert.match(await plans.first().innerText(), /Bee visits · 2\s+Beans · 12/);
    await click('Swap beds');
    await click('Water the bed');
    const after = await saved('bloom');
    assert.deepEqual(after.garden.bed, before.garden.comparison);
    assert.equal(after.garden.comparison, undefined);
    assert.equal((await read(page, 'evidence')).length, 0);
    assert.deepEqual(issues, []);
    console.log('Compare, restore, swap, undo and grow passed', touch ? 'touch' : 'desktop');
    return;
  }
  if (process.argv.includes('--split')) {
    for (const name of ['Try a layout', 'Water the bed', 'Look for pods', 'Family · 2 baskets', 'Take to market']) await click(name);
    await garden.locator('input').fill('8');
    for (const name of ['Send baskets', 'Save one bean to plant', 'Save a flower for seed', 'Share between two homes']) await click(name);
    await click('Back to choices');
    await click('Share between two homes');
    await click('Swap the extras');
    await saved('share', g => g.oddTo === 'neighbour');
    await page.context().setOffline(true);
    await resume();
    assert.match(await garden.innerText(), /without a partner goes to your neighbour/);
    await image('split');
    await click('Send both shares');
    const done = await saved('done');
    assert.deepEqual(done.garden.deliveries.pantry, { beans: 6, lettuce: 1, flowers: 1 });
    assert.deepEqual(done.garden.deliveries.neighbour, { beans: 7, lettuce: 1, flowers: 2 });
    await resume();
    await click('Where did it grow?');
    assert.match(await garden.innerText(), /For the neighbour · 7/);
    assert.match(await garden.innerText(), /In the pantry · 6/);
    await click('Back to deliveries');
    await click('Plant another bed');
    await saved('plant', g => g.neighbourGrowing && g.neighbourFlowers && !g.oddTo);
    assert.equal((await read(page, 'evidence')).length, 1);
    assert.deepEqual(issues, []);
    console.log('Pair sharing, swap, offline return and two gardens passed', touch ? 'touch' : 'desktop');
    return;
  }
  if (process.argv.includes('--story')) {
    for (const name of ['Try a layout', 'Water the bed', 'Look for pods', 'Family · 2 baskets', 'Take to market']) await click(name);
    await garden.locator('input').fill('8');
    for (const name of ['Send baskets', 'Save one bean to plant', 'Save a flower for seed', 'Give to a neighbour']) await click(name);
    const before = await saved('done');
    await page.context().setOffline(true);
    await resume();
    await click('Where did it grow?');
    const story = garden.locator('.garden-story');
    assert.match(await story.innerText(), /Patch 1 gave 10/);
    assert.match(await story.innerText(), /Patch 3 gave 12/);
    assert.match(await story.innerText(), /For the neighbour · 13/);
    await click('Flowers');
    assert.match(await story.innerText(), /Grown 8 · Packed 4 · Seed 1/);
    assert.match(await story.innerText(), /For the neighbour · 3/);
    await image('origins');
    await click('Lettuce');
    assert.match(await story.innerText(), /For the neighbour · 2/);
    await click('Back to deliveries');
    assert.deepEqual((await read(page)).garden, before.garden);
    assert.equal((await read(page, 'evidence')).length, 1);
    assert.deepEqual(issues, []);
    console.log('Crop origins, yield and gift matched offline', touch ? 'touch' : 'desktop');
    return;
  }
  if (process.argv.includes('--change')) {
    for (const name of ['Try a layout', 'Water the bed', 'Look for pods', 'Bakery · 3 baskets', 'Take to market']) await click(name);
    await garden.locator('input').fill('12');
    await click('Send baskets');
    await click('Take to the picnic');
    const before = await saved('done');
    await click('Practise change');
    const coins = garden.locator('.garden-till button');
    assert.equal(await coins.count(), 5);
    await press(coins.first());
    await saved('done', g => g.changeCoins?.length === 1);
    await page.context().setOffline(true);
    await resume();
    assert.equal(await coins.first().getAttribute('aria-pressed'), 'true');
    await press(coins.nth(1));
    await press(coins.nth(2));
    assert.match(await garden.innerText(), /past £5/);
    if (touch) await coins.nth(2).tap();
    else await coins.nth(2).press('Enter');
    assert.match(await garden.innerText(), /Give the customer £2 back/);
    await image('change');
    await click('Back to deliveries');
    const after = await saved('done', g => g.changeCoins === undefined);
    assert.deepEqual(after.wallet, before.wallet);
    assert.deepEqual(after.garden.deliveries, before.garden.deliveries);
    assert.equal((await read(page, 'evidence')).length, 1);
    assert.deepEqual(issues, []);
    console.log('Change, offline return, undo and wallet passed', touch ? 'touch' : 'desktop');
    return;
  }
  if (process.argv.includes('--orders')) {
    for (const name of ['Try a layout', 'Water the bed', 'Look for pods']) await click(name);
    await click('Bakery · 3 baskets');
    assert.match(await garden.innerText(), /10 beans · 1 lettuce · 2 flowers/);
    await click('Family · 2 baskets');
    await saved('harvest', g => g.requestedBaskets === 2);
    await page.context().setOffline(true);
    await resume();
    assert.equal(await button('Family · 2 baskets').getAttribute('aria-pressed'), 'true');
    assert.match(await garden.innerText(), /14 beans · 2 lettuces · 4 flowers/);
    await image('orders');
    await click('Take to market');
    assert.match(await garden.innerText(), /2 baskets with 4 beans/);
    await garden.locator('input').fill('8');
    await click('Send baskets');
    await click('Keep in the pantry');
    const done = await saved('done');
    assert.deepEqual(done.garden.deliveries.pantry, { beans: 14, lettuce: 2, flowers: 4 });
    const records = await read(page, 'evidence');
    assert.equal(records.length, 1);
    assert.deepEqual(records[0].task.atomIds, ['mult.fact.2x4']);
    await click('Plant another bed');
    await saved('plant', g => g.requestedBaskets === undefined);
    assert.deepEqual(issues, []);
    console.log('Order choice, offline preview and pantry delivery passed', touch ? 'touch' : 'desktop');
    return;
  }
  if (process.argv.includes('--seeds')) {
    // One lettuce patch limits this order to two baskets.
    await click('Try a layout');
    await click('Lettuce');
    await press(garden.locator('button.garden-patch').nth(4));
    for (const name of ['Water the bed', 'Look for pods', 'Take to market']) await click(name);
    await garden.locator('input').fill('8');
    await click('Send baskets');
    await click('Save a flower for seed');
    await click('Put the flower back');
    await click('Save one bean to plant');
    await click('Save a flower for seed');
    await saved('share', g => g.savedSeed && g.savedFlower);
    await page.context().setOffline(true);
    await resume();
    await image('seeds');
    await click('Give to a neighbour');
    const after = await saved('done');
    assert.deepEqual(after.garden.deliveries.neighbour, { beans: 13, lettuce: 0, flowers: 3 });
    await click('Plant another bed');
    const next = await saved('plant', g => g.neighbourGrowing && g.neighbourFlowers);
    assert.deepEqual(next.garden.bed, ['flowers', 'beans', null, null, null, null]);
    await resume();
    assert.match(await garden.innerText(), /blooming by the cottage/);
    await image('cottage');
    assert.equal((await read(page, 'evidence')).length, 1);
    assert.deepEqual(issues, []);
    console.log('Two saved seeds and a mixed cottage garden passed', touch ? 'touch' : 'desktop');
    return;
  }
  if (process.argv.includes('--market')) {
    for (const name of ['Try a layout', 'Water the bed', 'Look for pods', 'Make bouquets']) await click(name);
    const pairs = garden.locator('button.garden-basket');
    assert.equal(await pairs.count(), 4);
    await press(pairs.first());
    await click('Send bouquets');
    await saved('pack', g => g.bouquets && g.draft.firstWrong === 1);
    await page.context().setOffline(true);
    await resume();
    assert.equal(await garden.locator('input').inputValue(), '1');
    await image('bouquets');
    if (touch) for (let i = 1; i < 4; i++) await press(pairs.nth(i));
    else await garden.locator('input').fill('4');
    await click('Send bouquets');
    await click('Save one bean to plant');
    await click('Give to a neighbour');
    const after = await saved('done');
    assert.deepEqual(after.garden.deliveries.neighbour, { beans: 21, lettuce: 4, flowers: 0 });
    const records = await read(page, 'evidence');
    assert.equal(records.length, 1);
    assert.deepEqual(records[0].task.atomIds, ['div.fact.8by2']);
    await click('Plant another bed');
    await saved('plant', g => !g.bouquets && g.neighbourGrowing && g.bed[1] === 'beans');
    assert.deepEqual(issues, []);
    console.log('Bouquets, offline retry, surplus and next bed passed', touch ? 'touch' : 'desktop');
    return;
  }
  const patches = garden.locator('button.garden-patch');
  for (let i = 0; i < 6; i++) await press(patches.nth(i));
  assert.ok(await button('Water the bed').isDisabled());
  await click('Try a layout');
  await click('Undo planting');
  assert.ok(await button('Water the bed').isDisabled());
  await click('Try a layout');
  const original = await saved('plant');
  await page.locator('.la-caption-chip').first().waitFor({ state: 'hidden' });
  await page.evaluate(() => window.getSelection()?.removeAllRanges());
  await image('plant');
  await page.context().setOffline(true);
  await resume();
  await click('Water the bed');
  await image('bloom');
  await click('Look for pods');
  await image('harvest');
  await click('Take to market');
  await image('market');
  const field = garden.locator('input');
  await field.fill('4');
  await click('Send baskets');
  await saved('pack', g => g.draft.firstWrong === 4);
  const baskets = garden.locator('button.garden-basket');
  await press(baskets.first());
  await saved('pack', g => g.draft.filled.length === 1);
  await resume();
  assert.equal(await field.inputValue(), '4');
  assert.equal(await baskets.first().getAttribute('aria-pressed'), 'true');
  if (touch) for (let i = 1; i < 4; i++) await press(baskets.nth(i));
  else await field.fill('16');
  await click('Send baskets');
  await saved('share');
  assert.equal(await garden.locator('.garden-surplus svg').count(), 6);
  await image('share');
  await click('Save one bean to plant');
  await saved('share', g => g.savedSeed);
  await resume();
  assert.match(await garden.innerText(), /5 beans/);
  assert.equal(await garden.locator('.garden-surplus svg').count(), 5);
  await image('seed');
  await click('Give to a neighbour');
  const after = await saved('done');
  assert.deepEqual(after.garden.deliveries.neighbour, { beans: 5, flowers: 0, lettuce: 0 });
  assert.deepEqual(after.wallet, original.wallet);
  assert.deepEqual(after.dayState.chores, original.dayState.chores);
  await resume();
  const records = await read(page, 'evidence');
  assert.equal(records.length, 1);
  assert.equal(records[0].response.firstResponse, 4);
  assert.deepEqual(records[0].task.atomIds, ['mult.fact.4x4']);
  assert.equal(records[0].support.usedManipulative, true);
  await image('done');
  await click('Plant another bed');
  const next = await saved('plant');
  assert.deepEqual(next.garden.deliveries, after.garden.deliveries);
  assert.equal(next.garden.bed[1], 'beans');
  assert.equal(next.garden.neighbourGrowing, true);
  // A second crop makes a three-basket order. Use the keyboard on desktop.
  const activate = el => touch ? el.tap() : el.press('Enter');
  for (const [seed, positions] of [['Flowers', [0, 2]], ['Lettuce', [3, 4]]]) {
    await activate(button(seed));
    for (const index of positions) await activate(patches.nth(index));
  }
  for (const name of ['Water the bed', 'Look for pods', 'Take to market']) await activate(button(name));
  assert.equal(await baskets.count(), 3);
  await field.fill('12');
  await activate(button('Send baskets'));
  await activate(button('Keep in the pantry'));
  const last = await saved('done', g => g.destination === 'pantry');
  assert.deepEqual(last.garden.deliveries.pantry, { beans: 0, flowers: 2, lettuce: 1 });
  assert.deepEqual(last.garden.deliveries.neighbour, after.garden.deliveries.neighbour);
  const evidence = await read(page, 'evidence');
  assert.equal(evidence.length, 2);
  assert.deepEqual(evidence[1].task.atomIds, ['mult.fact.3x4']);
  assert.equal(evidence[1].support.usedManipulative, false);
  await image('return');
  await click('Done');
  await click('Not now');
  await page.waitForTimeout(600);
  await image('farm');
  await click('Farm menu');
  await click('Market garden');
  await garden.waitFor();
  assert.deepEqual(issues, []);
  console.log('Market garden passed', touch ? 'touch' : 'desktop');
}
