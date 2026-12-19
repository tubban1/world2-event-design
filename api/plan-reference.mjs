import {deflateSync} from 'node:zlib';
import {palette} from '../public/layout.mjs';
import {flowRoute} from '../public/flow-route.mjs';

function referenceDimensions(project){
  const scale=900/Math.max(project.width,project.depth),pad=36;
  return {scale,pad,width:Math.round(project.width*scale)+pad*2,height:Math.round(project.depth*scale)+pad*2};
}

// Match the entire reference canvas, including its margins. Keep the longest
// edge below the previous 1024 px setting and align sizes to 16 px.
export function effectImageSize(project){
  const {width,height}=referenceDimensions(project);
  const scale=896/Math.max(width,height);
  const dimension=value=>Math.max(16,Math.round(value*scale/16)*16);
  return `${dimension(width)}x${dimension(height)}`;
}

// Server-side raster reference for MCP clients that only submit a project.
// The browser sends its actual rendered SVG as PNG instead.
export function planReference(project){
  const {width,depth}=project;
  const {scale,pad,width:w,height:h}=referenceDimensions(project);
  const pixels=Buffer.alloc(w*h*3,244);
  const set=(x,y,color)=>{
    if(x<0||y<0||x>=w||y>=h)return;
    const i=(y*w+x)*3;pixels[i]=color[0];pixels[i+1]=color[1];pixels[i+2]=color[2];
  };
  const rect=(x,y,a,b,color)=>{
    const x0=Math.max(0,Math.floor(x)),y0=Math.max(0,Math.floor(y));
    for(let j=y0;j<Math.min(h,Math.ceil(y+b));j++)for(let i=x0;i<Math.min(w,Math.ceil(x+a));i++)set(i,j,color);
  };
  const color=hex=>[parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)];
  rect(pad-2,pad-2,width*scale+4,depth*scale+4,[92,115,151]);
  rect(pad,pad,width*scale,depth*scale,[255,255,255]);
  for(const point of [...(project.venue?.obstacles||[]),...project.points]){
    const x=pad+point.x*scale,y=pad+point.y*scale,a=point.w*scale,b=point.d*scale;
    rect(x,y,a,b,color(palette[point.sku]||'#858d9b'));
    if(point.sku==='CHR'){
      const cols=Math.min(point.count,Math.ceil(Math.sqrt(point.count*point.w/point.d))),rows=Math.ceil(point.count/cols);
      const radius=Math.max(1,Math.min(a/cols,b/rows)*.18);
      for(let i=0;i<point.count;i++)rect(x+(i%cols+.5)*a/cols-radius,y+(Math.floor(i/cols)+.5)*b/rows-radius,radius*2,radius*2,[163,114,53]);
    }
  }
  const route=flowRoute(project).points;
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)*scale));
    for(let j=0;j<=steps;j++){
      const t=j/steps;
      rect(pad+(a.x+(b.x-a.x)*t)*scale-1,pad+(a.y+(b.y-a.y)*t)*scale-1,3,3,[8,125,102]);
    }
  }
  const crc32=bytes=>{
    let crc=0xffffffff;
    for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=crc&1?(crc>>>1)^0xedb88320:crc>>>1;}
    return (crc^0xffffffff)>>>0;
  };
  const chunk=(type,data)=>{
    const header=Buffer.alloc(8);header.writeUInt32BE(data.length,0);header.write(type,4);
    const crc=Buffer.alloc(4);crc.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type),data])));
    return Buffer.concat([header,data,crc]);
  };
  const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=2;
  const raw=Buffer.alloc((w*3+1)*h);
  for(let y=0;y<h;y++)pixels.copy(raw,y*(w*3+1)+1,y*w*3,(y+1)*w*3);
  return 'data:image/png;base64,'+Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]).toString('base64');
}

// The gateway accepts HTTPS image URLs. A stateless compact project geometry
// URL lets it fetch the reference without uploading or persisting the project.
export function encodePlanSpec(project){
  const points=project.points.map(p=>[p.sku,p.x,p.y,p.w,p.d,p.count]);
  const obstacles=(project.venue?.obstacles||[]).map(o=>[o.x,o.y,o.w,o.d]);
  const entry=project.flow?.entry?[project.flow.entry.x,project.flow.entry.y]:null;
  return Buffer.from(JSON.stringify([project.width,project.depth,points,obstacles,entry])).toString('base64url');
}
