import {catalog,quote} from './core.mjs';
import {validateLayout,previewGeometry,label,palette,generateLayout} from './layout.mjs';
import {flowRoute} from './flow-route.mjs';
import {drawEventEffect} from './event-effect.mjs';
import {requestEffectImage} from './effect-image-client.mjs';
import {customerDocument} from './design-export.mjs';

const $=id=>document.getElementById(id),ns='http://www.w3.org/2000/svg';
let project=null, selected='', imageData='', imageResult=null, generation=0, drag=null;
const yuan=n=>(n/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
function message(id,value,error=false){$(id).textContent=value;$(id).classList.toggle('error',error)}
function prices(){
  return catalog.map(c=>({...c,price:Math.round(Number(document.querySelector('[data-price="'+c.id+'"]').value)*100)}));
}
for(const c of catalog){
  const l=document.createElement('label');
  l.append(c.name+' / '+c.unit);
  const i=document.createElement('input');Object.assign(i,{type:'number',min:0,max:1000000,step:.01,value:c.price/100,required:true});
  i.dataset.price=c.id;l.append(i);$('prices').append(l);
}
function syncPrices(p){
  for(const c of p.prices||[]) {
    const i=document.querySelector('[data-price="'+c.id+'"]');
    if(i)i.value=c.price/100;
  }
}
async function call(name,args){
  const r=await fetch('/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',method:'tools/call',id:1,params:{name,arguments:args}})});
  if(!r.ok)throw Error('服务请求失败（HTTP '+r.status+'）');
  const j=await r.json();
  if(j.error||j.result?.isError)throw Error(j.error?.message||j.result.content[0].text);
  return j.result.structuredContent??JSON.parse(j.result.content[0].text);
}
function canonical(p){
  const {id,name,width,depth,tax,brief,points,prices,checks,revision,venue,flow,designSummary,assumptions,model,imageObservation}=p;
  return {id,name,width,depth,tax,brief,points,prices,checks,revision,venue,flow,designSummary,assumptions,model,imageObservation};
}
$('image').onchange=async()=>{
  const f=$('image').files[0];imageData='';$('input-preview').hidden=true;
  if(!f)return;
  try{
    const url=URL.createObjectURL(f),im=new Image();
    try{im.src=url;await im.decode();const c=document.createElement('canvas'),scale=Math.min(1,1500/Math.max(im.width,im.height));c.width=Math.round(im.width*scale);c.height=Math.round(im.height*scale);c.getContext('2d').drawImage(im,0,0,c.width,c.height);imageData=c.toDataURL('image/jpeg',.84)}
    finally{URL.revokeObjectURL(url)}
    $('input-preview').src=imageData;$('input-preview').hidden=false;
    message('status','图片已准备，生成时将传给模型解析');
  }catch(e){message('status','无法读取图片',true)}
};
$('design-form').onsubmit=async e=>{
  e.preventDefault();const current=++generation;$('generate').disabled=true;
  message('status','模型正在分析需求、生成并校验点位…');
  try{
    const p=await call('design_event',{prompt:$('prompt').value,...(imageData?{image:imageData}:{}),prices:prices()});
    if(current!==generation)return;
    setProject(p);
    message('status','布置、点位、动线与报价已生成。正在生成 AI 效果图…');
    await renderAI(current);
    if(current===generation)message('status',imageResult?'完整方案已生成':'布置与报价已生成。效果图状态见右侧。');
  }catch(e){if(current===generation)message('status',e.message,true)}
  finally{if(current===generation)$('generate').disabled=false}
};
$('copy-agent').onclick=async()=>{
  const text='请接入 World2 Event MCP：https://event.world2.co/mcp（无需认证）。实际调用 design_event，prompt 为：'+$('prompt').value+'。'+(imageData?'请同时使用我附上的场地照片或平面图作为 image 参数（图片 data URL）。':'')+'固定价格表（单价为分）：'+JSON.stringify(prices())+'。使用 design_event 真实返回的方案、点位、动线、物料清单和报价，并调用 generate_effect_image 生成 AI 效果示意。展示可编辑网页链接，标明示意，未确认的场地尺寸列为假设。';
  try{await navigator.clipboard.writeText(text);message('status',imageData?'提示词已复制；在 Agent 中同时附上原始图片。':'已复制真实设计提示词')}
  catch{message('status','浏览器无法复制，请直接输入活动需求到 Agent。',true)}
};
$('load-example').onclick=()=>{generation++;$('generate').disabled=false;setProject({...generateLayout({name:'示例·60人发布会',brief:'60 人',prices:prices()}),designSummary:'本地固定模板，用于快速体验交互编辑。',assumptions:['场地是虚构示例']});message('status','已加载固定示例，点击生成 AI 效果图可生成效果。')};
$('import-project').onchange=async()=>{
  try{const p=JSON.parse(await $('import-project').files[0].text());const errors=validateLayout(p);if(errors.length)throw Error(errors.join('；'));generation++;setProject(p);message('status','项目已导入')}
  catch(e){message('status','导入失败：'+e.message,true)}
};
$('apply-prices').onclick=()=>{if(!project){message('status','价表将用于下次生成');return}const next={...project,prices:prices()};try{quote(next);project=next;draw();message('status','已根据当前价格表重新计算报价')}catch(e){message('status',e.message,true)}};
function setProject(p){project=canonical(p);selected=project.points[0]?.id||'';imageResult=null;syncPrices(project);$('ai-figure').hidden=true;$('plan-reference-figure').hidden=true;$('reference-status').textContent='当前左侧平面点位图';message('image-status','');$('result').hidden=false;draw();$('result').scrollIntoView({behavior:'smooth',block:'start'})}
function node(tag,attrs,text){
  const el=document.createElementNS(ns,tag);
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
  if(text!==undefined)el.textContent=text;return el;
}
function drawPlan(p){
  const svg=$('plan'),w=p.width,d=p.depth,margin=Math.max(w,d)*.04,unit=Math.max(w,d)/48;
  svg.setAttribute('viewBox',[-margin,-margin,w+margin*2,d+margin*2].join(' '));svg.replaceChildren();
  svg.append(node('rect',{x:0,y:0,width:w,height:d,fill:'white',stroke:'#6f8db4','stroke-width':unit*.1}));
  const defs=node('defs',{}),arrow=node('marker',{id:'flow-arrow',markerWidth:7,markerHeight:7,refX:6,refY:3.5,orient:'auto'});arrow.append(node('path',{d:'M0,0 L7,3.5 L0,7 Z',fill:'#087d66'}));defs.append(arrow);svg.append(defs);
  for(const o of p.venue?.obstacles||[])svg.append(node('rect',{x:o.x,y:o.y,width:o.w,height:o.d,fill:'#808995'}));
  for(const o of p.points){
    const group=node('g',{'data-id':o.id,'aria-label':o.id+' '+label(o)});
    const rect=node('rect',{x:o.x,y:o.y,width:o.w,height:o.d,rx:Math.min(80,o.d/5),fill:palette[o.sku]||'#c9d8ee',stroke:o.id===selected?'#315be9':'#ffffff','stroke-width':o.id===selected?unit*.21:unit*.09});
    group.append(rect);
    if(o.sku==='CHR'&&o.count<=200){
      const cols=Math.min(o.count,Math.ceil(Math.sqrt(o.count*o.w/o.d))),rows=Math.ceil(o.count/cols);
      for(let i=0;i<o.count;i++)group.append(node('circle',{cx:o.x+(i%cols+.5)*o.w/cols,cy:o.y+(Math.floor(i/cols)+.5)*o.d/rows,r:Math.min(o.w/cols,o.d/rows)*.22,fill:'#ae7d3b','pointer-events':'none'}));
    }
    const font=Math.max(65,Math.min(unit,o.d*.63,o.w/(label(o).length+3)));
    group.append(node('text',{x:o.x+o.w/2,y:o.y+o.d/2,'text-anchor':'middle','dominant-baseline':'central','font-size':font,fill:o.sku==='LED'?'white':'#162c4d','pointer-events':'none'},o.id+' '+label(o)+(o.sku==='CHR'?' '+o.count:'') ));svg.append(group);
  }
  const route=flowRoute(p);
  if(route.points.length>1){
    svg.append(node('polyline',{points:route.points.map(p=>p.x+','+p.y).join(' '),fill:'none',stroke:'#087d66','stroke-width':unit*.15,'stroke-linecap':'round','stroke-linejoin':'round','stroke-dasharray':unit*.4+' '+unit*.2,'marker-end':'url(#flow-arrow)','pointer-events':'none'}));
    svg.append(node('circle',{cx:route.entry.x,cy:route.entry.y,r:unit*.23,fill:'#087d66'}));
    svg.append(node('text',{x:route.entry.x+unit*.35,y:route.entry.y,'font-size':unit*.65,fill:'#087d66','pointer-events':'none'},'入口'));
  }
  $('route-info').textContent=route.reason||('人流动线约 '+route.length+' m');
}
function drawFields(){
  const select=$('point-select');select.replaceChildren();
  for(const p of project.points)select.add(new Option(p.id+' '+label(p),p.id));
  if(project.points.some(p=>p.id===selected))select.value=selected;
  else selected=select.value;
  const p=project.points.find(x=>x.id===selected);$('fields').replaceChildren();
  if(!p)return;
  for(const [key,title] of Object.entries({x:'横坐标 mm',y:'纵坐标 mm',w:'宽 mm',d:'深 mm',count:'数量'})){
    const l=document.createElement('label');l.textContent=title;
    const i=document.createElement('input');Object.assign(i,{type:'number',step:1,min:key==='x'||key==='y'?0:1,value:p[key],disabled:key==='count'&&p.sku!=='CHR'});i.dataset.field=key;l.append(i);$('fields').append(l);
  }
}
function appendCell(row,value){const cell=row.insertCell();cell.textContent=value}
function draw(){
  $('project-name').textContent=project.name;$('project-meta').textContent=project.width/1000+' × '+project.depth/1000+' 米 · 税率 '+project.tax/100+'%';$('design-summary').textContent=project.designSummary||'';$('image-observation').textContent=project.imageObservation?'场地图观察：'+project.imageObservation:'';
  $('assumptions').replaceChildren();for(const a of project.assumptions||[]){const li=document.createElement('li');li.textContent=a;$('assumptions').append(li)}
  drawPlan(project);drawFields();drawEventEffect($('effect'),project,previewGeometry(project));
  const q=quote(project);$('point-count').textContent=project.points.length;$('headline-total').textContent='¥'+yuan(q.total);
  $('legend').replaceChildren();
  for(const sku of new Set(project.points.map(p=>p.sku))){const l=document.createElement('span'),s=document.createElement('i');s.className='swatch';s.style.background=palette[sku]||'#c9d8ee';l.append(s,catalog.find(c=>c.id===sku)?.name||sku);$('legend').append(l)}
  $('rows').replaceChildren();for(const r of q.rows){const tr=$('rows').insertRow();for(const v of [r.id+' '+r.name,r.spec,r.material,r.quantity+' '+r.unit,yuan(r.price),yuan(r.amount)])appendCell(tr,v)}
  $('totals').replaceChildren();for(const [k,v] of [['未税',q.subtotal],['税额',q.tax],['含税总价',q.total]]){const card=document.createElement('div'),l=document.createElement('span'),n=document.createElement('strong');l.textContent=k;n.textContent='¥'+yuan(v);card.append(l,n);$('totals').append(card)}$('upper').textContent=q.upper;
}
function apply(next){
  const err=validateLayout(next);
  if(err.length){message('edit-status',err.join('；')+'，已保留原位置',true);drawPlan(project);return false}
  next.revision=(project.revision||1)+1;project=next;draw();message('edit-status','已更新点位、动线、物料和报价。旧 AI 效果图可重新生成。');
  $('reference-status').textContent='最新左侧点位图（版本 '+project.revision+'）';
  if(imageResult)message('image-status','设计已变更，当前 AI 效果图为旧版本。请重新生成。',true);
  return true;
}
$('point-select').onchange=()=>{selected=$('point-select').value;drawPlan(project);drawFields()};
$('apply-point').onclick=()=>{
  const next=structuredClone(project),p=next.points.find(p=>p.id===selected);
  if(!p)return;
  for(const i of document.querySelectorAll('#fields input'))p[i.dataset.field]=i.valueAsNumber;
  apply(next);
};
function coordinate(event){
  const svg=$('plan'),p=new DOMPoint(event.clientX,event.clientY);return p.matrixTransform(svg.getScreenCTM().inverse());
}
$('plan').onpointerdown=e=>{
  const group=e.target.closest('[data-id]');if(!group||!project)return;
  selected=group.dataset.id;const p=project.points.find(p=>p.id===selected),pos=coordinate(e);
  drag={id:selected,offsetX:pos.x-p.x,offsetY:pos.y-p.y,pointer:e.pointerId,next:structuredClone(project)};
  $('plan').setPointerCapture(e.pointerId);drawFields();
};
$('plan').onpointermove=e=>{
  if(!drag||e.pointerId!==drag.pointer)return;
  const pos=coordinate(e),p=drag.next.points.find(p=>p.id===drag.id);
  p.x=Math.max(0,Math.min(project.width-p.w,Math.round((pos.x-drag.offsetX)/50)*50));
  p.y=Math.max(0,Math.min(project.depth-p.d,Math.round((pos.y-drag.offsetY)/50)*50));
  drawPlan(drag.next);
};
$('plan').onpointerup=e=>{
  if(!drag)return;
  const next=drag.next;drag=null;
  if($('plan').hasPointerCapture(e.pointerId))$('plan').releasePointerCapture(e.pointerId);
  const p=next.points.find(p=>p.id===selected),old=project.points.find(p=>p.id===selected);
  if(p.x===old.x&&p.y===old.y){drawPlan(project);return}
  apply(next);
};
$('plan').onpointercancel=()=>{drag=null;drawPlan(project)};
async function capturePlan(){
  const original=$('plan'),clone=original.cloneNode(true),box=original.viewBox.baseVal;
  const width=Math.round(1200*box.width/Math.max(box.width,box.height));
  const height=Math.round(1200*box.height/Math.max(box.width,box.height));
  clone.setAttribute('width',String(width));clone.setAttribute('height',String(height));
  const svg=new XMLSerializer().serializeToString(clone);
  const uri=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
  try{
    const img=new Image();img.src=uri;await img.decode();
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#f4f7fc';ctx.fillRect(0,0,width,height);ctx.drawImage(img,0,0,width,height);
    return canvas.toDataURL('image/png');
  }finally{URL.revokeObjectURL(uri)}
}
$('effect-prompt').oninput=()=>{
  if(imageResult)message('image-status','效果图提示词已修改，请重新生成。',true);
};
async function renderAI(current=generation){
  if(!project||$('rerender').disabled)return;
  if(drag){message('image-status','请先结束点位拖动。',true);return}
  const snapshot=structuredClone(project),revision=snapshot.revision,prompt=$('effect-prompt').value.trim();
  if(!prompt){message('image-status','请输入效果图提示词。',true);return}
  $('rerender').disabled=true;message('image-status','正在读取当前点位图并生成最终效果图…');
  try{
    // Snapshot the actual left-hand SVG before the asynchronous model call.
    const referenceImage=await capturePlan();
    if(current!==generation)return;
    $('plan-reference-preview').src=referenceImage;
    $('plan-reference-figure').hidden=false;
    $('plan-reference-caption').textContent='本次提交给图片模型的平面点位图 · 版本 '+revision;
    const result=await requestEffectImage({project:snapshot,prompt,referenceImage},elapsed=>{
      if(current===generation)message('image-status','图片模型正在生成完整会场效果图 · 已等待 '+elapsed+' 秒');
    });
    if(current!==generation)return;
    if(result.referenceUrl){$('plan-reference-preview').src=result.referenceUrl;$('plan-reference-caption').textContent='本次模型实际引用的同源平面图 · 版本 '+revision;}
    imageResult=result;$('ai-image').src=result.image;$('ai-original').href=result.image;$('ai-figure').hidden=false;
    const currentImage=project.revision===revision&&$('effect-prompt').value.trim()===prompt;
    message('image-status',currentImage?'图生图效果已生成 · 已引用当前平面点位图':'该图对应之前的设计版本或提示词，请重新生成。',!currentImage);
  }catch(e){if(current===generation)message('image-status','AI 效果图生成失败：'+(e instanceof TypeError?'网络连接中断，请重新生成。':e.message)+' 精确三维示意仍可查看。',true)}
  finally{$('rerender').disabled=false}
}
$('rerender').onclick=()=>renderAI();
$('ai-image').onerror=()=>message('image-status','图片链接暂时无法加载，请重新生成。',true);
function download(name,data,type){const u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),5000)}
$('export').onclick=()=>download('活动布置方案.json',JSON.stringify({...project,route:flowRoute(project),quote:quote(project)},null,2),'application/json');
$('export-quote').onclick=()=>{const q=quote(project),escape=s=>'"'+String(s).replaceAll('"','""')+'"';const lines=[['点位','物料','尺寸','材质','数量','单位','单价(元)','金额(元)'],...q.rows.map(r=>[r.id,r.name,r.spec,r.material,r.quantity,r.unit,(r.price/100).toFixed(2),(r.amount/100).toFixed(2)]),['未税','','','','','','',(q.subtotal/100).toFixed(2)],['税额','','','','','','',(q.tax/100).toFixed(2)],['含税','','','','','','',(q.total/100).toFixed(2)],['大写',q.upper]];download('物料报价.csv','\uFEFF'+lines.map(r=>r.map(escape).join(',')).join('\n'),'text/csv;charset=utf-8')};
if(location.hash.startsWith('#project=')){
  try{const p=JSON.parse(decodeURIComponent(location.hash.slice(9)));if(validateLayout(p).length)throw Error('无效项目');setProject(p);history.replaceState(null,'',location.pathname)}
  catch(e){message('status','无法读取链接中的项目',true)}
}

async function exportCustomer(print=false){
  const preview=print?window.open('','_blank'):null;
  if(print&&!preview){message('status','浏览器拦截了打印窗口，请允许弹窗。',true);return}
  try{
    const snapshot=structuredClone(project),geometry=new XMLSerializer().serializeToString($('effect'));
    const currentImage=imageResult?.revision===snapshot.revision&&imageResult.prompt===$('effect-prompt').value.trim()?imageResult.image:null;
    const plan=await capturePlan();
    let effect='',effectNote='';
    if(currentImage){
      effect=currentImage;effectNote='AI 活动效果示意';
      if(!effect.startsWith('data:')){
        try{let response;try{response=await fetch(effect);if(!response.ok)throw Error('图片下载失败')}catch{response=await fetch('/api/effect-asset',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:effect})})}if(!response.ok)throw Error('图片下载失败');const blob=await response.blob();effect=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob)})}
        catch{effectNote+=' · 在线图片，需要网络连接'}
      }
    }
    const html=customerDocument({project:snapshot,plan,geometry,effect,effectNote});
    if(preview){preview.document.open();preview.document.write(html);preview.document.close();message('status','客户方案已打开，可点击打印 / 保存 PDF。')}
    else{download(snapshot.name+'-客户方案.html',html,'text/html;charset=utf-8');message('status',effect&&!effect.startsWith('data:')?'客户方案已下载，效果图需联网加载。':'客户方案已下载，包含当前平面图、三维示意、清单与报价'+(effect?'及AI效果图。':'。'))}
  }catch(e){preview?.close();message('status','方案导出失败：'+e.message,true)}
}
$('export-customer').onclick=()=>exportCustomer();
$('print-customer').onclick=()=>exportCustomer(true);
