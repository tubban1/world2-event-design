import test from 'node:test';
import assert from 'node:assert/strict';
import {flowRoute} from '../public/flow-route.mjs';
import {generateLayout} from '../public/layout.mjs';
import {quote} from '../public/core.mjs';
test('route uses open space and updates with moved geometry',()=>{
 const p=generateLayout({width:18000,depth:12000,brief:'60 人'});
 const first=flowRoute(p);assert(first.length>0);assert(first.points.length>=2);
 const next={...p,venue:{obstacles:[{id:'O1',x:8500,y:9000,w:1000,d:1000}]}};
 const second=flowRoute(next);assert(second.length>first.length);assert(second.points.length>first.points.length);
 for(let i=1;i<second.points.length;i++){
  const a=second.points[i-1],b=second.points[i];
  for(let t=0;t<=1;t+=.01){
   const x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;
   assert(![...next.points,...next.venue.obstacles].some(o=>x>o.x&&x<o.x+o.w&&y>o.y&&y<o.y+o.d));
  }
 }
 assert.equal(quote(p).total,quote(next).total)
});
test('route reports disconnected space',()=>{
 const p={width:10000,depth:10000,points:[{sku:'STG',x:3000,y:0,w:4000,d:1000,count:1}],venue:{obstacles:[{x:0,y:4000,w:10000,d:1000}]}};
 assert(flowRoute(p).reason.includes('没有连续'));
});
