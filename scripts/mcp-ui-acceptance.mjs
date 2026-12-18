import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import {spawn} from 'node:child_process'
const {chromium} = await import('playwright-core').catch(()=>import('../../world2-visual/node_modules/playwright-core/index.mjs'))
const remote = process.env.EVENT_TEST_URL
const url = remote || 'http://127.0.0.1:4197'
const server = remote ? null : spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4197',DATABASE_URL:''}})
let browser
async function rpc(method,params={}) {
  const response = await fetch(url+'/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',method,params,id:1})})
  if(response.status===202) return
  const data = await response.json()
  assert(!data.error,JSON.stringify(data.error))
  return data.result
}
const call = (name,args)=>rpc('tools/call',{name,arguments:args})
try {
  for(let i=0;i<60;i++){
    if(await fetch(url+'/health').then(r=>r.ok).catch(()=>false)) break
    await new Promise(resolve=>setTimeout(resolve,100))
  }
  await rpc('initialize')
  await rpc('notifications/initialized')
  const tools = (await rpc('tools/list')).tools
  const uri = tools.find(t=>t.name==='generate_layout')._meta.ui.resourceUri
  const app = (await rpc('resources/read',{uri})).contents[0].text
  const layout = await call('generate_layout',{name:'春季新品发布会',brief:'60 人',width:18000,depth:12000})
  const exhibition = await call('generate_layout',{brief:'展会',width:20000,depth:15000})
  const pdf = await call('export_print_pdf',{id:'PR-01',width:420,height:297,bleed:3,material:'PVC',design:'CHECK IN'})
  const quote = await call('calculate_quote',{project:layout.structuredContent})
  const printBatch=await call('export_print_batch',{})
  for(const result of [layout,exhibition,pdf,quote,printBatch]) assert.equal(result.isError,false)
  browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true})
  for(const width of [1280,375,320]){
    const page = await browser.newPage({viewport:{width,height:940},permissions:['clipboard-read','clipboard-write']})
    page.setDefaultTimeout(remote?20000:4500)
    const errors = []
    page.on('pageerror',e=>errors.push(e.message))
    const fit = async frame=>assert(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const shot = name=>page.screenshot({path:'/tmp/event-'+name+width+'.png',fullPage:true})
    await page.goto(url)
    await fit(page)
    await shot('start')
    for(const btn of await page.locator('button').all()){
      await btn.click()
      const expected = await btn.evaluate(b=>Array.from(b.parentElement.closest('article,section').querySelectorAll('p'),p=>p.textContent).join('\n\n'))
      await page.waitForFunction(t=>navigator.clipboard.readText().then(v=>v===t),expected)
    }
    await page.exposeFunction('invoke',rpc)
    await page.evaluate(html=>{
      document.body.innerHTML='<iframe style="display:block;width:100%;height:900px;border:0"></iframe>'
      const frame = document.querySelector('iframe')
      window.addEventListener('message',async e=>{
        const {id,method,params}=e.data
        if(method==='ui/notifications/initialized') {window.ready=true;return}
        if(!['ui/initialize','tools/call'].includes(method)) return
        try {
          const result = method==='ui/initialize'?{}:await window.invoke(method,params)
          frame.contentWindow.postMessage({jsonrpc:'2.0',result,id},'*')
        } catch (err) {
          frame.contentWindow.postMessage({jsonrpc:'2.0',error:{message:err.message},id},'*')
        }
      })
      frame.srcdoc=html
    },app)
    await page.waitForFunction(()=>window.ready)
    const frame = page.frames()[1]
    const send = result=>page.evaluate(params=>document.querySelector('iframe').contentWindow.postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-result',params},'*'),result)
    await send(layout)
    await frame.waitForSelector('#apply:enabled')
    await fit(frame)
    await shot('plan')
    await frame.click('#effect-toggle')
    await frame.waitForSelector('#effect:not([hidden])')
    assert.match(await frame.locator('#effect').textContent(),/示意/)
    assert(await frame.locator('#effect polygon').count()>20)
    await fit(frame)
    await shot('effect')
    const [svgDownload] = await Promise.all([page.waitForEvent('download'),frame.click('#effect-export')])
    assert.equal(svgDownload.suggestedFilename(),'活动布置效果示意.svg')
    const svgText=await fs.readFile(await svgDownload.path(),'utf8')
    assert(await page.evaluate(text=>{const document=new DOMParser().parseFromString(text,'image/svg+xml');return !document.querySelector('parsererror')&&document.documentElement.textContent.includes('示意 · 非实景')},svgText))
    await frame.click('#effect-toggle')
    await frame.waitForSelector('#plan:not([hidden])')
    await frame.click('[data-point="P03"]')
    await frame.fill('#field-count','25')
    await frame.click('#apply')
    await frame.waitForSelector('#apply:enabled')
    assert.match(await frame.innerText('#stats'),/55/)
    await frame.fill('#field-x','8500')
    await frame.click('#apply')
    await frame.waitForSelector('#status.error')
    assert.match(await frame.innerText('#status'),/重叠/)
    assert(await frame.isDisabled('#save'))
    await frame.click('#reset')
    assert.equal(await frame.inputValue('#field-x'),'900')
    if(!remote){
      await frame.click('#save')
      await frame.waitForSelector('#status.error')
      assert.match(await frame.innerText('#status'),/数据库尚未配置/)
    }
    await frame.click('[data-panel=cost]')
    assert.equal(await frame.locator('#rows tr').count(),6)
    const previous=await frame.innerText('#total')
    await frame.locator('#price-editor summary').click()
    await frame.selectOption('#price-sku','STG')
    await frame.fill('#price-value','200')
    await frame.fill('#quote-tax','9')
    assert(await frame.isDisabled('#save'))
    await frame.click('#price-apply')
    await frame.waitForFunction(()=>document.getElementById('status').textContent.includes('已更新单价'))
    assert.notEqual(await frame.innerText('#total'),previous)
    await frame.locator('#quote-audit summary').click()
    await frame.fill('#audit-input',JSON.stringify({rows:[],total:0}))
    await frame.click('#audit-submit')
    await frame.waitForSelector('#audit-results li')
    assert.match(await frame.innerText('#audit-results'),/缺少点位/)
    await fit(frame)
    await send(exhibition)
    await frame.waitForSelector('#apply:enabled')
    assert.match(await frame.innerText('#point'),/展位/)
    await send(quote)
    await frame.waitForSelector('#cost')
    await fit(frame)
    await shot('quote')
    const inspection = await call('record_inspection',{project:layout.structuredContent,pointId:'P01',review:'complete',confirmed:true,photo:'data:image/png;base64,iVBORw0KGgo='})
    await send(inspection)
    await frame.waitForSelector('#inspection')
    assert.match(await frame.innerText('#progress'),/1 \/ 6/)
    await fit(frame)
    await frame.selectOption('#inspect-point','P02')
    const samplePath='test/fixtures/'
    await frame.locator('#inspect-reference').setInputFiles({name:'reference.png',mimeType:'image/png',buffer:await fs.readFile(samplePath+'scene-reference.png')})
    await frame.waitForFunction(()=>document.getElementById('reference-status').textContent.includes('已设置'))
    await frame.locator('#inspect-photo').setInputFiles({name:'missing-screen.png',mimeType:'image/png',buffer:await fs.readFile(samplePath+'scene-missing-screen.png')})
    await frame.waitForFunction(()=>document.getElementById('inspect-review').value==='mismatch')
    await shot('inspection')
    await frame.click('#record')
    await frame.waitForFunction(()=>{const s=document.getElementById('status');return s.textContent.includes('已记录验收')||s.classList.contains('error')})
    assert.match(await frame.innerText('#status'),/已记录验收/)
    assert.match(await frame.innerText('#checks'),/P02 · 背景屏\s*不符/)
    const [progressDownload]=await Promise.all([page.waitForEvent('download'),frame.click('#progress-export')])
    assert.equal(progressDownload.suggestedFilename(),'施工进度.json')
    await send(pdf)
    const [download] = await Promise.all([page.waitForEvent('download'),frame.click('#download')])
    assert.equal(download.suggestedFilename(),'PR-01.pdf')
    await send(printBatch)
    await frame.waitForSelector('#print-manifest .line')
    assert.equal(await frame.locator('#print-manifest .line').count(),10)
    await fit(frame)
    await shot('print-batch')
    const [batchDownload]=await Promise.all([page.waitForEvent('download'),frame.click('#download')])
    assert.equal(batchDownload.suggestedFilename(),'event-print.zip')
    assert.equal((await fs.readFile(await batchDownload.path())).readUInt32LE(0),0x04034b50)
    await page.goto(url+'/?view=quote')
    await page.waitForSelector('#inject')
    assert.deepEqual(errors,[])
    await page.close()
    console.log('PASS',width)
  }
} finally { await browser?.close();server?.kill() }
