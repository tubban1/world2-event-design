import {agentPrompt,demoNames} from './demo-cases.mjs';
import {renderDemo} from './demo-render.mjs';

const el=id=>document.getElementById(id);
const options=[26,27,28,29];
const data=await fetch('/demo-assets/demo-expected.json').then(r=>{
  if(!r.ok)throw Error('无法加载演示模板');
  return r.json();
});
const nav=el('orders');
for(const order of options){
  const button=document.createElement('button');
  button.type='button';
  button.setAttribute('role','tab');
  button.dataset.order=order;
  const number=document.createElement('span');
  number.textContent=order;
  button.append(number,demoNames[order]);
  button.onclick=()=>{location.hash=order;show(order)};
  nav.append(button);
}
let active=26;
function show(order){
  active=options.includes(Number(order))?Number(order):26;
  for(const button of nav.querySelectorAll('button'))button.setAttribute('aria-selected',String(Number(button.dataset.order)===active));
  el('prompt-title').textContent='第 '+active+' 题 · Agent 提示词';
  el('prompt').textContent=agentPrompt(active);
  el('result').innerHTML=renderDemo(data[active]);
}
show(location.hash.slice(1));
window.addEventListener('hashchange',()=>show(location.hash.slice(1)));
let timer;
el('copy').onclick=async()=>{
  clearTimeout(timer);
  const notice=el('notice');
  try{
    await navigator.clipboard.writeText(agentPrompt(active));
    notice.textContent='已复制第 '+active+' 题提示词';
  }catch{
    const range=document.createRange();
    range.selectNodeContents(el('prompt'));
    getSelection().removeAllRanges();getSelection().addRange(range);
    notice.textContent='已选中提示词，请手动复制';
  }
  timer=setTimeout(()=>notice.textContent='',2300);
};
