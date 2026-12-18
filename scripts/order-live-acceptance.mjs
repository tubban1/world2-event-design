import fs from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'

const url = process.env.EVENT_TEST_URL
const token = process.env.EVENT_MCP_TOKEN
const output = process.env.EVENT_TEST_ARTIFACTS
assert(url && token && output, 'Configure EVENT_TEST_URL, EVENT_MCP_TOKEN and EVENT_TEST_ARTIFACTS')
const report = {}
async function rpc(method, params, authorization = token) {
  const response = await fetch(url+'/mcp', {
    method:'POST',
    headers:{'content-type':'application/json', ...(authorization ? {authorization:'Bearer '+authorization} : {})},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})
  })
  assert.equal(response.status,200)
  return response.json()
}
async function call(name, args) {
  const {result,error} = await rpc('tools/call',{name,arguments:args})
  assert(!error&&!result.isError, error?.message || result?.content?.[0]?.text)
  return result.structuredContent ?? JSON.parse(result.content[0].text)
}
async function write(order, name, contents) {
  await fs.mkdir(path.join(output,order),{recursive:true})
  await fs.writeFile(path.join(output,order,name),JSON.stringify(contents,null,2))
}
const health = await fetch(url+'/health')
assert(health.ok)
const home=await fetch(url).then(r=>r.text())
assert(home.includes('安装并试用'))
const list = await rpc('tools/list',{},'')
assert.equal(list.result.tools.length,14)
const resourceUri=list.result.tools.find(t=>t.name==='generate_layout')._meta.ui.resourceUri
const resource=await rpc('resources/read',{uri:resourceUri},'')
assert(resource.result.contents[0].text.includes('施工验收'))
assert.equal((await rpc('tools/call',{name:'generate_layout',arguments:{}},'')).error.code,-32001)
console.log('PASS production homepage, health, discovery, App resource, unauthenticated refusal')
const scenarios = [
  {name:'虚构会议厅',width:18000,depth:12000,brief:'发布会 60 人',tax:600},
  {name:'虚构展示厅',width:12000,depth:9000,brief:'展会',tax:900}
]
const projects=[]
for(const scenario of scenarios) {
  const started=performance.now()
  const project=await call('generate_layout',scenario)
  const validation=await call('validate_layout',{project})
  assert.deepEqual(validation.errors,[])
  const effect=await call('render_preview',{project})
  const bom=await call('list_materials',{project})
  const quote=await call('calculate_quote',{project})
  assert.equal(bom.length,project.points.length)
  assert.deepEqual(bom.map(r=>r.id),project.points.map(p=>p.id))
  assert.deepEqual(effect.geometry.map(({id,x,y,w,d})=>({id,x,y,w,d})),project.points.map(({id,x,y,w,d})=>({id,x,y,w,d})))
  assert.match(effect.label,/示意/)
  for(const p of project.points) assert(p.x>=0&&p.y>=0&&p.x+p.w<=scenario.width&&p.y+p.d<=scenario.depth)
  // Independently calculate quantities, fen amounts and tax against the price list.
  let subtotal=0
  for(const p of project.points){
    const price=project.prices.find(c=>c.id===p.sku)
    const row=quote.rows.find(r=>r.id===p.id)
    const ht=p.sku==='LED'?3000:p.sku==='BAN'?1800:p.d
    const quantity=price.unit==='㎡'?p.w*ht*p.count/1e6:p.count
    const fen=Math.round(quantity*price.price)
    assert.equal(row.quantity,quantity)
    assert.equal(row.price,price.price)
    assert.equal(row.amount,fen)
    subtotal+=fen
  }
  assert.equal(quote.subtotal,subtotal)
  assert.equal(quote.tax,Math.round(subtotal*scenario.tax/10000))
  assert.equal(quote.total,subtotal+quote.tax)
  const seconds=(performance.now()-started)/1000
  assert(seconds<1800)
  await write('26',scenario.width+'-result.json',{scenario,project,validation,effect,bom,quote,seconds})
  projects.push({project,quote,seconds})
  console.log('PASS 26',scenario.name,project.points.length,'点位',seconds.toFixed(2),'秒','总价',quote.total/100)
}
report.order26=projects.map(({project,quote,seconds})=>({name:project.name,points:project.points.length,seconds,totalFen:quote.total}))
const {project,quote}=projects[0]
const faults=[
  q=>q.rows.pop(),
  q=>q.rows[0].price++,
  q=>q.rows[0].quantity++,
  q=>q.tax++,
  q=>q.upper='零元整'
]
let combined=structuredClone(quote)
const independent=[]
for(const fault of faults){
  let candidate=structuredClone(quote)
  fault(candidate);fault(combined)
  const result=await call('check_quote',{project,candidate})
  assert(result.errors.length>0)
  independent.push(result.errors)
}
const checked=await call('check_quote',{project,candidate:combined})
assert(checked.errors.length>=4)
assert.deepEqual((await call('check_quote',{project,candidate:quote})).errors,[])
await write('27','quote-check.json',{quote,combined,checked,independent})
report.order27={totalFen:quote.total,upper:quote.upper,faultsFound:independent.length,errors:checked.errors}
console.log('PASS 27 five independent faults',checked.errors.length,'combined errors',quote.upper)
await write('27','summary.json',report)
const batch=await call('export_print_batch',{})
assert.equal(batch.manifest.length,10)
assert.equal(batch.manifest[0].filename,'PR-01.pdf')
assert.equal(batch.manifest.at(-1).filename,'PR-10.pdf')
await write('29','mcp-preflight.json',batch.manifest)
await fs.writeFile(path.join(output,'29','mcp-event-print.zip'),Buffer.from(batch.zipBase64,'base64'))
console.log('PASS 29 MCP batch returned ten PDFs and preflight manifest')
