import { launchPlaytest } from './playtest-browser.mjs';
import { checkLayout } from './playtest-reading.mjs';
import assert from 'node:assert/strict';
const browser = await launchPlaytest(false, false);
const base = process.env.YARD_TEST_URL ?? process.env.PLAYTEST_URL ?? 'http://127.0.0.1:5413/';
async function log(page) {
  return page.evaluate(async () => {
    const read = (r) =>
      new Promise((resolve, reject) => {
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    const db = await read(indexedDB.open('little-acres'));
    try {
      const all = await read(db.transaction('meta').objectStore('meta').getAll());
      return all.find((row) => row.key.startsWith('journey.'))?.current;
    } finally {
      db.close();
    }
  });
}
try {
  const views = process.argv.includes('--desktop-only') ? [false] : process.argv.includes('--phone-only') ? [true] : [false, true];
  for (const phone of views) {
    const page = await browser.newPage({
      viewport: phone ? { width: 375, height: 812 } : { width: 1180, height: 780 },
      hasTouch: phone,
      reducedMotion: phone ? 'reduce' : 'no-preference',
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(35000);
    const press = (b) => (phone ? b.tap() : b.click());
    const click = (name) => press(page.getByRole('button', { name, exact: true }));
    const diagnoseGear = phone && process.env.GEAR_TAP_DIAGNOSTIC === '1';
    const canvas = page.locator('.potter-land canvas');
    const target = (id) => page.locator('.potter-action[data-target="' + id + '"]:visible');
    const key = (id) => page.locator('.potter-action[data-key="' + id + '"]:visible');
    const enter = async (id) => {
      const target = id === 'robot-factory' ? 'factory' : 'depot';
      await press(page.locator('[data-land-target="' + target + '"]'));
      await canvas.waitFor();
      assert.equal(await page.locator('.journey-overview').count(), 0);
    };
    const shot = async (name) => {
      await checkLayout(page, name);
      await page.screenshot({ path: '/tmp/immersive-' + name + '-' + phone + '.png' });
    };
    const action = async (id) => press(key(id));
    // A real touch at the visible prompt's centre, once per step. Allow time
    // to read the prompt and record what the browser received and displayed.
    async function gearTap(button, next, step) {
      await button.waitFor();
      await page.waitForTimeout(900);
      await page.evaluate(() => {
        const started = performance.now();
        const trace = [];
        let previous;
        const record = (kind, details) => trace.push({ ms: Math.round(performance.now() - started), kind, ...details });
        const prompt = () => {
          const actions = Array.from(document.querySelectorAll('.potter-action')).map((el) => ({
            target: el.dataset.target,
            key: el.dataset.key,
            text: el.textContent,
            visible: !!el.getClientRects().length && getComputedStyle(el).visibility === 'visible',
          }));
          const state = {
            actions,
            story: document.querySelector('.potter-story')?.textContent,
            order: document.querySelector('.work-order[open]')?.dataset.job,
          };
          const current = JSON.stringify(state);
          if (current !== previous) {
            previous = current;
            record('prompt', state);
          }
        };
        const describe = (el) => ({
          tag: el?.tagName,
          target: el?.closest('[data-target]')?.dataset.target,
          key: el?.closest('[data-key]')?.dataset.key,
        });
        const input = (event) => {
          const point = event.changedTouches?.[0] ?? event;
          record(event.type, {
            element: describe(event.target),
            hit: describe(document.elementFromPoint(point.clientX, point.clientY)),
            x: point.clientX,
            y: point.clientY,
            pointer: event.pointerType,
            trusted: event.isTrusted,
          });
        };
        const bubbled = (event) => record('click-bubble', {
          element: describe(event.target),
          prevented: event.defaultPrevented,
        });
        const types = ['touchstart', 'touchend', 'touchcancel', 'pointerdown', 'pointerup', 'pointercancel', 'click'];
        for (const type of types) document.addEventListener(type, input, true);
        document.addEventListener('click', bubbled);
        const observer = new MutationObserver(prompt);
        observer.observe(document.body, {
          subtree: true, childList: true, characterData: true, attributes: true,
          attributeFilter: ['hidden', 'open', 'data-key', 'data-target'],
        });
        prompt();
        window.gearTapTrace = () => {
          prompt();
          observer.disconnect();
          for (const type of types) document.removeEventListener(type, input, true);
          document.removeEventListener('click', bubbled);
          delete window.gearTapTrace;
          return trace;
        };
      });
      let point;
      let passed = false;
      try {
        const box = await button.boundingBox();
        assert.ok(box, 'Gear prompt disappeared before the player could tap it');
        point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        await page.touchscreen.tap(point.x, point.y);
        await button.waitFor({ state: 'hidden' });
        await next.waitFor();
        passed = true;
      } finally {
        const trace = await page.evaluate(() => window.gearTapTrace());
        console.log('GEAR_TAP', JSON.stringify({ step, point, passed, trace }));
      }
    }
    async function solve(job, world = 'robot-factory') {
      const sheet = page.locator('.work-order[data-job="' + job + '"]');
      const input = sheet.locator('.journey-typed input');
      const isFreight = job === 'parts' || job === 'seeds' || job === 'produce';
      await (isFreight ? sheet.locator('.fr-wagon') : input).waitFor();
      const mission = 'order-' + job;
      const snapshot = await log(page);
      const draft = snapshot.worlds[world].orders[mission];
      const v = draft.variables;
      const number =
        draft.relation === 'grouping'
          ? v.groups
          : draft.relation === 'equal-sharing'
            ? v.perGroup
            : (v.left ?? v.missing ?? v.total);
      assert.ok(Number.isInteger(number));
      await shot('work-' + job);
      if (isFreight) {
        assert.equal(await input.count(), 0);
        const bay = (i) => sheet.locator('[data-bay="' + i + '"]');
        const move = async (el) => (phone ? el.tap() : el.press('Enter'));
        const send = () => move(sheet.locator('[data-key="freight.check"]'));
        await move(bay(0));
        if (number === 1) await move(bay(1));
        await send();
        await sheet.locator('.journey-feedback:not(:empty)').waitFor();
        await shot('short-load');
        await click('Save for later');
        await reload(world);
        await action('play.crates');
        await sheet.locator('.fr-wagon').waitFor();
        const restored = (await log(page)).worlds[world].orders[mission];
        assert.equal(restored.seed, draft.seed);
        assert.equal(restored.misses, 1);
        assert.equal(await bay(0).locator('.fr-tag').innerText(), '1');
        if (number === 1) await move(sheet.locator('[data-remove="1"]'));
        const limit = Number((await sheet.locator('.fr-guide').innerText()).match(/up to (\d+)/)[1]);
        const loads = [];
        for (let i = 0, remaining = number; remaining > 0; i++) {
          const count = Math.min(limit, remaining);
          loads.push(count);
          let pending = count - Number(i === 0);
          for (const size of [10, 5, 2, 1]) {
            if (pending < size) continue;
            await move(sheet.locator('[data-lift="' + size + '"]'));
            while (pending >= size) {
              await move(bay(i));
              pending -= size;
            }
          }
          remaining -= count;
        }
        await send();
        await sheet.locator('.journey-answer').waitFor();
        const packed = await log(page);
        assert.deepEqual(packed.railway.cargo.loads, loads);
        assert.equal(packed.worlds[world].orders[mission], undefined);
        assert.equal(packed.worlds[world].visits[mission], 1);
        await shot('manifest');
        await click('Carry on');
        return loads.length;
      }
      if (draft.relation === 'equal-groups') {
        const trays = sheet.locator('.op-tray');
        assert.equal(await trays.count(), v.groups);
        assert.equal(await sheet.locator('.op-check').count(), 0);
        await press(trays.first());
        assert.match(await sheet.locator('.op-count').innerText(), /1 of/);
      }
      if (job === 'mill' && !phone) {
        assert.equal(snapshot.workshop.yard.cargo, 'cog');
        await input.fill('999');
        await press(sheet.locator('form button[type=submit]'));
        await sheet.locator('.journey-feedback:not(:empty)').waitFor();
        await click('Save for later');
        await reload(world);
        await action('play.fitMill');
        await input.waitFor();
        assert.equal(await input.inputValue(), '999');
        const saved = (await log(page)).worlds[world].orders[mission];
        assert.equal(saved.seed, draft.seed);
        assert.equal(saved.misses, 1);
      }
      await input.fill(String(number));
      await press(sheet.locator('form button[type=submit]'));
      await sheet.locator('.journey-answer').waitFor();
      const after = (await log(page)).worlds[world];
      assert.equal(after.orders[mission], undefined);
      assert.equal(after.visits[mission], 1);

      await click('Carry on');
      return v.taken || v.capacity || v.total || v.left;
    }
    const reload = async (id) => {
      await click('Zoom out');
      await page.reload();
      await enter(id);
    };
    try {
      await page.goto(base);
      if (process.env.YARD_TEST_URL) {
        await page.waitForFunction(() => !!navigator.serviceWorker.controller);
        await page.context().setOffline(true);
      }
      await click('Keepers');
      await page.locator('input').first().fill('Maple');
      await click('Straight into play');
      if (!process.argv.includes('--rail-only')) {
        await enter('robot-factory');
        await target('loose').waitFor();
        await shot('first');
        if (phone) await press(target('loose'));
        else await canvas.click({ position: { x: 707, y: 362 } });
        await key('play.fitMill').waitFor();
        await shot('carry');
        await reload('robot-factory');
        await action('play.fitMill');
        await solve('mill');
        await key('play.pack').waitFor();
        await shot('turning');
        const tile = (n) => press(page.locator('[data-tile="' + n + '"]'));
        await click('Light trail');
        await tile(9);
        await click('Drive');
        await page.getByText(/A star is still dark/).waitFor();
        await click('Start over');
        for (const id of [0, 4, 9]) await tile(id);
        await click('Drive');
        await page.getByText(/All stars lit in 6 steps/).waitFor();
        await shot('lights');
        await click('Draw freely');
        for (const id of [0, 10, 14, 4]) await tile(id);
        await click('Drive');
        await page.getByText(/Your light drawing/).waitFor();
        await click('Back to yard');
        await reload('robot-factory');
        await click('Light trail');
        assert.equal(await page.locator('.lt-cell[aria-pressed=true]').count(), 9);
        await click('Back to yard');
        await key('play.pack').waitFor();
        await action('play.pack');
        const seeds = await solve('pack');
        await key('play.load').waitFor();
        if (phone) {
          if (seeds > 1) {
            await press(page.locator('[data-key="work.beds"]'));
            await click('Pine');
            await press(page.locator('[data-bed="1"]'));
            await key('play.load').waitFor();
            await shot('sown');
            await reload('robot-factory');
            const saved = (await log(page)).workshop.yard;
            assert.equal(saved.seeds, seeds - 1);
            assert.equal(saved.order, 'packed');
            assert.equal(saved.border[1], 'pine');
          }
          for (const machine of ['train', 'garden']) {
            const parts = ['bolt', 'cog', 'lamp'];
            for (const [index, part] of parts.entries()) {
              // The same station can offer to fetch, fit or start a machine.
              // Wait for each action to change before sending the next tap.
              const pickup = target(part).and(key('play.load'));
              const repair = target(machine).and(key('play.repair'));
              if (diagnoseGear) {
                const next = index === parts.length - 1
                  ? page.locator('.work-order[data-job="' + machine + '"][open]')
                  : target(parts[index + 1]).and(key('play.load'));
                await gearTap(pickup, repair, machine + '/' + part + '/pickup');
                await gearTap(repair, next, machine + '/' + part + '/fit');
              } else {
                await press(pickup);
                await pickup.waitFor({state:'hidden'});
                await press(repair);
                await repair.waitFor({state:'hidden'});
              }
              console.log('Fitted', part, 'at', machine);
            }
            await solve(machine);
            await action('yard.make.' + machine);
          }
          await action('play.plant');
          await click('Flowers');
          await press(page.locator('[data-bed="0"]'));
          await shot('chose-bed');
          await key('play.pack').waitFor();
          await shot('grown');
          await reload('robot-factory');
          assert.equal((await log(page)).workshop.yard.border[0], 'flowers');
        } else {
          await action('play.load');
          await key('play.repair').waitFor();
          await shot('stall');
          assert.ok(
            await page.locator('.potter-story').evaluate((message) => {
              const bounds = message.getBoundingClientRect();
              return Array.from(document.querySelectorAll('.potter-foot button:not([hidden])')).every(
                (button) => {
                  const box = button.getBoundingClientRect();
                  return bounds.bottom <= box.top || bounds.right <= box.left || bounds.left >= box.right;
                },
              );
            }),
            'The instruction must stay clear of the parts and planting buttons',
          );
          await action('play.repair');
          await target('cog').waitFor();
          await shot('rail-model');
          await page.keyboard.down('ArrowRight');
          await page.waitForTimeout(1000);
          await page.keyboard.up('ArrowRight');
          await page.waitForTimeout(650);
          const p = (await log(page)).workshop.yard.position;
          assert.ok(p.x > 0);
          await reload('robot-factory');
          assert.deepEqual((await log(page)).workshop.yard.position, p);
          await shot('return');
        }
        await click('Zoom out');
        console.log(phone ? 'Phone' : 'Desktop', 'robot drives, repairs and returns');
      }
      if (!process.argv.includes('--factory-only')) {
        await enter('railway-island');
        await target('goods').waitFor();
        await shot('depot');
        await action('play.crates');
        const crates = await solve('parts', 'railway-island');
        await key('play.signal').waitFor();
        await page.waitForTimeout(1600);
        await shot('loaded');
        await click('Build an automatic signal');
        const strip = (minutes) => press(page.locator('[data-signal-piece="' + minutes + '"]'));
        await strip(20);
        await strip(15);
        await shot('signal');
        await strip(5);
        await press(page.locator('[data-signal-action="finish"]'));
        await action('play.depart');
        if (!phone) {
          await page.waitForTimeout(1050);
          await shot('moving');
        }
        await key('play.unload').waitFor();
        await shot('arrival');
        await action('play.unload');
        await key('play.board').waitFor();
        await page.waitForTimeout(1300);
        await shot('waiting');
        await action('play.board');
        const tickets = await solve('tickets', 'railway-island');
        await key('play.signal').waitFor();
        await page.waitForTimeout(1550);
        await shot('boarded');
        await reload('railway-island');
        await action('play.signal');
        await action('play.depart');
        if (!phone) {
          await page.waitForTimeout(900);
          await shot('reverse');
        }
        await action('play.off');
        await key('play.crates').waitFor();
        await page.waitForTimeout(1450);
        await shot('village');
        await reload('railway-island');
        const train = (await log(page)).railway;
        assert.equal(train.at, 'village');
        assert.equal(train.trips, 2);
        assert.ok(train.wired.includes('depot/factory'));
        assert.equal(train.spareTickets ?? 0, Math.max(0, tickets - 4));
        assert.equal(train.passengers, Math.min(tickets, 4));
        assert.equal(train.delivered.parts, crates);
        console.log(
          phone ? 'Phone' : 'Desktop',
          'train carries parts and passengers, resumes with tickets and returns',
        );
      }
      assert.deepEqual(errors, []);
    } catch (e) {
      console.error(errors, (await page.locator('body').innerText()).slice(0, 700));
      await page.screenshot({ path: '/tmp/immersive-failure.png' });
      throw e;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
