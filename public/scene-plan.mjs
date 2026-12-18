import {previewGeometry} from './layout.mjs';
import {assetDefaults,allowedAssets} from './model-catalog.mjs';
export {assetDefaults,allowedAssets} from './model-catalog.mjs';
export function scenePlan(p,assets=[]){const out=[];for(const o of previewGeometry(p)){
 const eligible=allowedAssets(o.sku,assets),asset=eligible.find(a=>a.id===(o.assetId||assetDefaults[o.sku]));
 if(o.sku==='CHR'){const cols=Math.max(1,Math.min(o.count,Math.ceil(Math.sqrt(o.count*o.w/o.d)))),rows=Math.ceil(o.count/cols),cw=o.w/cols,cd=o.d/rows;
 for(let i=0;i<o.count;i++)out.push({id:o.id,index:i,sku:o.sku,x:o.x+(i%cols)*cw+cw*.17,y:o.y+Math.floor(i/cols)*cd+cd*.2,w:cw*.66,d:cd*.6,height:o.height,color:o.color,assetId:asset?.id??null});
 }else out.push({...o,index:0,assetId:asset?.id??null});
}return out}

