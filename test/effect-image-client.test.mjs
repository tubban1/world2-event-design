import test from 'node:test';
import assert from 'node:assert/strict';
import {requestEffectImage} from '../public/effect-image-client.mjs';
import {effectSpatialConstraints} from '../api/design-model.mjs';
import {generateLayout} from '../public/layout.mjs';

test('effect stream processes split progress and final result and reports interrupted responses',async t=>{
  const encode=new TextEncoder();
  const stream=chunks=>new Response(new ReadableStream({start(controller){
    for(const chunk of chunks)controller.enqueue(encode.encode(chunk));controller.close();
  }}));
  const fetch=t.mock.method(globalThis,'fetch',async()=>stream(['{"type":"progress","elapsed":5}\n{"type":"res','ult","result":{"image":"ok"}}\n']));
  const progress=[];
  assert.deepEqual(await requestEffectImage({},v=>progress.push(v)),{image:'ok'});
  assert.deepEqual(progress,[5]);
  fetch.mock.mockImplementation(async()=>stream(['{"type":"progress","elapsed":5}\n']));
  await assert.rejects(requestEffectImage({},()=>{}),/连接提前中断/);
});

test('effect prompt preserves actual side and center aisle measurements',()=>{
  const project=generateLayout({width:18000,depth:12000,brief:'60 人'});
  const seats=project.points.filter(point=>point.sku==='CHR');
  Object.assign(seats[0],{x:3000,w:5000});Object.assign(seats[1],{x:10000,w:5000});
  const constraints=effectSpatialConstraints(project);
  assert.match(constraints,/"左墙净距":3000,"右墙净距":10000/);
  assert.match(constraints,/"左墙净距":10000,"右墙净距":3000/);
  assert.match(constraints,/"中间通道净宽":2000/);
});
