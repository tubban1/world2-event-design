import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
const {chromium} = await import('playwright-core').catch(()=>import('../../world2-visual/node_modules/playwright-core/index.mjs'))
const url = 'http://127.0.0.1:4197'
const token = randomUUID()
const server = spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'4197',DATABASE_URL:'',EVENT_MCP_TOKEN:token}})
let browser
async function rpc(method,params={}) {
  const response = await fetch(url+'/mcp',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({jsonrpc:'2.0',method,params,id:1})})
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
  for(const result of [layout,exhibition,pdf,quote]) assert.equal(result.isError,false)
  browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true})
  for(const width of [1280,375,320]){
    const page = await browser.newPage({viewport:{width,height:940},permissions:['clipboard-read','clipboard-write']})
    page.setDefaultTimeout(4500)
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
        const result = method==='ui/initialize'?{}:await window.invoke(method,params)
        frame.contentWindow.postMessage({jsonrpc:'2.0',result,id},'*')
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
    await frame.click('#save')
    await frame.waitForSelector('#status.error')
    assert.match(await frame.innerText('#status'),/数据库尚未配置/)
    await frame.click('[data-panel=cost]')
    assert.equal(await frame.locator('#rows tr').count(),6)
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
    await send(pdf)
    const [download] = await Promise.all([page.waitForEvent('download'),frame.click('#download')])
    assert.equal(download.suggestedFilename(),'PR-01.pdf')
    await page.goto(url+'/?view=quote')
    await page.waitForSelector('#inject')
    assert.deepEqual(errors,[])
    await page.close()
    console.log('PASS',width)
  }
} finally { await browser?.close();server.kill() }
