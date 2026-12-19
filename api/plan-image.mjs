import {planReference} from './plan-reference.mjs';
import {validateLayout} from '../public/layout.mjs';
import {catalog} from '../public/core.mjs';

export default function handler(req,res){
  if(req.method!=='GET'){res.statusCode=405;res.end();return}
  try{
    const spec=new URL(req.url,'http://localhost').searchParams.get('spec');
    if(!spec||spec.length>12000)throw Error('invalid spec');
    const [width,depth,rows,obstacles,entry]=JSON.parse(Buffer.from(spec,'base64url').toString('utf8'));
    if(!Array.isArray(rows)||rows.length>200||!Array.isArray(obstacles)||obstacles.length>40)throw Error('invalid geometry');
    const project={width,depth,tax:0,prices:catalog,points:rows.map(([sku,x,y,w,d,count],i)=>({id:'P'+i,sku,x,y,w,d,count})),venue:{obstacles:obstacles.map(([x,y,w,d],i)=>({id:'O'+i,x,y,w,d}))},...(entry?{flow:{entry:{x:entry[0],y:entry[1]}}}:{})};
    if(entry&&(!Array.isArray(entry)||entry.length!==2||!entry.every(Number.isSafeInteger)))throw Error('invalid entry');
    const errors=validateLayout(project);
    if(errors.length)throw Error('invalid layout');
    const bytes=Buffer.from(planReference(project).split(',')[1],'base64');
    res.setHeader('Content-Type','image/png');
    res.setHeader('Cache-Control','public, max-age=300');
    res.end(bytes);
  }catch{
    res.statusCode=400;
    res.end('Invalid plan reference');
  }
}
