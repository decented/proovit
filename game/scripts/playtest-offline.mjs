// Run after stage-offline.mjs. Only this test needs Playwright and Chrome.
// The disposable browser keeps its own disk profile across three launches.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdtemp, readdir, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { chromeOptions } from './playtest-browser.mjs';
import { origin } from './offline-launcher.mjs';

const root = await mkdtemp(join(tmpdir(), 'little-acres-usb-'));
const stick = join(root, 'USB copy');
const installed = join(root, 'Little Acres');
const profile = join(root, 'browser');
const url = origin + '/play/';
let server;

async function start(dir, cwd) {
  const child = server = spawn(process.execPath, [join(dir, 'start.mjs')], { cwd });
  let errors = '';
  child.stderr.on('data', chunk => { errors += chunk; });
  const ready = await Promise.race([
    once(child.stdout, 'data').then(([line]) => String(line)),
    once(child, 'exit').then(() => errors),
  ]);
  assert.ok(ready.includes(url), ready);
  const guide = await fetch(origin + '/guide/');
  assert.equal(guide.status, 200);
  assert.match(guide.headers.get('content-type'), /text\/html/);
  assert.equal((await fetch(url + 'sw.js', { method: 'HEAD' })).headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal((await fetch(origin + '/START.txt')).status, 404);
}

async function stop() {
  if (server?.exitCode === null && !server.signalCode) {
    const closed = once(server, 'exit');
    server.kill();
    await closed;
  }
  server = undefined;
}

function refuses(dir, message) {
  const run = spawnSync(process.execPath, [join(dir, 'start.mjs')], { encoding: 'utf8', timeout: 5000 });
  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stderr, message);
}

async function visit(mode, expected, next) {
  const offline = mode === 'offline';
  const context = await chromium.launchPersistentContext(profile, {
    ...chromeOptions(['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
    reducedMotion: 'reduce', offline,
  });
  try {
    const errors = [];
    const page = context.pages()[0];
    page.setDefaultTimeout(20000);
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', route => {
      const target = new URL(route.request().url());
      if (!/^https?:$/.test(target.protocol) || target.origin === origin) return route.continue();
      errors.push('Unexpected request to ' + target.origin);
      return route.abort();
    });
    if (mode === 'install') {
      await page.goto(origin + '/worlds/');
      const pictures = await page.locator('img[src*="assets/worlds/"]').evaluateAll(images =>
        Promise.all(images.map(async image => {
          image.loading = 'eager';
          await image.decode();
          return image.currentSrc;
        })));
      assert.equal(new Set(pictures).size, 7, 'Missing world artwork');
    }
    const response = await page.goto(url);
    assert.ok(response.ok());
    if (offline) assert.ok(response.fromServiceWorker(), 'Relaunch must come from the installed copy');
    const button = name => page.getByRole('button', { name, exact: true });
    await button('Choose a world').waitFor();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const cached = await page.evaluate(async () => {
      const version = document.querySelector('meta[name=little-acres-build]').content;
      const { port1, port2 } = new MessageChannel();
      return new Promise(resolve => {
        const timer = setTimeout(() => resolve(null), 5000);
        port1.onmessage = ({ data }) => {
          clearTimeout(timer);
          resolve(data?.complete && data.build === version ? version : null);
        };
        navigator.serviceWorker.controller.postMessage('little-acres:offline-files', [port2]);
      });
    });
    assert.ok(cached, 'Worker is missing files for the running build');
    if (!expected) await page.locator('input').first().fill('Piper');
    await button('Choose a world').click();
    await page.locator('[data-destination="railway-island"]').click();
    if (!expected) await page.locator('[data-mission="harbour"]').click();
    else await page.locator('.journey-invite button').first().click();
    const answer = page.locator('.journey-job input');
    assert.equal(await answer.inputValue(), expected);
    if (next) {
      await answer.fill(next);
      await button('Save for later').click();
      await page.locator('.journey-invite button').first().waitFor();
    }
    assert.deepEqual(errors, []);
    console.log(mode, 'verified build', cached, expected ? 'restored draft ' + expected : 'with a new keeper');
  } finally {
    await context.close();
  }
}

try {
  await cp(process.argv[2] ?? new URL('../dist-usb/', import.meta.url), stick, { recursive: true });
  assert.deepEqual((await readdir(stick)).sort(), ['START.txt', 'site', 'start.mjs']);
  await start(stick, stick);
  refuses(stick, /in use/);
  await visit('install', '', '34');
  await stop();
  await rename(stick, installed);
  await visit('offline', '34', '57');
  await start(installed, root);
  await visit('restart', '57');
  await stop();
  await rm(join(installed, 'site/play/manifest.webmanifest'));
  refuses(installed, /copy the whole/);
  console.log('Passed offline relaunch, a moved launcher, a busy port and an incomplete copy.');
} finally {
  await stop();
  await rm(root, { recursive: true, force: true });
}
