import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {generateLayout} from '../public/layout.mjs';
import {venueCases} from '../public/demo-cases.mjs';
const {chromium}=await import('playwright-core').catch(()=>import('../../world2-visual/node_modules/playwright-core/index.mjs'));
const port=4199, url='http://127.0.0.1:'+port, dir='public/demo-assets';
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)},stdio:'ignore'});
let browser;
try {
  for(let i=0;i<60;i++){
    if(await fetch(url+'/health').then(r=>r.ok).catch(()=>false))break;
    await new Promise(r=>setTimeout(r,150));
  }
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--enable-webgl','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1440,height:1100},deviceScaleFactor:1});
  await page.goto(url+'/workspace.html?view=layout');
  await fs.mkdir(dir,{recursive:true});
  async function render(project,file){
    await page.evaluate(project=>localStorage.setItem('event-project',JSON.stringify(project)),project);
    await page.reload();
    await page.waitForFunction(()=>{
      const el=document.querySelector('#scene3d');
      return el && el.dataset.gltfTotal!==undefined && el.dataset.gltfLoaded===el.dataset.gltfTotal && el.dataset.gltfFailed==='0';
    },{},{timeout:60000});
    // Make reference and simulated photos use exactly the same camera and pixel dimensions.
    await page.evaluate(()=>{
      const root=document.querySelector('#scene3d'),host=root.querySelector('[data-scene-canvas]');
      document.body.replaceChildren(root);
      Object.assign(document.body.style,{display:'block',margin:'0',background:'white'});
      Object.assign(root.style,{width:'720px',maxWidth:'none',overflow:'visible',margin:'0'});
      Object.assign(host.style,{width:'720px',height:'540px',maxWidth:'none',overflow:'visible'});
    });
    await page.waitForFunction(()=>document.querySelector('#scene3d canvas')?.width===720);
    await page.waitForTimeout(300);
    return page.locator('#scene3d canvas').screenshot({path:dir+'/'+file});
  }
  for(const venue of venueCases) {
    const {key,...args}=venue, project=generateLayout(args);
    await render({...project,points:[]},'venue-'+key.toLowerCase()+'-empty.png');
    const reference=await render(project,'venue-'+key.toLowerCase()+'-effect.png');
    if(key==='A'){
      await fs.writeFile(dir+'/inspection-reference.png',reference);
      await fs.writeFile(dir+'/inspection-complete.png',reference);
      await render({...project,points:project.points.filter(p=>p.id!=='P02')},'inspection-mismatch.png');
      await render({...project,points:project.points.filter(p=>p.id!=='P04')},'inspection-missing.png');
    }
    console.log('Rendered',key,project.points.length);
  }
  const fixture={};
  for(const key of ['reference','complete','mismatch','missing']){
    const data=await fs.readFile(dir+'/inspection-'+key+'.png');
    // The same browser resampling used by the live inspection app.
    const rgba=await page.evaluate(async encoded=>{
      const image=new Image();image.src='data:image/png;base64,'+encoded;await image.decode();
      const c=document.createElement('canvas');c.width=c.height=32;const ctx=c.getContext('2d');
      ctx.drawImage(image,0,0,32,32);return Array.from(ctx.getImageData(0,0,32,32).data);
    },data.toString('base64'));
    fixture[key]={rgba:Buffer.from(rgba).toString('base64'),photo:'data:image/png;base64,'+data.toString('base64')};
  }
  await fs.writeFile('api/demo-photos.json',JSON.stringify(fixture));
  // Exact 400x400-pixel source referenced by the print DPI example.
  const jpeg=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=400;const ctx=c.getContext('2d');ctx.fillStyle='#18394e';ctx.fillRect(0,0,400,400);ctx.fillStyle='#ffd17d';ctx.fillRect(40,40,320,320);ctx.fillStyle='#18394e';ctx.font='bold 48px sans-serif';ctx.textAlign='center';ctx.fillText('DEMO',200,220);return c.toDataURL('image/jpeg',.93)});
  await fs.writeFile(dir+'/print-dpi-sample.jpg',Buffer.from(jpeg.split(',')[1],'base64'));
  await fs.writeFile('api/demo-print-image.json',JSON.stringify({image:jpeg}));
}finally{await browser?.close();server.kill()}
