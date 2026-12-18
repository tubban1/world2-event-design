import test from 'node:test';import assert from 'node:assert/strict';import {dispatch} from '../api/mcp.mjs';process.env.EVENT_MCP_TOKEN='test-only';const req=(method,params={})=>({jsonrpc:'2.0',id:1,method,params});const call=(name,arguments_)=>dispatch(req('tools/call',{name,arguments:arguments_}),'Bearer test-only');test('MCP discovery, auth, generation and quote chain',()=>{assert.equal(dispatch(req('initialize')).result.serverInfo.name,'world2-event-design');assert.equal(dispatch(req('tools/list')).result.tools.length,14);assert.equal(dispatch(req('tools/call',{name:'generate_layout'})).error.code,-32001);let g=call('generate_layout',{width:18000,depth:12000});assert.equal(g.result.isError,false);let p=JSON.parse(g.result.content[0].text);let q=call('calculate_quote',{project:p});assert.equal(q.result.isError,false);assert.ok(JSON.parse(q.result.content[0].text).total>0);assert.equal(call('generate_layout',{width:-1}).result.isError,true);assert.equal(call('generate_layout',{unexpected:1}).result.isError,true)})
test('Chinese MCP App resource discovery',()=>{let t=dispatch(req('tools/list')).result.tools.find(t=>t.name==='generate_layout');let uri=t._meta.ui.resourceUri;let r=dispatch(req('resources/read',{uri})).result.contents[0];assert.equal(r.mimeType,'text/html;profile=mcp-app');assert.ok(r.text.includes('活动设计工作台'));assert.equal(dispatch(req('resources/read',{uri:'unknown'})).error.code,-32602);assert.ok(call('generate_layout',{}).result.structuredContent.id)});

test('MCP one-click print batch returns ten valid PDF names and ZIP',()=>{
 const result=call('export_print_batch',{}).result
 assert.equal(result.isError,false)
 const {manifest,zipBase64}=result.structuredContent
 assert.equal(manifest.length,10)
 assert.equal(manifest[0].filename,'PR-01.pdf')
 assert.equal(manifest[9].filename,'PR-10.pdf')
 assert.equal(Buffer.from(zipBase64,'base64').readUInt32LE(0),0x04034b50)
 const spec={id:'TEST-01',width:200,height:100,bleed:3,material:'PVC',design:'CHECK IN'}
 assert.equal(call('export_print_batch',{specs:[spec]}).result.structuredContent.manifest.length,1)
 assert.equal(call('export_print_batch',{specs:[spec,spec]}).result.isError,true)
})
