// A production playthrough with disposable local keepers and no external service.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { launchPlaytest } from './playtest-browser.mjs';
import { preview } from 'vite';
import { createUpdateTest } from './playtest-update.mjs';

const useFirefox = process.argv.includes('--firefox');
const slowTouch = process.argv.includes('--slow-touch');
const hybrid = process.argv.includes('--hybrid') && !useFirefox;
const gpu = process.argv.includes('--gpu');
const root = fileURLToPath(new URL('../', import.meta.url));
const update = process.argv.includes('--update') ? createUpdateTest(root) : null;
const server = await preview({
  root, build:{outDir:'dist-site'}, preview:{host:'127.0.0.1', port:0},
  plugins:update ? [update.plugin] : [],
});
let browser;
try {
  const port = server.httpServer.address().port;
  browser = await launchPlaytest(useFirefox, gpu);
  for (const focus of ['9','bonds-10']) {
    const touch = focus === 'bonds-10';
    const context = await browser.newContext({
      reducedMotion:touch ? 'reduce' : 'no-preference', hasTouch:touch || hybrid, isMobile:touch && !useFirefox,
      viewport: touch ? {width:390,height:844} : {width:1024,height:768},
    });
    try {
      await playFocus(context, 'http://127.0.0.1:' + port, focus);
    } catch (error) {
      const page = context.pages()[0];
      if (page) console.error(await page.locator('body').innerText({timeout:1500}).catch(() => ''));
      throw error;
    } finally {
      await context.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
}

async function readWorld(page, keeper) {
  return page.evaluate(async keeper => {
    function request(op) {
      return new Promise((resolve,reject) => {
        op.onsuccess = () => resolve(op.result);
        op.onerror = () => reject(op.error);
      });
    }
    const db = await request(indexedDB.open('little-acres'));
    try {
      const worlds = await request(db.transaction('worlds').objectStore('worlds').getAll());
      if (!keeper) return worlds[0]?.current;
      const profiles = await request(db.transaction('profiles').objectStore('profiles').getAll());
      const id = profiles.find(p => p.displayName === keeper)?.profileId;
      return worlds.find(w => w.current.profileId === id)?.current;
    } finally {
      db.close();
    }
  }, keeper);
}

async function waitForWorld(page, match, keeper, timeout = 20000) {
  const end = Date.now() + timeout;
  do {
    const world = await readWorld(page, keeper);
    if (world && match(world)) return world;
    await new Promise(resolve => setTimeout(resolve,timeout > 20000 ? 750 : 80));
  } while (Date.now() < end);
  throw new Error('Timed out waiting for the farm checkpoint');
}

async function checkOfflineSheets(page) {
  const [sheet] = await Promise.all([
    page.context().waitForEvent('page'),
    page.getByRole('link',{name:'Optional play and learning observations'}).click(),
  ]);
  try {
    await sheet.getByRole('heading',{name:'Can you save and return?'}).waitFor();
    await sheet.emulateMedia({media:'print'});
    assert.equal(await sheet.locator('.sheet:visible').count(), 4);
    // Inspect exactly what is visible when the print dialogue opens.
    await sheet.evaluate(() => {
      window.print = () => {
        const pages = [...document.querySelectorAll('.sheet')].filter(s => s.offsetHeight);
        document.body.dataset.pages = pages.map(s => s.id).join(',');
        window.dispatchEvent(new Event('afterprint'));
      };
    });
    for (const id of ['visits','learning','device','group']) {
      await sheet.locator('#' + id + ' button').evaluate(button => button.click());
      assert.equal(await sheet.locator('body').getAttribute('data-pages'), id);
      assert.equal(await sheet.locator('.sheet:visible').count(), 4);
    }
    await sheet.emulateMedia({media:'screen'});
    await sheet.getByRole('link',{name:'First visits'}).click();
    await sheet.getByRole('heading',{name:'Kitchen-table café'}).waitFor();
    await sheet.emulateMedia({media:'print'});
    assert.equal(await sheet.locator('main section:visible').count(), 1);
    assert.ok(await sheet.locator('#activity').isVisible());
    assert.equal(await sheet.locator('#activity .places span:visible').count(), 10);
    const seats = await sheet.locator('#activity .tables span:visible').evaluateAll(tables =>
      tables.map(table => table.children.length));
    assert.deepEqual(seats, [4, 4, 4, 4]);
  } finally {
    await sheet.close();
  }
}

async function playFocus(context, origin, focus) {
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  if (focus === 'bonds-10' && slowTouch && !useFirefox) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', {rate:3});
  }
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const button = name => page.getByRole('button',{name,exact:true});
  const press = locator => bonds ? locator.tap() : locator.click();
  const click = name => press(button(name));
  const form = page.locator('form.mg-answer');
  const table = page.getByRole('combobox',{name:'Times table or number bonds'});
  const bonds = focus === 'bonds-10';

  async function openMap(pin) {
    await click('Grown-ups');
    for (const digit of pin) await click(digit);
    await page.getByText('Maths coverage',{exact:true}).click();
    await table.waitFor();
  }
  const jobsTable = page.getByRole('table',{name:'Today’s jobs'});
  function jobLabel(job) {
    const chores = {feeding:'Feeding',water:'Fresh water','mucking-out':'Mucking out','egg-collection':'Egg collecting'};
    const pens = {'goat-pen':'goat pen','rabbit-run':'rabbit run','chicken-coop':'hen house','duck-pond':'duck pond'};
    return chores[job.choreId] + ' at the ' + pens[job.habitat];
  }
  async function startJob(keeper, job) {
    const target = job ? jobsTable.getByRole('button',{name:jobLabel(job), exact:true}) : jobsTable.getByRole('button').first();
    await press(target);
    await form.waitFor();
    const w = await waitForWorld(page, w => w.dayState.resumePoint?.taskInstance, keeper);
    return w.dayState.resumePoint;
  }
  async function answer(task, offset = 0) {
    if (task.unknownSlot === 'moreSide') {
      const side = task.canonicalAnswer > 0 ? 0 : task.canonicalAnswer === 0 ? 1 : 2;
      await form.locator('button').nth((side + offset) % 3).click();
    } else {
      const input = form.locator('input');
      await input.fill(String(task.canonicalAnswer + offset));
      if (bonds) await form.getByRole('button',{name:'Check',exact:true}).tap();
      else await input.press('Enter');
    }
  }

  await page.goto(origin + '/home-education/');
  // Schools can host more than one offline application on the same origin.
  // Keep a neighbour's copy of the guide and an older farm in another path.
  if (!bonds) await page.evaluate(async () => {
    async function seed(name, url) {
      const cache = await caches.open(name);
      await cache.put(url, new Response('Other offline copy'));
    }
    await seed('school-library', '/play/family/first-visits.html');
    await seed('little-acres-111111111111', '/another-farm/');
    await seed('little-acres-222222222222', '/play/');
  });
  await page.getByRole('link',{name:'Start a farm'}).click();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  if (!bonds) {
    const names = await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      return caches.keys();
    });
    assert.ok(names.includes('school-library'), 'Preserve other offline apps on this host');
    assert.ok(names.includes('little-acres-111111111111'), 'Preserve farms under another path');
    assert.ok(!names.includes('little-acres-222222222222'), 'Retire this installation’s previous build');
  }
  await page.locator('input').nth(0).fill('Rowan');
  await page.locator('input').nth(1).fill('Willow Farm');
  if (bonds) {
    await click('Grown-ups: choose practice first');
    for (const digit of '13791379') await click(digit);
    await table.waitFor();
  } else {
    await click('Off to the farm');
    await click("I'll look round myself");
    await click('Go on');
    if (hybrid) {
      // One finger holds still throughout. Releasing it must not act as a tap.
      await button('Today’s jobs').waitFor();
      const cdp = await context.newCDPSession(page);
      const touch = (type, ...xs) => cdp.send('Input.dispatchTouchEvent',
        {type, touchPoints:xs.map((x,id) => ({x,y:390,id}))});
      await touch('touchStart', 482, 542);
      await touch('touchMove', 482, 612);
      await touch('touchEnd');
      const stick = page.getByRole('application',{name:'Move'});
      await stick.waitFor();
      await page.keyboard.press('ArrowLeft');
      await stick.waitFor({state:'hidden'});
      await page.mouse.move(500,390);
      await page.mouse.wheel(0,350);
      await button('Today’s jobs').tap();
      console.log('Passed hybrid touch, keyboard and wheel control changes');
    } else await click('Today’s jobs');
    await click('Save and finish for now');
    await openMap('13791379');
  }
  await table.selectOption(focus);
  await click(bonds ? 'Practise these number bonds on the farm' : 'Practise this table on the farm');
  await page.getByRole('status').filter({hasText:'Rowan is practising'}).waitFor();
  await context.setOffline(true);
  await click('Back');
  await click('Play');
  if (bonds) {
    await click("I'll look round myself");
    await click('Go on');
    await click('Today’s jobs');
  }
  const first = await startJob();
  for (const control of [page.locator('.mg-prompt').first(), form.locator('input'), form.getByRole('button',{name:'Check',exact:true})]) {
    const visibleAtEntry = await control.evaluate(el => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.top >= -1 && r.bottom <= innerHeight + 1 &&
        r.left >= -1 && r.right <= innerWidth + 1;
    });
    assert.ok(visibleAtEntry, 'Question and answer controls should be on screen when the job opens');
  }
  assert.equal(first.intent.atomId, bonds ? 'bonds.to10.1plus9' : 'mult.fact.9x10');
  assert.ok(first.intent.selectionReasonCodes.includes(bonds ? 'BOND_PRACTICE' : 'TABLE_PRACTICE'));
  if (bonds) {
    await answer(first.taskInstance,1);
    await form.getByText('Not quite. Have another go.',{exact:true}).waitFor();
    await answer(first.taskInstance,2);
    await form.getByText(/one step together/).waitFor();
    const clue = form.locator('.mg-retry-clue');
    await clue.waitFor();
    const explanation = await clue.locator('[aria-live]').innerText();
    await clue.getByRole('button',{name:'Hear the clue'}).tap();
    const operands = first.taskInstance.canonicalExpression.match(/\d+/g);
    assert.ok(operands?.every(n => explanation.includes(n)), first.taskInstance.canonicalExpression + ' / ' + explanation);
    await waitForWorld(page, w => w.dayState.resumePoint?.answerProgress?.misses >= 2);
    await page.reload();
    await click('Play');
    await form.getByText(explanation,{exact:true}).waitFor();
    const restored = await waitForWorld(page, w => w.dayState.resumePoint?.taskInstance);
    assert.equal(restored.dayState.resumePoint.taskInstance.instanceId, first.taskInstance.instanceId);
  }
  await answer(first.taskInstance);
  await button('Save and finish for now').waitFor();

  if (!bonds) {
    const ordinary = await startJob();
    assert.ok(!ordinary.intent.selectionReasonCodes.includes('TABLE_PRACTICE'));
    await answer(ordinary.taskInstance);
    await button('Save and finish for now').waitFor();
    const inverse = await startJob();
    assert.equal(inverse.taskInstance.canonicalExpression, '45 / 9');
    assert.ok(inverse.intent.selectionReasonCodes.includes('TABLE_PRACTICE'));
    await click('Not today');
    await waitForWorld(page, w => w.dayState.restTablePractice);
    await page.reload();
    await click('Play');
    const resumed = await startJob();
    assert.ok(!resumed.intent.selectionReasonCodes.includes('TABLE_PRACTICE'));
    await answer(resumed.taskInstance);
  }
  await click('Save and finish for now');
  await openMap('1379');
  assert.equal(await table.inputValue(), focus);
  const report = page.getByRole('table',{name:bonds ? 'Number bonds to 10' : 'Practice with the 9 times table'});
  const evidence = report.getByRole(bonds ? 'row' : 'cell').filter({
    has:page.getByText(bonds ? '1 + 9' : '10 × 9',{exact:true}),
  });
  const map = page.locator('article').filter({has:report});
  const reference = map.getByRole('link',{name:bonds ? 'DfE Year 1 · addition and subtraction' : 'DfE Year 4 · multiplication and division'});
  assert.ok((await reference.getAttribute('href')).includes('gov.uk/government/publications/'));
  assert.match(await evidence.innerText(), bonds ? /with in-game help/ : /Answered 90 on the first try/);
  await click(bonds ? 'Clear number bond practice' : 'Clear table practice');
  await page.getByRole('status').filter({hasText:'Rowan follows the farm'}).waitFor();
  if (!bonds) await checkOfflineSheets(page);
  if (!bonds && process.argv.includes('--stall')) {
    await click('Back');
    await click('Play');
    await click('Make an egg stall');
    await click('Clover Eggs');
    await page.getByText('Your sign is up.',{exact:false}).waitFor();
    await click('Half a dozen (6 eggs)');
    async function pack(size) {
      await form.waitFor();
      const world = await waitForWorld(page,w => w.dayState.resumePoint?.project === 'egg-stall');
      const task = world.dayState.resumePoint.taskInstance;
      const { capacity, groupSize, have, total } = task.variables;
      assert.equal(capacity ?? groupSize, size);
      assert.equal(task.canonicalExpression, capacity ? `${size} - ${have}` : `${total} / ${size}`);
      await answer(task);
      await click('Put the order on your stall');
    }
    await pack(6);
    await page.getByText(/Finish the morning jobs, then open the gate/).waitFor();
    await click('Back to the farm');
    await click('Save and finish for now');
    await page.reload();
    await page.getByText(/Finish the morning jobs, then open the gate/).waitFor();
    await openMap('1379');
    await page.getByText('Check this device',{exact:true}).click();
    const build = await page.locator('meta[name="little-acres-build"]').getAttribute('content');
    assert.match(build, /^[a-f0-9]{12}$/);
    await page.getByText('Game build ' + build).waitFor();
    if (update) await update.checkMissingFile(page);
    await click('Check offline files');
    await page.getByRole('status').filter({hasText:'All the offline files for this build'}).waitFor();
    await click('Check the next visit');
    await click('Back');
    await click('Play');
    const jobs = (await readWorld(page)).dayState.chores.filter(c => c.status !== 'done');
    for (const job of jobs.reverse()) {
      const checkpoint = await startJob(undefined, job);
      assert.equal(checkpoint.choreId,job.choreId);
      assert.equal(checkpoint.choreHabitat,job.habitat);
      await answer(checkpoint.taskInstance);
      await waitForWorld(page,w => w.dayState.chores.some(c =>
        c.choreId === job.choreId && c.habitat === job.habitat && c.status === 'done'));
      await jobsTable.getByRole('img',{name:jobLabel(job) + ', done',exact:true}).waitFor();
    }
    assert.equal(await jobsTable.getByRole('button').count(),0);
    await click('Walk to the gate');
    for (let line = 0; line < 4; line++) await click('Continue');
    await click('Open the gates');
    const firstPickup = await waitForWorld(page,w => w.eggStall.ordersCollected === 1, undefined,180000);
    await click('Farm menu');
    await click('Save and leave');
    await openMap('1379');
    const check = page.locator('details').filter({hasText:'Check this device'});
    assert.match(await check.innerText(), /Farm with visitors · (Full|Simple) · Gaps between frames · [1-9]\d* measured/);
    console.log('Passed the single-visit graphics check on build ' + build);
    console.log(await check.locator('.la-iconlabel').filter({hasText:'Gaps between frames '}).allTextContents());
    await page.reload();
    await click('Visit your egg stall');
    await click('Take another egg order');
    await click('A dozen (12 eggs)');
    await pack(12);
    await page.getByText(/Look for your customer at the egg counter/).waitFor();
    await click('Back to the farm');
    const second = await waitForWorld(page,w => w.eggStall.ordersCollected === 2,undefined,210000);
    assert.equal(firstPickup.eggStall.boxSize, 6);
    assert.equal(second.eggStall.boxSize, 12);
    assert.equal(second.eggStall.sign,'clover');
    assert.equal(second.eggStall.stage,'collected');
    assert.deepEqual(second.dayState.gateVisit.turnout, firstPickup.dayState.gateVisit.turnout);
    await click('Today’s jobs');
    await click('Open the value box');
    await button('Into the wallet').waitFor();
    const coins = await page.locator('button.la-coin').all();
    assert.ok(coins.length > 0, 'Starter keeper can count the takings');
    for (const coin of coins) await coin.press('Enter');
    await click('Into the wallet');
    await click('Stop and save');
    await button('Play').waitFor();
    await page.reload();
    await openMap('1379');
    const closed = await readWorld(page);
    const takings = second.dayState.gateVisit.turnout.contributions.reduce((sum,c) => sum + c.amountMinor, 0);
    assert.equal(closed.dayState.phase, 'dayComplete');
    assert.equal(closed.wallet.balanceMinor, second.wallet.balanceMinor + takings);
    assert.equal(closed.totalsHistory.length, 1);
    assert.equal(closed.eggStall.ordersCollected, 2);
    assert.equal(await check.locator('button').filter({hasText:'Check the next visit'}).count(), 1);
    assert.doesNotMatch(await check.textContent(), /gaps between frames/i);
    console.log('Passed a complete offline day, two collected orders, coin counting and a saved wallet');
  }
  if (!bonds) {
    const group = page.getByText('Co-op and school group on this device',{exact:true});
    await group.click();
    await page.getByRole('textbox',{name:'New keeper aliases, one per line'}).fill('Finch\nRook');
    await page.getByRole('combobox',{name:'Seven-day practice focus'}).selectOption('11');
    await click('Save group and focus');
    await page.getByRole('heading',{name:'Group practice note'}).waitFor();
    await click('Back');
    await page.getByRole('button',{name:/Finch.*farm/}).click();
    await click('Play');
    await click("I'll look round myself");
    await click('Go on');
    await click('Today’s jobs');
    const groupJob = await startJob('Finch');
    assert.ok(groupJob.intent.selectionReasonCodes.includes('GROUP_FOCUS'));
    assert.equal(groupJob.intent.atomId, 'mult.fact.10x11');
    const groupTask = groupJob.taskInstance;
    await answer(groupTask, 1);
    assert.ok(!(await form.getByRole('button',{name:'Hear the clue'}).isVisible()));
    const addedFactors = 10 + 11;
    await answer(groupTask, addedFactors - groupTask.canonicalAnswer);
    const clue = form.locator('.mg-retry-clue');
    await clue.getByText(/Where do you finish/).waitFor();
    const pieces = await clue.locator('.mg-clue-group i').count();
    assert.ok(pieces === 10 || pieces === 11);
    await clue.getByRole('button',{name:'Hear the clue'}).press('Enter');
    await form.locator('input').fill('3');
    await waitForWorld(page, w => {
      const progress = w.dayState.resumePoint?.answerProgress;
      return progress?.draft === '3' && progress.retryClueAnswer === addedFactors && progress.misses === 2;
    }, 'Finch');
    await page.reload();
    const keeper = page.getByRole('button',{name:/Finch.*farm/,pressed:true});
    await keeper.waitFor();
    if (hybrid) {
      // A busy device may briefly refuse new WebGL contexts. Keep the same
      // sibling, clue and draft for a retry while still offline.
      const getContext = await page.evaluateHandle(() => HTMLCanvasElement.prototype.getContext);
      await page.evaluate(original => {
        HTMLCanvasElement.prototype.getContext = function (id, ...args) {
          return id === 'webgl2' ? null : original.call(this, id, ...args);
        };
      }, getContext);
      await click('Play');
      await page.getByRole('alert').filter({hasText:'The 3D farm could not open'}).waitFor();
      await keeper.waitFor();
      await page.evaluate(original => { HTMLCanvasElement.prototype.getContext = original; }, getContext);
      await getContext.dispose();
    }
    await click('Play');
    await clue.getByText(/Where do you finish/).waitFor();
    assert.equal(await clue.locator('.mg-clue-group i').count(), pieces);
    assert.equal(await form.locator('input').inputValue(), '3');
    if (hybrid) console.log('Passed offline recovery after the browser refused a 3D context');
    await answer(groupJob.taskInstance);
    await click('Save and finish for now');
    await openMap('1379');
    await page.getByRole('heading',{name:'Finch’s maths map'}).waitFor();
    await group.click();
    const note = page.locator('article').filter({has:page.getByRole('heading',{name:'Group practice note'})});
    await note.waitFor();
    assert.match(await note.getByRole('row').filter({hasText:'Finch'}).innerText(), /Reached 110 with in-game help/);
    assert.match(await note.getByRole('row').filter({hasText:'Rook'}).innerText(), /No activity recorded in this period/);
    assert.ok(!(await note.innerText()).includes('Rowan'));
    console.log('Passed assigned group table, keeper selection and individual observations');
    if (process.argv.includes('--stall')) {
      // A well-used farm contains visitors, purchases, evidence and an
      // actual day boundary. Round trip it as well as the map-only saves.
      const before = await readWorld(page, 'Rowan');
      await click('Rowan');
      await click('Back up or restore a keeper');
      await click('Prepare encrypted backup');
      const pane = page.locator('.keeper-files');
      const code = await pane.locator('textarea').inputValue();
      const downloading = page.waitForEvent('download');
      await click('Download keeper file');
      const file = await downloading;
      const chunks = [];
      for await (const chunk of await file.createReadStream()) chunks.push(chunk);
      await file.delete();
      await click('Close and hide code');
      await click('Back up or restore a keeper');
      await pane.locator('input[type=file]').setInputFiles({
        name:'copy.proovit', mimeType:'application/octet-stream', buffer:Buffer.concat(chunks),
      });
      await pane.locator('input[type=password]').fill(code);
      await click('Check file');
      const alias = page.getByLabel('Name for the new keeper');
      assert.equal(await alias.inputValue(), '', 'No accidental duplicate name');
      await click('View progress');
      const details = pane.locator('.keeper-report');
      await details.getByRole('heading', {name:'Progress for Rowan'}).waitFor();
      assert.match(await details.innerText(), /Farm wallet holds/);
      assert.doesNotMatch(await details.innerText(), /Finch|Rook/);
      await click('Back to file preview');
      await alias.fill('Rowan');
      await click('Restore as new keeper');
      await pane.getByRole('status').filter({hasText:/name/}).waitFor();
      await alias.fill('Oak');
      await click('Restore as new keeper');
      await page.getByText('Oak is ready to play on this device.').waitFor();
      const copy = await readWorld(page, 'Oak');
      assert.notEqual(copy.profileId, before.profileId);
      assert.deepEqual(JSON.parse(JSON.stringify(copy)), JSON.parse(JSON.stringify({ ...before, profileId: copy.profileId })));
      assert.deepEqual(await readWorld(page, 'Rowan'), before);
      console.log('Passed full farm handover, name collision, original and copied day, stall, visitors and wallet');
    }
  }
  if (bonds && update) await update.exercise(page, readWorld);
  assert.deepEqual(errors,[]);
  console.log('Passed offline playthrough for ' + (bonds ? 'number bonds to ten' : 'the nine times table'));
}
