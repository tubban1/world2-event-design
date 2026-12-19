import {createProject,quote,integer,upper} from './core.mjs';
import {progress} from './inspection.mjs';
import {label} from './layout.mjs';

const fields={name:'名称',material:'材质',spec:'规格',quantity:'数量',unit:'单位',price:'单价',amount:'金额'};
const totals={subtotal:'未税合计',taxRate:'税率',tax:'税额',total:'含税总价',upper:'人民币大写'};
export function normalizeQuoteInput(raw,priceTable,candidate){
  if(!raw||typeof raw!=='object')throw Error('请上传清单 JSON');
  const input=structuredClone(raw);
  if(Array.isArray(input.points)&&!Array.isArray(input.lines)){
    if(!Array.isArray(input.prices)&&!priceTable)throw Error('项目缺少价格表，请上传价格表 Excel');
    const source=input.prices||priceTable;
    input.lines=input.points.map(p=>{
      const item=source.find(x=>x.id===p.sku);
      if(!item)throw Error(p.id+' 找不到物料 '+p.sku);
      const depth=p.sku==='LED'?3000:p.sku==='BAN'?1800:p.d;
      return {id:p.id,sku:p.sku,name:item.name,material:item.material,width:p.w,depth,count:p.count,unit:item.unit,price:item.price,spec:p.w+'×'+depth+' mm'+(p.sku==='CHR'?'（区域）':'')};
    });
    input.strictAudit=true;
    if(!input.candidate&&input.quote?.rows)input.candidate=input.quote;
  }
  if(!Array.isArray(input.lines)||!input.lines.length)throw Error('清单 JSON 需包含 lines 或 points');
  if(priceTable){
    const missing=[];
    input.lines=input.lines.map(line=>{
      const matches=priceTable.filter(p=>line.sku?p.id===line.sku:p.name===line.name);
      if(matches.length!==1){missing.push(line.id+' '+line.name+'（'+(matches.length?'重复匹配':'无匹配')+'）');return line}
      const price=matches[0];
      if(line.unit&&line.unit!==price.unit){missing.push(line.id+' '+line.name+'（计价单位不一致）');return line}
      if(line.material&&price.material&&line.material!==price.material){missing.push(line.id+' '+line.name+'（材质与价格表不一致）');return line}
      return {...line,sku:line.sku||price.id,unit:price.unit,price:price.price};
    });
    if(missing.length)throw Error('价格表需要复核：'+missing.join('；'));
    input.priceTable=priceTable;
  }
  if(candidate!==undefined){input.candidate=candidate;input.strictAudit=true}
  return input;
}
export function calculateOrderQuote(input){
  if(input?.points&&!input.lines)input=normalizeQuoteInput(input);
  if(!Array.isArray(input?.lines)||input.lines.length<1||input.lines.length>200)throw Error('清单需要 1–200 个点位');
  const used=new Set();
  const prices=[],points=[];
  for(const [i,line] of input.lines.entries()){
    const id=String(line.id||'P'+String(i+1).padStart(2,'0'));
    if(used.has(id))throw Error('重复点位 '+id);used.add(id);
    if(typeof line.name!=='string'||!line.name.trim()||typeof line.material!=='string'||!line.material.trim())throw Error(id+' 缺少物料名称或材质');
    if(!['件','㎡'].includes(line.unit))throw Error(id+' 计价单位只能为件或㎡');
    const sku='M'+(i+1);
    prices.push({id:sku,name:line.name,material:line.material,unit:line.unit,price:integer(line.price,'单价（分）',0,100000000)});
    points.push({id,sku,w:integer(line.width,'宽（毫米）',1,100000),d:integer(line.depth,'深／高（毫米）',1,100000),count:integer(line.count,'数量',1,1000)});
  }
  const project=createProject({name:input.name||'活动报价',tax:integer(input.tax,'税率基点',0,10000),points,prices});
  const q=quote(project),errors=[],checks=[];
  q.rows=q.rows.map((row,i)=>({...row,...(input.lines[i].sku?{sku:input.lines[i].sku}:{}),spec:row.spec+(input.lines[i].sku==='CHR'?'（区域）':'')}));
  const candidate=input.candidate;
  const compare=(id,field,actual,expected,money=false)=>{
    const state=actual==null?'missing':actual===expected?'match':'mismatch';
    const check={id,field,actual:actual??'未提供',expected,money,state};checks.push(check);
    if(state==='mismatch'||(state==='missing'&&input.strictAudit))errors.push(check);
  };
  const issue=(id,field,actual,expected)=>{const check={id,field,actual,expected,state:'mismatch'};checks.push(check);errors.push(check)};
  if(candidate){
    const rows=candidate.rows;
    if(!Array.isArray(rows))throw Error('待核报价必须包含明细 rows');
    const ids=new Set();
    for(const row of rows){
      if(!row||typeof row.id!=='string'){issue('—','点位','无效','有效点位编号');continue}
      if(ids.has(row.id)){issue(row.id,'重复明细','重复','唯一');continue}
      ids.add(row.id);
      const target=q.rows.find(r=>r.id===row.id);
      if(!target){issue(row.id,'多余点位','存在','无');continue}
      if(input.lines.find(l=>l.id===row.id)?.sku)compare(row.id,'物料编码',row.sku,target.sku);
      for(const [key,label] of Object.entries(fields))compare(row.id,label,row[key],target[key],['price','amount'].includes(key));
      if(input.strictAudit&&Number.isFinite(row.quantity)&&row.quantity>=0&&Number.isSafeInteger(Math.round(row.quantity*1e6))&&Number.isSafeInteger(row.price)&&row.price>=0){
        const amount=Number((BigInt(Math.round(row.quantity*1e6))*BigInt(row.price)+500000n)/1000000n);
        compare(row.id,'报价单自身金额（数量×单价）',row.amount,amount,true);
      }
    }
    for(const row of q.rows)if(!ids.has(row.id))issue(row.id,'漏项','缺失',row.name);
    for(const [key,label] of Object.entries(totals))compare('合计',label,candidate[key],q[key],['subtotal','tax','total'].includes(key));
    if(input.strictAudit){
      if(rows.every(row=>Number.isSafeInteger(row?.amount)))compare('合计','报价单自身未税合计（明细求和）',candidate.subtotal,rows.reduce((sum,row)=>sum+row.amount,0),true);
      if(Number.isSafeInteger(candidate.subtotal)&&Number.isSafeInteger(candidate.taxRate))compare('合计','报价单自身税额',candidate.tax,Math.round(candidate.subtotal*candidate.taxRate/10000),true);
      if(Number.isSafeInteger(candidate.subtotal)&&Number.isSafeInteger(candidate.tax))compare('合计','报价单自身含税总计',candidate.total,candidate.subtotal+candidate.tax,true);
      if(Number.isSafeInteger(candidate.total)&&candidate.total>=0)compare('合计','报价单自身人民币大写',candidate.upper,upper(candidate.total));
    }
  }
  return {name:project.name,input,quote:q,errors,checks,auditProvided:!!candidate};
}

export function inspectionProject(input){
  const points=input?.points;
  if(!Array.isArray(points)||!points.length||points.length>200)throw Error('请提供 1–200 个有效施工点位');
  const ids=new Set();
  for(const p of points){
    if(typeof p.id!=='string'||!p.id.trim()||ids.has(p.id)||typeof p.name!=='string'||!p.name.trim())throw Error('施工点位编号/名称无效或重复');
    ids.add(p.id);
  }
  return {id:crypto.randomUUID(),name:input.name||'施工验收',revision:1,points:points.map(p=>({id:p.id,sku:p.name,name:p.name})),checks:{}};
}
export function inspectionReport(project){
  const result=progress(project);
  return {...result,rows:result.rows.map(r=>({...r,name:project.points.find(p=>p.id===r.id)?.name||label({sku:r.sku})}))};
}
