import fs from 'node:fs/promises';
import {venueCases} from '../public/demo-cases.mjs';
import {generateLayout,palette,label} from '../public/layout.mjs';
const dir='public/demo-assets';
const escape=value=>String(value).replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));
for(const venue of venueCases){
  const key=venue.key.toLowerCase();
  const {width,depth}=venue;
  const project=generateLayout(venue);
  const scale=Math.min(760/width,460/depth);
  const w=width*scale,d=depth*scale;
  const x=(900-w)/2,y=115;
  const frame=content=>`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="660" viewBox="0 0 900 660">
<rect width="900" height="660" rx="12" fill="#f4f7fc"/>
<g font-family="Arial, PingFang SC, Microsoft YaHei, sans-serif" fill="#173055">
<text x="40" y="44" font-size="23" font-weight="bold">${escape(venue.name)}</text>
<text x="40" y="70" font-size="14">虚构场地 · 比例尺寸图 · 单位毫米</text>
<rect x="${x}" y="${y}" width="${w}" height="${d}" fill="#fff" stroke="#476181" stroke-width="2"/>
<path d="M${x} ${y-18}H${x+w} M${x} ${y-25}v14 M${x+w} ${y-25}v14" stroke="#476181" fill="none" stroke-width="1.4"/>
<text x="450" y="${y-28}" font-size="16" text-anchor="middle">${width} mm</text>
<path d="M${x-20} ${y}v${d} M${x-27} ${y}h14 M${x-27} ${y+d}h14" stroke="#476181" fill="none" stroke-width="1.4"/>
<text x="${x-33}" y="${y+d/2}" font-size="16" text-anchor="middle" transform="rotate(-90 ${x-33} ${y+d/2})">${depth} mm</text>
<text x="${x}" y="${y-5}" font-size="11">原点 (0,0)</text>
${content}
<text x="40" y="626" font-size="15">正视平面 · 向右为 X，向下为 Y · ${width*depth/1e6} ㎡</text>
</g></svg>`;
  await fs.writeFile(dir+'/venue-'+key+'-plan.svg',frame(`<text x="450" y="${y+d/2}" font-size="24" text-anchor="middle" fill="#7d8ea7">空场 · 无固定障碍</text>`));
  let points='';
  for(const p of project.points){
    const px=x+p.x*scale,py=y+p.y*scale,pw=p.w*scale,pd=p.d*scale;
    points+=`<rect x="${px}" y="${py}" width="${pw}" height="${pd}" fill="${palette[p.sku]}" stroke="#223a60" stroke-width="1.3"/>
    <text x="${px+pw/2}" y="${py+pd/2}" dominant-baseline="central" text-anchor="middle" font-size="${Math.max(8,Math.min(15,pd*.65,pw/7))}" fill="${p.sku==='LED'?'#fff':'#142642'}">${p.id} ${label(p)}</text>`;
  }
  await fs.writeFile(dir+'/venue-'+key+'-layout.svg',frame(points));
  const raw=await fs.readFile(dir+'/venue-'+key+'-effect.png');
  await fs.writeFile(dir+'/venue-'+key+'-effect.svg',`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="596" viewBox="0 0 720 596"><image href="data:image/png;base64,${raw.toString('base64')}" width="720" height="540"/><rect y="540" width="720" height="56" fill="#ecf1f7"/><g font-family="Arial, sans-serif" fill="#122647"><text x="16" y="562" font-size="18" font-weight="bold">${escape(venue.name)}</text><text x="16" y="583" font-size="15">示意 · 非实景 | ${width} × ${depth} mm</text></g></svg>`);
}

import {printSpecs} from '../public/demo-cases.mjs';
const colors=['rgb(6%,18%,24%)','rgb(15%,25%,18%)','rgb(28%,16%,19%)'];
for(const s of printSpecs){
  const {width:w,height:h,design,variant,id}=s;
  const size=Math.min(Math.min(w,h)*.16,w*.58/Math.max(1,design.length));
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${colors[variant%3]}"/><rect x="${w*.72}" y="${h*.2}" width="${w*.28}" height="${h*.62}" fill="rgb(86%,65%,35%)"/><text x="${w*.08}" y="${h*.48}" font-family="Helvetica,Arial,sans-serif" font-weight="bold" font-size="${size}" fill="white">${escape(design)}</text></svg>`;
  await fs.writeFile(dir+'/print-'+id+'.svg',svg);
}
await fs.writeFile(dir+'/print-specs.json',JSON.stringify(printSpecs,null,2));
