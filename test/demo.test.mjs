import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import expected from '../public/demo-assets/demo-expected.json' with {type:'json'};
import photos from '../api/demo-photos.json' with {type:'json'};
import {dispatch} from '../api/mcp.mjs';
const request=(method,params={})=>dispatch({jsonrpc:'2.0',id:1,method,params});
const call=order=>request('tools/call',{name:'run_order_demo',arguments:{order}});
test('four fixed Agent scenarios match every frozen input and expected result',()=>{
  for(const order of [26,27,28,29]){
    const response=call(order);
    assert.equal(response.result.isError,false);
    const actual=response.result.structuredContent;
    if(order===29){
      assert.deepEqual(Buffer.from(actual.output.zipBase64,'base64'),fs.readFileSync('public/demo-assets/order-29-output.zip'));
      delete actual.output.zipBase64;
    }
    assert.deepEqual(actual,expected[order]);
    assert.deepEqual(call(order).result.structuredContent.order,order);
  }
  assert.equal(call(25).result.isError,true);
});
test('fixed stage, quote, inspection and print expected results are precise',()=>{
  const d26=expected[26].output;
  assert.deepEqual(d26.cases.map(x=>[x.points.length,x.quote.total,x.validationErrors.length]),[[6,1766657,0],[7,405589,0]]);
  assert.deepEqual(d26.edit,{pointId:'P03',before:1766657,after:1751817,difference:-14840,seats:55,validationErrors:[]});
  const d27=expected[27].output;
  assert.equal(d27.detected,5);
  assert.equal(d27.quote.upper,'壹万柒仟陆佰陆拾陆元伍角柒分');
  const d28=expected[28].output;
  assert.deepEqual(d28.comparisons.map(c=>c.suggestion),['仍需人工复核','明显不符','明显不符']);
  assert.deepEqual([d28.progress.total,d28.progress.complete,d28.progress.mismatch,d28.progress.missing,d28.progress.pending],[6,1,1,1,3]);
  assert.equal(expected[29].output.manifest.length,10);
  assert.equal(expected[29].output.dpi.accepted.resolution,'390.8 DPI');
});
test('inspection image inputs are precisely the same bytes served on the page',()=>{
  for(const key of ['reference','complete','mismatch','missing']){
    const photo=Buffer.from(photos[key].photo.split(',')[1],'base64');
    assert.deepEqual(photo,fs.readFileSync('public/demo-assets/inspection-'+key+'.png'));
  }
});
test('Agent demo MCP App resource is advertised and contains the actual result renderer',()=>{
  const tool=request('tools/list').result.tools.find(t=>t.name==='run_order_demo');
  const resource=request('resources/read',{uri:tool._meta.ui.resourceUri}).result.contents[0];
  assert.equal(resource.mimeType,'text/html;profile=mcp-app');
  assert(resource.text.includes('本次实际运行'));
  assert.deepEqual(resource._meta.ui.csp.resourceDomains,['https://event.world2.co']);
});
