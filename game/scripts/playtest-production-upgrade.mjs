// Pass the prior deployment's dist-site directory. Both builds run on one
// loopback origin, in a new browser context with no access to real keepers.
import { preview } from 'vite';
import { resolve, join } from 'node:path';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { launchPlaytest } from './playtest-browser.mjs';
const roots = [resolve(process.argv[2]), resolve('dist-site')];
const stamps = roots.map(
  (root) => readFileSync(join(root, 'play/sw.js'), 'utf8').match(/__CACHE_VERSION = "(\w+)"/)[1],
);
// Release checks must identify the installation being upgraded. Keep
// historical migration fixtures available without mistaking them for live.
if (process.env.PUBLIC_BUILD) {
  assert.equal(stamps[0], process.env.PUBLIC_BUILD, 'Prior worker differs from the expected public build');
  assert.ok(
    readFileSync(join(roots[0], 'play/index.html'), 'utf8').includes('content="' + stamps[0] + '"'),
    'Prior HTML and worker disagree',
  );
}
assert.notEqual(...stamps);
const builds = [];
for (const outDir of roots)
  builds.push(await preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 0 } }));
let active = 0;
const server = createServer((req, res) => {
  if (!req.url.startsWith('/proovit/')) {
    res.writeHead(404);
    return res.end();
  }
  req.url = req.url.slice('/proovit'.length);
  builds[active].middlewares(req, res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const origin = 'http://127.0.0.1:' + server.address().port + '/proovit/';
const base = origin + 'play/';
const browser = await launchPlaytest(false, false);
const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 950, height: 680 } });
let page = await context.newPage();
const errors = [];
context.on('weberror', (e) => errors.push(String(e.error())));
context.setDefaultTimeout(45000);
const button = (name) => page.getByRole('button', { name, exact: true });
const hit = async (name) => button(name).click();
async function until(check, description) {
  const limit = Date.now() + 45000;
  while (Date.now() < limit) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(description);
}
const snapshot = () =>
  page.evaluate(async () => {
    const read = (r) =>
      new Promise((ok, fail) => {
        r.onsuccess = () => ok(r.result);
        r.onerror = () => fail(r.error);
      });
    const db = await read(indexedDB.open('little-acres'));
    try {
      return await Promise.all(
        ['profiles', 'worlds'].map((s) => read(db.transaction(s).objectStore(s).getAll())),
      );
    } finally {
      db.close();
    }
  });
try {
  console.log('Updating', ...stamps);
  for (const name of ['Robin', 'Ash']) {
    await page.goto(base);
    const map = page.locator('[data-land-target="farm"]:visible');
    await map.or(page.locator('input').first()).or(button('New keeper')).first().waitFor();
    if (await map.count()) await hit('Keepers');
    if (name === 'Ash') await hit('New keeper');
    await page.locator('input').first().fill(name);
    const old = button('Off to the farm');
    await old.or(button('Straight into play')).first().waitFor();
    if (await old.isVisible()) await hit('Off to the farm');
    else {
      await hit('Straight into play');
      await map.click();
    }
    await hit("I'll look round myself");
    await hit('Go on');
    await button('Farm menu').waitFor();
    if (name === 'Robin') {
      for (const label of ['Today’s jobs', 'Market garden', 'Try a layout', 'Water the bed', 'Look for pods'])
        await hit(label);
      await page.getByRole('dialog', { name: 'Market garden' }).locator('.la-overlay__exit').click();
    }
    await until(async () => (await snapshot())[1].length === (name === 'Robin' ? 1 : 2), 'prior farm save');
    console.log('Prior farm saved', name);
  }
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  // Leave the running farm so its final onboarding and time writes settle
  // in the prior version before comparing whole records.
  await page.goto(base);
  await button('New keeper').or(button('Keepers')).first().waitFor();
  if (await button('Keepers').isVisible()) await hit('Keepers');
  await button('New keeper').waitFor();
  await until(
    async () => (await snapshot())[1].every((w) => w.current.onboarding?.status === 'skipped'),
    'onboarding saved',
  );
  const before = await snapshot();
  assert.equal(before[0].length, 2);
  assert.equal(before[1].length, 2);
  assert.notDeepEqual(before[1][0].current.garden, before[1][1].current.garden);
  const outside = await context.newPage();
  await outside.goto(origin);
  active = 1;
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.ready).update();
  });
  await until(
    () => page.evaluate(async () => (await navigator.serviceWorker.ready).waiting?.state === 'installed'),
    'install waiting worker',
  );
  assert.ok(
    await page.evaluate(
      async (stamp) => (await (await fetch('./index.html')).text()).includes(stamp),
      stamps[0],
    ),
  );
  await page.close();
  page = outside;
  await until(
    () =>
      page.evaluate(async ([old, next]) => {
        const reg = await navigator.serviceWorker.getRegistration('./play/');
        const names = await caches.keys();
        return (
          reg?.active?.state === 'activated' &&
          !reg.waiting &&
          !names.some((n) => n.endsWith(old)) &&
          names.some((n) => n.endsWith(next))
        );
      }, stamps),
    'activate new worker',
  );
  const cached = await page.evaluate(async (stamp) => {
    const name = (await caches.keys()).find((n) => n.endsWith(stamp));
    const c = await caches.open(name);
    const html = await Promise.all(
      ['play/', 'play/index.html'].map(async (path) => (await c.match(path, { ignoreVary: true })).text()),
    );
    return html.every((text) => text.includes('content="' + stamp + '"'));
  }, stamps[1]);
  assert.ok(cached);
  await context.setOffline(true);
  const response = await page.goto(base);
  assert.ok(response.fromServiceWorker());
  await page.locator('[data-land-target="farm"]').waitFor({ timeout: 14000 });
  assert.equal(await page.locator('[data-land-target]:visible').count(), 8);
  assert.equal(await page.locator('meta[name=little-acres-build]').getAttribute('content'), stamps[1]);
  assert.deepEqual(await snapshot(), before);
  console.log('Offline launch retained both full profiles and farm records, prior cache retired');
  for (const person of before[0]) {
    await page.goto(base + '?world=little-acres');
    await page.locator('.la-tag').filter({ hasText: person.displayName }).click();
    await hit('Visit Little Acres');
    await button('Farm menu').or(button('Not now')).first().waitFor();
    if (await button('Not now').isVisible()) await hit('Not now');
    await hit('Zoom out');
    await page.locator('[data-land-target="farm"]').waitFor();
    const after = await snapshot();
    assert.equal(after[1].length, 2);
    for (const { current: f } of before[1]) {
      const now = after[1].find((w) => w.current.profileId === f.profileId).current;
      for (const key of ['wallet', 'garden']) assert.deepEqual(now[key], f[key]);
      assert.deepEqual(now.dayState.chores, f.dayState.chores);
    }
    console.log('Reopened farm offline', person.displayName, 'wallet, garden, jobs intact');
  }
  await page.reload();
  await page.locator('[data-land-target="farm"]').waitFor();
  assert.deepEqual(errors, []);
} catch (e) {
  console.error(
    (
      await page
        .locator('body')
        .innerText()
        .catch(() => '')
    ).slice(0, 480),
    errors,
  );
  throw e;
} finally {
  await browser.close();
  server.close();
  for (const build of builds) await build.close();
}
