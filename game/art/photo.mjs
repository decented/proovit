// Photograph the models for the flat picture games, into src/ui/minigames/art/:
//   node art/photo.mjs <port> [name,name,…]
// Needs a dev server on <port>. Models that only exist to be photographed are
// built from art/flat.py first when they are missing or older than it.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const [port, only] = process.argv.slice(2);
const out = here('../src/ui/minigames/art/');
fs.mkdirSync(out, { recursive: true });

const script = here('flat.py'); const models = here('flat/');
const built = fs.existsSync(models) ? fs.readdirSync(models).filter((f) => f.endsWith('.json')).map((f) => fs.statSync(models + f).mtimeMs) : [];
if (!only && (built.length === 0 || Math.min(...built) < fs.statSync(script).mtimeMs)) execFileSync('bash', [here('build.sh'), 'flat.py'], { stdio: 'inherit' });

const dir = process.env.HOME + '/.cache/ms-playwright';
const exe = fs.readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort().map((d) => `${dir}/${d}/chrome-linux64/chrome`).filter((f) => fs.existsSync(f)).pop();
const browser = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { console.log('ERROR', e.message); process.exitCode = 1; });
  // Saving a picture makes the dev server tell every page to reload; this one must not hear it.
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`http://127.0.0.1:${port}/art/photo.html`);
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 90000 });
  for (const name of only ? only.split(',') : await page.evaluate(() => Object.keys(window.shots))) {
    for (const { file, data, ...size } of await page.evaluate((n) => window.shots[n](), name)) {
      const bytes = Buffer.from(data, 'base64');
      const named = file.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      fs.writeFileSync(`${out}${named}.webp`, bytes);
      console.log(named.padEnd(16), `${(bytes.length / 1024).toFixed(1)} KB`, JSON.stringify(size));
    }
  }
} finally { await browser.close(); }
const all = fs.readdirSync(out).filter((f) => f.endsWith('.webp'));
console.log(`${all.length} pictures, ${(all.reduce((n, f) => n + fs.statSync(out + f).size, 0) / 1024).toFixed(0)} KB in all`);
