// A production playthrough with disposable local keepers and no external service.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium, firefox } from 'playwright-core';
import { preview } from 'vite';

const useFirefox = process.argv.includes('--firefox');
const slowTouch = process.argv.includes('--slow-touch');
const root = fileURLToPath(new URL('../', import.meta.url));
const server = await preview({root, build:{outDir:'dist-site'}, preview:{host:'127.0.0.1', port:0}});
let browser;
try {
  const port = server.httpServer.address().port;
  browser = useFirefox ? await firefox.launch({headless: !process.env.DISPLAY, firefoxUserPrefs:{'webgl.force-enabled':true}}) : await chromium.launch({
    ...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'}),
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader'],
  });
  for (const focus of ['9','bonds-10']) {
    const touch = focus === 'bonds-10';
    const context = await browser.newContext({
      reducedMotion:touch ? 'reduce' : 'no-preference', hasTouch:touch, isMobile:touch && !useFirefox,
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
  await page.getByRole('link',{name:'Start a farm'}).click();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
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
    await click('Today’s jobs');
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
  if (!bonds && process.argv.includes('--stall')) {
    await click('Back');
    await click('Play');
    await click('Make an egg stall');
    await click('Clover Eggs');
    await page.getByText('Your sign is up.',{exact:false}).waitFor();
    await click(await button('Choose boxes of four').count() ? 'Choose boxes of four' : 'Pack the stall order');
    async function pack(expression) {
      await form.waitFor();
      const world = await waitForWorld(page,w => w.dayState.resumePoint?.project === 'egg-stall');
      const task = world.dayState.resumePoint.taskInstance;
      assert.equal(task.canonicalExpression,expression);
      await answer(task);
      await click('Put the order on your stall');
    }
    await pack('24 / 4');
    await page.getByText(/Finish the morning jobs, then open the gate/).waitFor();
    await click('Back to the farm');
    await click('Save and finish for now');
    await page.reload();
    await page.getByText(/Finish the morning jobs, then open the gate/).waitFor();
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
    await waitForWorld(page,w => w.eggStall.ordersCollected === 1, undefined,180000);
    await page.reload();
    await click('Visit your egg stall');
    await click('Take another egg order');
    await click('Choose boxes of four');
    await pack('12 / 4');
    await page.getByText(/Look for your customer at the egg counter/).waitFor();
    await click('Back to the farm');
    const second = await waitForWorld(page,w => w.eggStall.ordersCollected === 2,undefined,210000);
    assert.equal(second.eggStall.sign,'clover');
    assert.equal(second.eggStall.stage,'collected');
    console.log('Passed a complete farm morning, gate opening and two collected orders offline');
    await page.reload();
    await openMap('1379');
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
    await page.getByRole('button',{name:/Finch.*farm/,pressed:true}).waitFor();
    await click('Play');
    await clue.getByText(/Where do you finish/).waitFor();
    assert.equal(await clue.locator('.mg-clue-group i').count(), pieces);
    assert.equal(await form.locator('input').inputValue(), '3');
    await answer(groupJob.taskInstance);
    await click('Save and finish for now');
    await openMap('1379');
    await page.getByRole('heading',{name:'Finch’s maths map'}).waitFor();
    await group.click();
    const note = page.locator('article').filter({has:page.getByRole('heading',{name:'Group practice note'})});
    await note.waitFor();
    assert.match(await note.getByRole('listitem').filter({hasText:'Finch'}).innerText(), /Reached 110 with in-game help/);
    assert.match(await note.getByRole('listitem').filter({hasText:'Rook'}).innerText(), /No readable completed job/);
    assert.ok(!(await note.innerText()).includes('Rowan'));
    console.log('Passed assigned group table, keeper selection and individual observations');
  }
  assert.deepEqual(errors,[]);
  console.log('Passed offline playthrough for ' + (bonds ? 'number bonds to ten' : 'the nine times table'));
}
