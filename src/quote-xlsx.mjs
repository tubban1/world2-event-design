import ExcelJS from 'exceljs';

const priceColumns=['物料编码','物料名称','材质','计价单位','单价（元）'];
const quoteColumns=['点位编号','物料编码','物料名称','材质','规格','计价数量','计价单位','单价（元）','金额（元）'];
const totalFields=[['未税合计','subtotal'],['税率（%）','taxRate'],['税额','tax'],['含税总价','total'],['人民币大写','upper']];
const aliases={id:['点位编号','编号','点位','id'],sku:['物料编码','物料编号','编码','sku'],name:['物料名称','名称','物料','name'],material:['材质','material'],spec:['规格','尺寸','spec'],quantity:['计价数量','数量','quantity'],unit:['计价单位','单位','unit'],price:['单价（元）','单价(元)','单价元','单价','price'],amount:['金额（元）','金额(元)','金额元','金额','小计','amount']};
const clean=value=>String(value??'').trim();
function value(cell){
 const v=cell.value;
 if(v&&typeof v==='object'){
   if('formula' in v||'sharedFormula' in v)return v.result??null;
   if(v.richText)return v.richText.map(t=>t.text).join('');
   if('text' in v)return v.text;
   return null;
 }
 return v;
}
function number(value,label){if(value===null||value===undefined||clean(value)==='')return null;const n=Number(clean(value).replace(/[,，￥¥]/g,''));if(!Number.isFinite(n))throw Error(label+'：无效数值');return n}
function money(value,label){const n=number(value,label);if(n===null)return null;const result=Math.round(n*100);if(!Number.isSafeInteger(result)||Math.abs(n*100-result)>1e-6)throw Error(label+'：金额必须精确到分');return result}
function indexHeaders(row){const index={};row.eachCell((cell,column)=>{const key=Object.keys(aliases).find(k=>aliases[k].includes(clean(value(cell))));if(key)index[key]=column});return index}
function locate(workbook,required){for(const sheet of workbook.worksheets){for(let i=1;i<=Math.min(sheet.rowCount,25);i++){const index=indexHeaders(sheet.getRow(i));if(required.every(key=>index[key]))return {sheet,index,header:i}}}throw Error('Excel未找到必要列：'+required.map(k=>aliases[k][0]).join('、'))}
function rowsFrom(workbook,required){const {sheet,index,header}=locate(workbook,required),rows=[];for(let i=header+1;i<=sheet.rowCount;i++){const row=sheet.getRow(i),entry={};for(const [key,col] of Object.entries(index))entry[key]=value(row.getCell(col));if(Object.values(entry).every(x=>x==null||clean(x)===''))continue;const id=clean(entry.id||entry.sku);if(totalFields.some(([name])=>name===id)||['未税','含税','税率','大写','合计'].includes(id))continue;rows.push({entry,row:i});if(rows.length>200)throw Error('Excel最多支持200条明细')}return rows}
async function load(bytes){if(bytes.byteLength>10*1024*1024)throw Error('Excel文件不得超过10 MB');const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(bytes);return workbook}
export async function readPriceExcel(bytes){const workbook=await load(bytes),used=new Set();return rowsFrom(workbook,['sku','name','material','unit','price']).map(({entry,row})=>{
 const id=clean(entry.sku),name=clean(entry.name),material=clean(entry.material),unit=clean(entry.unit),price=money(entry.price,'价格表第'+row+'行单价');
 if(!id||!name||!material||!['件','㎡'].includes(unit)||price===null||price<0)throw Error('价格表第'+row+'行缺少有效编码、名称、材质、单位或单价');if(used.has(id))throw Error('价格表编码重复：'+id);used.add(id);return {id,name,material,unit,price};
 })}
export async function readQuoteExcel(bytes){const workbook=await load(bytes);const rows=rowsFrom(workbook,['id']).map(({entry,row})=>{
 const item={};for(const key of ['id','sku','name','material','spec','unit'])if(entry[key]!=null)item[key]=clean(entry[key]);item.quantity=number(entry.quantity,'报价第'+row+'行数量');item.price=money(entry.price,'报价第'+row+'行单价');item.amount=money(entry.amount,'报价第'+row+'行金额');return item;
 });const result={rows};for(const sheet of workbook.worksheets){for(let i=1;i<=sheet.rowCount;i++){const row=sheet.getRow(i);const label=clean(value(row.getCell(1)));const field=totalFields.find(([title])=>title===label)?.[1];if(!field)continue;let cell=row.getCell(2);if(value(cell)==null||clean(value(cell))===''){for(let col=3;col<=row.cellCount;col++){if(value(row.getCell(col))!=null&&clean(value(row.getCell(col)))!==''){cell=row.getCell(col);break}}}const v=value(cell);const rate=field==='taxRate'&&typeof v==='number'&&cell.numFmt.includes('%')?v*100:typeof v==='string'&&v.endsWith('%')?v.slice(0,-1):v;result[field]=field==='upper'?clean(v):money(rate,label)}}return result}
function sheet(workbook,name,columns,widths){const ws=workbook.addWorksheet(name);ws.addRow(columns);ws.views=[{state:'frozen',ySplit:1}];ws.columns.forEach((c,i)=>c.width=widths[i]||17);const header=ws.getRow(1);header.font={bold:true,color:{argb:'FFFFFFFF'}};header.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF25427B'}};header.height=28;ws.autoFilter={from:{row:1,column:1},to:{row:1,column:columns.length}};return ws}
export async function writePriceExcel(prices){const wb=new ExcelJS.Workbook(),ws=sheet(wb,'价格表',priceColumns,[16,22,28,15,18]);for(const p of prices)ws.addRow([p.id,p.name,p.material,p.unit,p.price/100]);ws.getColumn(5).numFmt='0.00';return wb.xlsx.writeBuffer()}
export async function writeQuoteExcel(quote,checks=[]){const wb=new ExcelJS.Workbook(),ws=sheet(wb,'报价明细',quoteColumns,[16,16,22,28,30,15,15,18,18]);for(const r of quote.rows)ws.addRow([r.id,r.sku||'',r.name,r.material,r.spec,r.quantity,r.unit,r.price==null?null:r.price/100,r.amount==null?null:r.amount/100]);ws.getColumn(8).numFmt=ws.getColumn(9).numFmt='0.00';const sum=sheet(wb,'报价汇总',['项目','值'],[24,40]);for(const [title,key] of totalFields){const v=quote[key];sum.addRow([title,key==='upper'?v:v==null?null:v/100])}sum.getColumn(2).numFmt='0.00';if(checks.length){const audit=sheet(wb,'逐项核对',['点位','检查项','待核值','正确值','状态','提示'],[16,21,25,25,15,40]);for(const c of checks)audit.addRow([c.id,c.field,c.money&&typeof c.actual==='number'?c.actual/100:c.actual,c.money&&typeof c.expected==='number'?c.expected/100:c.expected,c.state==='match'?'一致':c.state==='missing'?'缺失':'不一致',c.state==='match'?'通过':'请核对并修正'])}return wb.xlsx.writeBuffer()}
