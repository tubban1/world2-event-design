import {createProject,quote,integer} from './core.mjs';
import {progress} from './inspection.mjs';
import {label} from './layout.mjs';

const fields={name:'名称',material:'材质',spec:'规格',quantity:'数量',unit:'单位',price:'单价',amount:'金额'};
const totals={subtotal:'未税合计',taxRate:'税率',tax:'税额',total:'含税总价',upper:'人民币大写'};
export function calculateOrderQuote(input){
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
  const q=quote(project),errors=[];
  const candidate=input.candidate;
  if(candidate){
    const rows=candidate.rows;
    if(!Array.isArray(rows))throw Error('待核报价必须包含明细 rows');
    const ids=new Set();
    for(const row of rows){
      if(!row||typeof row.id!=='string'){errors.push({id:'—',field:'点位',actual:'无效',expected:'有效点位编号'});continue}
      if(ids.has(row.id)){errors.push({id:row.id,field:'重复明细',actual:'重复',expected:'唯一'});continue}
      ids.add(row.id);
      const target=q.rows.find(r=>r.id===row.id);
      if(!target){errors.push({id:row.id,field:'多余点位',actual:'存在',expected:'无'});continue}
      for(const [key,label] of Object.entries(fields))if(row[key]!=null&&row[key]!==target[key])errors.push({id:row.id,field:label,actual:row[key],expected:target[key],money:['price','amount'].includes(key)});
    }
    for(const row of q.rows)if(!ids.has(row.id))errors.push({id:row.id,field:'漏项',actual:'缺失',expected:row.name});
    for(const [key,label] of Object.entries(totals))if(candidate[key]!=null&&candidate[key]!==q[key])errors.push({id:'合计',field:label,actual:candidate[key],expected:q[key],money:['subtotal','tax','total'].includes(key)});
  }
  return {name:project.name,input,quote:q,errors,auditProvided:!!candidate};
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
