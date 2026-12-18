import {previewGeometry} from './layout.mjs';
export const assetFamilies={CHR:['chair','armchair','bench','sofa'],TAB:['bar_table','coffee_table','checkout_counter'],BAN:['banner','balloon']};
export const assetDefaults={CHR:'chair_folding_d5d347daf45dc658',TAB:'checkout_counter_staff_return_43f1eea1088b8f92',BAN:'banner_bunting_0d8b521d52a7b684'};
export function allowedAssets(sku,assets){return assets.filter(a=>assetFamilies[sku]?.includes(a.family))}
export function scenePlan(p,assets=[]){const out=[];for(const o of previewGeometry(p)){
 const eligible=allowedAssets(o.sku,assets),asset=eligible.find(a=>a.id===(o.assetId||assetDefaults[o.sku]));
 if(o.sku==='CHR'){const cols=Math.max(1,Math.min(o.count,Math.ceil(Math.sqrt(o.count*o.w/o.d)))),rows=Math.ceil(o.count/cols),cw=o.w/cols,cd=o.d/rows;
 for(let i=0;i<o.count;i++)out.push({id:o.id,index:i,sku:o.sku,x:o.x+(i%cols)*cw+cw*.17,y:o.y+Math.floor(i/cols)*cd+cd*.2,w:cw*.66,d:cd*.6,height:o.height,color:o.color,assetId:asset?.id??null});
 }else out.push({...o,index:0,assetId:asset?.id??null});
}return out}

