import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
const {chromium}=await import('playwright-core').catch(()=>import('../../world2-visual/node_modules/playwright-core/index.mjs'));
const remote=process.env.EVENT_TEST_URL;
const url=remote||'http://127.0.0.1:4200';
const artifacts=process.env.EVENT_TEST_ARTIFACTS||'/tmp/event-agent-demo';
const server=remote?null:spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4200'},stdio:'ignore'});
let browser;
const rpc=async(method,params={})=>{
  const r=await fetch(url+'/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
  assert.equal(r.status,200);
  const data=await r.json();assert(!data.error,JSON.stringify(data.error));return data.result;
};
try{
  for(let i=0;i<60;i++){
    if(await fetch(url+'/health').then(r=>r.ok).catch(()=>false))break;
    await new Promise(r=>setTimeout(r,150));
  }
  await fs.mkdir(artifacts,{recursive:true});
  const tools=await rpc('tools/list');
  const tool=tools.tools.find(t=>t.name==='run_order_demo');
  assert(tool);
  const resource=(await rpc('resources/read',{uri:tool._meta.ui.resourceUri})).contents[0];
  const expected=await fetch(url+'/demo-assets/demo-expected.json').then(r=>r.json());
  const results={};
  for(const order of [26,27,28,29]){
    const response=await rpc('tools/call',{name:'run_order_demo',arguments:{order}});
    assert(!response.isError);
    const {zipBase64,...output}=response.structuredContent.output;
    assert.deepEqual({...response.structuredContent,output},expected[order]);
    if(zipBase64)assert.deepEqual(Buffer.from(zipBase64,'base64'),Buffer.from(await fetch(url+'/demo-assets/order-29-output.zip').then(r=>r.arrayBuffer())));
    results[order]=response;
  }
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  for(const width of [1440,375]){
    const page=await browser.newPage({viewport:{width,height:980},permissions:['clipboard-read','clipboard-write']});
    page.setDefaultTimeout(15000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url+'/demo.html');
    await page.waitForSelector('#result .demo-columns');
    for(const order of [26,27,28,29]){
      await page.click('[data-order="'+order+'"]');
      await page.waitForFunction(order=>document.querySelector('#prompt').textContent.includes('{"order":'+order+'}'),order);
      await page.click('#copy');
      assert((await page.evaluate(()=>navigator.clipboard.readText())).includes('run_order_demo'));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.evaluate(()=>{for(const img of document.querySelectorAll('img'))img.loading='eager'});
      await page.waitForFunction(()=>Array.from(document.images).every(img=>img.complete&&img.naturalWidth>0));
      await page.screenshot({path:artifacts+'/web-'+order+'-'+width+'.png',fullPage:true});
      const body=await page.locator('#result').innerText();
      if(order===26){assert(body.includes('17,666.57'));assert(body.includes('4,055.89'))}
      if(order===27)assert(body.includes('5 / 5'));
      if(order===28)assert(body.includes('局部变化密度'));
      if(order===29){const [dl]=await Promise.all([page.waitForEvent('download'),page.click('a[href="/demo-assets/order-29-output.zip"]')]);assert.equal(dl.suggestedFilename(),'order-29-output.zip')}
    }
    assert.deepEqual(errors,[]);
    // Load the actual MCP App HTML returned by resource discovery; feed it
    // actual server responses, just as a compatible MCP Apps host does.
    if(!remote)await page.route('https://event.world2.co/demo-assets/**',async route=>{
      const real=await route.fetch({url:url+new URL(route.request().url()).pathname});
      await route.fulfill({response:real});
    });
    await page.evaluate(html=>{
      document.body.innerHTML='<iframe style="display:block;width:100%;height:980px;border:0"></iframe>';
      const frame=document.querySelector('iframe');
      window.addEventListener('message',e=>{
        if(e.data?.method==='ui/initialize')frame.contentWindow.postMessage({jsonrpc:'2.0',id:1,result:{}},'*');
        if(e.data?.method==='ui/notifications/size-changed')frame.style.height=Math.min(10000,e.data.params.height+20)+'px';
      });
      frame.srcdoc=html;
    },resource.text);
    const frame=page.frames()[1];
    await frame.waitForSelector('#title');
    for(const order of [26,27,28,29]){
      await page.evaluate(params=>document.querySelector('iframe').contentWindow.postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-result',params},'*'),results[order]);
      await frame.waitForFunction(n=>document.querySelector('#title').textContent.startsWith('第 '+n+' 题'),order);
      await frame.evaluate(()=>{for(const img of document.querySelectorAll('img'))img.loading='eager'});
      await frame.waitForFunction(()=>Array.from(document.images).every(img=>img.complete&&img.naturalWidth>0));
      await page.screenshot({path:artifacts+'/app-'+order+'-'+width+'.png',fullPage:true});
      assert(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(order===29){
        const [dl]=await Promise.all([page.waitForEvent('download'),frame.click('#download-demo-zip')]);
        assert.equal(dl.suggestedFilename(),'event-print.zip');
        assert.equal((await fs.readFile(await dl.path())).readUInt32LE(0),0x04034b50);
      }
    }
    assert.deepEqual(errors,[]);
    await page.close();console.log('PASS demo site and actual MCP response',width);
  }
}finally{await browser?.close();server?.kill()}
