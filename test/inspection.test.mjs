import test from 'node:test';import assert from 'node:assert/strict';import {generateLayout} from '../public/layout.mjs';import {recordInspection,progress} from '../public/inspection.mjs';test('confirm, photo, revision, progress',()=>{let p=generateLayout({});let x={pointId:'P01',photo:'data:image/png;base64,AAAA',review:'complete'};assert.throws(()=>recordInspection(p,x));p=recordInspection(p,{...x,confirmed:true});assert.equal(progress(p).complete,1);p=recordInspection(p,{...x,pointId:'P02',review:'mismatch',confirmed:true});assert.equal(progress(p).mismatch,1);assert.equal(progress({...p,revision:2}).pending,6)})
import {compareHistograms} from '../public/inspection.mjs';test('local visible color change flag',()=>{let a=Array(64).fill(0),b=Array(64).fill(0);a[0]=100;b[63]=100;assert.equal(compareHistograms(a,b).flag,true);assert.equal(compareHistograms(a,a).flag,false)})

import fs from 'node:fs'
import {imageFeatures,compareImages,pointReference} from '../public/inspection.mjs'
const fixture=JSON.parse(fs.readFileSync(new URL('fixtures/inspection-screen.json',import.meta.url)))
const pixels=Buffer.from(fixture.reference,'base64')
const reference=imageFeatures(pixels)
test('missing entire LED screen is flagged despite small full-frame change',()=>{
 const missing=imageFeatures(Buffer.from(fixture.missing,'base64'))
 const result=compareImages(reference,missing)
 assert(result.difference<.1)
 assert(result.region>=.015)
 assert.equal(result.flag,true)
 assert.equal(compareImages(missing,reference).flag,true)
 // Legacy 4×4 descriptors from existing projects still work.
 const {luma,...legacy}=reference
 assert.equal(compareImages(legacy,missing).flag,true)
})
test('identical photo, slight exposure and one-pixel shift avoid false alarms',()=>{
 assert.equal(compareImages(reference,reference).flag,false)
 const brighter=Buffer.from(pixels.map((n,i)=>i%4===3?n:Math.min(255,n+12)))
 assert.equal(compareImages(reference,imageFeatures(brighter)).flag,false)
 const shifted=Buffer.alloc(pixels.length)
 for(let y=0;y<32;y++)for(let x=0;x<32;x++){
  const source=(y*32+Math.max(0,x-1))*4
  pixels.copy(shifted,(y*32+x)*4,source,source+4)
 }
 assert.equal(compareImages(reference,imageFeatures(shifted)).flag,false)
})
test('reference expires when the point layout revision changes',()=>{
 const project={revision:2,references:{P01:{...reference,revision:2},P02:{...reference,revision:1},P03:reference}}
 assert(pointReference(project,'P01'))
 assert.equal(pointReference(project,'P02'),null)
 assert(pointReference(project,'P03'))
})
