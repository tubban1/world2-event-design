// Embedded in the MCP resource. Keep all dependencies local to this function.
export function mount({imageFeatures,compareImages,comparisonText,pointReference,drawEventEffect,progress}) {
  const el = id => document.getElementById(id)
  const one = selector => document.querySelector(selector)
  const tabs = document.querySelectorAll('[data-panel]')
  const send = (method, params, id) => parent.postMessage({jsonrpc:'2.0', method, params, ...(id ? {id} : {})}, '*')
  const pending = new Map()
  let seq = 1, project, generation = 0, fileURL, latestQuote, priceDirty=false
  let inspectionPhoto = "", inspectionRead = 0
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
  for(const tab of tabs) tab.onclick = ()=>{
    if(priceDirty && tab.dataset.panel!=='cost'){status('请先重新核算或撤销价格修改');return}
    if(!el('reset').hidden && tab.dataset.panel!=='layout'){status('请先应用或撤销点位修改');return}
    panel(tab.dataset.panel)
  }
  function dirty(value) {
    el('reset').hidden = !value
    el('save').disabled = value || priceDirty
    el('point').disabled = el('effect-toggle').disabled = value
    inspectionReady()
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
  function inspectionReady() {
    el('record').disabled = !inspectionPhoto || !project || !el('reset').hidden
  }
  function resetInspection() {
    inspectionRead++
    inspectionPhoto=''
    el('inspect-photo').value=el('inspect-reference').value=''
    el('inspect-preview').hidden=true
    el('inspect-preview').removeAttribute('src')
    el('inspect-review').value='pending'
    el('comparison').textContent=''
    el('comparison').classList.remove('flag')
    el('reference-status').textContent=project && pointReference(project,el('inspect-point').value)
      ? '已设置参考图特征' : '尚未设置当前版本的参考图'
    inspectionReady()
  }
  el('inspect-point').onchange=resetInspection
  async function readInspectionFile(file) {
    if(!file || file.size>1000000 || !['image/png','image/jpeg','image/webp'].includes(file.type))
      throw Error('请选择 1MB 以内的 PNG、JPEG 或 WebP 图片')
    const data=await new Promise((resolve,reject)=>{
      const reader=new FileReader()
      reader.onload=()=>resolve(reader.result)
      reader.onerror=()=>reject(Error('无法读取图片'))
      reader.readAsDataURL(file)
    })
    const img=new Image()
    img.src=data
    await img.decode()
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=32
    const context=canvas.getContext('2d')
    context.drawImage(img,0,0,32,32)
    return {data,features:imageFeatures(context.getImageData(0,0,32,32).data)}
  }
  async function chooseInspectionFile(event,reference) {
    const current=++inspectionRead, target=el('inspect-point').value
    inspectionPhoto=''
    el('inspect-photo').required=true
    el('inspect-preview').hidden=true
    el('inspect-review').value='pending'
    el('comparison').textContent=''
    el('comparison').classList.remove('flag')
    inspectionReady()
    if(reference) el('inspect-photo').value=''
    try {
      const {data,features}=await readInspectionFile(event.target.files[0])
      if(current!==inspectionRead || !project) return
      if(reference){
        project.references={...project.references,[target]:{...features,revision:project.revision}}
        el('reference-status').textContent='已设置参考图特征'
        status('参考图特征已更新，请拍摄同一视角')
        return
      }
      const ref=pointReference(project,target)
      if(ref){
        const result=compareImages(ref,features)
        el('comparison').textContent=comparisonText(result)
        el('comparison').classList.toggle('flag',result.flag)
        el('inspect-review').value=result.flag?'mismatch':'pending'
      }else{
        el('comparison').textContent='未设置当前版本参考图，请人工复核'
      }
      inspectionPhoto=data
      el('inspect-preview').src=data
      el('inspect-preview').hidden=false
      inspectionReady()
    }catch(e){
      if(current===inspectionRead) status('读取图片失败，请检查格式及大小',true)
    }
  }
  el('inspect-reference').onchange=e=>chooseInspectionFile(e,true)
  el('inspect-photo').onchange=e=>chooseInspectionFile(e,false)
  el('inspection-form').onsubmit=e=>{
    e.preventDefault()
    if(!inspectionPhoto || !el('reset').hidden) return
    run(async active=>{
      const next=await rpc('record_inspection',{project,pointId:el('inspect-point').value,photo:inspectionPhoto,review:el('inspect-review').value,confirmed:true})
      if(!active()) return
      project=next
      draw()
      el('save').textContent='含照片保存到云端'
      status('已记录验收，尚未保存到云端')
    })
  }
  el('progress-export').onclick=()=>{
    const g=progress(project)
    const result={项目:project.name,总点位:g.total,完成:g.complete,不符:g.mismatch,缺项:g.missing,待复核:g.pending,明细:g.rows.map(r=>({点位:r.id,物料:names[r.sku]||'物料',状态:({complete:'完成',mismatch:'不符',missing:'缺项',pending:'待复核'})[r.review],备注:r.notes}))}
    const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}))
    const link=document.createElement('a')
    Object.assign(link,{href:url,download:'施工进度.json'})
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),5000)
  }
  function closeEffect() {
    el('plan').removeAttribute('hidden')
    el('effect').setAttribute('hidden','')
    el('effect-actions').hidden=true
    el('effect-toggle').textContent='查看空间效果'
    el('diagram-title').textContent='平面示意图'
  }
  el('effect-toggle').onclick=()=>{
    if(!el('effect').hasAttribute('hidden')){closeEffect();return}
    run(async active=>{
      const result=await rpc('render_preview',{project})
      if(!active()) return
      drawEventEffect(el('effect'),project,result.geometry)
      el('plan').setAttribute('hidden','')
      el('effect').removeAttribute('hidden')
      el('effect-actions').hidden=false
      el('diagram-title').textContent='活动空间效果'
      el('effect-toggle').textContent='返回平面图'
      status('')
    })
  }
  el('effect-export').onclick=()=>{
    const content=new XMLSerializer().serializeToString(el('effect'))
    const url=URL.createObjectURL(new Blob([content],{type:'image/svg+xml'}))
    const link=document.createElement('a')
    Object.assign(link,{href:url,download:'活动布置效果示意.svg'})
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),5000)
  }
  function draw() {
    closeEffect()
    const {width,depth,points,venue,checks,revision} = project
    const snapshot={id:project.id,name:project.name,width,depth,points,venue,prices:project.prices,tax:project.tax,brief:project.brief,revision,flow:project.flow,designSummary:project.designSummary,assumptions:project.assumptions,imageObservation:project.imageObservation};
    el('design-link').href='https://event.world2.co/design.html#project='+encodeURIComponent(JSON.stringify(snapshot));
    el('design-link').hidden=false
    el('meta').textContent = width/1000+' × '+depth/1000+' 米 · '+points.length+' 个点位'
    const seats = points.reduce((n,p)=>n+(p.sku==='CHR'?p.count:0),0)
    el('stats').textContent = seats ? seats+' 个座位' : '按场地比例绘制'
    const svg = el('plan'), select = el('point'), old = select.value
    const inspectionSelect=el('inspect-point'), oldInspection=inspectionSelect.value
    inspectionSelect.replaceChildren()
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
      inspectionSelect.add(new Option(label(p),p.id))
      rect.dataset.point = p.id
      rect.onclick = ()=>{if(!select.disabled){select.value=p.id;fields()}}
      const check = checks?.[p.id]
      const review = check?.revision===revision ? check.review : 'pending'
      const row = document.createElement('div'), state = document.createElement('strong')
      row.className = 'line'
      state.textContent = ({complete:'已完成',mismatch:'不符',missing:'缺失',pending:'待复核'})[review]
      row.append(label(p),state)
      el('checks').append(row)
    }
    const g=progress(project)
    el('progress').textContent='已完成 '+g.complete+' / '+g.total+' 个点位'
    el('progress-meta').textContent='不符 '+g.mismatch+'　缺项 '+g.missing+'　待复核 '+g.pending
    if(points.some(p=>p.id===old)) select.value = old
    one('form').hidden = !points.length
    if(!points.length) el('stats').textContent = '暂无点位，请在对话中生成布置方案'
    fields()
    if(points.some(p=>p.id===oldInspection)) inspectionSelect.value=oldInspection
    el('inspection-form').hidden=!points.length
    resetInspection()
    resetPrices()
  }
  function resetPrices() {
    const sku=el('price-sku'), old=sku.value
    sku.replaceChildren()
    const used=new Set(project?.points.map(p=>p.sku)||[])
    const prices=project?.prices.filter(p=>used.has(p.id))||[]
    for(const price of prices) sku.add(new Option(price.name,price.id))
    if(prices.some(p=>p.id===old)) sku.value=old
    el('price-value').value=prices.find(p=>p.id===sku.value)?.price/100 || 0
    el('quote-tax').value=(project?.tax||0)/100
    priceDirty=false
    el('price-reset').hidden=true
    el('price-editor').hidden=!prices.length
    el('quote-audit').hidden=!project
    dirty(!el('reset').hidden)
  }
  el('price-sku').onchange=resetPrices
  el('price-form').oninput=e=>{
    if(e.target.id==='price-sku') return
    priceDirty=true
    el('price-reset').hidden=false
    el('price-sku').disabled=true
    dirty(!el('reset').hidden)
    status('请重新核算或撤销价格修改')
  }
  el('price-reset').onclick=()=>{el('price-sku').disabled=false;resetPrices();status('')}
  el('price-form').onsubmit=e=>{
    e.preventDefault()
    if(!project) return
    const next=structuredClone(project)
    const entry=next.prices.find(p=>p.id===el('price-sku').value)
    if(!entry) return
    entry.price=Math.round(el('price-value').valueAsNumber*100)
    next.tax=Math.round(el('quote-tax').valueAsNumber*100)
    run(async active=>{
      const updated=await rpc('calculate_quote',{project:next})
      if(!active()) return
      project=next
      quote(updated)
      resetPrices()
      el('audit-results').replaceChildren()
      status('已更新单价、税率和报价，尚未保存到云端')
    })
  }
  el('quote-export').onclick=()=>{
    if(priceDirty){status('请先重新核算或撤销价格修改');return}
    const url=URL.createObjectURL(new Blob([JSON.stringify(latestQuote,null,2)],{type:'application/json'}))
    const link=document.createElement('a')
    Object.assign(link,{href:url,download:'活动报价.json'})
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),5000)
  }
  el('audit-submit').onclick=()=>{
    if(priceDirty){status('请先重新核算或撤销价格修改');return}
    let candidate
    try{candidate=JSON.parse(el('audit-input').value)}
    catch {status('请输入有效报价 JSON',true);return}
    run(async active=>{
      const {errors}=await rpc('check_quote',{project,candidate})
      if(!active()) return
      el('audit-results').replaceChildren()
      for(const message of errors.length?errors:['核对通过，未发现错漏']){
        const li=document.createElement('li')
        li.textContent=message
        el('audit-results').append(li)
      }
      status('核对完成')
    })
  }
  function quote(q) {
    latestQuote=q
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
    const lock = busy => document.querySelectorAll('form button,input,select,#save,#effect-toggle,#effect-export,#audit-submit,#quote-export,#progress-export').forEach(n=>n.disabled=busy)
    lock(true)
    status('正在处理…')
    try { await action(()=>current===generation) }
    catch(e) {
      if(current!==generation) return
      if(el('total').textContent==='正在核算…') el('total').textContent = el('hint').textContent = '报价暂不可用'
      status(/[\u4e00-\u9fff]/.test(e.message)?e.message:'操作失败，请检查网络连接后重试',true)
    } finally { if(current===generation) {lock(false);el('price-sku').disabled=priceDirty;dirty(!el('reset').hidden);inspectionReady()} }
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
  function printMaterial(value){
    return ({'Foam board':'泡沫板',Vinyl:'乙烯基材料',Paper:'纸张',Fabric:'布料',PVC:'聚氯乙烯板'})[value] || value
  }
  function show(result) {
    generation++
    priceDirty=false
    el('price-sku').disabled=false
    el('price-editor').hidden=el('quote-audit').hidden=true
    el('audit-results').replaceChildren()
    el('audit-input').value=''
    dirty(false)
    project = null
    resetInspection()
    panel('')
    one('nav').hidden = el('save').hidden = el('file').hidden = el('design-link').hidden = true
    el('meta').textContent = ''
    el('name').textContent = '活动设计工作台'
    status('')
    if(fileURL) URL.revokeObjectURL(fileURL)
    const d = result?.structuredContent
    if(result?.isError || !d) return status('未收到有效结果，请在对话中检查工具调用',true)
    el('print-manifest').replaceChildren()
    if(d.zipBase64 && Array.isArray(d.manifest)){
      el('name').textContent='批量印刷文件'
      el('spec').textContent=d.manifest.length+' 个 PDF · 含出血、裁切线和预检表'
      const bytes=Uint8Array.from(atob(d.zipBase64),c=>c.charCodeAt(0))
      fileURL=URL.createObjectURL(new Blob([bytes],{type:'application/zip'}))
      Object.assign(el('download'),{href:fileURL,download:d.filename,textContent:'下载全部印刷文件'})
      for(const item of d.manifest){
        const row=document.createElement('div')
        row.className='line'
        const title=document.createElement('strong'),detail=document.createElement('small')
        title.textContent=item.filename
        detail.textContent=item.width+' × '+item.height+' 毫米 · 出血 '+item.bleed+' 毫米 · '+printMaterial(item.material)
        row.append(title,detail)
        el('print-manifest').append(row)
      }
      el('file').hidden=false
    } else if(d.pdf) {
      el('name').textContent = d.filename
      const s = d.preflight
      const material=printMaterial(s.material)
      el('spec').textContent = s.width+' × '+s.height+' 毫米 · 出血 '+s.bleed+' 毫米 · '+material
      fileURL = URL.createObjectURL(new Blob([d.pdf],{type:'application/pdf'}))
      Object.assign(el('download'),{href:fileURL,download:d.filename,textContent:'下载印刷文件'})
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
