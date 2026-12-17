// Photograph the front door's picture into src/app/shell/art/:
//   node art/hero.mjs <port> [wide,phone] ['{"wide":{"fov":44}}']
// Needs a dev server on <port>. The optional JSON adjusts a shot's framing
// while composing; put the numbers you settle on into art/hero.ts.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const [port, only, patch] = process.argv.slice(2);
const out = here('../src/app/shell/art/');
fs.mkdirSync(out, { recursive: true });

const dir = process.env.HOME + '/.cache/ms-playwright';
const exe = fs.readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort().map((d) => `${dir}/${d}/chrome-linux64/chrome`).filter((f) => fs.existsSync(f)).pop();
const browser = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { console.log('ERROR', e.message); process.exitCode = 1; });
  // Saving a picture makes the dev server tell every page to reload; this one must not hear it.
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`http://127.0.0.1:${port}/art/hero.html`);
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 90000 });
  if (patch) await page.evaluate((p) => { for (const [n, v] of Object.entries(p)) window.hero.adjust(n, v); }, JSON.parse(patch));
  let total = 0;
  for (const name of only ? only.split(',') : await page.evaluate(() => window.hero.names)) {
    const { file, data, w, h } = await page.evaluate((n) => window.hero.take(n), name);
    const bytes = Buffer.from(data, 'base64');
    fs.writeFileSync(`${out}${file}.webp`, bytes);
    total += bytes.length;
    console.log(file.padEnd(12), `${w}x${h}`, `${(bytes.length / 1024).toFixed(1)} KB`);
  }
  console.log(`${(total / 1024).toFixed(1)} KB in all`);
} finally { await browser.close(); }
