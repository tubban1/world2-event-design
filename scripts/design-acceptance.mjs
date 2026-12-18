import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {validateLayout} from '../public/layout.mjs';
import {quote} from '../public/core.mjs';
import {flowRoute} from '../public/flow-route.mjs';
const {chromium}=await import('playwright-core').catch(()=>import('../../world2-visual/node_modules/playwright-core/index.mjs'));
const remote=process.env.EVENT_TEST_URL,url=remote||'http://127.0.0.1:4201',out=process.env.EVENT_TEST_ARTIFACTS||'/tmp/event-design-acceptance';
const server=remote?null:spawn(process.execPath,['--env-file=.env','server.mjs'],{env:{...process.env,PORT:'4201'},stdio:'ignore'});
let browser;
try{
  await fs.mkdir(out,{recursive:true});
  for(let i=0;i<60;i++){if(await fetch(url+'/health').then(r=>r.ok).catch(()=>false))break;await new Promise(r=>setTimeout(r,100))}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  page.setDefaultTimeout(120000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url+'/design.html');
  await page.locator('#image').setInputFiles('public/demo-assets/venue-a-photo.jpg');
  await page.waitForSelector('#input-preview:not([hidden])');
  await page.fill('#prompt','这是一张模拟空场照片。场地18×12米，南侧中部入口。举办60人产品发布会，舞台、主背景屏、签到台、导视牌及60把观众椅，税率6%。尺寸以文字为准。');
  const response=page.waitForResponse(r=>r.url().endsWith('/mcp')&&r.request().postDataJSON().params.name==='design_event');
  await page.click('#generate');const data=(await (await response).json()).result;
  assert(!data.isError,data.content[0]?.text);const project=data.structuredContent;
  assert.equal(project.imageProvided,true);assert.equal(project.width,18000);assert.equal(project.depth,12000);
  assert.equal(project.points.filter(p=>p.sku==='CHR').reduce((s,p)=>s+p.count,0),60);
  assert.deepEqual(validateLayout(project),[]);assert.equal(quote(project).total,project.quote.total);assert(flowRoute(project).points.length>1);
  await page.waitForSelector('#result:not([hidden])');
  await page.waitForFunction(()=>document.getElementById('image-status').textContent.includes('已生成')||document.getElementById('image-status').classList.contains('error'));
  assert(!await page.locator('#image-status').evaluate(e=>e.classList.contains('error')),await page.innerText('#image-status'));
  await page.waitForFunction(()=>document.getElementById('ai-image').complete&&document.getElementById('ai-image').naturalWidth>0);
  await page.screenshot({path:out+'/generated.png',fullPage:true});
  // Find a feasible 100 mm shift and emulate actual pointer drag in the plan.
  let choice;for(const p of project.points){
    for(const [dx,dy] of [[100,0],[-100,0],[0,100],[0,-100],[500,0],[-500,0]]){
      const next=structuredClone(project),q=next.points.find(x=>x.id===p.id);q.x+=dx;q.y+=dy;
      if(!validateLayout(next).length){choice={p,dx,dy};break}
    }if(choice)break;
  }
  assert(choice);
  const coords=await page.evaluate(({p,dx,dy})=>{
    const svg=document.getElementById('plan'),matrix=svg.getScreenCTM();
    const source=new DOMPoint(p.x+p.w/2,p.y+p.d/2).matrixTransform(matrix),target=new DOMPoint(p.x+p.w/2+dx,p.y+p.d/2+dy).matrixTransform(matrix);
    return {sx:source.x,sy:source.y,tx:target.x,ty:target.y};
  },choice);
  await page.locator('#plan').scrollIntoViewIfNeeded();
  const fresh=await page.evaluate(({p,dx,dy})=>{const m=document.getElementById('plan').getScreenCTM(),s=new DOMPoint(p.x+p.w/2,p.y+p.d/2).matrixTransform(m),t=new DOMPoint(p.x+p.w/2+dx,p.y+p.d/2+dy).matrixTransform(m);return [s.x,s.y,t.x,t.y]},choice);
  await page.mouse.move(fresh[0],fresh[1]);await page.mouse.down();await page.mouse.move(fresh[2],fresh[3],{steps:5});await page.mouse.up();
  assert.match(await page.innerText('#edit-status'),/已更新/);
  const [dl]=await Promise.all([page.waitForEvent('download'),page.click('#export')]);
  const changed=JSON.parse(await fs.readFile(await dl.path(),'utf8'));
  assert.equal(changed.points.find(p=>p.id===choice.p.id).x,choice.p.x+choice.dx);
  assert.equal(changed.points.find(p=>p.id===choice.p.id).y,choice.p.y+choice.dy);
  assert.deepEqual(validateLayout(changed),[]);assert.deepEqual(changed.route,flowRoute(changed));
  await fs.writeFile(out+'/result.json',JSON.stringify(changed,null,2));
  await page.screenshot({path:out+'/edited.png',fullPage:true});
  await page.setViewportSize({width:375,height:900});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:out+'/mobile.png',fullPage:true});
  assert.deepEqual(errors,[]);
  console.log('PASS image + prompt, real language model, actual AI image, editable point/route, quotes, mobile:',project.quote.total,project.route.length);
}finally{await browser?.close();server?.kill()}
