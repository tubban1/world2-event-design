import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
const {chromium}=await import('playwright-core').catch(()=>import('../../world2-visual/node_modules/playwright-core/index.mjs'));
const remote=process.env.EVENT_TEST_URL,url=remote||'http://127.0.0.1:4203';
const server=remote?null:spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4203'},stdio:'ignore'});
const out=process.env.EVENT_TEST_ARTIFACTS||'/tmp/event-reference-test';
let browser;
try{
 for(let i=0;i<60;i++){if(await fetch(url+'/health').then(r=>r.ok).catch(()=>false))break;await new Promise(r=>setTimeout(r,100))}
 await fs.mkdir(out,{recursive:true});browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(20000);
 const requests=[];
 // Controlled image result only to verify exact frontend input and revision changes
 // without spending two model generations. Provider has a separate real test.
 await page.route('**/mcp',async route=>{
   const body=route.request().postDataJSON();
   if(body.params?.name!=='generate_effect_image')return route.continue();
   const args=body.params.arguments;requests.push(args);
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({jsonrpc:'2.0',id:1,result:{structuredContent:{image:url+'/demo-assets/inspection-design-concept.jpg',referenceUsed:true,referenceSource:'current-plan-image',revision:args.project.revision,prompt:args.prompt}}})});
 });
 await page.goto(url+'/design.html');
 await page.click('#load-example');
 const prompt='最终蓝色科技主题发布会，完整会场，舞台加入品牌灯光。';
 await page.fill('#effect-prompt',prompt);
 await page.click('#rerender');await page.waitForFunction(()=>document.querySelector('#image-status').textContent.includes('已引用'));
 assert.equal(requests.length,1);assert.equal(requests[0].prompt,prompt);assert.match(requests[0].referenceImage,/^data:image\/png;base64,/);
 const first=Buffer.from(requests[0].referenceImage.split(',')[1],'base64');assert.equal(first.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 await page.selectOption('#point-select','P05');
 await page.fill('[data-field="x"]','800');await page.click('#apply-point');
 assert.match(await page.innerText('#image-status'),/旧版本/);
 await page.fill('#effect-prompt','第二版：暖色现场灯光，保留布局，最终搭建完毕。');
 await page.click('#rerender');await page.waitForFunction(()=>document.querySelector('#image-status').textContent.includes('已引用'));
 assert.equal(requests.length,2);assert.notEqual(requests[0].referenceImage,requests[1].referenceImage);assert(requests[1].project.revision>requests[0].project.revision);
 assert.equal(requests[1].prompt,'第二版：暖色现场灯光，保留布局，最终搭建完毕。');
 await fs.writeFile(out+'/reference-before.png',first);await fs.writeFile(out+'/reference-after.png',Buffer.from(requests[1].referenceImage.split(',')[1],'base64'));
 await page.locator('#effect-prompt').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/effect-controls.png',fullPage:true});
 await page.goto(url+'/orders.html?order=28');
 for(const key of ['positive','screen','seats']){
   await page.click('[data-scene-case="'+key+'"]');
   await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('摄影式'));
   assert.equal(await page.inputValue('#comparison-mode'),'semantic');
   await page.waitForFunction(()=>[...document.querySelectorAll('#reference-preview,#photo-preview')].every(i=>i.complete&&i.naturalWidth>0));
   await page.screenshot({path:out+'/inspection-'+key+'.png',fullPage:true});
 }
 console.log('PASS effect prompt and reference snapshots change with project; 3 semantic photo sample choices');
}finally{await browser?.close();server?.kill()}
