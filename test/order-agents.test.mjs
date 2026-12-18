import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateOrderQuote,inspectionProject,inspectionReport} from '../public/order-agents-core.mjs';
import {preparePrint,producePrint,confirmInspection} from '../api/order-agents.mjs';
const quoteInput={name:'报价',tax:600,lines:[{id:'P01',name:'舞台',material:'钢架',unit:'㎡',width:3000,depth:2000,count:1,price:18000},{id:'P02',name:'观众椅',material:'金属',unit:'件',width:500,depth:500,count:20,price:2800}],candidate:{rows:[{id:'P01',quantity:5,price:20000,amount:108000}],tax:10000,upper:'零元整'}};
test('agent quote engine detects five exact faults and calculates fen',()=>{
 const q=calculateOrderQuote(quoteInput);assert.equal(q.quote.total,173840);assert.equal(q.quote.upper,'壹仟柒佰叁拾捌元肆角');assert.equal(q.errors.length,5);
 assert.throws(()=>calculateOrderQuote({...quoteInput,lines:[{...quoteInput.lines[0],price:null}]}));
 assert.throws(()=>calculateOrderQuote({...quoteInput,lines:[quoteInput.lines[0],quoteInput.lines[0]]}),/重复点位/);
});
test('confirmation required and progress retains point names',()=>{
 const project=inspectionProject({name:'现场',points:[{id:'P01',name:'舞台'},{id:'P02',name:'屏幕'}]});
 assert.equal(inspectionReport(project).pending,2);
 const args={project,pointId:'P02',photo:'data:image/png;base64,AAAA',review:'mismatch',notes:'缺失'};
 assert.throws(()=>confirmInspection(args),/确认/);
 const result=confirmInspection({...args,confirmed:true});assert.equal(result.progress.mismatch,1);assert.equal(result.progress.rows[1].name,'屏幕');
});
test('structured print order preflight and actual ZIP',async()=>{
 const specs=[{id:'PR-01',width:200,height:100,bleed:3,material:'PVC',design:'CHECK IN'}];
 const p=await preparePrint({specs});assert.equal(p.preflight[0].ok,true);
 const zip=producePrint({specs:p.specs});assert.equal(Buffer.from(zip.zipBase64,'base64').readUInt32LE(0),0x04034b50);
 const bad=await preparePrint({specs:[{...specs[0],bleed:0}]});assert.equal(bad.preflight[0].ok,false);assert.throws(()=>producePrint({specs:bad.specs}));
});
