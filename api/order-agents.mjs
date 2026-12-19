import {askJson,askVision,makeAiImage,imageInput} from './model-client.mjs';
import {calculateOrderQuote,normalizeQuoteInput,inspectionProject,inspectionReport} from '../public/order-agents-core.mjs';
import {imageFeatures,compareImages,recordInspection} from '../public/inspection.mjs';
import {printBatch} from '../public/print-batch.mjs';
import {makePDF} from '../public/print.mjs';
import {label} from '../public/layout.mjs';

function promptInput(prompt){
  if(typeof prompt!=='string'||!prompt.trim()||prompt.length>12000)throw Error('请输入有效需求（不超过 12000 字）');
  return prompt;
}
const quoteSystem='你是活动报价信息提取员。只输出 JSON，绝不自行计算报价合计。提取用户提供的原始点位清单、单价及待核报价；尺寸统一整数毫米，金额统一整数分，税率基点（6%=600）。原始清单权威，不得用待核报价覆盖原始值。㎡按宽×高×件数计算，件按count。缺少关键数据请写 null，不能猜测。格式 {"name":"报价名称","tax":600,"lines":[{"id":"P01","name":"舞台","material":"钢架","unit":"㎡","width":3000,"depth":2000,"count":1,"price":18000}],"candidate":{"rows":[{"id":"P01","quantity":5,"price":18000,"amount":90000}],"tax":5400,"total":95400,"upper":"原文大写"},"notes":["待确认事项"]}。若没有待核报价，candidate:null。待核字段未给出则省略，不可假设。单价单位为分。';
export async function quoteAgent({prompt,image,input,priceTable,candidate}){
  let parsed=input;
  if(!parsed){
    const text=promptInput(prompt);
    const observation=image?await askVision('请精确转录图片中的报价表、物料编号、名称、规格、单位、数量、价格、税率及金额，保留原始值，不推算或填写无法识别的值。',[image]):'';
    parsed=await askJson(quoteSystem,text+(observation?'\n图片表格转录：'+observation:'')+(priceTable?'\n用户提供的权威价格表（单价为分）：'+JSON.stringify(priceTable):''));
  }
  parsed=normalizeQuoteInput(input?{...parsed,strictAudit:true}:parsed,priceTable,candidate);
  const result=calculateOrderQuote(parsed);
  return {order:27,...result,notes:parsed.notes||[]};
}
const inspectionSystem='你是活动施工验收助手。仅输出 JSON，基于用户明确的点位清单和图片观察，不编造现场事实。格式 {"name":"项目名称","points":[{"id":"P01","name":"舞台"}],"pointId":"P01","suggestion":"complete|mismatch|missing|pending","observations":["具体观察"],"uncertainties":["需人工确认事项"]}。只能建议符合、明显不符、缺项或待复核；无法判断时用 pending。不能仅凭照片确认施工安全。若有已提供的项目清单，不新增或改名。';
export async function inspectAgent({prompt,reference,photo,project,pointId,referenceRgba,photoRgba,comparisonMode='semantic'}){
  const text=promptInput(prompt);imageInput(reference);imageInput(photo);
  if(!reference||!photo)throw Error('请同时提供效果参考图和现场照片');
  const selectedPoint=project?.points?.find(p=>p.id===pointId);
  const chosen=selectedPoint?'本次明确验收 '+pointId+' '+(selectedPoint.name||label(selectedPoint))+'，以此为准。':'';
  const observation=await askVision('第一张图片为设计参考，第二张为施工现场。针对需求 '+text+'。'+chosen+'第一张可能是三维设计效果图或渲染图，第二张是摄影式现场照片；忽略渲染和摄影的画风、视角、光线、墙地材质差异，重点依据可见构件的存在、位置关系和明确缺失。被遮挡或视角之外不能判定为缺失。只比较可见构件、数量、位置、明显缺失与差异，无法辨认请明确。不要判断施工安全。',[reference,photo]);
  const parsed=await askJson(inspectionSystem,text+'\n图像观察：'+observation+(project?'\n已确认点位：'+JSON.stringify(project.points.map(p=>({id:p.id,name:p.name||label(p)})))+'\n此次点位：'+pointId:''));
  const p=project||inspectionProject(parsed);
  const selected=pointId||parsed.pointId;
  if(!p.points.some(x=>x.id===selected))throw Error('请选择有效的待验收点位');
  const review=['complete','mismatch','missing','pending'].includes(parsed.suggestion)?parsed.suggestion:'pending';
  let difference=null;
  if(comparisonMode==='pixel'&&referenceRgba&&photoRgba){
    const a=Buffer.from(referenceRgba,'base64'),b=Buffer.from(photoRgba,'base64');
    if(a.length===4096&&b.length===4096)difference=compareImages(imageFeatures(a),imageFeatures(b));
  }
  // A geometric difference flag can trigger further review, never auto-confirm acceptance.
  return {order:28,project:p,pointId:selected,comparisonMode,suggestion:comparisonMode==='pixel'&&difference?.flag&&review==='complete'?'mismatch':review,observations:parsed.observations||[],uncertainties:parsed.uncertainties||[],imageObservation:observation,difference,progress:inspectionReport(p)};
}
export function confirmInspection({project,pointId,photo,review,notes='',confirmed=false}){
  const p=recordInspection(project,{pointId,photo,review,notes,confirmed});
  return {order:28,project:p,progress:inspectionReport(p),recorded:true};
}
const printSystem='你是印前生产准备助手。只返回 JSON，不自行编造尺寸。如果用户缺少编号、成品尺寸、出血或材质，用 null 标注并列入 notes。编号用大写英文字母数字连字符，尺寸和出血使用整数毫米；材质标注使用英文（PVC、Foam board、Vinyl、Paper、Fabric 等），设计文字用英文/ASCII；若用户需中文设计或实际图片，应列出需要上传原稿的事项。格式 {"specs":[{"id":"PR-01","width":200,"height":100,"bleed":3,"material":"PVC","design":"CHECK IN","variant":0}],"notes":["需确认事项"]}。用户明确要求的张数、编号、尺寸、材料和出血不得擅自更改。';
export async function preparePrint({prompt,image,specs}){
  let parsed={specs,notes:[]};
  if(!specs){
    const text=promptInput(prompt);
    const observation=image?await askVision('转录图片中的印刷尺寸表、物料编号、材质、出血和设计文字；图片没有尺寸标注就说明无法推算。',[image]):'';
    parsed=await askJson(printSystem,text+(observation?'\n图片转录：'+observation:''));
  }
  if(!Array.isArray(parsed.specs)||parsed.specs.length<1||parsed.specs.length>30)throw Error('需要 1–30 项印刷规格');
  const clean=parsed.specs.map((s,i)=>({id:s.id||'',width:s.width, height:s.height,bleed:s.bleed,material:s.material||'',design:s.design||'',variant:Number.isSafeInteger(s.variant)?s.variant:i,...(s.image?{image:s.image}:{})}));
  const preflight=clean.map(s=>{try{return {id:s.id,ok:true,...makePDF(s).preflight}}catch(e){return {id:s.id,ok:false,error:e.message}}});
  return {order:29,specs:clean,notes:parsed.notes||[],preflight};
}
export function producePrint({specs}){
  const {manifest,zip}=printBatch(specs);
  if(zip.length>1400000)throw Error('MCP 文件容量不足，请分批处理或使用网页本地批量输出');
  return {order:29,manifest,filename:'event-print.zip',zipBase64:Buffer.from(zip).toString('base64')};
}
export async function generatePrintArt({prompt}){
  const text=promptInput(prompt);
  const result=await makeAiImage('为活动印刷设计生成视觉原稿，清晰平面图形、无透视、无印刷裁切线、没有模拟实物背景。要求：'+text+'。生成正方形高质量原稿。最终印刷尺寸及分辨率由预检确定。');
  let inlineImage=null;
  // Only fetch an image URL produced by the configured image-generation service.
  // Do not expose a user-controlled image fetch endpoint.
  if(!result.image.startsWith('data:')){
    try{
      const url=new URL(result.image);
      if(url.protocol==='https:'&&!/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/i.test(url.hostname)){
        const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)});
        const type=response.headers.get('content-type')?.split(';')[0];
        if(response.ok&&['image/png','image/jpeg','image/webp'].includes(type)){
          const bytes=Buffer.from(await response.arrayBuffer());
          if(bytes.length<=1050000)inlineImage='data:'+type+';base64,'+bytes.toString('base64');
        }
      }
    }catch{}
  }
  return {...result,...(inlineImage?{inlineImage}:{}),order:29,label:'AI 设计稿 · 需印刷分辨率预检'};
}
