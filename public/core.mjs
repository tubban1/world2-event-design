import {getModel} from './model-catalog.mjs';
// One canonical project snapshot; all money stored in integer fen and dimensions in mm.
export const catalog=[{id:'STG',name:'模块舞台',material:'钢架 / 防滑板',unit:'㎡',price:18000},{id:'LED',name:'主背景屏',material:'LED P3',unit:'㎡',price:45000},{id:'CHR',name:'观众椅',material:'金属 / 布面',unit:'件',price:2800},{id:'TAB',name:'签到台',material:'木结构',unit:'件',price:36000},{id:'BAN',name:'导视展板',material:'PVC',unit:'㎡',price:9500},{id:'LGT',name:'灯光架',material:'铝合金',unit:'件',price:65000},{id:'SOF',name:'接待沙发',material:'木框 / 布面',unit:'件',price:48000},{id:'BEN',name:'休息长凳',material:'木 / 金属',unit:'件',price:16000},{id:'BOO',name:'展示展位',material:'铝框 / 展板',unit:'件',price:85000}];
export const integer=(v,label,min=0,max=100000000)=>{if(!Number.isSafeInteger(v)||v<min||v>max)throw Error(label+'：无效整数');return v};
const round=(n,d)=>(n+d/2n)/d;
const num=n=>{if(n>BigInt(Number.MAX_SAFE_INTEGER))throw Error('金额超出范围');return Number(n)};
export function upper(fen){integer(fen,'金额',0,Number.MAX_SAFE_INTEGER);const digits='零壹贰叁肆伍陆柒捌玖',u=['','拾','佰','仟'],g=['','万','亿','兆'];let n=Math.floor(fen/100),parts=[];while(n){parts.push(n%10000);n=Math.floor(n/10000)}let s='',zero=false;for(let i=parts.length-1;i>=0;i--){let v=parts[i];if(!v){if(s)zero=true;continue}if(s&&(zero||v<1000))s+='零';zero=false;let t='',z=false;for(let j=3;j>=0;j--){let d=Math.floor(v/10**j)%10;if(d){if(z&&t)t+='零';t+=digits[d]+u[j];z=false}else if(t)z=true}s+=t+g[i]}let j=Math.floor(fen/10)%10,f=fen%10;return (s||'零')+'元'+(j?digits[j]+'角':f?'零':'')+(f?digits[f]+'分':j?'':'整')}
export function createProject({name='示例活动',width=18000,depth=12000,tax=600,brief='',points=[],prices=catalog}={}){if(typeof name!=='string'||!name.trim()||name.length>120)throw Error('项目名称无效');integer(width,'场地宽',3000,100000);integer(depth,'场地深',3000,100000);integer(tax,'税点',0,10000);return {id:globalThis.crypto.randomUUID(),name,width,depth,tax,brief,points,prices,checks:{},revision:1}}
export function materials(p){if(!Array.isArray(p.points)||p.points.length>200||!Array.isArray(p.prices))throw Error('项目数据无效');let seen=new Set();return p.points.map(o=>{if(typeof o.id!=='string'||seen.has(o.id))throw Error('点位编号重复或无效');seen.add(o.id);let c=p.prices.find(c=>c.id===o.sku);if(!c)throw Error('找不到物料 '+o.sku);if(!['㎡','件'].includes(c.unit))throw Error('单位无效');integer(o.w,'宽度',1,100000);integer(o.d,'深度',1,100000);integer(o.count,'数量',1,1000);integer(c.price,'单价分',0,100000000);const model=getModel(o);const measureDepth=o.sku==='LED'?3000:o.sku==='BAN'?1800:o.d;let qtyNumerator=c.unit==='㎡'?BigInt(o.w)*BigInt(measureDepth)*BigInt(o.count):BigInt(o.count)*1000000n;return {id:o.id,sku:o.sku,name:c.name,modelId:model?.id||null,modelName:model?.name||'参数化构件',material:c.material,spec:o.w+'×'+measureDepth+' mm'+(o.sku==='CHR'?'（区域）':''),unit:c.unit,quantity:Number(qtyNumerator)/1e6,price:c.price,amount:num(round(qtyNumerator*BigInt(c.price),1000000n))}})}
export function quote(p){integer(p.tax,'税点',0,10000);const rows=materials(p),subtotal=num(rows.reduce((s,r)=>s+BigInt(r.amount),0n)),tax=num(round(BigInt(subtotal)*BigInt(p.tax),10000n)),total=num(BigInt(subtotal)+BigInt(tax));return {rows,subtotal,taxRate:p.tax,tax,total,upper:upper(total)}}
export function checkQuote(p,candidate) {
  const expected=quote(p),errors=[];
  if(!Array.isArray(candidate?.rows)) return ['缺失报价明细'];
  const ids=new Set(), lookup=new Map(expected.rows.map(row=>[row.id,row]));
  const details={sku:'物料编号',name:'物料名称',spec:'规格',material:'材质',unit:'计价单位',modelId:'模型编号',modelName:'模型名称',quantity:'数量',price:'单价',amount:'小计'};
  for(const [index,row] of candidate.rows.entries()){
    if(!row || typeof row.id!=='string'){errors.push('第 '+(index+1)+' 行点位无效');continue}
    if(ids.has(row.id)) errors.push('重复点位 '+row.id);
    ids.add(row.id);
    const current=lookup.get(row.id);
    if(!current){errors.push('多余点位 '+row.id);continue}
    for(const [key,label] of Object.entries(details))
      if(row[key]!==current[key]) errors.push(row.id+' '+label+' 不一致');
  }
  for(const row of expected.rows) if(!ids.has(row.id)) errors.push('缺少点位 '+row.id);
  const totals={subtotal:'未税合计',taxRate:'税率',tax:'税额',total:'含税总价',upper:'人民币大写'};
  for(const [key,label] of Object.entries(totals))
    if(candidate[key]!==expected[key]) errors.push(label+' 不一致');
  return errors;
}
export const money=n=>(n/100).toFixed(2);

