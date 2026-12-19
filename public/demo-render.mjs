// Shared, dependency-free renderer for the web demo and the native MCP App.
// It receives a frozen input/result structure; it never simulates an Agent call.
export function renderDemo(data,{origin='',live=false}={}){
  const esc=v=>String(v??'').replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));
  const link=p=>esc(origin+p);
  const money=n=>'¥'+(n/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const tax=n=>(n/100)+'%';
  const state={complete:'完成',mismatch:'不符',missing:'缺项',pending:'待验收'};
  const materialNames={'Foam board':'泡沫板',Vinyl:'乙烯基材料',Paper:'纸张',Fabric:'布料',PVC:'聚氯乙烯板'};
  const material=v=>materialNames[v]||v;
  const names={STG:'舞台',LED:'背景屏',CHR:'观众席',TAB:'签到台',BAN:'导视牌',LGT:'灯光架',SOF:'接待沙发',BEN:'休息长凳',BOO:'展位'};
  const table=(head,rows)=>`<div class="table-wrap"><table><thead><tr>${head.map(x=>'<th>'+esc(x)+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
  const details=(title,body,open=false)=>`<details ${open?'open':''}><summary>${esc(title)}</summary>${body}</details>`;
  const asset=(a)=>`<figure><a href="${link(a.path)}" target="_blank" rel="noopener"><img src="${link(a.path)}" alt="${esc(a.title)}" loading="lazy"></a><figcaption><span>${esc(a.title)}</span><a href="${link(a.path)}" download>下载</a></figcaption></figure>`;
  const download=(path,text)=>`<a class="download" href="${link(path)}" download>${esc(text)}</a>`;
  const pointTable=points=>table(['点位','物料','X','Y','宽','深','数量'],points.map(p=>[p.id,names[p.sku]||p.sku,p.x,p.y,p.w,p.d,p.count]));
  const quoteRows=rows=>table(['点位 / 物料','规格 mm','材质','数量','单价','小计'],rows.map(r=>[r.id+' '+r.name,r.spec,r.material,r.quantity+' '+r.unit,money(r.price),money(r.amount)]));
  const prices=rows=>table(['编号','物料','材质','单位','单价'],rows.map(r=>[r.id,r.name,r.material,r.unit,money(r.price)]));
  const metrics=items=>`<div class="metrics">${items.map(([k,v])=>'<div><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>').join('')}</div>`;
  const totals=q=>metrics([['未税',money(q.subtotal)],['税额 '+tax(q.taxRate),money(q.tax)],['含税',money(q.total)]])+`<p class="uppercase">大写 ${esc(q.upper)}</p>`;
  const panel=(title,body)=>`<section class="demo-block"><h3>${esc(title)}</h3>${body}</section>`;
  const {input,output,order}=data;
  let inputs='',outputs='';
  if(order===26){
    inputs=input.venues.map(v=>panel(v.name,
      metrics([['尺寸',v.width+' × '+v.depth+' mm'],['面积',v.area+' ㎡'],['税率',tax(v.tax)]])+
      '<p class="small">需求 '+esc(v.brief)+' · 空场，无固定障碍；尺寸以平面图为准</p><div class="images">'+v.assets.map(asset).join('')+'</div>'
    )).join('')+panel('固定价格表',details('查看全部 9 项价格',prices(input.prices)));
    outputs=output.cases.map(c=>panel(c.name,
      metrics([['点位数',c.points.length],['含税报价',money(c.quote.total)],['几何校验',c.validationErrors.length?'有错误':'0 处错误']])+
      '<div class="images">'+c.assets.map(asset).join('')+'</div>'+
      details('点位与尺寸（毫米）',pointTable(c.points),true)+details('物料清单及报价明细',quoteRows(c.quote.rows)+totals(c.quote),true)
    )).join('')+panel('设计师调整 · A 场 P03',
      '<p>座位由 30 改为 25，场地坐标和尺寸保持一致。</p>'+metrics([['修改后座位',output.edit.seats],['新含税价格',money(output.edit.after)],['价格变化',money(output.edit.difference)]]));
  }else if(order===27){
    const c=input.candidate;
    inputs=panel('A 场固定清单与计价规则',metrics([['点位',input.points.length],['座位',60],['税率',tax(input.tax)]])+
      details('原始点位（毫米）',pointTable(input.points),true)+details('固定价格表',prices(input.prices))+
      download('/demo-assets/quote-input.json','下载原始输入 JSON'))+
      panel('待审校报价（含预置错误）',quoteRows(c.rows)+totals(c));
    const val=(item,value)=>item.unit==='分'?money(value):String(value)+(item.unit?' '+item.unit:'');
    outputs=panel('精确报价',totals(output.quote)+quoteRows(output.quote.rows))+
      panel('错漏核对',metrics([['错误数',output.detected+' / 5']])+table(['点位','检查项','错误值','正确值'],output.details.map(x=>[x.pointId,x.field,val(x,x.candidate),val(x,x.correct)])));
  }else if(order===28){
    inputs=panel('三维几何参考图',asset(input.reference))+
      panel('固定几何差异测试图', '<div class="images three">'+input.cases.map(c=>asset({...c.photo,title:c.pointId+' · '+c.label})).join('')+'</div><p class="small">此组为同类三维几何图像的算法回归样本。效果图与摄影式现场照片的真实模型对比请使用第28题智能体网页。人工确认结果已内置。</p>');
    const p=output.progress;
    outputs=panel('图像差异分析',table(['点位','色彩差异','空间差异','连续区域','局部变化密度','系统提示','预置人工确认'],output.comparisons.map(c=>[c.pointId,c.colorPercent+'%',c.spatialPercent+'%',c.regionPercent+'%',c.localPercent+'%',c.suggestion,state[c.confirmedReview]]))+
      '<p class="small">局部变化密度为差异最集中的 12×12 像素窗口占比；系统提示须结合人工复核。</p>')+
      panel('施工进度',metrics([['完成',p.complete+' / '+p.total],['不符',p.mismatch],['缺项',p.missing],['待验收',p.pending]])+
      table(['点位','物料','状态'],p.rows.map(r=>[r.id,names[r.sku]||r.sku,state[r.review]])));
  }else{
    inputs=panel('十项矢量设计稿与尺寸表','<div class="print-grid">'+input.specs.map(s=>asset({path:'/demo-assets/print-'+s.id+'.svg',title:s.id+' · '+s.design})).join('')+'</div>'+
      table(['编号','文字','成品尺寸 mm','出血 mm','材质'],input.specs.map(s=>[s.id,s.design,s.width+' × '+s.height,s.bleed,material(s.material)]))+
      download('/demo-assets/print-specs.json','下载尺寸与设计参数'))+
      panel('分辨率测试',asset(input.asset)+table(['用例','成品尺寸 mm','出血 mm'],input.dpiTests.map((s,i)=>[i===0?'应拒绝':'应通过',s.width+' × '+s.height,s.bleed])));
    outputs=panel('打印生产文件',metrics([['成品 PDF',output.manifest.length+' 份'],['四边出血','3 mm'],['打包格式','ZIP']])+
      (live?'<button type="button" id="download-demo-zip" class="primary">下载本次生成的十份 PDF</button>':download('/demo-assets/order-29-output.zip','下载标准输出 ZIP'))+
      table(['文件','成品尺寸 mm','出血 mm','材质','分辨率'],output.manifest.map(m=>[m.filename,m.width+' × '+m.height,m.bleed,material(m.material),'矢量稿'])))+
      panel('位图预检',`<p class="error-text">低分辨率：${esc(output.dpi.rejection)}</p><p>合格样例：${esc(output.dpi.accepted.resolution)}，通过预检。</p>`);
  }
  return `<div class="demo-columns"><div class="column"><div class="column-title"><span>输入</span><h2>固定输入模板</h2></div>${inputs}</div><div class="column"><div class="column-title"><span>输出</span><h2>${live?'本次实际输出':'精确标准输出'}</h2></div>${outputs}</div></div>`;
}
