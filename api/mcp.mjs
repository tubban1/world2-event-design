import {scenePlan} from '../public/scene-plan.mjs';
import assetManifest from '../public/catalog/interior-assets.json' with {type:'json'};
import {projectStore} from './project-store.mjs';
import {eventApp, appUri, appMime} from './event-app.mjs';
import {demoApp,demoUri,demoMeta} from './demo-app.mjs';
import {runOrderDemo} from './order-demo.mjs';
import {designEvent,generateEffectImage} from './design-model.mjs';
import {quoteAgent,inspectAgent,confirmInspection,preparePrint,producePrint,generatePrintArt} from './order-agents.mjs';
import {orderAgentUri,orderAgentApp} from './order-agents-app.mjs';
import {interiorBrief,visualParts,houseHall} from '../public/integrations.mjs';
import {createProject,materials,quote,checkQuote} from '../public/core.mjs';import {generateLayout,validateLayout,previewGeometry} from '../public/layout.mjs';import {recordInspection} from '../public/inspection.mjs';import {makePDF,printSamples} from '../public/print.mjs';
import {printBatch} from '../public/print-batch.mjs';
const object={type:'object'},project={type:'object',description:'完整的统一项目快照'},schema=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false});
const printSpecSchema=schema({id:{type:'string'},width:{type:'integer'},height:{type:'integer'},bleed:{type:'integer'},material:{type:'string'},design:{type:'string'},variant:{type:'integer'},image:{type:'string'}},['id','width','height','bleed','material','design']);
const orderAgentTools=['quote_event','inspect_event','confirm_inspection_agent','prepare_print_order','produce_print_order','generate_print_art'];
const definitions=[
['quote_event','第27题真实智能报价：从文字、报价图片或结构化清单提取数据，精确核算和审校待核报价，返回人民币大写及错漏。',schema({prompt:{type:'string'},image:{type:'string'},input:object}),a=>quoteAgent(a)],
['inspect_event','第28题真实现场比较：上传同角度效果参考与施工照片(data URL)，提示具体差异和验收建议，需人工确认；可带已有项目与当前点位。',schema({prompt:{type:'string'},reference:{type:'string'},photo:{type:'string'},project,pointId:{type:'string'},referenceRgba:{type:'string'},photoRgba:{type:'string'}},['prompt','reference','photo']),a=>inspectAgent(a)],
['confirm_inspection_agent','用户明确确认后记录第28题验收状态并计算进度。',schema({project,pointId:{type:'string'},photo:{type:'string'},review:{type:'string',enum:['complete','mismatch','missing','pending']},notes:{type:'string'},confirmed:{type:'boolean'}},['project','pointId','photo','review','confirmed']),a=>confirmInspection(a)],
['prepare_print_order','第29题真实印刷智能体：根据文字、尺寸表图片或结构化规格提取印刷参数并预检，返回可编辑规格。',schema({prompt:{type:'string'},image:{type:'string'},specs:{type:'array'}}),a=>preparePrint(a)],
['produce_print_order','第29题根据已确认的规格生成实际 PDF ZIP、出血、裁切线与预检表。',schema({specs:{type:'array'}},['specs']),a=>producePrint(a)],
['generate_print_art','使用配置的图片生成模型生成印刷设计原稿，后续需要按实际尺寸进行DPI预检。',schema({prompt:{type:'string'}},['prompt']),a=>generatePrintArt(a)],
['design_event','第26题真实活动设计智能体：输入自然语言需求及可选场地图片（data URL），调用配置的视觉语言模型输出完整布置、点位、动线、报价与几何示意，可在交互网页编辑。可替换价格表。',schema({prompt:{type:'string'},image:{type:'string'},prices:{type:'array'}},['prompt']),a=>designEvent(a)],
['generate_effect_image','调用配置的图片生成模型根据已验证的布置方案生成 AI 效果示意。图片可能与精确点位存在差异，以点位图为准。',schema({project},['project']),a=>generateEffectImage(a.project)],
['run_order_demo','运行 SAIG 第26–29题固定虚构演示。四题均按固定输入实时执行业务引擎，输出精确模板与演示素材链接，29题包含实际ZIP。无需保存云端。',schema({order:{type:'integer',enum:[26,27,28,29]}},['order']),a=>runOrderDemo(a.order)],
['save_project','保存项目版本',schema({project,expectedRevision:{type:'integer'}},['project','expectedRevision']), (a,owner)=>projectStore().save(owner,a.project,a.expectedRevision)],
['load_project','读取最新项目',schema({id:{type:'string'}},['id']), (a,owner)=>projectStore().load(owner,a.id)],
['project_history','查询项目历史版本',schema({id:{type:'string'}},['id']), (a,owner)=>projectStore().history(owner,a.id)],
['create_project','创建空项目，尺寸用毫米，税率用基点。需要布置请用 generate_layout',schema({name:{type:'string'},width:{type:'integer'},depth:{type:'integer'},tax:{type:'integer'},brief:{type:'string'}}),a=>createProject(a)],
['generate_layout','生成活动布置。宽和深用毫米，至少 8000 × 7000，税率用基点（600 表示 6%）。brief 填人数如 60 人，或填展会。',schema({name:{type:'string'},width:{type:'integer'},depth:{type:'integer'},brief:{type:'string'},tax:{type:'integer'},prices:{type:'array'},venue:object}),a=>generateLayout(a)],
['import_house_hall','从验证后的 HOUSE 矩形单层厅堂生成活动方案',schema({scene:object,brief:{type:'string'}},['scene']),a=>{let h=houseHall(a.scene);return {...generateLayout({...h,brief:a.brief}),houseLevel:h.houseLevel}}],
['validate_layout','校验空间几何及物料清单',schema({project},['project']),a=>({errors:validateLayout(a.project)})],
['render_preview','生成精确几何示意预览（非实景照片）',schema({project},['project']),a=>{let errors=validateLayout(a.project);if(errors.length)throw Error(errors.join('；'));let instances=scenePlan(a.project,assetManifest.assets);let ids=new Set(instances.map(x=>x.assetId).filter(Boolean));return {label:'三维设计示意（非实景照片）',geometry:previewGeometry(a.project),instances,assets:assetManifest.assets.filter(x=>ids.has(x.id)),interiorBrief:interiorBrief(a.project),visualSceneParts:visualParts(a.project)}}],
['list_materials','根据点位生成带价格的物料清单',schema({project},['project']),a=>materials(a.project)],
['calculate_quote','精确计算人民币报价（单位：分）',schema({project},['project']),a=>quote(a.project)],
['check_quote','核对报价与点位清单的差异',schema({project,candidate:object},['project','candidate']),a=>({errors:checkQuote(a.project,a.candidate)})],
['record_inspection','用户确认后记录点位验收，照片传图片数据网址，返回更新的项目快照，尚未保存到云端',schema({project,pointId:{type:'string'},photo:{type:'string'},review:{type:'string',enum:['complete','mismatch','missing','pending']},notes:{type:'string'},confirmed:{type:'boolean'}},['project','pointId','photo','review','confirmed']),a=>recordInspection(a.project,a)],
['export_print_pdf','生成印刷 PDF。尺寸和出血用毫米，编号用大写字母、数字及连字符，材质用英文，设计用英文文字或附 JPEG 图片。',printSpecSchema,a=>makePDF(a)],
['export_print_batch','批量生成印刷 PDF 和预检表的 ZIP。不传 specs 时生成十项活动印刷示例；传入自定义尺寸表可批量输出。大图片稿件请使用本地网页工具。',schema({specs:{type:'array',items:printSpecSchema,minItems:1,maxItems:30}}),a=>{
  if(a.specs) for(const spec of a.specs) validate(spec,printSpecSchema);
  const {zip,manifest}=printBatch(a.specs??printSamples);
  // MCP includes both text and structured content, so bound both to the deployed response budget.
  if(zip.length>1400000) throw Error('批量文件超过 MCP 响应容量，请分批生成或在本地网页处理大稿件');
  return {filename:'event-print.zip',manifest,zipBase64:Buffer.from(zip).toString('base64')};
}]
];
function validate(a,s){if(!a||typeof a!=='object'||Array.isArray(a))throw Error('Invalid arguments');for(let k of s.required||[])if(!(k in a))throw Error('Missing '+k);for(let [k,v] of Object.entries(a)){let p=s.properties[k];if(!p)throw Error('Unexpected '+k);if(p.type==='integer'?!Number.isSafeInteger(v):p.type==='array'?!Array.isArray(v):p.type==='object'?(!v||typeof v!=='object'||Array.isArray(v)):typeof v!==p.type)throw Error('Invalid '+k);if(p.enum&&!p.enum.includes(v))throw Error('Invalid '+k)}}
export function dispatch(body){const id=body?.id??null;const fail=(code,message)=>({jsonrpc:'2.0',id,error:{code,message}}),ok=result=>({jsonrpc:'2.0',id,result});if(body?.jsonrpc!=='2.0'||typeof body.method!=='string')return fail(-32600,'Invalid request');if(body.method==='initialize')return ok({protocolVersion:['2024-11-05','2025-03-26','2025-06-18','2025-11-25'].includes(body.params?.protocolVersion)?body.params.protocolVersion:'2025-03-26',instructions:'用中文回复。尺寸为毫米，金额为分，税率为基点。第26题真实自然语言设计优先使用 design_event，再调用 generate_effect_image 生成效果示意；第27题使用 quote_event；第28题使用 inspect_event 与经用户确认的 confirm_inspection_agent；第29题使用 prepare_print_order 和 produce_print_order，可选 generate_print_art。固定案例使用 run_order_demo。将返回的完整项目传给后续工具。仅在用户明确要求时保存到云端；云端为共享匿名空间，提醒用户不要上传敏感信息。',capabilities:{tools:{},resources:{}},serverInfo:{name:'world2-event-design',version:'0.1.0'}});if(body.method==='notifications/initialized')return null;if(body.method==='ping')return ok({});if(body.method==='resources/list')return ok({resources:[{uri:orderAgentUri,name:'活动执行智能体',mimeType:appMime},{uri:appUri,name:'活动设计工作台',mimeType:appMime},{uri:demoUri,name:'SAIG 固定演示',mimeType:appMime,_meta:demoMeta}]});if(body.method==='resources/read')return body.params?.uri===orderAgentUri?ok({contents:[{uri:orderAgentUri,mimeType:appMime,text:orderAgentApp}]}):body.params?.uri===appUri?ok({contents:[{uri:appUri,mimeType:appMime,text:eventApp}]}):body.params?.uri===demoUri?ok({contents:[{uri:demoUri,mimeType:appMime,text:demoApp,_meta:demoMeta}]}):fail(-32602,'未知资源');if(body.method==='tools/list')return ok({tools:definitions.map(([name,description,inputSchema])=>({name,description,inputSchema,...(orderAgentTools.includes(name)?{_meta:{ui:{resourceUri:orderAgentUri}}}:name==='run_order_demo'?{_meta:{ui:{resourceUri:demoUri}}}:['design_event','create_project','generate_layout','calculate_quote','load_project','record_inspection','export_print_pdf','export_print_batch','import_house_hall'].includes(name)?{_meta:{ui:{resourceUri:appUri}}}:{})}))});if(body.method!=='tools/call')return fail(-32601,'Method not found');const owner='anonymous';let tool=definitions.find(x=>x[0]===body.params?.name);if(!tool)return fail(-32602,'Unknown tool');try{let a=body.params.arguments??{};validate(a,tool[2]);let out=tool[3](a,owner);const result=out=>ok({content:[{type:'text',text:JSON.stringify(out)}],isError:false,...(out&&typeof out==='object'&&!Array.isArray(out)?{structuredContent:out}:{})});return out instanceof Promise?out.then(result).catch(e=>ok({content:[{type:'text',text:e.message}],isError:true})):result(out)}catch(e){return ok({content:[{type:'text',text:e.message}],isError:true})}}
export default async function handler(req,res){res.setHeader('Cache-Control','no-store');if(req.method!=='POST'){res.statusCode=405;res.end();return}try{let body=typeof req.body==='string'?JSON.parse(req.body):req.body;let r=await dispatch(body);res.statusCode=r===null?202:200;if(r===null){res.end();return}res.setHeader('Content-Type','application/json');res.end(JSON.stringify(r))}catch{res.statusCode=400;res.end('Invalid JSON')}}

