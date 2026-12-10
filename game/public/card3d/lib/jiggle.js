// 胸部晃動：頂點著色器裡讓胸部表面依彈簧位移變形（中心動最多、邊緣幾乎不動）
// 範圍參數可在「調整範圍」模式裡用點選與滑桿修改，存在 localStorage。
import * as THREE from 'three';
const KEY0='sgl-jiggle-v2';
// ✅ Jay 2026-12-10 自己調好的範圍
const DEF0={b:[{c:[-0.05,0.555,0.257],rx:0.175,ry:0.17,d:0.25},{c:[0.1,0.555,0.227],rx:0.115,ry:0.145,d:0.23}],max:0.085,k:225,damp:3.7,soft:0.9};
export function createJiggle(root,{camera,dom,controls,key,def}){
 const KEY=key||KEY0,DEF=def||DEF0;   // 換角色時傳自己的範圍與儲存名稱
 let P=JSON.parse(JSON.stringify(DEF));
 try{const s=JSON.parse(localStorage.getItem(KEY));if(s&&s.b&&s.b.length===2)P=Object.assign(P,s)}catch(e){}
 const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(P))}catch(e){}};
 const U={uQ:{value:new THREE.Matrix4()},uQi:{value:new THREE.Matrix4()},
  uC0:{value:new THREE.Vector3()},uC1:{value:new THREE.Vector3()},uR0:{value:new THREE.Vector3()},uR1:{value:new THREE.Vector3()},
  uO0:{value:new THREE.Vector3()},uO1:{value:new THREE.Vector3()},uSoft:{value:1.6},uShow:{value:0},uSel:{value:0}};
 const sync=()=>{P.b.forEach((b,i)=>{U['uC'+i].value.fromArray(b.c);U['uR'+i].value.set(b.rx,b.ry,b.d)});U.uSoft.value=P.soft};sync();
 const patch=m=>{m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,U);
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform mat4 uQ,uQi;uniform vec3 uC0,uC1,uR0,uR1,uO0,uO1;uniform float uSoft;varying vec2 vJW;\nfloat jw(vec3 p,vec3 c,vec3 r){vec2 e=(p.xy-c.xy)/r.xy;float w=1.-smoothstep(0.,1.,length(e));w=pow(w,uSoft);return w*clamp((p.z-(c.z-r.z))/r.z,0.,1.);}')
   .replace('#include <begin_vertex>','#include <begin_vertex>\n{vec3 p=(uQ*vec4(transformed,1.)).xyz;float w0=jw(p,uC0,uR0),w1=jw(p,uC1,uR1);vJW=vec2(w0,w1);p+=uO0*w0+uO1*w1;transformed=(uQi*vec4(p,1.)).xyz;}');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uShow,uSel;varying vec2 vJW;')
   .replace('#include <dithering_fragment>','#include <dithering_fragment>\nif(uShow>0.5){float a=uSel<0.5?vJW.x:vJW.y,b=uSel<0.5?vJW.y:vJW.x;gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.,.15,.25),clamp(a,0.,1.)*.75);gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.2,.6,1.),clamp(b,0.,1.)*.45);}')};
  m.customProgramCacheKey=()=>'jiggle';m.needsUpdate=true};
 let mesh=null;
 root.updateMatrixWorld(true);
 root.traverse(o=>{if(o.isMesh){mesh=o;o.updateMatrix();
  // 有骨架的模型：頂點到模型座標的換算藏在骨頭的反綁定矩陣裡（壓縮後還含量化的縮放），要在還沒擺姿勢前用骨頭算出來
  if(o.isSkinnedMesh)U.uQ.value.copy(root.matrixWorld).invert().multiply(o.skeleton.bones[0].matrixWorld).multiply(o.skeleton.boneInverses[0]);else U.uQ.value.copy(o.matrix);
  U.uQi.value.copy(U.uQ.value).invert();o.frustumCulled=false}});
 const pos=[new THREE.Vector3(),new THREE.Vector3()],vel=[new THREE.Vector3(),new THREE.Vector3()],tgt=[new THREE.Vector3(),new THREE.Vector3()];
 const S={amp:1,t:0,edit:false,sel:0};
 const impulse=(i,v)=>{const a=S.amp*P.max/0.06;vel[i].addScaledVector(v,a);vel[1-i].addScaledVector(v,a*0.5)};
 const shake=()=>{impulse(0,new THREE.Vector3(0.08,0.62,0.08));setTimeout(()=>impulse(1,new THREE.Vector3(-0.07,0.52,0.06)),70)};
 const C=i=>U['uC'+i].value;
 const ray=new THREE.Vector3(),rc=new THREE.Raycaster(),ndc=new THREE.Vector2();
 const hit=e=>{const r=dom.getBoundingClientRect();let best=-1,bd=1e9;
  const fwd=new THREE.Vector3();camera.getWorldDirection(fwd);if(fwd.z>-0.15)return null;
  [0,1].forEach(i=>{const c=C(i);ray.copy(c).project(camera);const x=(ray.x+1)/2*r.width+r.left,y=(1-ray.y)/2*r.height+r.top;
   const px=Math.max(P.b[i].rx,P.b[i].ry)/(2*camera.position.distanceTo(c)*Math.tan(camera.fov*Math.PI/360))*r.height;
   const d=Math.hypot(e.clientX-x,e.clientY-y);if(d<px*1.1&&d<bd){bd=d;best=i}});
  return best<0?null:best};
 let drag=null,down=null;
 dom.addEventListener('pointerdown',e=>{
  if(S.edit){down={x:e.clientX,y:e.clientY,id:e.pointerId};return}
  const i=hit(e);if(i===null)return;e.stopImmediatePropagation();controls.enabled=false;
  drag={i,x:e.clientX,y:e.clientY,id:e.pointerId,moved:false};dom.setPointerCapture(e.pointerId)},{capture:true});
 dom.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const r=dom.getBoundingClientRect();
  const wpp=2*camera.position.distanceTo(C(drag.i))*Math.tan(camera.fov*Math.PI/360)/r.height;
  const dx=(e.clientX-drag.x)*wpp,dy=-(e.clientY-drag.y)*wpp;if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4)drag.moved=true;
  const right=new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,0),up=new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,1);
  const m=P.max*S.amp,v=right.multiplyScalar(dx*0.6).addScaledVector(up,dy*0.6);if(v.length()>m)v.setLength(m);tgt[drag.i].copy(v);tgt[1-drag.i].copy(v).multiplyScalar(0.35)});
 const end=e=>{
  if(down&&e.pointerId===down.id){const moved=Math.hypot(e.clientX-down.x,e.clientY-down.y)>6;down=null;if(!moved&&S.edit)place(e);return}
  if(!drag||e.pointerId!==drag.id)return;if(!drag.moved)impulse(drag.i,new THREE.Vector3(0,0.6,0.08));
  tgt[0].set(0,0,0);tgt[1].set(0,0,0);drag=null;controls.enabled=true};
 dom.addEventListener('pointerup',end);dom.addEventListener('pointercancel',end);
 // 調整模式：點模型表面 → 把目前選的那一邊中心移到那裡
 const place=e=>{if(!mesh)return;const r=dom.getBoundingClientRect();ndc.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
  rc.setFromCamera(ndc,camera);const h=rc.intersectObject(mesh,false)[0];if(!h)return;
  pos[0].set(0,0,0);pos[1].set(0,0,0);P.b[S.sel].c=[h.point.x,h.point.y,h.point.z];sync();save();S.onChange&&S.onChange()};
 let lastAz=null,lastEl=0;
 const update=dt=>{dt=Math.min(dt,1/30);S.t+=dt;
  const rel=camera.position.clone().sub(controls.target),az=Math.atan2(rel.x,rel.z),el=Math.asin(THREE.MathUtils.clamp(rel.y/rel.length(),-1,1));
  if(lastAz!==null&&!drag&&dt>0){let da=az-lastAz;if(da>Math.PI)da-=2*Math.PI;if(da<-Math.PI)da+=2*Math.PI;
   const k=THREE.MathUtils.clamp(da/dt,-6,6)*0.05*S.amp,ke=THREE.MathUtils.clamp((el-lastEl)/dt,-6,6)*0.05*S.amp;
   for(const v of vel){v.x+=k*dt*8;v.y+=ke*dt*8}}lastAz=az;lastEl=el;
  const m=P.max*S.amp*1.15;
  for(let i=0;i<2;i++){const breathe=Math.sin(S.t*1.9+i*0.35)*(S.breathe||0.005)*S.amp;
   const a=tgt[i].clone().setY(tgt[i].y+breathe).sub(pos[i]).multiplyScalar(P.k).addScaledVector(vel[i],-P.damp);
   vel[i].addScaledVector(a,dt);pos[i].addScaledVector(vel[i],dt);if(pos[i].length()>m)pos[i].setLength(m)}
  U.uO0.value.copy(pos[0]);U.uO1.value.copy(pos[1])};
 const setEdit=on=>{S.edit=on;U.uShow.value=on?1:0};
 const select=i=>{S.sel=i;U.uSel.value=i};
 const reset=()=>{P=JSON.parse(JSON.stringify(DEF));sync();save()};
 const push=v=>{const a=S.amp*P.max/0.06;vel[0].addScaledVector(v,a);vel[1].addScaledVector(v,a*0.9)};
 const kick=v=>{impulse(0,v);impulse(1,v.clone().multiplyScalar(0.8))};
 return {patch,update,shake,kick,push,S,get P(){return P},sync,save,setEdit,select,reset};
}
