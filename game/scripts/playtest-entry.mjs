import { launchPlaytest } from './playtest-browser.mjs';
import assert from 'node:assert/strict';
const base = process.env.PLAYTEST_URL ?? 'http://127.0.0.1:5429/';
const browser = await launchPlaytest(false, false);
const context = await browser.newContext({ viewport: {width:950,height:680}, reducedMotion:'reduce' });
const page = await context.newPage();
page.setDefaultTimeout(60000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const hit = name => page.getByRole('button',{name,exact:true}).click();
const place = id => page.locator('[data-land-target="'+id+'"]:visible');
const home = async () => {
  await place('farm').waitFor();
  for (const id of ['factory','depot','village']) await place(id).waitFor();
  assert.equal(await page.locator('.la-door:visible').count(),0);
};
async function saves() {
 return page.evaluate(async()=>{
    const read=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    const db=await read(indexedDB.open('little-acres'));
    try { return await Promise.all(['profiles','worlds'].map(id=>read(db.transaction(id).objectStore(id).getAll()))); }
    finally {db.close();}
 });
}
try {
  await page.goto(base);
  await home();
  assert.deepEqual(await saves(),[[],[]]);
  await page.screenshot({path:'/tmp/entry-root.png'});
  console.log('Fresh overview with no generated profiles or farm saves',page.url());
  await place('village').click();
  await page.locator('.vs-land canvas').waitFor();
  const [keepers, farms] = await saves();
  assert.equal(keepers.length,1);assert.equal(farms.length,0);
  await hit('Zoom out');
  await home();
  await page.reload();
  await home();
  assert.deepEqual(await saves(),[keepers,[]]);
  console.log('Village and return with same keeper, no farm started',page.url());
  await page.goto(base+'?world=little-acres');
  await page.getByRole('button',{name:'Visit Little Acres',exact:true}).waitFor();
  console.log('Explicit farm link',page.url());
  await hit('Visit Little Acres');
  await hit("I'll look round myself");
  await hit('Go on');
  await page.getByRole('button',{name:'Zoom out',exact:true}).waitFor();
  await page.screenshot({path:'/tmp/entry-farm.png'});
  await hit('Zoom out');await home();
  const [after, worlds]=await saves();
  assert.equal(after.length,1);
  assert.equal(worlds[0].current.profileId,keepers[0].profileId);
  await page.reload();await home();
  assert.deepEqual((await saves())[1],worlds);
  await page.screenshot({path:'/tmp/entry-return.png'});
  console.log('Saved farm and direct return verified',page.url());
  assert.deepEqual(errors,[]);
} catch(e) {
 console.error(errors, (await page.locator('body').innerText()).slice(0,300));
 await page.screenshot({path:'/tmp/entry-error.png'});
 throw e;
} finally {await browser.close();}
