import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
const {chromium}=await import('playwright-core').catch(()=>import('../../world2-visual/node_modules/playwright-core/index.mjs'));
const remote=process.env.EVENT_TEST_URL,url=remote||'http://127.0.0.1:4202',out=process.env.EVENT_TEST_ARTIFACTS||'/tmp/event-order-agents';
const server=remote?null:spawn(process.execPath,['--env-file=.env','server.mjs'],{env:{...process.env,PORT:'4202'},stdio:'ignore'});
let browser;
try{
 await fs.mkdir(out,{recursive:true});
 for(let i=0;i<60;i++){if(await fetch(url+'/health').then(r=>r.ok).catch(()=>false))break;await new Promise(r=>setTimeout(r,100))}
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 await Promise.all([27,28,29].map(async order=>{
   const page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(180000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(url+'/orders.html?order='+order);
   if(order===28){await page.click('#sample');await page.waitForSelector('#photo-preview:not([hidden])')}
   const tool={27:'quote_event',28:'inspect_event',29:'prepare_print_order'}[order];
   const response=page.waitForResponse(r=>r.url().endsWith('/mcp')&&r.request().postDataJSON()?.params?.name===tool);
   await page.click('#run');const result=(await (await response).json()).result;
   assert(!result.isError,result.content[0]?.text);
   await page.waitForSelector('#result:not([hidden])');
   const data=result.structuredContent;
   if(order===27){
     assert.equal(data.quote.subtotal,164000);assert.equal(data.quote.tax,9840);assert.equal(data.quote.total,173840);assert.equal(data.errors.length,5);
     const [download]=await Promise.all([page.waitForEvent('download'),page.click('#download')]);await download.saveAs(out+'/quote.csv');
     await page.locator('[data-row="0"][data-field="price"]').fill('200');await page.click('#recalc');assert((await page.locator('#result').innerText()).includes('1,865.60'));
   }
   if(order===28){
     assert.equal(data.pointId,'P02');assert.equal(data.project.points.length,6);assert.equal(data.comparisonMode,'semantic');assert(['mismatch','missing'].includes(data.suggestion));
     await page.selectOption('#review','mismatch');await page.click('#confirm');assert.match(await page.locator('#result').innerText(),/不符\s*1/);
     const [download]=await Promise.all([page.waitForEvent('download'),page.click('#download')]);await download.saveAs(out+'/progress.json');
   }
   if(order===29){
     assert.equal(data.specs.length,10);assert(data.preflight.every(x=>x.ok));
     const [download]=await Promise.all([page.waitForEvent('download'),page.click('#zip')]);await download.saveAs(out+'/print.zip');
     assert.equal((await fs.readFile(out+'/print.zip')).readUInt32LE(0),0x04034b50);
     // Verify actual raster DPI preflight with fixed 400×400 original.
     await page.locator('[data-art="0"]').setInputFiles('public/demo-assets/print-dpi-sample.jpg');
     await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('已附加'));
     assert.match(await page.locator('#result').innerText(),/低于 300 DPI/);
   }
   // Exclude photo base64 in saved evidence.
   const sanitized=JSON.parse(JSON.stringify(data,(k,v)=>k==='photo'||k==='image'?undefined:v));
   await fs.writeFile(out+'/order-'+order+'.json',JSON.stringify(sanitized,null,2));
   await page.screenshot({path:out+'/order-'+order+'-desktop.png',fullPage:true});
   await page.setViewportSize({width:375,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.screenshot({path:out+'/order-'+order+'-mobile.png',fullPage:true});
   assert.deepEqual(errors,[]);await page.close();console.log('PASS',order,tool);
 }));
}finally{await browser?.close();server?.kill()}
