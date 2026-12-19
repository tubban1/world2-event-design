export function config(){
  const {LLM_BASE_URL,LLM_API_KEY,LLM_MODEL,IMAGE_GEN_MODEL}=process.env;
  if(!LLM_BASE_URL||!LLM_API_KEY||!LLM_MODEL)throw Error('服务端模型尚未配置');
  return {base:LLM_BASE_URL.replace(/\\/g,'').replace(/\/$/,''),key:LLM_API_KEY,model:LLM_MODEL,imageModel:IMAGE_GEN_MODEL};
}
export async function modelRequest(path,body,timeout=65000){
  const c=config();
  const r=await fetch(c.base+path,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+c.key},body:JSON.stringify(body),signal:AbortSignal.timeout(timeout)});
  let result;
  try{result=await r.json()}catch{throw Error('模型服务返回无效响应（HTTP '+r.status+'）')}
  if(!r.ok||result.error)throw Error('模型服务请求失败（HTTP '+r.status+'）');
  return result;
}
export function imageInput(value){
  if(value===undefined||value==='')return null;
  if(typeof value!=='string'||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)||value.length>1600000)
    throw Error('请提供 1.2 MB 以内的 PNG/JPEG/WebP 图片');
  return value;
}
export function parseJson(text){
  if(typeof text!=='string')throw Error('模型未返回方案');
  const cleaned=text.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
  try{return JSON.parse(cleaned)}catch{const start=cleaned.indexOf('{'),end=cleaned.lastIndexOf('}');if(start<0||end<start)throw Error('模型输出不是有效 JSON');return JSON.parse(cleaned.slice(start,end+1))}
}

export async function askJson(system,prompt,images=[]){
  const c=config();
  const user=images.length?[{type:'text',text:prompt},...images.map(image=>({type:'image_url',image_url:{url:imageInput(image)}}))]:prompt;
  const messages=[{role:'system',content:system},{role:'user',content:user}];
  let last='模型未返回有效 JSON';
  for(let attempt=0;attempt<2;attempt++){
    const response=await modelRequest('/chat/completions',{model:c.model,messages,temperature:0,max_tokens:6500,response_format:{type:'json_object'}},65000);
    const text=response.choices?.[0]?.message?.content;
    try{return parseJson(text)}catch(e){last=e.message;}
    messages.push({role:'assistant',content:text||'{}'},{role:'user',content:'请修正格式，只返回完整有效 JSON。'});
  }
  throw Error('模型提取失败：'+last);
}
export async function askVision(prompt,images){
  const c=config();
  const response=await modelRequest('/chat/completions',{model:c.model,messages:[{role:'user',content:[{type:'text',text:prompt},...images.map(image=>({type:'image_url',image_url:{url:imageInput(image)}}))]}],max_tokens:3000,temperature:0},55000);
  const content=response.choices?.[0]?.message?.content;
  if(!content)throw Error('模型未返回有效图片观察');
  return content;
}
export async function makeAiImage(prompt){
  const c=config();if(!c.imageModel)throw Error('服务端图片模型尚未配置');
  const result=await modelRequest('/images/generations',{model:c.imageModel,prompt,size:'1024x1024',n:1},105000);
  const image=result.data?.[0];
  if(image?.b64_json&&image.b64_json.length<=2000000)return {image:'data:image/png;base64,'+image.b64_json,model:c.imageModel};
  if(typeof image?.url==='string'&&/^https:\/\//.test(image.url))return {image:image.url,model:c.imageModel};
  throw Error('图片模型未返回可用图片');
}

export async function editAiImage(prompt,reference){
  const c=config();
  if(!c.imageModel)throw Error('服务端图片模型尚未配置');
  if(typeof reference!=='string'||!reference.startsWith('https://event.world2.co/api/plan-image?spec='))throw Error('缺少有效的实时平面图地址');
  const input=reference;
  const result=await modelRequest('/images/edits',{model:c.imageModel,prompt,
    images:[{image_url:input}],size:'1024x1024',n:1},170000);
  const image=result.data?.[0];
  if(image?.b64_json&&image.b64_json.length<=2000000)return {image:'data:image/png;base64,'+image.b64_json,model:c.imageModel};
  if(typeof image?.url==='string'&&/^https:\/\//.test(image.url))return {image:image.url,model:c.imageModel};
  throw Error('参考图生成模型未返回可用图片');
}
