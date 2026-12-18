export function recordInspection(p,{pointId,photo,review,notes='',confirmed=false}){if(!confirmed)throw Error('请确认记录');if(!p.points.some(o=>o.id===pointId))throw Error('未知点位');if(!['complete','mismatch','missing','pending'].includes(review))throw Error('状态无效');if(typeof photo!=='string'||!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo)||photo.length>1500000)throw Error('需要内部照片（JPEG/PNG/WebP，≤1 MB）');if(typeof notes!=='string'||notes.length>500)throw Error('备注无效');return {...p,checks:{...p.checks,[pointId]:{photo,review,notes,revision:p.revision,time:new Date().toISOString()}}}}
export function progress(p){let rows=p.points.map(o=>{let c=p.checks?.[o.id];return {id:o.id,sku:o.sku,review:c?.revision===p.revision?c.review:'pending',notes:c?.notes||''}});return {rows,total:rows.length,complete:rows.filter(r=>r.review==='complete').length,mismatch:rows.filter(r=>r.review==='mismatch').length,missing:rows.filter(r=>r.review==='missing').length,pending:rows.filter(r=>r.review==='pending').length}}

// Coarse on-device colour-distribution comparison; a flag is not a construction verdict.
export function compareHistograms(a,b){if(!Array.isArray(a)||!Array.isArray(b)||a.length!==64||b.length!==64||a.some(x=>!Number.isFinite(x)||x<0)||b.some(x=>!Number.isFinite(x)||x<0))throw Error('无效图像特征');let sa=a.reduce((x,y)=>x+y,0),sb=b.reduce((x,y)=>x+y,0);if(!sa||!sb)throw Error('空图像特征');let difference=a.reduce((n,x,i)=>n+Math.abs(x/sa-b[i]/sb),0)/2;return {difference,flag:difference>=0.65}}

// Same-view, on-device image comparison. Spatial descriptors detect rearrangement
// even when two photos have the same global colour histogram.
export function imageFeatures(rgba,w=32,h=32){
 if(w!==32||h!==32||rgba?.length!==w*h*4)throw Error('需要32×32图像特征');
 const hist=Array(64).fill(0),tiles=Array.from({length:16},()=>[0,0,0]);let mean=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=(y*w+x)*4,r=rgba[i],g=rgba[i+1],b=rgba[i+2],t=tiles[(y>>3)*4+(x>>3)];hist[(r>>6)*16+(g>>6)*4+(b>>6)]++;t[0]+=r/64;t[1]+=g/64;t[2]+=b/64;mean+=(r+g+b)/(3*w*h)}
 return {hist,tiles,mean}
}
export function compareImages(a,b){if(Array.isArray(a))return {...compareHistograms(a,b.hist),spatial:null};let color=compareHistograms(a.hist,b.hist).difference;if(a.tiles?.length!==16||b.tiles?.length!==16)throw Error('图像空间特征无效');let spatial=a.tiles.reduce((sum,t,i)=>sum+t.reduce((s,n,j)=>s+Math.abs((n-a.mean)-(b.tiles[i][j]-b.mean)),0),0)/(16*3*255);return {difference:color,spatial,flag:color>=.65||spatial>=.22}}
