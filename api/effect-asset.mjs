// Retrieve a generated image from the configured model's observed Alibaba OSS
// delivery host when browser cross-origin access is unavailable.
export default async function handler(req,res){
  if(req.method!=='POST'){res.statusCode=405;res.end();return}
  try{
    const data=typeof req.body==='string'?JSON.parse(req.body):req.body;
    const url=new URL(data?.url);
    if(url.protocol!=='https:'||url.username||url.password||url.port||!/^dashscope-[a-z0-9-]+\.oss(?:-[a-z0-9-]+)?\.aliyuncs\.com$/i.test(url.hostname))throw Error('不支持此图片来源');
    const image=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(25000)});
    const type=image.headers.get('content-type')?.split(';')[0];
    if(!image.ok||!['image/png','image/jpeg','image/webp'].includes(type))throw Error('无法读取模型原图');
    const limit=8*1024*1024;
    if(Number(image.headers.get('content-length'))>limit)throw Error('效果图文件过大');
    const parts=[];let size=0;
    for await(const part of image.body){size+=part.byteLength;if(size>limit)throw Error('效果图文件过大');parts.push(Buffer.from(part))}
    res.setHeader('Content-Type',type);res.setHeader('Cache-Control','no-store');res.end(Buffer.concat(parts));
  }catch{res.statusCode=422;res.end('无法获取原始效果图')}
}
