import {generateEffectImage} from './design-model.mjs';

// Send progress throughout the long image-model request, so the browser and
// intermediate proxies receive data while the provider is generating.
export default async function handler(req,res){
  if(req.method!=='POST'){res.statusCode=405;res.end();return}
  let args;
  try{args=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!args?.project)throw Error('缺少项目')}
  catch{res.statusCode=400;res.end('Invalid request');return}
  res.setHeader('Content-Type','application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control','no-store, no-transform');
  const send=value=>{if(!res.destroyed&&!res.writableEnded)res.write(JSON.stringify(value)+'\n')};
  const start=Date.now();
  send({type:'progress',elapsed:0});
  const timer=setInterval(()=>send({type:'progress',elapsed:Math.round((Date.now()-start)/1000)}),5000);
  try{send({type:'result',result:await generateEffectImage(args.project,{prompt:args.prompt,referenceImage:args.referenceImage})})}
  catch(error){send({type:'error',message:error.name==='TimeoutError'?'图片模型生成超时，请重新生成。':error.message})}
  finally{clearInterval(timer);if(!res.destroyed)res.end()}
}
