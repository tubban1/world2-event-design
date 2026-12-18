import fs from 'node:fs';
import {renderDemo} from '../public/demo-render.mjs';
import {DEMO_BASE} from '../public/demo-cases.mjs';
const css=fs.readFileSync(new URL('../public/demo.css',import.meta.url),'utf8');
export const demoUri='ui://event/order-demo.html';
export const demoMeta={ui:{csp:{resourceDomains:[DEMO_BASE]}}};
export const demoApp=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SAIG 固定演示</title><style>${css}
body{background:white}main{padding:16px;max-width:1400px}h1{font-size:24px}header{margin-bottom:18px}
@media(max-width:1000px){main{padding:12px}}
</style></head><body><main><header><div><div class="brand"><span class="logo">W</span>World2 Event</div><h1 id="title">正在接收 Agent 演示结果</h1><p id="version" class="subhead"></p></div></header><div id="result"></div><div class="notice">全部为虚构固定案例，演示未写入云端。数值来自本次工具实际计算。</div></main><script>
const renderDemo=${renderDemo.toString()};
let zipUrl;
const send=(method,params,id)=>parent.postMessage({jsonrpc:'2.0',method,params,...(id?{id}:{})},'*');
window.addEventListener('message',e=>{
  if(e.source!==parent)return;
  const message=e.data;
  if(message?.id===1&&message.result){
    send('ui/notifications/initialized',{});
    new ResizeObserver(()=>send('ui/notifications/size-changed',{height:document.body.offsetHeight,width:document.documentElement.clientWidth})).observe(document.body);
  }
  if(message?.method!=='ui/notifications/tool-result')return;
  const output=message.params?.structuredContent;
  if(!output||message.params.isError){document.getElementById('title').textContent='未收到有效演示结果';return}
  document.getElementById('title').textContent='第 '+output.order+' 题 · '+output.title;
  document.getElementById('version').textContent='固定模板 '+output.version+' · 本次实际运行';
  document.getElementById('result').innerHTML=renderDemo(output,{origin:'${DEMO_BASE}',live:true});
  if(zipUrl){URL.revokeObjectURL(zipUrl);zipUrl=undefined}
  const button=document.getElementById('download-demo-zip');
  if(button&&output.output.zipBase64){
    const bytes=Uint8Array.from(atob(output.output.zipBase64),c=>c.charCodeAt(0));
    zipUrl=URL.createObjectURL(new Blob([bytes],{type:'application/zip'}));
    button.onclick=()=>{const link=document.createElement('a');link.href=zipUrl;link.download=output.output.filename;link.click()};
  }
});
send('ui/initialize',{appInfo:{name:'SAIG 活动演示',version:'1.0.0'},appCapabilities:{},protocolVersion:'2026-01-26'},1);
</script></body></html>`;
