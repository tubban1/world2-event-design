import {venueCases,priceTable,printSpecs,DEMO_VERSION,demoNames,assetPath} from '../public/demo-cases.mjs';
import quoteInput from '../public/demo-assets/quote-input.json' with {type:'json'};
import photos from './demo-photos.json' with {type:'json'};
import printImage from './demo-print-image.json' with {type:'json'};
import {generateLayout,validateLayout,previewGeometry} from '../public/layout.mjs';
import {quote,checkQuote} from '../public/core.mjs';
import {imageFeatures,compareImages,recordInspection,progress} from '../public/inspection.mjs';
import {printBatch} from '../public/print-batch.mjs';
import {makePDF} from '../public/print.mjs';

function layoutScenario(venue) {
  const {key,...args}=venue;
  // Deterministic fixed demo, never persisted.
  const project=generateLayout({...args,prices:structuredClone(priceTable)});
  const errors=validateLayout(project);
  if(errors.length) throw Error(errors.join('；'));
  const result=quote(project);
  const geometry=previewGeometry(project);
  return {key,project,result,geometry,errors};
}
function asset(name,title){
  return {path:assetPath(name),title};
}
function venueInput(venue){
  const {key,...args}=venue;
  return {key,...args,area:venue.width*venue.depth/1e6,assets:[
    asset('venue-'+key.toLowerCase()+'-photo.jpg','AI 生成场地参考照片（虚构）'),
    asset('venue-'+key.toLowerCase()+'-plan.svg','原始平面尺寸图')
  ]};
}
function resultCase({key,project,result,geometry,errors}){
  return {key,name:project.name,width:project.width,depth:project.depth,points:project.points,
    geometry,quote:result,validationErrors:errors,assets:[
      asset('venue-'+key.toLowerCase()+'-layout.svg','生成点位图（固定标准样例）'),
      asset('venue-'+key.toLowerCase()+'-effect.svg','三维效果（固定标准样例，示意）')
    ]};
}
function demo26(){
  const cases=venueCases.map(layoutScenario);
  const project=structuredClone(cases[0].project);
  project.points.find(p=>p.id==='P03').count=25;
  const edited=quote(project);
  return {
    input:{venues:venueCases.map(venueInput),prices:priceTable,edit:{pointId:'P03',from:30,to:25}},
    output:{cases:cases.map(resultCase),edit:{pointId:'P03',before:cases[0].result.total,after:edited.total,
      difference:edited.total-cases[0].result.total,seats:55,validationErrors:validateLayout(project)}}
  };
}
function demo27(){
  const base=layoutScenario(venueCases[0]).project;
  const project={...base,points:structuredClone(quoteInput.points),prices:structuredClone(quoteInput.prices),tax:quoteInput.tax};
  const invalid=validateLayout(project);
  if(invalid.length)throw Error(invalid.join('；'));
  // The source JSON is the locked candidate submitted by the demo user.
  const {candidate}=quoteInput;
  const actual=quote(project);
  const errors=checkQuote(project,candidate);
  const first=candidate.rows.find(r=>r.id==='P01'),correct=actual.rows.find(r=>r.id==='P01');
  const details=[
    {pointId:'P01',field:'数量',candidate:first.quantity,correct:correct.quantity,unit:'㎡'},
    {pointId:'P01',field:'单价',candidate:first.price,correct:correct.price,unit:'分'},
    {pointId:'P06',field:'明细',candidate:'缺失',correct:actual.rows.find(r=>r.id==='P06').name,unit:''},
    {pointId:'合计',field:'税额',candidate:candidate.tax,correct:actual.tax,unit:'分'},
    {pointId:'合计',field:'人民币大写',candidate:candidate.upper,correct:actual.upper,unit:''}
  ];
  return {input:{points:quoteInput.points,prices:quoteInput.prices,tax:quoteInput.tax,candidate,assets:[asset('quote-input.json','固定错误报价和价格表 JSON')]},
    output:{quote:actual,errors,details,detected:errors.length}};
}
const inspectionCases=[
  {pointId:'P01',key:'complete',review:'complete',label:'符合设计，预置人工确认'},
  {pointId:'P02',key:'mismatch',review:'mismatch',label:'整面背景屏缺失，预置人工确认不符'},
  {pointId:'P04',key:'missing',review:'missing',label:'右侧观众席缺项，预置人工确认缺项'}
];
function demo28(){
  let {project}=layoutScenario(venueCases[0]);
  const reference=imageFeatures(Buffer.from(photos.reference.rgba,'base64'));
  const comparisons=[];
  for(const c of inspectionCases){
    const source=photos[c.key];
    const result=compareImages(reference,imageFeatures(Buffer.from(source.rgba,'base64')));
    const rounded=n=>Math.round(n*100);
    comparisons.push({pointId:c.pointId,colorPercent:rounded(result.difference),spatialPercent:rounded(result.spatial),
      regionPercent:rounded(result.region),localPercent:rounded(result.localRegion),suggestion:result.flag?'明显不符':'仍需人工复核',confirmedReview:c.review});
    project=recordInspection(project,{pointId:c.pointId,photo:source.photo,review:c.review,confirmed:true,notes:c.label});
  }
  return {
    input:{venue:'A',reference:asset('inspection-reference.png','三维几何参考图（算法回归）'),
      cases:inspectionCases.map(c=>({...c,photo:asset('inspection-'+c.key+'.png','三维几何差异测试图')}))},
    output:{comparisons,progress:progress(project)}
  };
}
function demo29(){
  const batch=printBatch(printSpecs);
  const spec={id:'DPI-TEST',width:800,height:600,bleed:3,material:'PVC',design:'DEMO',image:printImage.image};
  let rejection;
  try{makePDF(spec);rejection='未拒绝'}catch(error){rejection=error.message}
  const high=makePDF({...spec,width:20,height:20});
  return {input:{specs:printSpecs,asset:asset('print-dpi-sample.jpg','400 × 400 px 固定 JPEG'),dpiTests:[
    {width:800,height:600,bleed:3},{width:20,height:20,bleed:3}
  ]},output:{manifest:batch.manifest,filename:'event-print.zip',zipBase64:Buffer.from(batch.zip).toString('base64'),
    dpi:{rejection,accepted:high.preflight}}};
}
export function runOrderDemo(order){
  const action={26:demo26,27:demo27,28:demo28,29:demo29}[order];
  if(!action) throw Error('请指定订单 26、27、28 或 29');
  return {version:DEMO_VERSION,order,title:demoNames[order],...action()};
}
