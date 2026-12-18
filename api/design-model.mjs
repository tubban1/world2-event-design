import {createProject,catalog,quote} from '../public/core.mjs';
import {validateLayout,previewGeometry} from '../public/layout.mjs';
import {flowRoute} from '../public/flow-route.mjs';

function config(){
  const {LLM_BASE_URL,LLM_API_KEY,LLM_MODEL,IMAGE_GEN_MODEL}=process.env;
  if(!LLM_BASE_URL||!LLM_API_KEY||!LLM_MODEL)throw Error('服务端模型尚未配置');
  return {base:LLM_BASE_URL.replace(/\\/g,'').replace(/\/$/,''),key:LLM_API_KEY,model:LLM_MODEL,imageModel:IMAGE_GEN_MODEL};
}
async function modelRequest(path,body,timeout=65000){
  const c=config();
  const r=await fetch(c.base+path,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+c.key},body:JSON.stringify(body),signal:AbortSignal.timeout(timeout)});
  let result;
  try{result=await r.json()}catch{throw Error('模型服务返回无效响应（HTTP '+r.status+'）')}
  if(!r.ok||result.error)throw Error('模型服务请求失败（HTTP '+r.status+'）');
  return result;
}
function imageInput(value){
  if(value===undefined||value==='')return null;
  if(typeof value!=='string'||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)||value.length>1600000)
    throw Error('请提供 1.2 MB 以内的 PNG/JPEG/WebP 图片');
  return value;
}
function parseJson(text){
  if(typeof text!=='string')throw Error('模型未返回方案');
  const cleaned=text.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
  try{return JSON.parse(cleaned)}catch{const start=cleaned.indexOf('{'),end=cleaned.lastIndexOf('}');if(start<0||end<start)throw Error('模型输出不是有效 JSON');return JSON.parse(cleaned.slice(start,end+1))}
}
const system=`你是活动空间设计师。只返回 JSON，无代码块。使用毫米和人民币分，税率基点（6%=600）。根据用户提示词、可能附带的场地图及明确标注，制定方案。不得把无法读出的尺寸伪称实测；缺失尺寸使用合理示例并在 assumptions 标记需确认。固定障碍为矩形；入口在边缘。坐标原点左上，x向右，y向下。可移动点位矩形须不相互碰撞、保持在场地内、保留连续通道。对座位数量必须满足用户要求；同一区域的观众椅以 CHR 矩形整体分组，count 为区域内座位数，会议场地优先2–4组，保证区域大小与席数匹配。非座位物料count=1且独立点位。LED 为竖直背景屏，平面深度通常300毫米，计价立面高3000毫米；BAN 导视板平面深度通常400毫米，计价立面高1800毫米，避免把立面高度当成平面进深。仅使用以下物料编码及价目表：${JSON.stringify(catalog)}。JSON 格式：{"name":"活动名称","width":18000,"depth":12000,"tax":600,"brief":"包含明确人数或展会类型","summary":"中文方案说明和动线逻辑","assumptions":["尺寸来源/假设"],"obstacles":[{"id":"O1","x":0,"y":0,"w":300,"d":300}],"entry":{"x":9000,"y":11500},"points":[{"sku":"STG","x":5000,"y":800,"w":6000,"d":2500,"count":1}]}. points 包含全部实际物料点位，尺寸为正整数，位置为非负整数，合理通道。若用户提供了场地图，尊重明确标注。不要输出报价金额，程序精算。服务仅生成示意，不能认证施工安全。`;
function createValidated(raw,prompt,prices){
  if(!raw||typeof raw!=='object')throw Error('模型未返回结构化方案');
  const properties={name:raw.name,width:raw.width,depth:raw.depth,tax:raw.tax,brief:String(raw.brief||prompt).slice(0,500),prices:prices||catalog};
  const assumptions=Array.isArray(raw.assumptions)?raw.assumptions.filter(x=>typeof x==='string').slice(0,10):[];
  const points=Array.isArray(raw.points)?raw.points.map((p,i)=>({id:'P'+String(i+1).padStart(2,'0'),sku:p.sku,x:p.x,y:p.y,w:p.w,d:p.d,count:p.count})):[];
  let project=createProject({...properties,points});
  project.venue={obstacles:Array.isArray(raw.obstacles)?raw.obstacles:[]};
  const errors=validateLayout(project);
  const requested=String(raw.brief||prompt).match(/(\d+)\s*(?:人|席|座)/);
  if(requested&&points.filter(p=>p.sku==='CHR').reduce((s,p)=>s+p.count,0)!==Number(requested[1]))errors.push('座位数量与需求不一致');
  if(!points.length)errors.push('没有物料点位');
  if(raw.entry&&Number.isSafeInteger(raw.entry.x)&&Number.isSafeInteger(raw.entry.y)&&raw.entry.x>=0&&raw.entry.x<=project.width&&raw.entry.y>=0&&raw.entry.y<=project.depth)project.flow={entry:raw.entry};
  if(!errors.length){const route=flowRoute(project);if(route.reason||route.points.length<2)errors.push(route.reason||'没有有效的人流动线')}
  return {project,errors,assumptions,summary:String(raw.summary||'').slice(0,1500)};
}
export async function designEvent({prompt,image,prices}){
  if(typeof prompt!=='string'||!prompt.trim()||prompt.length>5000)throw Error('请输入 1–5000 字活动需求');
  const photo=imageInput(image);
  const c=config();
  let observation='';
  if(photo){
    const vision=await modelRequest('/chat/completions',{model:c.model,messages:[{role:'user',content:[
      {type:'text',text:'用中文简短描述图片中可见的墙、入口、障碍和清晰尺寸标注，最多150字。只写可见事实，无尺寸标注就说明无法由图片测量。'},
      {type:'image_url',image_url:{url:photo}}
    ]}],max_tokens:1800,temperature:0},45000);
    observation=String(vision.choices?.[0]?.message?.content||'').slice(0,2000);
    if(!observation)throw Error('模型无法读取场地图片，请换一张清晰的图片');
  }
  const messages=[{role:'system',content:system},{role:'user',content:prompt+(observation?'\n模型对场地图的观察（仅作参考，用户明确尺寸优先）：'+observation:'')}];
  let result,lastError;
  for(let attempt=0;attempt<3;attempt++){
    const response=await modelRequest('/chat/completions',{model:c.model,messages,max_tokens:5000,temperature:0,response_format:{type:'json_object'}},50000);
    const text=response.choices?.[0]?.message?.content;
    try{
      const raw=parseJson(text);
      result=createValidated(raw,prompt,prices);
      if(!result.errors.length)break;
      lastError=result.errors.join('；');
    }catch(e){lastError=e.message}
    if(attempt<2)messages.push({role:'assistant',content:typeof text==='string'?text:'{}'},{role:'user',content:'方案校验失败：'+lastError+'。请修正全部问题，返回完整 JSON。'});
  }
  if(!result||result.errors.length)throw Error('模型生成方案未通过校验：'+(lastError||'未生成有效点位')+'。请调整需求或重试。');
  const {project,summary,assumptions}=result;
  const route=flowRoute(project);
  return {...project,designSummary:summary,assumptions,model:c.model,route,quote:quote(project),geometry:previewGeometry(project),diagramLabel:'三维示意 · 非实景',imageProvided:!!photo,imageObservation:observation};
}
export async function generateEffectImage(project){
  const errors=validateLayout(project);if(errors.length)throw Error(errors.join('；'));
  const c=config();if(!c.imageModel)throw Error('服务端效果图模型尚未配置');
  const geometry=previewGeometry(project).map(({id,name,x,y,w,d,height,count})=>({id,name,x,y,w,d,height,count}));
  const prompt='活动室内空间效果图，真实建筑可视化风格。场地宽 '+project.width+' mm，深 '+project.depth+' mm。需求：'+String(project.brief||'活动布置').slice(0,500)+'。场地图观察：'+String(project.imageObservation||'无').slice(0,500)+'。布局坐标从左上开始，x 向右 y 向下。请尽量遵循以下点位、尺寸及数量：'+JSON.stringify(geometry)+'。展示完整会场，斜上方广角视角，真实灯光，整洁专业，不要添加额外家具、文字或水印。此为设计氛围示意，精确点位以平面图为准。';
  const result=await modelRequest('/images/generations',{model:c.imageModel,prompt,size:'1024x1024',n:1},105000);
  const image=result.data?.[0];
  if(image?.b64_json){
    if(image.b64_json.length>2000000)throw Error('效果图数据过大，请重试');
    return {image:'data:image/png;base64,'+image.b64_json,label:'AI 效果示意 · 非实景',model:c.imageModel,revision:project.revision};
  }
  if(typeof image?.url==='string'&&/^https:\/\//.test(image.url))return {image:image.url,label:'AI 效果示意 · 非实景',model:c.imageModel,revision:project.revision};
  throw Error('图片模型未返回可用图片');
}
