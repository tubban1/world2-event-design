export function recordInspection(p,{pointId,photo,review,notes='',confirmed=false}){if(!confirmed)throw Error('请确认记录');if(!p.points.some(o=>o.id===pointId))throw Error('未知点位');if(!['complete','mismatch','missing','pending'].includes(review))throw Error('状态无效');if(typeof photo!=='string'||!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo)||photo.length>1500000)throw Error('需要内部照片（JPEG/PNG/WebP，≤1 MB）');if(typeof notes!=='string'||notes.length>500)throw Error('备注无效');return {...p,checks:{...p.checks,[pointId]:{photo,review,notes,revision:p.revision,time:new Date().toISOString()}}}}
export function progress(p){let rows=p.points.map(o=>{let c=p.checks?.[o.id];return {id:o.id,sku:o.sku,review:c?.revision===p.revision?c.review:'pending',notes:c?.notes||''}});return {rows,total:rows.length,complete:rows.filter(r=>r.review==='complete').length,mismatch:rows.filter(r=>r.review==='mismatch').length,missing:rows.filter(r=>r.review==='missing').length,pending:rows.filter(r=>r.review==='pending').length}}

// Coarse on-device colour-distribution comparison; a flag is not a construction verdict.
export function compareHistograms(a,b){if(!Array.isArray(a)||!Array.isArray(b)||a.length!==64||b.length!==64||a.some(x=>!Number.isFinite(x)||x<0)||b.some(x=>!Number.isFinite(x)||x<0))throw Error('无效图像特征');let sa=a.reduce((x,y)=>x+y,0),sb=b.reduce((x,y)=>x+y,0);if(!sa||!sb)throw Error('空图像特征');let difference=a.reduce((n,x,i)=>n+Math.abs(x/sa-b[i]/sb),0)/2;return {difference,flag:difference>=0.65}}

// Same-view photos are compared locally. Retain a compact luminance map
// so a small, contiguous missing object cannot be hidden by a full-frame average.
export function imageFeatures(rgba,w=32,h=32) {
  if(w!==32 || h!==32 || rgba?.length!==w*h*4) throw Error('需要32×32图像特征');
  const hist=Array(64).fill(0), tiles=Array.from({length:16},()=>[0,0,0]);
  const luminance=[];
  let mean=0;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const i=(y*w+x)*4, r=rgba[i],g=rgba[i+1],b=rgba[i+2];
    const tile=tiles[(y>>3)*4+(x>>3)];
    hist[(r>>6)*16+(g>>6)*4+(b>>6)]++;
    tile[0]+=r/64;tile[1]+=g/64;tile[2]+=b/64;
    mean+=(r+g+b)/(3*w*h);
    luminance.push(Math.round(.2126*r+.7152*g+.0722*b));
  }
  return {hist,tiles,mean,luma:btoa(String.fromCharCode(...luminance))};
}

export function compareImages(a,b) {
  if(Array.isArray(a)) return {...compareHistograms(a,b.hist),spatial:null,region:null,localRegion:null};
  const color=compareHistograms(a.hist,b.hist).difference;
  if(a.tiles?.length!==16 || b.tiles?.length!==16) throw Error('图像空间特征无效');
  const tileDifferences=a.tiles.map((tile,i)=>tile.reduce((sum,n,j)=>
    sum+Math.abs((n-a.mean)-(b.tiles[i][j]-b.mean)),0)/(3*255));
  const spatial=tileDifferences.reduce((sum,n)=>sum+n,0)/16;
  // Existing saved references may only have a 4×4 grid. Adjacent high-change
  // tiles provide a conservative fallback until the user replaces the reference.
  if(!a.luma || !b.luma) {
    const adjacent=tileDifferences.some((n,i)=>n>=.16 && [
      i%4>0?i-1:-1,i%4<3?i+1:-1,i-4,i+4
    ].some(j=>j>=0 && j<16 && tileDifferences[j]>=.10));
    return {difference:color,spatial,region:null,localRegion:null,flag:color>=.65||spatial>=.22||adjacent};
  }
  const before=Array.from(atob(a.luma),c=>c.charCodeAt(0));
  const after=Array.from(atob(b.luma),c=>c.charCodeAt(0));
  if(before.length!==1024 || after.length!==1024) throw Error('图像局部特征无效');
  // Compensate a uniform exposure change and tolerate a one-pixel shift
  // at the feature resolution. Keep only strong, connected changes.
  const shifts=before.map((n,i)=>after[i]-n).sort((x,y)=>x-y);
  const exposure=(shifts[511]+shifts[512])/2;
  const adjusted=after.map(n=>Math.max(0,Math.min(255,n-exposure)));
  function nearbyDistance(value, other, x, y) {
    let min=255;
    for(let row=Math.max(0,y-1);row<=Math.min(31,y+1);row++)
      for(let col=Math.max(0,x-1);col<=Math.min(31,x+1);col++)
        min=Math.min(min,Math.abs(value-other[row*32+col]));
    return min;
  }
  const changed=before.map((n,i)=>{
    const x=i%32,y=i>>5;
    return nearbyDistance(n,adjusted,x,y)>=45 ||
      nearbyDistance(adjusted[i],before,x,y)>=45;
  });
  // Several separated small objects (for example a block of seats) can
  // disappear together without forming one continuous silhouette.
  const sums=Array.from({length:33},()=>Array(33).fill(0));
  for(let y=0;y<32;y++)for(let x=0;x<32;x++)
    sums[y+1][x+1]=Number(changed[y*32+x])+sums[y][x+1]+sums[y+1][x]-sums[y][x];
  let localCount=0;
  for(let y=0;y<=20;y++)for(let x=0;x<=20;x++)
    localCount=Math.max(localCount,sums[y+12][x+12]-sums[y][x+12]-sums[y+12][x]+sums[y][x]);
  const localRegion=localCount/144;
  let largest=0;
  for(let i=0;i<changed.length;i++){
    if(!changed[i]) continue;
    const queue=[i];
    changed[i]=false;
    for(let at=0;at<queue.length;at++){
      const n=queue[at],x=n%32,y=n>>5;
      for(const next of [x>0?n-1:-1,x<31?n+1:-1,y>0?n-32:-1,y<31?n+32:-1]){
        if(next<0 || !changed[next]) continue;
        changed[next]=false;
        queue.push(next);
      }
    }
    largest=Math.max(largest,queue.length);
  }
  const region=largest/1024;
  const globalChange=color>=.65 && (spatial>=.045 || Math.abs(exposure)>=65);
  return {difference:color,spatial,region,localRegion,flag:globalChange||spatial>=.22||region>=.015||localCount>=24};
}

export function comparisonText(diff) {
  const percent=n=>Math.round(n*100)+'%';
  return '色彩差异 '+percent(diff.difference)+' · 空间差异 '+
    (diff.spatial===null?'未计算':percent(diff.spatial))+
    (diff.region===null?'':' · 连续变化区域 '+percent(diff.region))+
    (diff.localRegion==null?'':' · 局部变化密度 '+percent(diff.localRegion))+
    (diff.flag?' · 明显差异，建议标为不符':' · 未发现明显图像差异，仍需人工核对');
}

// References captured with newer versions belong to one layout revision.
// Legacy projects remain readable and can replace their reference at any time.
export function pointReference(project,pointId) {
  const ref=project.references?.[pointId];
  return ref && (ref.revision===undefined || ref.revision===project.revision) ? ref : null;
}
