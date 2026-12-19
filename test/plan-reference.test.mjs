import test from 'node:test';
import assert from 'node:assert/strict';
import {generateLayout,validateLayout} from '../public/layout.mjs';
import {planReference,effectImageSize} from '../api/plan-reference.mjs';

test('server raster reference is valid PNG and changes when point coordinates change',()=>{
  const project=generateLayout({width:18000,depth:12000,brief:'60 人'});
  const first=planReference(project);
  assert.match(first,/^data:image\/png;base64,/);
  const png=Buffer.from(first.split(',')[1],'base64');
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16),972);
  assert.equal(png.readUInt32BE(20),672);
  const next=structuredClone(project);
  next.points.find(p=>p.id==='P05').x=800;
  assert.deepEqual(validateLayout(next),[]);
  assert.notEqual(planReference(next),first);
});

test('effect image keeps the plan canvas ratio within pixel alignment',()=>{
  for(const [width,depth,expected] of [[18000,12000,'896x624'],[12000,18000,'624x896'],[12000,12000,'896x896']]){
    const project={width,depth};
    assert.equal(effectImageSize(project),expected);
  }
});
