import test from 'node:test';import assert from 'node:assert/strict';import {createProject,quote,checkQuote,upper} from '../public/core.mjs';
const p=createProject({tax:600,points:[{id:'P01',sku:'STG',w:3000,d:2000,count:1},{id:'P02',sku:'CHR',w:500,d:500,count:20}]});
test('exact area & tax',()=>{const q=quote(p);assert.equal(q.subtotal,164000);assert.equal(q.tax,9840);assert.equal(q.total,173840);assert.equal(q.upper,'壹仟柒佰叁拾捌元肆角')});
test('five independent faults',()=>{const q=quote(p);q.rows.pop();q.rows[0].price++;q.rows[0].quantity++;q.tax++;q.upper='零元整';assert.ok(checkQuote(p,q).length>=5)});
test('round half-cent',()=>{let x=createProject({tax:500,points:[{id:'P1',sku:'CHR',w:1,d:1,count:1}],prices:[{id:'CHR',unit:'件',price:10}]});assert.equal(quote(x).tax,1)});
test('upper examples',()=>{for(const [n,s] of [[0,'零元整'],[100,'壹元整'],[101,'壹元零壹分'],[1000100,'壹万零壹元整'],[100100,'壹仟零壹元整'],[1947695,'壹万玖仟肆佰柒拾陆元玖角伍分'],[100000100,'壹佰万零壹元整']])assert.equal(upper(n),s)});
test('reject negative / duplicate',()=>{assert.throws(()=>quote({...p,tax:-1}));assert.throws(()=>quote({...p,points:[p.points[0],p.points[0]]}))});


test('quote audit detects material, name, unit and invalid rows',()=>{
 const candidate=quote(p)
 candidate.rows[0].material='错误材质'
 candidate.rows[1].name='错误物料'
 candidate.rows[1].unit='㎡'
 candidate.rows.push(null)
 const errors=checkQuote(p,candidate)
 for(const label of ['材质','物料名称','计价单位','第 3 行']) assert(errors.some(error=>error.includes(label)))
})
