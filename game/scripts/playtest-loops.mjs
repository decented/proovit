import assert from 'node:assert/strict';
import { writeFile, mkdir } from 'node:fs/promises';
import { launchPlaytest } from './playtest-browser.mjs';

const browser = await launchPlaytest(false,false);
const base=process.env.PLAYTEST_URL ?? 'http://127.0.0.1:5429/';
const root=process.env.LOOP_EVIDENCE ?? '/tmp/proovit-loops';
try {
 for(const width of [950,390]){
  const phone=width===390;
  if(process.argv.includes('--phone-only') && !phone)continue;
  if(process.argv.includes('--desktop-only') && phone)continue;
  const dir=root+'/'+width;
  await mkdir(dir,{recursive:true});
  const page=await browser.newPage({viewport:{width,height:phone?820:680},hasTouch:phone,reducedMotion:'no-preference'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(90000);
  const press=locator=>phone?locator.tap():locator.click();
  const act=key=>press(page.locator('.potter-action[data-key="'+key+'"]'));
  const book=id=>press(page.locator('[data-book-control="'+id+'"]'));
  const client=await page.context().newCDPSession(page);
  let leg='', index=0;
  const writes=[];
  client.on('Page.screencastFrame',({data,sessionId})=>{
    void client.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
    if(leg)writes.push(writeFile(dir+'/'+leg+'-'+String(index++).padStart(4,'0')+'.jpg',Buffer.from(data,'base64')));
  });
  try {
    await page.goto(base);
    await press(page.locator('[data-land-target="depot"]'));
    await page.locator('.potter-action').waitFor();
    await press(page.locator('.potter-foot [data-key="journey.book"]'));
    for(const stop of ['factory','farm','factory']) await book('map-'+stop);
    await page.screenshot({path:dir+'/plan.png'});
    await book('begin');
    for(const [from,time] of [['depot','08:25'],['factory','09:25'],['farm','10:25']]){
      if(from!=='depot') await act('journey.next');
      await act('play.signal');
      if(from!=='depot'){
        leg=from;index=0;
        await client.send('Page.startScreencast',{format:'jpeg',quality:88,maxWidth:width,maxHeight:820,everyNthFrame:1});
      }
      await act('play.depart');
      await page.locator('.rail-journey-clock').filter({hasText:time}).waitFor();
      if(leg) {await client.send('Page.stopScreencast');leg='';}
      await page.locator('.potter-action').waitFor();
      await page.screenshot({path:dir+'/'+from+'-arrival.png'});
      console.log(width,from,time,index,'frames');
    }
    assert.deepEqual(errors,[]);
    await Promise.all(writes);
  } catch(e) {
    console.error(errors,(await page.locator('body').innerText()).slice(-380));
    await page.screenshot({path:dir+'/error.png'});
    throw e;
  } finally {await page.close();}
 }
} finally {await browser.close();}
