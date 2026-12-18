// The app draws activity-specific, dimensioned geometric previews directly
// from the validated MCP geometry. No remote model or rendering service needed.
export function drawEventEffect(svg, project, geometry) {
  const ns='http://www.w3.org/2000/svg'
  const projectPoint=(x,y,z=0)=>[(x-y)*.866,(x+y)*.5-z]
  const polygon=(points,fill,stroke='#ffffff',width=20)=>{
    const node=document.createElementNS(ns,'polygon')
    node.setAttribute('points',points.map(p=>projectPoint(...p).join(',')).join(' '))
    node.setAttribute('fill',fill)
    node.setAttribute('stroke',stroke)
    node.setAttribute('stroke-width',width)
    node.setAttribute('stroke-linejoin','round')
    svg.append(node)
  }
  function block(x,y,w,d,h,colors) {
    const a=[x,y,0],b=[x+w,y,0],c=[x+w,y+d,0],d0=[x,y+d,0]
    const at=[x,y,h],bt=[x+w,y,h],ct=[x+w,y+d,h],dt=[x,y+d,h]
    polygon([b,c,ct,bt],colors[1])
    polygon([c,d0,dt,ct],colors[2])
    polygon([at,bt,ct,dt],colors[0])
  }
  const width=project.width,depth=project.depth
  const maxHeight=Math.max(500,...geometry.map(item=>item.height))
  const span=(width+depth)*.866
  const margin=Math.max(450,span*.027)
  const left=-depth*.866-margin,right=width*.866+margin,top=-maxHeight-margin
  const footer=Math.max(1500,span*.103)
  const bottom=(width+depth)*.5+footer
  svg.replaceChildren()
  svg.setAttribute('viewBox',[left,top,right-left,bottom-top].join(' '))
  svg.setAttribute('xmlns',ns)
  svg.setAttribute('role','img')
  svg.setAttribute('aria-label','活动三维空间示意图')
  const backdrop=document.createElementNS(ns,'rect')
  for(const [key,value] of Object.entries({x:left,y:top,width:right-left,height:bottom-top,fill:'#f3f6fb'}))
    backdrop.setAttribute(key,value)
  svg.append(backdrop)
  block(0,0,width,depth,0,['#ffffff','#e0e7f2','#d9e3f2'])
  polygon([[0,0],[width,0],[width,depth],[0,depth]],'#f7f9fc','#b4c7e2',40)
  const palettes={
    STG:['#91aef6','#5b7fdd','#7195e9'],
    LED:['#3c5ba6','#21417e','#2e4e94'],
    CHR:['#d9b583','#b48b53','#c29a60'],
    TAB:['#e6af78','#b8834f','#ca9563'],
    BAN:['#f5c58a','#c79159','#d7a168'],
    LGT:['#b6c0d4','#737f95','#929db1'],
    BOO:['#8ccabd','#4c9c8c','#69b4a3'],
    SOF:['#b5c4e2','#8096bb','#98afd4'],
    BEN:['#d8bf9f','#ab8d69','#bc9e78']
  }
  const objects=[]
  for(const item of geometry){
    const {x,y,w,d,height,sku,count}=item
    const color=palettes[sku]||palettes.LGT
    if(sku==='CHR'&&count<=200){
      const cols=Math.min(count,Math.ceil(Math.sqrt(count*w/d)))
      const rows=Math.ceil(count/cols), dx=w/cols,dy=d/rows
      for(let i=0;i<count;i++){
        const cw=Math.min(dx*.58,600),cd=Math.min(dy*.60,600)
        objects.push({x:x+(i%cols)*dx+(dx-cw)/2,y:y+Math.floor(i/cols)*dy+(dy-cd)/2,w:cw,d:cd,h:height,color})
      }
    } else objects.push({x,y,w,d,h:height,color})
  }
  for(const o of project.venue?.obstacles||[]) objects.push({...o,h:1000,color:palettes.LGT})
  objects.sort((a,b)=>(a.x+a.y+a.w+a.d)-(b.x+b.y+b.w+b.d))
  for(const item of objects) block(item.x,item.y,item.w,item.d,item.h,item.color)
  const label=(value,dy,size,fill)=>{
    const t=document.createElementNS(ns,'text')
    t.setAttribute('x',left+margin)
    t.setAttribute('y',bottom-dy)
    t.setAttribute('font-size',size)
    t.setAttribute('font-family','sans-serif')
    t.setAttribute('fill',fill)
    if(value.length*size>span) {t.setAttribute('textLength',span);t.setAttribute('lengthAdjust','spacingAndGlyphs')}
    t.textContent=value
    svg.append(t)
  }
  const size=Math.max(280,span/31)
  label(project.name.length>36?project.name.slice(0,36)+'…':project.name,footer*.49,size,'#182642')
  label('示意 · 非实景　｜　'+width/1000+' × '+depth/1000+' 米',footer*.12,size*.82,'#526783')
}
