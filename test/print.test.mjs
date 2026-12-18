import test from 'node:test';import assert from 'node:assert/strict';import {makePDF,printSamples} from '../public/print.mjs';test('ten valid trim/bleed boxes and filenames',()=>{for(const s of printSamples){let p=makePDF(s);assert.equal(p.filename,s.id+'.pdf');let b=k=>p.pdf.match(new RegExp('/'+k+' \\[([^\\]]+)\\]'))[1].split(' ').map(Number);let t=b('TrimBox'),a=b('BleedBox');assert.ok(Math.abs((t[2]-t[0])*25.4/72-s.width)<.001);assert.ok(Math.abs((t[3]-t[1])*25.4/72-s.height)<.001);assert.ok(Math.abs((t[0]-a[0])*25.4/72-s.bleed)<.001);assert.ok(p.pdf.includes('vector artwork'))}});test('reject traversal',()=>assert.throws(()=>makePDF({...printSamples[0],id:'../x'})))

test('vector text preserves printable punctuation and rejects illegibly long designs',()=>{
 const spec={id:'TXT-01',width:200,height:100,bleed:3,material:'PVC',design:'CHECK (IN) / A\\B',variant:-1}
 const {pdf}=makePDF(spec)
 assert(pdf.includes('(CHECK \\(IN\\) / A\\\\B) Tj'))
 assert(!pdf.includes('undefined rg'))
 assert.throws(()=>makePDF({...spec,design:'A'.repeat(500)}),/文字过长/)
})
