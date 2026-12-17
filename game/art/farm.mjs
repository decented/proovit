// Walk into the real farm and take pictures:
//   node art/farm.mjs <port> <outPrefix> <w> <h> <view,view,…> [low] [dist]
// views: spawn green goat rabbit coop pond barn gate office sheep donkey guinea — prints draw calls and triangles for each.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const fs = await import('node:fs'); const dir = process.env.HOME + '/.cache/ms-playwright';
const exe = fs.readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort().map((d) => `${dir}/${d}/chrome-linux64/chrome`).filter((f) => fs.existsSync(f)).pop();
const browser = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const [port, out, w, h, views, low, dolly] = process.argv.slice(2);
const at = { spawn: null, green: [0, 8], goat: [-13, 8.6], goatin: [-12, 5.5], rabbit: [13, 6], coop: [10, -8], pond: [-13.4, -12.5], barn: [-3, -9.5], gate: [0, 20], office: [8, 15.5], sheep: [-6, 11.4], donkey: [6, 7.4], guinea: [0, -6] };
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
page.on('pageerror', (e) => { console.log('ERROR', e.message); process.exitCode = 1; });
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' });
const click = (n) => page.getByRole('button', { name: n, exact: true }).first().click({ timeout: 90000 });
await page.locator('input').nth(0).fill('Rowan', { timeout: 90000 }); await page.locator('input').nth(1).fill('Willow Farm');
await click('Off to the farm'); await click("I'll look round myself"); await click('Go on'); await page.waitForTimeout(1500);
await page.evaluate((tier) => window.__littleAcres.world.setQualityPolicy(tier, false), low === 'low' ? 'low' : 'high');
for (const v of views.split(',')) {
  await page.evaluate(([p, d]) => {
    const w = window.__littleAcres.world;
    if (p) { w.keeper.pos = { x: p[0], z: p[1] }; w.keeper.rig.root.position.set(p[0], 0, p[1]); w.cameraRig.firstFrame = true; }
    if (d) w.cameraRig.distance = w.cameraRig.targetDistance = +d;
  }, [at[v], dolly]);
  await page.waitForTimeout(2500);
  console.log(v, await page.evaluate(() => { const r = window.__littleAcres.world.core.renderer; const i = (r.renderer ?? r).info.render; return `calls=${i.calls} tris=${i.triangles}`; }));
  await page.screenshot({ path: `${out}-${v}.png` });
}
await browser.close();
