// Embedded in the MCP resource. Keep all dependencies local to this function.
export function mount() {
  const el = id => document.getElementById(id)
  const one = selector => document.querySelector(selector)
  const tabs = document.querySelectorAll('[data-panel]')
  const send = (method, params, id) => parent.postMessage({jsonrpc:'2.0', method, params, ...(id ? {id} : {})}, '*')
  const pending = new Map()
  let seq = 1, project, generation = 0, fileURL
  const money = n => (n/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})
  const names = {STG:'舞台', LED:'背景屏', CHR:'观众席', TAB:'签到台', BAN:'导视牌', LGT:'灯光架', SOF:'接待沙发', BEN:'休息长凳', BOO:'展位'}
  const label = p => p.id+' · '+(names[p.sku] || '物料')
  function status(message, error=false) {
    el('status').textContent = message
    el('status').classList.toggle('error', error)
  }
  function rpc(name, args) {
    return new Promise((resolve,reject)=>{
      const id = ++seq
      const timer = setTimeout(()=>{
        pending.delete(id)
        reject(Error('请求超时，请重试'))
      },15000)
      pending.set(id, m=>{
        clearTimeout(timer)
        if(m.error || m.result?.isError) return reject(Error(m.error?.message || m.result.content?.[0]?.text || '请求失败'))
        try { resolve(m.result.structuredContent ?? JSON.parse(m.result.content[0].text)) }
        catch { reject(Error('无法读取工具结果')) }
      })
      send('tools/call',{name,arguments:args},id)
    })
  }
  function panel(id) {
    for(const tab of tabs) {
      const active = tab.dataset.panel === id
      tab.setAttribute('aria-pressed',String(active))
      el(tab.dataset.panel).hidden = !active
    }
  }
  for(const tab of tabs) tab.onclick = ()=>panel(tab.dataset.panel)
  function dirty(value) {
    el('reset').hidden = !value
    el('save').disabled = el('point').disabled = value
  }
  el('fields').oninput = ()=>{
    dirty(true)
    status('请先应用修改或撤销，再切换点位或保存')
  }
  el('reset').onclick = ()=>{fields();status('')}
  function fields() {
    dirty(false)
    const p = project.points[el('point').selectedIndex]
    for(const rect of document.querySelectorAll('[data-point]')) rect.classList.toggle('active',rect.dataset.point===p?.id)
    el('fields').replaceChildren()
    if(!p) return
    for(const [key,title] of Object.entries({x:'距左',y:'距上',w:'宽度',d:'进深',count:'座位数'})) {
      if(key==='count' && p.sku!=='CHR') continue
      const l = document.createElement('label'), input = document.createElement('input')
      l.textContent = title
      Object.assign(input,{type:'number',min:['x','y'].includes(key)?0:1,required:true,value:p[key],name:key,id:'field-'+key})
      l.append(input)
      el('fields').append(l)
    }
  }
  el('point').onchange = fields
  function draw() {
    const {width,depth,points,venue,checks,revision} = project
    el('meta').textContent = width/1000+' × '+depth/1000+' 米 · '+points.length+' 个点位'
    const seats = points.reduce((n,p)=>n+(p.sku==='CHR'?p.count:0),0)
    el('stats').textContent = seats ? seats+' 个座位' : '按场地比例绘制'
    const svg = el('plan'), select = el('point'), old = select.value
    svg.setAttribute('viewBox','0 0 '+width+' '+depth)
    svg.replaceChildren()
    select.replaceChildren()
    el('checks').replaceChildren()
    function shape(tag,attrs) {
      const node = document.createElementNS('http://www.w3.org/2000/svg',tag)
      for(const [k,v] of Object.entries(attrs)) node.setAttribute(k,v)
      svg.append(node)
      return node
    }
    shape('rect',{width,height:depth,fill:'#fff',stroke:'#abbddd','stroke-width':36})
    let done = 0
    for(const p of [...(venue?.obstacles||[]),...points]) {
      const color = {CHR:'#d7e6ff',STG:'#86abfb',LED:'#305be5',BOO:'#bde8dc',TAB:'#facb91',BAN:'#ffac7c'}
      const rect = shape('rect',{x:p.x,y:p.y,width:p.w,height:p.d,rx:60,fill:color[p.sku]||'#c3cddf'})
      const title = !p.sku?'障碍':(names[p.sku]||'物料')+(p.sku==='CHR'?' '+p.count+' 席':'')
      const size = Math.min(width/36,depth/22,p.d*.62,p.w/(title.length+1))
      if(p.sku==='CHR' && p.count>0 && p.count<=200) {
        const cols = Math.min(p.count,Math.ceil(Math.sqrt(p.count*p.w/p.d)))
        const rows = Math.ceil(p.count/cols)
        const dx = p.w/(cols+1), dy = (p.d-size*1.5)/(rows+1+rows%2)
        if(dy>0) for(let i=0;i<p.count;i++){
          const row = Math.floor(i/cols)
          shape('circle',{cx:p.x+dx*(i%cols+1),cy:p.y+dy*(row+1)+(row>=Math.floor(rows/2)?size*1.5+dy*(rows%2):0),r:Math.min(dx,dy)*.25,fill:'#7399e0','pointer-events':'none'})
        }
      }
      if(size>=width/90) shape('text',{x:p.x+p.w/2,y:p.y+p.d/2,'text-anchor':'middle','dominant-baseline':'central','font-size':size}).textContent = title
      if(!p.sku) continue
      select.add(new Option(label(p),p.id))
      rect.dataset.point = p.id
      rect.onclick = ()=>{if(!select.disabled){select.value=p.id;fields()}}
      const check = checks?.[p.id]
      const review = check?.revision===revision ? check.review : 'pending'
      if(review==='complete') done++
      const row = document.createElement('div'), state = document.createElement('strong')
      row.className = 'line'
      state.textContent = ({complete:'已完成',mismatch:'不符',missing:'缺失',pending:'待复核'})[review]
      row.append(label(p),state)
      el('checks').append(row)
    }
    el('progress').textContent = '已完成 '+done+' / '+points.length+' 个点位'
    if(points.some(p=>p.id===old)) select.value = old
    one('form').hidden = !points.length
    if(!points.length) el('stats').textContent = '暂无点位，请在对话中生成布置方案'
    fields()
  }
  function quote(q) {
    el('total').textContent = '¥ '+money(q.total)
    el('hint').textContent = '含税 ¥ '+money(q.total)
    el('upper').textContent = q.upper
    el('tax').textContent = '未税 ¥ '+money(q.subtotal)+'　税额（'+q.taxRate/100+'%）¥ '+money(q.tax)
    el('rows').replaceChildren()
    for(const r of q.rows) {
      const tr = el('rows').insertRow()
      for(const value of [r.id+' '+r.name,r.quantity+' '+r.unit,money(r.price),money(r.amount)]) tr.insertCell().textContent = value
    }
  }
  async function run(action) {
    const current = generation
    const lock = busy => document.querySelectorAll('form button,input,select,#save').forEach(n=>n.disabled=busy)
    lock(true)
    status('正在处理…')
    try { await action(()=>current===generation) }
    catch(e) {
      if(current!==generation) return
      if(el('total').textContent==='正在核算…') el('total').textContent = el('hint').textContent = '报价暂不可用'
      status(/[\u4e00-\u9fff]/.test(e.message)?e.message:'操作失败，请检查项目授权和连接后重试',true)
    } finally { if(current===generation) {lock(false);dirty(!el('reset').hidden)} }
  }
  one('form').onsubmit = e=>{
    e.preventDefault()
    const next = structuredClone(project)
    const p = next.points[el('point').selectedIndex]
    for(const input of document.querySelectorAll('#fields input')) p[input.name] = input.valueAsNumber
    next.revision++
    run(async active=>{
      const result = await rpc('validate_layout',{project:next})
      if(!active()) return
      if(result.errors.length) throw Error(result.errors.join('；'))
      const q = await rpc('calculate_quote',{project:next})
      if(!active()) return
      project = next
      draw()
      quote(q)
      status('已更新布置与报价，尚未保存到云端')
    })
  }
  el('save').onclick = ()=>run(async active=>{
    const result = await rpc('save_project',{project,expectedRevision:project.persistedRevision||0})
    if(!active()) return
    project.persistedRevision = result.revision
    status('已保存到云端 · 版本 '+result.revision)
  })
  function show(result) {
    generation++
    dirty(false)
    project = null
    panel('')
    one('nav').hidden = el('save').hidden = el('file').hidden = true
    el('meta').textContent = ''
    el('name').textContent = '活动设计工作台'
    status('')
    if(fileURL) URL.revokeObjectURL(fileURL)
    const d = result?.structuredContent
    if(result?.isError || !d) return status('未收到有效结果，请在对话中检查工具调用',true)
    if(d.pdf) {
      el('name').textContent = d.filename
      const s = d.preflight
      const material = ({'Foam board':'泡沫板',Vinyl:'乙烯基材料',Paper:'纸张',Fabric:'布料',PVC:'聚氯乙烯板'})[s.material] || s.material
      el('spec').textContent = s.width+' × '+s.height+' 毫米 · 出血 '+s.bleed+' 毫米 · '+material
      fileURL = URL.createObjectURL(new Blob([d.pdf],{type:'application/pdf'}))
      Object.assign(el('download'),{href:fileURL,download:d.filename})
      el('file').hidden = false
    } else if(d.rows) {
      el('name').textContent = '物料报价'
      panel('cost')
      quote(d)
    } else if(Array.isArray(d.points)) {
      project = d
      el('name').textContent = project.name
      one('nav').hidden = el('save').hidden = false
      el('save').textContent = Object.keys(d.checks||{}).length?'含照片保存到云端':'保存到云端'
      draw()
      panel(Object.keys(d.checks||{}).length?'inspection':'layout')
      el('hint').textContent = el('total').textContent = '正在核算…'
      el('upper').textContent = el('tax').textContent = ''
      el('rows').replaceChildren()
      run(async active=>{
        const q = await rpc('calculate_quote',{project})
        if(active()){quote(q);status('')}
      })
    } else status('无法识别活动数据',true)
  }
  window.addEventListener('message',e=>{
    if(e.source!==parent) return
    const m = e.data
    if(m?.id===1 && m.result) {
      send('ui/notifications/initialized',{})
      new ResizeObserver(()=>send('ui/notifications/size-changed',{height:document.body.offsetHeight,width:document.documentElement.clientWidth})).observe(document.body)
    }
    if(pending.has(m?.id)){
      pending.get(m.id)(m)
      pending.delete(m.id)
    }
    if(m?.method==='ui/notifications/tool-result') show(m.params)
  })
  send('ui/initialize',{appInfo:{name:'活动设计工作台',version:'0.2.0'},appCapabilities:{},protocolVersion:'2026-01-26'},1)
}
