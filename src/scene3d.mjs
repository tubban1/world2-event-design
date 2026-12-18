import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {scenePlan,allowedAssets,assetDefaults} from '../public/scene-plan.mjs';
import manifest from '../public/catalog/interior-assets.json';
export const modelOptions=sku=>allowedAssets(sku);
export {assetDefaults};
const cache=new Map(),loader=new GLTFLoader();
function loadAsset(id){if(!cache.has(id)){const a=manifest.assets.find(x=>x.id===id);if(!a)return Promise.reject(Error('未知模型'));cache.set(id,loader.loadAsync(a.public_url).then(g=>g.scene));cache.get(id).catch(()=>cache.delete(id))}return cache.get(id)}
const m=v=>v/1000;
export function mountScene(root,p,{onSelect=()=>{}}={}){
 let disposed=false,frame,renderer;
 const status=root.querySelector('[data-scene-status]'),host=root.querySelector('[data-scene-canvas]');const plan=scenePlan(p,manifest.assets);
 try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});}catch(e){status.textContent='WebGL 不可用，请使用上方平面示意图';return ()=>{}}
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setClearColor(0xe5e9e5);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;host.append(renderer.domElement);renderer.domElement.setAttribute('aria-label','可旋转活动三维场景');
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(38,1,.1,300),controls=new OrbitControls(camera,renderer.domElement);const W=m(p.width),D=m(p.depth),radius=Math.max(W,D);camera.position.set(W*.9+3,radius*.85+3,D*1.15+3);controls.target.set(W/2,0,D/2);controls.enableDamping=true;controls.maxPolarAngle=Math.PI/2-.03;controls.minDistance=2;controls.maxDistance=radius*4;controls.update();
 scene.add(new THREE.HemisphereLight(0xffffff,0x6c7267,2.2));let light=new THREE.DirectionalLight(0xfff2df,3);light.position.set(-W/2,radius*1.8,D);light.castShadow=true;light.shadow.mapSize.set(1024,1024);light.shadow.camera.left=-radius;light.shadow.camera.right=radius;light.shadow.camera.top=radius;light.shadow.camera.bottom=-radius;light.shadow.camera.far=radius*5;light.target.position.set(W/2,0,D/2);scene.add(light,light.target);
 const ownGeo=[],ownMat=[],mk=(w,h,d,color)=>{let g=new THREE.BoxGeometry(w,h,d),mat=new THREE.MeshStandardMaterial({color,roughness:.75});ownGeo.push(g);ownMat.push(mat);return new THREE.Mesh(g,mat)};
 let floor=mk(W,.1,D,0xd4d8cf);floor.position.set(W/2,-.06,D/2);floor.receiveShadow=true;scene.add(floor);for(const a of p.venue?.obstacles||[]){let column=mk(m(a.w),3,m(a.d),0x777c80);column.position.set(m(a.x+a.w/2),1.5,m(a.y+a.d/2));column.castShadow=true;scene.add(column)}
 const groups=new Map();let loaded=0,failed=0;const total=plan.filter(o=>o.assetId).length;function report(){status.textContent=total?'真实 GLB 实例 '+loaded+'/'+total+(failed?' · '+failed+' 加载失败，显示尺寸代理':'')+(loaded+failed<total?' · 加载中':''):'当前为参数化几何';root.dataset.gltfLoaded=String(loaded);root.dataset.gltfFailed=String(failed);root.dataset.gltfTotal=String(total)}
 for(const o of plan){let group=new THREE.Group();group.userData.pointId=o.id;group.position.set(m(o.x+o.w/2),0,m(o.y+o.d/2));scene.add(group);if(!groups.has(o.id))groups.set(o.id,[]);groups.get(o.id).push(group);
 let w=m(o.w),h=m(o.height),d=m(o.d),proxy=new THREE.Group();const part=(aw,ah,ad,x,y,z,color)=>{const mesh=mk(aw,ah,ad,color);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;proxy.add(mesh)};
 if(o.sku==='STG'){part(w,h*.82,d,0,h*.41,0,0x383b3c);part(w,h*.18,d,0,h*.91,0,0x9aa2a4);for(let i=1;i<4;i++)part(.018,h*.04,d*.997,-w/2+w*i/4,h*.982,0,0xb8c3c5)}
 else if(o.sku==='LED'){part(w,h,d,0,h/2,0,0x151d26);part(w*.98,h*.96,Math.min(.018,d*.15),0,h/2,d/2-.01,0x254e70);for(let i=1;i<4;i++)part(.008,h*.95,.008,-w/2+w*i/4,h/2,d/2-.002,0x38658c)}
 else if(o.sku==='BOO'){part(w,.08,d,0,.04,0,0x9aa3a1);part(w,h,.09,0,h/2,-d/2+.045,0x416d70);for(let x of [-w/2+.04,w/2-.04]){part(.08,h,d,x,h/2,0,0xd1d9d8)}part(w,.3,.1,0,h-.15,d/2-.05,0x24474f);part(w*.45,.85,d*.3,0,.425,d*.12,0xe1d6bf)}else if(o.sku==='LGT'){const r=Math.min(w,d,.12),span=Math.max(r,w-r);for(let x of [-span/2,span/2]){part(r,h,r,x,h/2,0,0x9ea7ac);part(r*1.5,.06,d,x,.03,0,0x5a6066)}part(w,r,r,0,h-r/2,0,0x9ea7ac);for(let i=0;i<3;i++)part(Math.min(w/5,.24),.22,Math.min(d,.24),-w*.28+i*w*.28,h-r-.11,0,0x252b2d)}
 else part(w,h,d,0,h/2,0,o.color);group.add(proxy);
 if(o.assetId)loadAsset(o.assetId).then(source=>{if(disposed)return;let clone=source.clone(true),box=new THREE.Box3().setFromObject(clone),size=box.getSize(new THREE.Vector3());if(!size.x||!size.y||!size.z)throw Error('空模型');const sx=m(o.w)/size.x,sy=m(o.height)/size.y,sz=m(o.d)/size.z,scale=Math.min(sx,sy,sz);clone.scale.multiplyScalar(scale);box.setFromObject(clone);const center=box.getCenter(new THREE.Vector3());clone.position.add(new THREE.Vector3(-center.x,-box.min.y,-center.z));clone.traverse(n=>{if(n.isMesh){n.castShadow=true;n.receiveShadow=true}});group.remove(proxy);group.add(clone);loaded++;report()}).catch(()=>{if(!disposed){failed++;report()}});
 }report();
 const resize=()=>{let w=Math.max(host.clientWidth,1),h=Math.max(host.clientHeight,1);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()};const observer=new ResizeObserver(resize);observer.observe(host);resize();
 const ray=new THREE.Raycaster(),pos=new THREE.Vector2();let start;renderer.domElement.addEventListener('pointerdown',e=>start=[e.clientX,e.clientY]);renderer.domElement.addEventListener('pointerup',e=>{if(!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)return;let r=renderer.domElement.getBoundingClientRect();pos.set(2*(e.clientX-r.left)/r.width-1,-2*(e.clientY-r.top)/r.height+1);ray.setFromCamera(pos,camera);for(const hit of ray.intersectObjects([...groups.values()].flat(),true)){let n=hit.object;while(n&&!n.userData.pointId)n=n.parent;if(n){onSelect(n.userData.pointId);break}}});
 const tick=()=>{if(disposed)return;controls.update();renderer.render(scene,camera);frame=requestAnimationFrame(tick)};tick();
 return ()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();controls.dispose();for(const v of ownGeo)v.dispose();for(const v of ownMat)v.dispose();renderer.dispose();renderer.domElement.remove()};
}

