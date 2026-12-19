// Printable handouts from the packaged pages. Chromium uses an empty
// temporary profile. No personal notes, browser headers or URLs are printed.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { chromeOptions } from './playtest-browser.mjs';

const site = new URL('../dist-usb/site/', import.meta.url);
const html = await readFile(new URL('play/index.html', site), 'utf8');
const version = html.match(/name="little-acres-build" content="([a-f0-9]{12})"/)?.[1];
assert.ok(version, 'Run npm run build:usb first');
const out = new URL('../../dist/proovit-' + version + '/print/', import.meta.url);
const browser = await chromium.launch(chromeOptions());
try {
  const page = await browser.newPage({ reducedMotion: 'reduce', offline: true });
  await page.emulateMedia({ media: 'print' });
  for (const [name, path, pages] of [
    ['home-education', 'home-education/index.html', 2],
    ['schools', 'schools/index.html', 2],
    ['kitchen-table-cafe', 'play/family/first-visits.html', 1],
    ['market-day', 'play/family/market-day.html', 1],
    ['village-lunch', 'play/family/village-lunch.html', 1],
    ['optional-notes', 'play/family/field-notes.html', 4],
  ]) {
    await page.goto(new URL(path, site).href);
    await page.evaluate(async () => {
      // These documents travel separately from the site. Chrome otherwise
      // writes each link as an absolute path on the build computer. Keep the
      // human-readable reference and the original link on the website.
      for (const anchor of document.querySelectorAll('a[href]')) {
        if (anchor.protocol === 'file:') {
          anchor.removeAttribute('href');
          anchor.style.color = 'inherit';
          anchor.style.textDecoration = 'none';
        }
      }
      await document.fonts.ready;
    });
    for (const format of ['A4', 'Letter']) {
      const dir = new URL(format + '/', out);
      await mkdir(dir, { recursive: true });
      const bytes = await page.pdf({
        format, printBackground: true, tagged: true, displayHeaderFooter: true,
        headerTemplate: '<span></span>',
        footerTemplate: '<div style="width:100%;margin:0 14mm;color:#456253;font:8pt Arial,sans-serif;display:flex;justify-content:space-between">' +
          '<span>Proovit &nbsp; · &nbsp; Build ' + version + '</span><span>The Proovit contributors &nbsp; · &nbsp; CC BY 4.0</span></div>',
        margin: { top: '14mm', left: '14mm', right: '14mm', bottom: '14mm' },
      });
      // Chrome emits one /Page object per sheet. Catch unexpected overflow
      // before distributing a handout with an orphaned line or blank page.
      const pdf = bytes.toString('latin1');
      assert.doesNotMatch(pdf, /file:\/\//i, name + ' contains a local URL');
      const count = (pdf.match(/\/Type\s*\/Page\b/g) ?? []).length;
      console.log(format, name, count, 'page(s)');
      assert.equal(count, pages, name + ' has an unexpected print layout on ' + format);
      await writeFile(new URL(name + '.pdf', dir), bytes);
    }
  }
} finally {
  await browser.close();
}
