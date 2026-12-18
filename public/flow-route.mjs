// Find a walkable centerline on a bounded grid, with clearance from point rectangles.
export function flowRoute(project) {
  const {width,depth}=project;
  const step=Math.max(200,Math.ceil(Math.max(width,depth)/110/50)*50);
  const nx=Math.floor(width/step),ny=Math.floor(depth/step),clearance=350;
  const occupied=[...project.points,...(project.venue?.obstacles||[])];
  const center=i=>({x:(i%nx+.5)*step,y:(Math.floor(i/nx)+.5)*step});
  const blocked=Array.from({length:nx*ny},(_,i)=>{
    const {x,y}=center(i);
    return x<clearance||y<clearance||x>width-clearance||y>depth-clearance||
      occupied.some(o=>x>o.x-clearance&&x<o.x+o.w+clearance&&y>o.y-clearance&&y<o.y+o.d+clearance);
  });
  const nearest=target=>{
    let best=-1,distance=Infinity;
    blocked.forEach((b,i)=>{
      if(b)return;
      const p=center(i),d=(p.x-target.x)**2+(p.y-target.y)**2;
      if(d<distance){best=i;distance=d}
    });
    return best;
  };
  const stage=project.points.find(p=>p.sku==='STG')||project.points.find(p=>p.sku==='BOO');
  const entry=project.flow?.entry||{x:width/2,y:depth-500};
  const target=stage?{x:stage.x+stage.w/2,y:stage.y+stage.d+1000}:{x:width/2,y:depth/3};
  const start=nearest(entry),goal=nearest(target);
  if(start<0||goal<0)return {points:[],length:0,reason:'可通行区域不足'};
  const entryCell=center(start);
  if(Math.hypot(entryCell.x-entry.x,entryCell.y-entry.y)>Math.max(1000,step*2))return {points:[],length:0,reason:'入口附近缺少可通行空间'};
  const prev=new Int32Array(nx*ny).fill(-1),queue=[start];prev[start]=start;
  for(let at=0;at<queue.length&&prev[goal]<0;at++){
    const i=queue[at],x=i%nx,y=Math.floor(i/nx);
    for(const j of [x>0?i-1:-1,x<nx-1?i+1:-1,y>0?i-nx:-1,y<ny-1?i+nx:-1]){
      if(j<0||blocked[j]||prev[j]>=0)continue;
      prev[j]=i;queue.push(j);
    }
  }
  if(prev[goal]<0)return {points:[],length:0,reason:'入口与主要活动区没有连续通道'};
  const path=[]; for(let i=goal;;i=prev[i]){path.push(center(i));if(i===start)break}
  path.reverse();
  const points=path.filter((p,i)=>i===0||i===path.length-1||
    (p.x-path[i-1].x)!==(path[i+1].x-p.x)||(p.y-path[i-1].y)!==(path[i+1].y-p.y));
  return {points,length:Math.round((path.length-1)*step/100)/10,reason:'',entry:center(start),destination:center(goal)};
}
