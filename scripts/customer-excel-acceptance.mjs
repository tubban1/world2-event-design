import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {readQuoteExcel,readPriceExcel} from '../src/quote-xlsx.mjs';
const {chromium}=await import('playwright-core').catch(()=>import('../../world2-visual/node_modules/playwright-core/index.mjs'));
const remote=process.env.EVENT_TEST_URL,url=remote||'http://127.0.0.1:4204',out=process.env.EVENT_TEST_ARTIFACTS||'/tmp/event-customer-excel';
const server=remote?null:spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4204'},stdio:'ignore'});
let browser;
try{
  await fs.mkdir(out,{recursive:true});
  for(let i=0;i<60;i++){if(await fetch(url+'/health').then(r=>r.ok).catch(()=>false))break;await new Promise(r=>setTimeout(r,100))}
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(30000);
  await page.route('**/api/effect-image',async route=>{
    const args=route.request().postDataJSON();
    const result={image:url+'/demo-assets/inspection-design-concept.jpg',revision:args.project.revision,prompt:args.prompt,referenceUsed:true};
    await route.fulfill({contentType:'application/x-ndjson',body:JSON.stringify({type:'result',result})+'\n'});
  });
  await page.goto(url+'/design.html');await page.click('#load-example');
  await page.click('#rerender');await page.waitForFunction(()=>document.querySelector('#image-status').textContent.includes('已引用'));
  const [customer]=await Promise.all([page.waitForEvent('download'),page.click('#export-customer')]);await customer.saveAs(out+'/customer.html');
  const html=await fs.readFile(out+'/customer.html','utf8');assert(html.includes('data:image/png;base64,')&&html.includes('data:image/jpeg;base64,')&&html.includes('平面点位与人流动线')&&html.includes('人民币大写')&&html.includes('<svg'));
  const [json]=await Promise.all([page.waitForEvent('download'),page.click('#export')]);await json.saveAs(out+'/project.json');
  await page.goto(url+'/orders.html?order=27');
  await page.locator('#json').setInputFiles(out+'/project.json');await page.waitForFunction(()=>document.querySelector('#list-file-status').textContent.includes('6 个点位'));
  await page.locator('#price-excel').setInputFiles('public/demo-assets/price-table-example.xlsx');await page.waitForFunction(()=>document.querySelector('#price-file-status').textContent.includes('9 条明细'));
  await page.locator('#candidate-excel').setInputFiles('public/demo-assets/quote-audit-example.xlsx');await page.waitForFunction(()=>document.querySelector('#candidate-file-status').textContent.includes('5 条明细'));
  const response=page.waitForResponse(r=>r.url().endsWith('/mcp')&&r.request().postDataJSON()?.params?.name==='quote_event');await page.click('#run');
  const result=(await (await response).json()).result;assert(!result.isError,result.content[0].text);assert.equal(result.structuredContent.quote.rows.length,6);assert(result.structuredContent.errors.some(e=>e.id==='P06'&&e.field==='漏项'));
  await page.waitForSelector('#result:not([hidden])');await page.screenshot({path:out+'/audit.png',fullPage:true});
  for(const [id,name,read,len] of [['#download','quote.xlsx',readQuoteExcel,6],['#download-price','prices.xlsx',readPriceExcel,9]]){const [dl]=await Promise.all([page.waitForEvent('download'),page.click(id)]);await dl.saveAs(out+'/'+name);const content=await read(await fs.readFile(out+'/'+name));assert.equal(Array.isArray(content)?content.length:content.rows.length,len)}
  await page.locator('#candidate-excel').setInputFiles('public/demo-assets/quote-correct-example.xlsx');await page.waitForFunction(()=>document.querySelector('#candidate-file-status').textContent.includes('6 条明细'));
  const goodResponse=page.waitForResponse(r=>r.url().endsWith('/mcp')&&r.request().postDataJSON()?.params?.name==='quote_event');await page.click('#run');const good=(await(await goodResponse).json()).result.structuredContent;assert.equal(good.errors.length,0);assert(good.checks.every(c=>c.state==='match'));
  console.log('PASS customer HTML and JSON export; 3 real uploaded files; negative and positive audit; two XLSX exports');
}finally{await browser?.close();server?.kill()}
