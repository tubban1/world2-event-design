import {createProject,catalog,quote} from '../public/core.mjs';
import {validateLayout,previewGeometry} from '../public/layout.mjs';
import {flowRoute} from '../public/flow-route.mjs';
import {encodePlanSpec,effectImageSize} from './plan-reference.mjs';

import {config,modelRequest,imageInput,parseJson,editAiImage} from './model-client.mjs';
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
export const defaultEffectPrompt='生成已经完成活动布置的最终室内效果图。专业活动视觉设计，完整会场的斜上方广角视角，可见舞台、背景屏、座位、签到台、导视及其他已规划物料，屏幕呈现与当前活动主题相符的视觉内容，舞台完成包装，灯光开启，所有规划物料完成安装；真实材质与精致装饰，构图干净，适合向客户展示。';
export function effectSpatialConstraints(project){
  const {width,depth}=project;
  const points=project.points.map(p=>({id:p.id,左墙净距:p.x,右墙净距:width-p.x-p.w,前墙净距:p.y,后墙净距:depth-p.y-p.d,占场宽百分比:Math.round(p.w/width*100)}));
  const seats=project.points.filter(p=>p.sku==='CHR');
  const gaps=[];
  for(const left of seats)for(const right of seats){
    if(left.x+left.w<=right.x&&left.y<right.y+right.d&&right.y<left.y+left.d)gaps.push({点位:[left.id,right.id],中间通道净宽:right.x-left.x-left.w});
  }
  return '【空间构图硬约束，单位毫米】每个物料距四面墙的净距离和横向占比：'+JSON.stringify(points)+'。同排座席间距：'+JSON.stringify(gaps)+'。使用高位俯视、近正交或弱透视的全场建筑效果图，沿平面图原方向，舞台在图上方，入口侧在下方。场地四边界及四角全部入镜，左右边缘保留原图空地，显示从侧墙到物料的完整可见地面。严格保留各座席组的横向占比、侧走道与中央走道净宽，物料间空地保持为空；禁止放大座席、拉宽舞台、缩窄场地或裁掉两侧及前后边界。构图优先完整展示场地几何和实际留空，其次才是装饰效果。';
}
export async function generateEffectImage(project,{prompt=defaultEffectPrompt,referenceImage}={}){
  const errors=validateLayout(project);if(errors.length)throw Error(errors.join('；'));
  if(typeof prompt!=='string'||!prompt.trim()||prompt.length>3000)throw Error('请输入1–3000字效果图提示词');
  const geometry=previewGeometry(project).map(({id,name,x,y,w,d,height,count})=>({id,name,x,y,w,d,height,count}));
  // The provider accepts HTTPS references; render from the same committed project geometry.
  if(referenceImage)imageInput(referenceImage);
  const referenceUrl='https://event.world2.co/api/plan-image?spec='+encodePlanSpec(project);
  const instruction='你是一名专业活动空间效果图设计师。请把附带的现版二维平面点位图转成最终完成的活动布置效果图。该平面图是空间位置的权威参考，彩色矩形对应物料，绿色虚线表示人流动线，不要把虚线绘制在地面上。保持各物件的相对位置、朝向、数量和主要尺寸，不要额外增加或删除物料。场地：'+project.width+' × '+project.depth+' mm。活动需求：'+String(project.brief||'活动布置').slice(0,500)+'。场地图观察：'+String(project.imageObservation||'无').slice(0,500)+'。左上为坐标原点，x向右，y向下。精确点位数据：'+JSON.stringify(geometry)+'。用户补充视觉要求：'+prompt.trim()+'。效果图应体现活动搭建完成后的成品，非实景照片。';
  const size=effectImageSize(project);
  const result=await editAiImage(instruction+'。'+effectSpatialConstraints(project)+' 输出横纵构图须遵循参考平面图，目标画布宽高为 '+size.replace('x',' × ')+' 像素，完整容纳规划区域。',referenceUrl,size);
  return {...result,label:'AI 效果示意 · 非实景',revision:project.revision,referenceUsed:true,referenceSource:'current-project-plan',referenceUrl,prompt:prompt.trim(),requestedSize:size};
}
