export async function requestEffectImage(args,onProgress){
  const response=await fetch('/api/effect-image',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(args)});
  if(!response.ok)throw Error('效果图服务请求失败（HTTP '+response.status+'）');
  if(!response.body)throw Error('效果图服务未返回数据');
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let pending='',result;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      pending+=decoder.decode(value,{stream:true});
      const lines=pending.split('\n');pending=lines.pop();
      for(const line of lines){
        if(!line.trim())continue;
        const event=JSON.parse(line);
        if(event.type==='progress')onProgress(event.elapsed);
        if(event.type==='error')throw Error(event.message);
        if(event.type==='result')result=event.result;
      }
    }
  }finally{reader.releaseLock()}
  if(!result)throw Error('生成连接提前中断，请重新生成。');
  return result;
}
