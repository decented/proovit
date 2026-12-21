/** Real, offline, user-facing routes. The test reads local storage to check
 * separation. It never seeds or modifies the user's records. */
import assert from 'node:assert/strict';

// The classic project controls remain available through the scene menu.
// When WebGL is unavailable, the overview is already the entry screen.
export async function openDestinationTools(page, world, activate = target => target.click()) {
  const labels = {
    'robot-factory': ['Factory menu', 'Factory tools'],
    'railway-island': ['Train menu', 'Railway office'],
  }[world];
  if (!labels) return;
  const destination = page.locator(`.journey[data-world="${world}"]`);
  const menu = destination.getByRole('button', { name: labels[0], exact: true });
  const overview = destination.locator('.journey-overview');
  await menu.or(overview).first().waitFor();
  if (await menu.isVisible()) {
    await activate(menu);
    await activate(destination.getByRole('button', { name: labels[1], exact: true }));
  }
  await overview.waitFor();
}

/** Verify the links a visitor actually follows, including the first choice
 * with no existing profile and the alternative route via the map. */
export async function directions(browser, origin, read) {
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const button = name => page.getByRole('button', { name, exact: true });
  const dev = origin.includes(':5413/');
  const collect = async url => {
    await page.goto(url);
    const routes = await page.locator('a.place').evaluateAll(links => links.map(a => ({
      label: a.getAttribute('aria-label'), url: a.href,
    })));
    assert.equal(new Set(routes.map(r => r.url)).size, 1);
    assert.ok(routes.every(r => r.url.startsWith(origin + '?world=')));
    assert.ok(await page.locator('a[href$="?practice=everyday"]').count());
    return routes;
  };
  try {
    const routes = dev
      ? ['little-acres','starbase','dragon-academy','railway-island','dinosaur-expedition','robot-factory'].map(id => ({
          label: 'Visit ' + (id === 'railway-island' ? 'The Railway' : id.replace(/(^|-)([a-z])/g, (_, dash, first) => (dash ? ' ' : '') + first.toUpperCase())),
          url: origin + '?world=' + id,
        }))
      : await collect(new URL('../', origin).href);
    if (!dev) assert.deepEqual(await collect(new URL('../worlds/', origin).href), routes);
    for (const [i, { label, url }] of [...routes.slice(1), routes[0]].entries()) {
      const where = label.slice('Visit '.length);
      if (!dev && i === 0) await page.getByRole('link', { name: label, exact: true }).click();
      else await page.goto(url);
      await button(label).waitFor();
      assert.equal(await page.locator('h1').innerText(), where);
      assert.ok(await button('Choose a place').isVisible());
      if (i === 0) {
        assert.equal(await page.locator('input').count(), 1);
        await page.locator('input').first().fill('Robin');
        if (!dev) {
          await page.waitForFunction(() => !!navigator.serviceWorker.controller);
          await context.setOffline(true);
        }
      }
      if (where === 'Little Acres') {
        await button('Choose a place').click();
        await page.locator('[data-destination="little-acres"]').waitFor();
      } else {
        await page.locator('.la-door__scene svg').waitFor();
        await button(label).click();
        await openDestinationTools(page, new URL(url).searchParams.get('world'));
        await page.locator('.journey-scene').waitFor();
        assert.equal(await page.locator('h1').innerText(), where);
        await button('Places').click();
      }
      assert.equal(new URL(page.url()).searchParams.has('world'), false);
      await button('Keepers').click();
      await button('Choose a place').waitFor();
      assert.equal((await read(page, 'profiles')).length, 1);
      assert.equal((await read(page, 'worlds')).length, 0);
    }
    await page.goto(origin + '?world=constructor');
    await button('Choose a place').waitFor();
    assert.equal(await page.locator('h1').innerText(), 'Proovit');
    assert.equal((await read(page, 'evidence')).length, 0);
    assert.deepEqual(errors, []);
    console.log('Seven destinations, matching welcome art, direct and map entry, unknown link fallback and a single keeper');
  } finally { await context.close(); }
}

async function offline(browser, origin, route, exercise) {
  const dev = origin.includes(':5413/');
  const context = await browser.newContext({ viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce', hasTouch: true, isMobile: browser.browserType().name() === 'chromium' });
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(dev ? 9000 : 30000);
  page.on('pageerror', e => errors.push(e.message));
  const btn = name => page.getByRole('button', { name, exact: true });
  const tap = name => btn(name).first().tap();
  try {
    await page.goto(origin + route);
    if (!dev) {
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      await context.setOffline(true);
    }
    await exercise(page, tap, btn);
    assert.deepEqual(errors, []);
  } catch (e) {
    console.error((await page.locator('body').innerText()).slice(0, 1100));
    throw e;
  } finally { await context.close(); }
}

// Compute the answer from the *printed* lines, independently of the generator.
function readFigure(topic, lines) {
  const nums = lines.map(v => Number(v.replace(/[^\d.]/g, '')) * (v.includes('−') ? -1 : 1));
  const [a, b, c] = nums;
  switch (topic) {
    case 'everyday.payslip':
    case 'everyday.bill': return nums.reduce((sum, n) => sum + n).toFixed(2);
    case 'everyday.discount': return (a * (1 - b / 100)).toFixed(2);
    case 'everyday.proportion': return String(b / a * c);
    case 'everyday.rate': return (b / a).toFixed(2);
    case 'everyday.pay-hours': {
      const [, hours, minutes] = lines[0].match(/(\d+) h (\d+) min/);
      return ((Number(hours) + minutes / 60) * b).toFixed(2);
    }
    default: throw new Error('Unknown document');
  }
}

async function layout(page) {
  assert.deepEqual(await page.locator('.desk').evaluate(el => {
    const issues = [];
    if (el.scrollWidth > el.clientWidth + 1) issues.push('Horizontal overflow');
    for (const btn of el.querySelectorAll('button:not([hidden]),input')) {
      const box = btn.getBoundingClientRect();
      if (box.height < 47.9 || box.width < 47.9) issues.push(btn.textContent);
    }
    return issues;
  }), []);
  assert.doesNotMatch(await page.locator('.desk').innerText(), /⟦|\{\w+\}|\bNaN\b|\bundefined\b/);
}

export async function practice(browser, origin, read) {
  await offline(browser, origin, '?practice=everyday', async (page, tap) => {
    const menu = page.locator('.desk-topic');
    const entry = page.locator('.desk-entry');
    const rows = page.locator('.desk-rows dd');
    const card = id => page.locator('[data-topic="' + id + '"]');
    const open = async id => { await card(id).tap(); await entry.waitFor(); };
    await menu.first().waitFor();
    await layout(page);
    const topics = await menu.evaluateAll(els => els.map(el => el.dataset.topic));
    assert.equal(new Set(topics).size, 6);
    assert.equal((await read(page, 'profiles')).length, 0);
    for (const [i, topic] of topics.entries()) {
      await open(topic);
      const lines = await rows.allInnerTexts();
      const answer = readFigure(topic, lines);
      if (i === 0) {
        await entry.fill('a real name');
        await tap('Check figure');
        assert.match(await page.locator('#desk-feedback').innerText(), /pounds/);
        await entry.fill('0.01');
        await tap('Check figure');
        await tap('Give me a hint');
        await page.locator('.desk-hint').waitFor();
        await tap('All topics');
        await menu.first().waitFor();
        await page.reload();
        await open(topic);
        assert.deepEqual(await rows.allInnerTexts(), lines);
        assert.equal(await entry.inputValue(), '0.01');
        assert.equal(await page.locator('.desk-hint').isVisible(), true);
        assert.match(await page.locator('#desk-feedback').innerText(), /balance/);
      }
      if (i === 1) {
        await page.setViewportSize({ width: 320, height: 588 });
        await tap('Larger text');
        await tap('Contrast');
      }
      if (i === 3) {
        await page.setViewportSize({ width: 1024, height: 768 });
        await tap('Larger text');
        await tap('Contrast');
      }
      await layout(page);
      await entry.fill(answer);
      if (i % 2) await entry.press('Enter');
      else await tap('Check figure');
      await page.locator('.desk-working').waitFor();
      assert.equal(await page.locator('h1').innerText(), 'That adds up');
      await layout(page);
      if (i === 5) {
        await tap('Another example');
        await tap('Show the working');
        await page.locator('.desk-working').waitFor();
        assert.equal(await page.locator('h1').innerText(), 'Worked example');
      }
      await tap('All topics');
      await menu.first().waitFor();
    }
    const records = await read(page, 'evidence');
    assert.equal(records.length, 7);
    assert.equal(records[0].response.firstResponse, 1);
    assert.ok(records[0].interaction.latency.interrupted && records[0].support.assistLevel);
    assert.equal(records[6].response.scored, false);
    assert.ok(records.every(r => r.task.worldId === 'everyday' && r.profileId === 'local-everyday-v1'));
    assert.doesNotMatch(JSON.stringify(await read(page, 'meta')), /a real name/);
    await tap('Start screen');
    await page.locator('input').first().fill('Dove');
    assert.equal(new URL(page.url()).searchParams.has('practice'), false);
    await tap('Choose a place');
    await tap('Keepers');
    await tap('Everyday maths');
    await tap('Clear practice');
    await tap('Keep practice');
    assert.equal((await read(page, 'evidence')).length, 7);
    await tap('Clear practice');
    await tap('Clear Everyday maths');
    await page.locator('.desk-notice').waitFor();
    assert.equal((await read(page, 'evidence')).length, 0);
    assert.deepEqual((await read(page, 'profiles')).map(p => p.displayName), ['Dove']);
    assert.ok(!(await read(page, 'meta')).some(v => v.key === 'everyday:desk'));
    console.log('Everyday maths, six documents, independent totals, reload, larger text, worked example and isolated clearing');
  });
}

export async function school(browser, origin, read) {
  await offline(browser, origin, '', async (page, tap) => {
    const field = name => page.getByRole('textbox', { name, exact: true });
    const group = page.getByRole('combobox', { name: 'Choose a group' });
    const report = page.getByRole('heading', { name: 'Group practice note' });
    const save = async (name, aliases, focus) => {
      await field('Group name').fill(name);
      await field('New keeper aliases, one per line').fill(aliases);
      await page.getByRole('combobox', { name: 'Seven-day practice focus' }).selectOption(focus);
      await tap('Save group and focus');
      await report.waitFor();
    };
    await tap('Set up a group');
    assert.equal(await field('Group name').count(), 0);
    assert.equal((await read(page, 'profiles')).length, 0);
    for (const n of '13791379') await tap(n);
    await save('Willows', 'Finch\nWren', '9');
    await tap('New group');
    await save('Oaks', 'Rook\nJay', '7');
    assert.equal((await read(page, 'profiles')).length, 4);
    await tap('Back');
    const names = page.locator('.la-tag__name');
    await names.first().waitFor();
    assert.equal(await names.count(), 4);
    await group.selectOption({ label: 'Willows' });
    assert.deepEqual((await names.allInnerTexts()).sort(), ['Finch', 'Wren']);
    await group.selectOption({ label: 'Oaks' });
    assert.deepEqual((await names.allInnerTexts()).sort(), ['Jay', 'Rook']);
    await page.locator('.la-tag').filter({ hasText: 'Jay' }).tap();
    await tap('Choose a place');
    await page.locator('[data-destination="starbase"]').tap();
    await page.locator('[data-mission="array"]').tap();
    await page.locator('.journey-job').waitFor();
    const activity = async () => (await read(page, 'meta')).find(row => row.key.startsWith('journey.'))?.current.worlds.starbase.active;
    const task = await activity();
    assert.equal(task.intent.practiceFocus, 7);
    assert.ok(task.intent.selectionReasonCodes.includes('GROUP_FOCUS'));
    await tap('Leave this one');
    await page.locator('.journey-scene').waitFor();
    await page.reload();
    await tap('Choose a place');
    await page.locator('[data-destination="starbase"]').tap();
    await page.locator('[data-mission="array"]').tap();
    await page.locator('.journey-job').waitFor();
    assert.ok(!(await activity()).intent.selectionReasonCodes.includes('GROUP_FOCUS'));
    assert.equal((await read(page, 'evidence')).length, 1);
    assert.equal((await read(page, 'worlds')).length, 0);
    console.log('First-run group PIN, two registers, four keepers, class filter, cross-world practice and decline after offline restart');
  });
}

/** Move a test keeper between two completely separate browser profiles via
 * the actual download and file picker. No backup code is printed or kept. */
export async function backup(browser, origin, read) {
  let file, code;
  await offline(browser, origin, '', async (page, tap) => {
    await page.locator('input').first().fill('Maple');
    await tap('Choose a place');
    await page.locator('[data-destination="starbase"]').tap();
    await page.locator('[data-mission="launch"]').tap();
    await tap('A clue');
    await tap('Show me');
    await tap('See Starbase');
    await page.locator('[data-mission="array"]').tap();
    await page.locator('.journey-typed input').fill('123');
    await tap('Save for later');
    await tap('Places');
    await tap('Grown-ups');
    for (const n of '13791379') await tap(n);
    await tap('Sections');
    await tap('Maths and practice');
    await page.getByRole('combobox', { name: 'Curriculum reference' }).waitFor();
    await tap('Sections');
    await tap('Keepers and backups');
    await tap('Back up or restore a keeper');
    await page.setViewportSize({ width: 320, height: 600 });
    const pane = page.locator('.keeper-files');
    await pane.waitFor();
    assert.ok(await pane.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await tap('Prepare encrypted backup');
    const field = pane.locator('textarea');
    await field.waitFor();
    assert.ok(await field.evaluate(el => el.scrollHeight <= el.clientHeight + 2));
    code = await field.inputValue();
    const wait = page.waitForEvent('download');
    await tap('Download keeper file');
    const download = await wait;
    assert.doesNotMatch(download.suggestedFilename(), /Maple/i);
    const parts = [];
    for await (const part of await download.createReadStream()) parts.push(part);
    file = Buffer.concat(parts);
    await download.delete();
    assert.ok(file.length > 256 && !file.includes('Maple') && !file.includes(code));
    await tap('Close and hide code');
    await page.locator('.keeper-files').waitFor({ state: 'detached' });
    assert.equal((await read(page, 'profiles')).length, 1);
    assert.ok(!JSON.stringify(await read(page, 'meta')).includes(code));
  });
  await offline(browser, origin, '', async (page, tap) => {
    const pane = page.locator('.keeper-files');
    await tap('Restore a keeper');
    assert.equal(await pane.count(), 0);
    for (const digit of '38623862') await tap(digit);
    await pane.waitFor();
    const choose = buffer => pane.locator('input[type=file]').setInputFiles({
      buffer, name: 'keeper.proovit', mimeType: 'application/octet-stream',
    });
    const damaged = Buffer.from(file);
    damaged[damaged.length - 5] ^= 1;
    await choose(damaged);
    await pane.locator('input[type=password]').fill(code);
    await tap('Check file');
    await page.getByText(/Could not open the file/).waitFor();
    assert.equal((await read(page, 'profiles')).length, 0);
    await choose(file);
    await tap('Check file');
    const name = page.getByLabel('Name for the new keeper');
    await name.waitFor();
    assert.equal(await name.inputValue(), 'Maple');
    assert.equal((await read(page, 'profiles')).length, 0);
    await name.fill('Sycamore');
    await page.setViewportSize({ width: 320, height: 610 });
    await tap('View progress');
    const report = pane.locator('.keeper-report');
    await report.getByRole('heading', { name: 'Progress for Maple' }).waitFor();
    assert.match(await report.innerText(), /Starbase/);
    assert.equal(await report.locator('input,textarea,select').count(), 0);
    assert.ok(await pane.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    assert.equal((await read(page, 'profiles')).length, 0);
    assert.equal((await read(page, 'evidence')).length, 0);
    await tap('Back to file preview');
    assert.equal(await name.inputValue(), 'Sycamore');
    assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'View progress');
    await tap('Back');
    await pane.waitFor({ state: 'detached' });
    assert.equal((await read(page, 'profiles')).length, 0);
    await tap('Back up or restore a keeper');
    assert.equal(await pane.locator('input[type=password]').inputValue(), '');
    await choose(file);
    await pane.locator('input[type=password]').fill(code);
    await tap('Check file');
    await name.fill('Sycamore');
    await tap('Restore as new keeper');
    await page.getByText('Sycamore is ready to play on this device.').waitFor();
    await tap('Back');
    await tap('Back');
    await page.reload();
    await tap('Choose a place');
    await page.locator('[data-destination="starbase"]').tap();
    await page.locator('.journey-invite button').first().tap();
    assert.equal(await page.locator('.journey-typed input').inputValue(), '123');
    const [keeper] = await read(page, 'profiles');
    assert.equal(keeper.displayName, 'Sycamore');
    const rows = await read(page, 'evidence');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].profileId, keeper.profileId);
    assert.ok(rows[0].support.workedSolutionShown);
    assert.equal((await read(page, 'learners')).length, 1);
    assert.ok(!JSON.stringify(await read(page, 'meta')).includes(code));
    console.log('Encrypted handover, read-only progress, cancellation, tamper handling, saved draft, help and local records');
  });
}
