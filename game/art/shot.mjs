// Photograph the gallery:  node art/shot.mjs <port> <out.png> <width> <height> '<query>' [more: out w h query …]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const fs = await import('node:fs'); const dir = process.env.HOME + '/.cache/ms-playwright';
const exe = fs.readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort().map((d) => `${dir}/${d}/chrome-linux64/chrome`).filter((f) => fs.existsSync(f)).pop();
const browser = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const [port, ...rest] = process.argv.slice(2);
for (let i = 0; i < rest.length; i += 4) {
  const [out, w, h, query] = rest.slice(i, i + 4);
  const page = await browser.newPage({ viewport: { width: +w, height: +h } });
  page.on('pageerror', (e) => { console.log('ERROR', e.message); process.exitCode = 1; });
  await page.goto(`http://127.0.0.1:${port}/gallery.html?${query}`);
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 90000 });
  console.log((await page.evaluate(() => window.galleryInfo)).join('\n'));
  await page.screenshot({ path: out });
  await page.close();
}
await browser.close();
