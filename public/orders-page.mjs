import {calculateOrderQuote,inspectionReport} from './order-agents-core.mjs';
import {recordInspection} from './inspection.mjs';
import {printBatch} from './print-batch.mjs';
import {label} from './layout.mjs';
import {makePDF} from './print.mjs';
const $=id=>document.getElementById(id);
const order=Number(new URLSearchParams(location.search).get('order'))||27;
const config={
  27:{title:'物料清单与报价智能体',subtitle:'上传清单 JSON、价格表和报价单 Excel，逐点位精确核价及完整差异检查。',tool:'quote_event',sample:'请核算报价，税率6%。P01舞台：钢架，3×2米，1件，单价180元/平方米；P02观众椅：金属，500×500毫米，20把，单价28元/件。待核报价只含P01，数量5平方米、单价200元、金额1080元，税额100元，大写零元整。请检查五处错漏。',foot:'JSON 和 Excel 通过程序逐行提取，金额使用整数分精确核算。请核对异常提示后使用。'},
  28:{title:'施工进度与现场验收智能体',subtitle:'输入施工要求及设计效果图、现场照片，识别可见差异，人工确认记录并导出进度。',tool:'inspect_event',sample:'施工点位：P01舞台、P02主背景屏、P03左侧观众席、P04右侧观众席、P05签到台、P06导视。当前验收P02主背景屏。请对比效果图与现场照片，指出明显不符或缺项。',foot:'照片仅用于本次分析和项目本机记录，需人工确认施工结果，不作为安全认证。'},
  29:{title:'印刷生产智能体',subtitle:'从文字或尺寸表图片生成印刷规格、检查分辨率，批量生成带裁切线和出血的 PDF。',tool:'prepare_print_order',sample:'批量制作十个活动印刷品：PR-01 CHECK IN 200×100mm PVC；PR-02 MAIN STAGE 300×200mm 泡沫板；PR-03 DIRECTION 420×297mm Vinyl；PR-04 WELCOME 600×400mm Paper；PR-05 EVENT MAP 800×600mm Fabric；PR-06 VIP PASS 200×100mm PVC；PR-07 GUEST SERVICE 300×200mm 泡沫板；PR-08 EXHIBITION 420×297mm Vinyl；PR-09 PHOTO WALL 600×400mm Paper；PR-10 THANK YOU 800×600mm Fabric。全部四边出血3mm。',foot:'用户设计稿及尺寸表须确认，位图低于300 DPI时拒绝输出。矢量稿无像素分辨率限制。'}
}[order];
let images={},jsonInput=null,priceTable=null,candidateExcel=null,quoteResult=null,inspectProject=null,inspection=null,specs=[],art=null,loadInspectionSample=null;
const esc=v=>String(v??'').replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));
const yuan=n=>(n/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const states={complete:'已完成',mismatch:'不符',missing:'缺项',pending:'待复核'};
const status=(value,error=false)=>{$('status').textContent=value;$('status').classList.toggle('error',error)};
$('title').textContent=config.title;$('subtitle').textContent=config.subtitle;$('foot').textContent=config.foot;$('prompt').value=config.sample;
document.querySelector('[data-order="'+order+'"]').classList.add('active');
function fileInput(key,title,option=''){
 return '<div class="asset-input"><label>'+esc(title)+'<input id="'+key+'" type="file" accept="image/png,image/jpeg,image/webp" '+option+'></label><img id="'+key+'-preview" hidden alt="'+esc(title)+'"></div>';
}
if(order===27)$('inputs').innerHTML='<div class="asset-input"><label>1. 原始物料清单 JSON<input id="json" type="file" accept=".json"></label><small id="list-file-status">支持第26题导出的完整项目或 lines 清单。</small><a href="/demo-assets/quote-list-example.json" download>下载清单 JSON 示例</a></div><div class="asset-input"><label>2. 价格表 Excel<input id="price-excel" type="file" accept=".xlsx"></label><small id="price-file-status">以物料编码或名称匹配清单，按元读取价格。</small><a href="/demo-assets/price-table-example.xlsx" download>下载价格表 Excel 示例</a></div><div class="asset-input"><label>3. 待核报价单 Excel<input id="candidate-excel" type="file" accept=".xlsx"></label><small id="candidate-file-status">按点位逐项比对数量、材质、规格、单价、金额及汇总。</small><a href="/demo-assets/quote-audit-example.xlsx" download>下载报价单 Excel 示例（含错漏）</a><br><a href="/demo-assets/quote-correct-example.xlsx" download>下载正确报价单 Excel</a></div>'+fileInput('image','报价表 / 价目表照片（可选）');
if(order===27){
 const loadExcel=async(key,reader,setter,statusId)=>{
   const input=$(key),file=input.files[0];setter(null);$(statusId).textContent='等待有效 Excel 文件';if(!file)return;
   const excel=await import('./quote-xlsx.bundle.mjs');const result=await excel[reader](await file.arrayBuffer());setter(result);
   $(statusId).textContent=file.name+' · '+(Array.isArray(result)?result.length:result.rows.length)+' 条明细';status('Excel 已完整读取');
 };
 $('price-excel').onchange=()=>loadExcel('price-excel','readPriceExcel',v=>priceTable=v,'price-file-status').catch(e=>status(e.message,true));
 $('candidate-excel').onchange=()=>loadExcel('candidate-excel','readQuoteExcel',v=>candidateExcel=v,'candidate-file-status').catch(e=>status(e.message,true));
}

if(order===28)$('inputs').innerHTML=fileInput('reference','1. 设计效果参考图')+fileInput('photo','2. 现场照片','capture="environment"')+'<div class="asset-input"><label>已有项目 JSON（可选）<input id="json" type="file" accept=".json"></label><small>未导入时，模型从提示词提取施工点位清单。</small><label>当前点位<select id="point-id"><option value="">按提示词识别</option></select></label><label>对比方式<select id="comparison-mode"><option value="semantic">效果图 ↔ 现场照片</option><option value="pixel">同角度同类图片（附像素差异）</option></select></label></div>';
if(order===29)$('inputs').innerHTML=fileInput('image','尺寸表照片（可选）')+'<div class="asset-input"><label>尺寸表 JSON（可选）<input id="json" type="file" accept=".json"></label><small>实际图片设计稿在生成规格后逐项附加（JPEG/PNG/WebP）。</small></div>';
if(order===27||order===29){
  const box=$('image').closest('.asset-input');
  const button=document.createElement('button');button.type='button';button.textContent='使用表格图片示例';
  button.onclick=async()=>{try{
    const path=order===27?'/demo-assets/quote-agent-table.png':'/demo-assets/print-agent-table.png';
    displayImage('image',await fetchImage(path));jsonInput=null;
    $('prompt').value=order===27?'请根据图片中的原始清单和价目表，精确计算含税报价，税率6%，金额用人民币。':'请根据图片里的尺寸表和设计文字生成对应印刷PDF，按图中编号、尺寸、材质及出血。';
    status('已加载精确表格图片示例');
  }catch(e){status(e.message,true)}};
  box.append(button);
}
if(order===28){
  const box=document.createElement('div');box.className='asset-input';
  box.innerHTML='<label>现场测试素材（AI 模拟摄影）</label><div class="row-actions"><button type="button" data-scene-case="positive">正向 · 正常安装</button><button type="button" data-scene-case="screen">负向 · 背景屏缺失</button><button type="button" data-scene-case="seats">负向 · 右侧座位缺失</button></div><small>参考图为设计渲染；第二张为独立摄影式模拟现场图。选用效果图与现场照片的语义对比方式。</small><div class="row-actions"><a href="/demo-assets/inspection-design-render.jpg" target="_blank">设计阶段三维效果图</a><a href="/demo-assets/inspection-design-concept.jpg" target="_blank">写实概念效果图</a></div>';
  $('inputs').append(box);
  loadInspectionSample=async caseKey=>{
    inspectProject=null; $('point-id').replaceChildren(new Option('按提示词识别',''));$('comparison-mode').value='semantic';
    const point=caseKey==='seats'?'P04右侧观众席':'P02主背景屏';
    $('prompt').value='施工点位：P01舞台、P02主背景屏、P03左侧观众席、P04右侧观众席、P05签到台、P06导视。当前验收'+point+'，请比较设计效果图和模拟现场照片，忽略渲染与摄影风格差异，判断该物料是否存在及安装位置是否一致。无法确认的情况列为待复核。';
    const filenames={positive:'inspection-photo-positive.jpg',screen:'inspection-photo-missing-screen.jpg',seats:'inspection-photo-missing-seats.jpg'};
    displayImage('reference',await fetchImage('/demo-assets/inspection-design-render.jpg'));
    displayImage('photo',await fetchImage('/demo-assets/'+filenames[caseKey]));
    status('已准备设计效果图及'+(caseKey==='positive'?'正向':'负向')+'摄影式模拟现场图');
  }
  for(const button of box.querySelectorAll('[data-scene-case]'))button.onclick=()=>loadInspectionSample(button.dataset.sceneCase).catch(e=>status(e.message,true));
}
function readData(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('无法读取文件'));r.readAsDataURL(file)})}
async function imageData(file){
 const source=await readData(file),im=new Image();im.src=source;await im.decode();
 const canvas=document.createElement('canvas'),s=Math.min(1,1100/Math.max(im.width,im.height));canvas.width=Math.round(im.width*s);canvas.height=Math.round(im.height*s);canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/jpeg',.8)
}
async function originalJpeg(data){
  if(data.startsWith('data:image/jpeg;'))return data;
  const im=new Image();im.src=data;await im.decode();
  const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;
  const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0);return c.toDataURL('image/jpeg',.94);
}
async function pixels(data){
 const im=new Image();im.src=data;await im.decode();const c=document.createElement('canvas');c.width=c.height=32;const ctx=c.getContext('2d');ctx.drawImage(im,0,0,32,32);return btoa(String.fromCharCode(...ctx.getImageData(0,0,32,32).data))
}
function displayImage(key,data){images[key]=data;const el=$(key+'-preview');el.src=data;el.hidden=false}
for(const key of ['image','reference','photo'])if($(key))$(key).onchange=async()=>{try{const file=$(key).files[0];if(!file)return;displayImage(key,await imageData(file));status('图片已准备')}catch(e){status(e.message,true)}};
if($('json'))$('json').onchange=async()=>{try{jsonInput=null;jsonInput=JSON.parse(await $('json').files[0].text());if(order===27){const count=jsonInput.lines?.length??jsonInput.points?.length;if(!count)throw Error('JSON 需要 lines 或 points 清单');$('list-file-status').textContent=$('json').files[0].name+' · '+count+' 个点位';if($('prompt').value===config.sample)$('prompt').value='根据上传的清单和价目表核算，并完整核对待核报价。'}if(order===28){inspectProject=jsonInput;setPointOptions();status('已载入施工点位')}else status('已载入结构化输入')}catch(e){jsonInput=null;status('JSON 无效：'+e.message,true)}};
function setPointOptions(){if(!inspectProject)return;const el=$('point-id'),previous=el.value;el.replaceChildren();for(const p of inspectProject.points)el.add(new Option(p.id+' '+(p.name||label(p)),p.id));if([...el.options].some(o=>o.value===previous))el.value=previous}
async function fetchImage(path){const r=await fetch(path);return readData(await r.blob())}
$('sample').onclick=async()=>{
 try {$('prompt').value=config.sample;jsonInput=null;
 if(order===27){for(const key of ['json','price-excel','candidate-excel'])$(key).value='';const excel=await import('./quote-xlsx.bundle.mjs'),assets='/demo-assets/';const [list,p,c]=await Promise.all([fetch(assets+'quote-list-example.json').then(r=>r.json()),fetch(assets+'price-table-example.xlsx').then(r=>r.arrayBuffer()),fetch(assets+'quote-audit-example.xlsx').then(r=>r.arrayBuffer())]);jsonInput=list;priceTable=await excel.readPriceExcel(p);candidateExcel=await excel.readQuoteExcel(c);$('prompt').value='读取完整物料清单，按上传价格表精确核算，并逐项核对待核报价单。';$('list-file-status').textContent='示例清单 · '+list.points.length+' 个点位';$('price-file-status').textContent='示例价格表 · '+priceTable.length+' 条';$('candidate-file-status').textContent='示例待核报价单 · '+candidateExcel.rows.length+' 条';}
 if(order===28)await loadInspectionSample('screen');
 status('已加载示例，点击运行智能体');
 }catch(e){status(e.message,true)}
};
$('copy').onclick=async()=>{const prompt='请接入 World2 Event MCP https://event.world2.co/mcp（无需认证），调用 '+config.tool+'，根据以下需求执行真实工具：'+$('prompt').value+'。若我提供了图片，请作为对应图片参数传入。输出结构化数据与实际计算结果。'+(order===28?'识别仅作建议，人工确认后调用 confirm_inspection_agent 记录。':order===29?'待规格预检通过后使用 export_print_batch 或 produce_print_order 生成实际 PDF ZIP。':'');try{await navigator.clipboard.writeText(prompt);status('已复制 Agent 提示词')}catch{status('请直接复制需求文字。',true)}};
async function call(name,args){
 const response=await fetch('/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});
 if(!response.ok)throw Error('服务请求失败（HTTP '+response.status+'）');
 const j=await response.json();if(j.error||j.result?.isError)throw Error(j.error?.message||j.result.content[0].text);
 return j.result.structuredContent??JSON.parse(j.result.content[0].text);
}
function table(head,rows){return '<div class="table-wrap"><table><thead><tr>'+head.map(v=>'<th>'+esc(v)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function metrics(items){return '<div class="metrics-inline">'+items.map(([k,v])=>'<div><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>').join('')+'</div>'}
function download(name,data,type){const u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),5000)}
function show(html){$('result').innerHTML=html;$('result').hidden=false;$('result').scrollIntoView({behavior:'smooth',block:'start'})}
function inputCell(field,value,index,type='text'){return '<input type="'+type+'" data-row="'+index+'" data-field="'+field+'" value="'+esc(value)+'" '+(type==='number'?'step="any"':'')+'>'}
function editableTable(head,rows){return '<div class="table-wrap"><table class="editable"><thead><tr>'+head.map(v=>'<th>'+esc(v)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function showQuote(r){
 quoteResult=r;const q=r.quote,lines=r.input.lines;
 const checks=[...(r.checks||r.errors)].sort((a,b)=>Number(a.state==='match')-Number(b.state==='match'));
 const auditValue=(e,v)=>e.field==='税率'&&typeof v==='number'?v/100+'%':e.money&&typeof v==='number'?yuan(v):v;
 const auditHint=e=>e.state==='match'?'通过':e.field.startsWith('报价单自身')?'原报价计算不自洽，请以精确报价单复核':e.field==='漏项'?'补齐点位':e.field==='多余点位'||e.field==='重复明细'?'删除多余明细':'核对并修改为正确值';
 show('<section><h2>完整提取清单 · 可核对修改</h2><p class="muted">尺寸毫米、单价元、税率%。</p><label>税率（%）<input type="number" id="tax" step=".01" value="'+r.input.tax/100+'"></label>'+
 editableTable(['编号','物料编码','名称','材质','宽 mm','深/高 mm','件数','计价单位','单价 元'],lines.map((l,i)=>[inputCell('id',l.id,i),esc(l.sku||'—'),inputCell('name',l.name,i),inputCell('material',l.material,i),inputCell('width',l.width,i,'number'),inputCell('depth',l.depth,i,'number'),inputCell('count',l.count,i,'number'),'<select data-row="'+i+'" data-field="unit"><option '+(l.unit==='件'?'selected':'')+'>件</option><option '+(l.unit==='㎡'?'selected':'')+'>㎡</option></select>',inputCell('price',l.price/100,i,'number')]))+
 '<details><summary>编辑待核报价 JSON（金额单位分）</summary><textarea id="candidate">'+esc(r.input.candidate?JSON.stringify(r.input.candidate,null,2):'')+'</textarea></details><button id="recalc">重新核算</button><p class="notes">'+esc((r.notes||[]).join('；'))+'</p></section><section><div class="heading"><h2>精确报价单</h2><div class="row-actions"><button id="download">下载报价 Excel</button><button id="download-price">下载价格表 Excel</button><button id="download-list">下载清单 JSON</button></div></div>'+metrics([['未税合计','¥'+yuan(q.subtotal)],['税额','¥'+yuan(q.tax)],['含税合计','¥'+yuan(q.total)]])+'<p>人民币大写 '+esc(q.upper)+'</p>'+table(['编号','物料','材质','尺寸','数量','单价 ¥','金额 ¥'],q.rows.map(x=>[x.id,x.name,x.material,x.spec,x.quantity+' '+x.unit,yuan(x.price),yuan(x.amount)]))+'</section><section id="quote-audit"><h2>报价核对</h2>'+(r.auditProvided?metrics([['已检查字段',(r.checks||[]).length],['一致',(r.checks||[]).filter(e=>e.state==='match').length],['检出错漏',r.errors.length],['待确认字段',(r.checks||[]).filter(e=>e.state==='missing').length]])+table(['点位','检查项','候选值','核对值','状态','修正提示'],checks.map(e=>[e.id,e.field,auditValue(e,e.actual),auditValue(e,e.expected),e.state==='match'?'一致':e.state==='missing'?'缺失':'不一致',auditHint(e)])):'<p>未提交待核报价。可在需求中附上候选报价，重新运行。</p>')+'</section>');
 for(const row of document.querySelectorAll('#quote-audit tbody tr'))if(row.cells[4]?.textContent!=='一致')row.classList.add('audit-issue');
 $('recalc').onclick=()=>{try{const input=structuredClone(r.input);input.tax=Math.round(Number($('tax').value)*100);input.candidate=$('candidate').value.trim()?JSON.parse($('candidate').value):null;for(const x of document.querySelectorAll('[data-row][data-field]')){const key=x.dataset.field;input.lines[Number(x.dataset.row)][key]=key==='price'?Math.round(Number(x.value)*100):['width','depth','count'].includes(key)?x.valueAsNumber:x.value}showQuote(calculateOrderQuote(input));status('已重新核算')}catch(e){status(e.message,true)}};
 $('download').onclick=async()=>{try{const excel=await import('./quote-xlsx.bundle.mjs');download('报价单.xlsx',await excel.writeQuoteExcel(q,r.checks||[]),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}catch(e){status(e.message,true)}};
 $('download-price').onclick=async()=>{try{const excel=await import('./quote-xlsx.bundle.mjs');const items=r.input.priceTable||[...new Map(lines.map(l=>[l.sku||l.id,{id:l.sku||l.id,name:l.name,material:l.material,unit:l.unit,price:l.price}])).values()];download('价格表.xlsx',await excel.writePriceExcel(items),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}catch(e){status(e.message,true)}};
 $('download-list').onclick=()=>download('完整物料清单.json',JSON.stringify({...r.input,quote:q,checks:r.checks},null,2),'application/json');
}
function showInspection(r){
 inspection=r;inspectProject=r.project;setPointOptions();$('point-id').value=r.pointId;
 const p=inspectionReport(inspectProject),difference=r.difference;
 show('<section><h2>AI 现场对比 · '+esc(r.pointId)+'</h2><div class="result-grid"><figure><img src="'+esc(images.reference)+'" alt="设计参考图"><figcaption>设计参考图</figcaption></figure><figure><img src="'+esc(images.photo)+'" alt="现场照片"><figcaption>现场照片</figcaption></figure></div>'+
 metrics([['AI 建议',states[r.suggestion]],...(difference&&r.comparisonMode==='pixel'?[['色彩差异',Math.round(difference.difference*100)+'%'],['空间差异',Math.round(difference.spatial*100)+'%'],['局部变化密度',Math.round((difference.localRegion||0)*100)+'%']]:[])])+'<details><summary>查看模型原始图片观察</summary><p style="white-space:pre-wrap">'+esc(r.imageObservation||'')+'</p></details><ul>'+[...(r.observations||[]),...(r.uncertainties||[])].map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul><div class="row-actions"><label>确认验收状态 <select id="review">'+Object.entries(states).map(([k,v])=>'<option value="'+k+'" '+(k===r.suggestion?'selected':'')+'>'+v+'</option>').join('')+'</select></label><button class="primary" id="confirm">人工确认并记录</button></div><textarea class="notes-input" id="review-notes" placeholder="备注（可选）"></textarea></section><section><div class="heading"><h2>施工进度</h2><button id="download">下载进度表</button></div>'+metrics([['总点位',p.total],['已完成',p.complete],['不符',p.mismatch],['缺项',p.missing],['待复核',p.pending]])+table(['编号','物料','状态','备注'],p.rows.map(x=>[x.id,x.name,states[x.review],x.notes]))+'</section>');
 $('confirm').onclick=()=>{try{const review=$('review').value,notes=$('review-notes').value;inspectProject=recordInspection(inspectProject,{pointId:r.pointId,photo:images.photo,review,notes,confirmed:true});showInspection({...r,project:inspectProject,suggestion:review});status('已确认记录；可选择下一点位并上传新照片。')}catch(e){status(e.message,true)}};
 $('download').onclick=()=>download('施工进度表.json',JSON.stringify(inspectionReport(inspectProject),null,2),'application/json');
}
function printPreflight(items){return items.map(s=>{try{return {id:s.id,ok:true,...makePDF(s).preflight}}catch(e){return {id:s.id,ok:false,error:e.message}}})}
function showPrint(r){
 specs=r.specs;const preflight=printPreflight(specs);
 show('<section><h2>模型提取印刷规格 · 可编辑</h2>'+editableTable(['编号','成品宽 mm','成品高 mm','出血 mm','材质英文','设计文字','图片原稿'],specs.map((s,i)=>[inputCell('id',s.id,i),inputCell('width',s.width,i,'number'),inputCell('height',s.height,i,'number'),inputCell('bleed',s.bleed,i,'number'),inputCell('material',s.material,i),inputCell('design',s.design,i),'<span>'+ (s.image?'已附原稿':'矢量文字')+'</span><input type="file" accept="image/jpeg,image/png,image/webp" data-art="'+i+'">'+(s.image?'<button type="button" data-remove-art="'+i+'">移除原稿</button>':'')]))+
 '<div class="row-actions"><button id="preflight">更新并预检</button><button id="zip" class="primary">批量生成 PDF ZIP</button><button id="save-specs">下载尺寸表 JSON</button></div><p class="notes">'+esc((r.notes||[]).join('；'))+'</p></section><section><h2>印前预检结果</h2>'+metrics([['文件',specs.length],['通过',preflight.filter(p=>p.ok).length],['需修正',preflight.filter(p=>!p.ok).length]])+table(['编号','预检','尺寸 / 分辨率或错误'],preflight.map(p=>[p.id,p.ok?'通过':'拒绝',p.ok?p.width+'×'+p.height+' mm / '+p.resolution:p.error]))+'</section><section><h2>AI 设计稿（可选）</h2><p class="muted">图片模型生成的原稿同样需要通过实际印刷 DPI 预检。生成结果可下载后作为对应物料 JPEG 原稿附加。</p><textarea id="art-prompt" placeholder="例如：蓝色科技感新品发布会签到牌，白色 CHECK IN 字样，无透视。">蓝色科技感新品发布会签到牌，白色 CHECK IN 字样，无透视。</textarea><button id="art-run">生成 AI 设计稿</button><div id="art-result"></div></section>');
 function readSpecs(){for(const x of document.querySelectorAll('[data-row][data-field]')){const k=x.dataset.field;specs[Number(x.dataset.row)][k]=['width','height','bleed'].includes(k)?x.valueAsNumber:x.value}return specs}
 for(const x of document.querySelectorAll('[data-art]'))x.onchange=async()=>{try{const f=x.files[0];if(!f||!['image/jpeg','image/png','image/webp'].includes(f.type))throw Error('请选择 JPEG、PNG 或 WebP 原稿');readSpecs();specs[Number(x.dataset.art)].image=await originalJpeg(await readData(f));showPrint({specs,notes:r.notes});status('原始图片已附加，保留原像素尺寸')}catch(e){status(e.message,true)}};
 for(const button of document.querySelectorAll('[data-remove-art]'))button.onclick=()=>{readSpecs();delete specs[Number(button.dataset.removeArt)].image;showPrint({specs,notes:r.notes});status('已移除位图，恢复矢量设计预检')};
 $('preflight').onclick=()=>{readSpecs();showPrint({specs,notes:r.notes});status('已更新预检')};
 $('zip').onclick=()=>{try{readSpecs();const result=printBatch(specs);download('event-print.zip',result.zip,'application/zip');showPrint({specs,notes:r.notes});status('已生成 '+result.manifest.length+' 个实际 PDF 及预检表')}catch(e){status(e.message,true)}};
 $('save-specs').onclick=()=>{readSpecs();download('印刷尺寸表.json',JSON.stringify(specs,null,2),'application/json')};
 function showArt(){
   if(!art)return;
   $('art-result').innerHTML='<figure class="print-preview"><img src="'+esc(art.inlineImage||art.image)+'" alt="AI设计稿"><figcaption>AI 设计稿 · 需预检 <a href="'+esc(art.image)+'" target="_blank" rel="noopener">查看原图</a></figcaption></figure><div class="row-actions"><select id="art-target">'+specs.map((s,i)=>'<option value="'+i+'">'+esc(s.id)+'</option>').join('')+'</select><button id="use-art">将 AI 稿用于所选物料</button></div>';
   $('use-art').onclick=async()=>{try{
     readSpecs();const index=Number($('art-target').value);
     let image=art.inlineImage||(art.image.startsWith('data:')?art.image:null);
     if(!image){const response=await fetch(art.image);if(!response.ok)throw Error('无法获取原图');image=await readData(await response.blob())}
     specs[index].image=await originalJpeg(image);showPrint({specs,notes:r.notes});status('AI 原稿已附加，按原像素进行印刷 DPI 预检');
   }catch(e){status('无法直接获取原图，请查看原图后下载并上传：'+e.message,true)}};
 }
 $('art-run').onclick=async()=>{const button=$('art-run');button.disabled=true;status('图片模型正在生成设计稿…');try{art=await call('generate_print_art',{prompt:$('art-prompt').value});showArt();status('AI 设计稿已生成，可选择物料并预检。')}catch(e){status(e.message,true)}finally{button.disabled=false}};
 showArt();
}
$('form').onsubmit=async e=>{
 e.preventDefault();$('run').disabled=true;status('正在调用模型并精确计算…');
 try{
  const prompt=$('prompt').value;
  if(order===27&&(($('json').files.length&&!jsonInput)||($('price-excel').files.length&&!priceTable)||($('candidate-excel').files.length&&!candidateExcel)))throw Error('请等待文件读取完成或重新上传有效文件');
  if(order===27)showQuote(await call('quote_event',{prompt,...(images.image?{image:images.image}:{}),...(jsonInput?{input:jsonInput}:{}),...(priceTable?{priceTable}:{}),...(candidateExcel?{candidate:candidateExcel}:{})}));
  if(order===28){if(!images.reference||!images.photo)throw Error('请提供参考图及现场照片');const response=await call('inspect_event',{prompt,reference:images.reference,photo:images.photo,...($('comparison-mode').value==='pixel'?{referenceRgba:await pixels(images.reference),photoRgba:await pixels(images.photo)}:{}),comparisonMode:$('comparison-mode').value,...(inspectProject?{project:{...inspectProject,checks:{}},pointId:$('point-id').value}:{})});if(inspectProject)response.project.checks=inspectProject.checks||{};showInspection(response)}
  if(order===29)showPrint(await call('prepare_print_order',{prompt,...(images.image?{image:images.image}:{}),...(jsonInput?{specs:jsonInput.specs||jsonInput}:{})}));
  status('实际结果已生成');
 }catch(e){status(e.message,true)}finally{$('run').disabled=false}
};
