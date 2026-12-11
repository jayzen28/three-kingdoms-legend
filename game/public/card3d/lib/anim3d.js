// 3D 卡：動捕動作播放（AnimationMixer）＋頭髮／裙擺彈簧骨。給有 Mixamo 骨架、帶動作片段的模型用（張郃起）。
// createAnim(root, clips, {camera, dom, isOn, staff}) → {update(dt), play(name), push(vec3), st}
import * as THREE from 'three';
export function createAnim(root,clips,O={}){
 const st={on:true,auto:true,cur:'',spring:true};
 const mixer=new THREE.AnimationMixer(root);
 const A={};
 for(const c of clips){const n=c.name.replace(/^.*\|/,'').replace(/\.\d+$/,'');
  // 彈簧骨由程式帶，不吃動作檔；縮放軌用不到
  c.tracks=c.tracks.filter(t=>!/^(hair_|skirt_)/.test(t.name)&&!/\.scale$/.test(t.name));
  A[n]=mixer.clipAction(c)}
 // 待機類（循環）與一次性動作；長杖只在握得住的動作出現
 const LOOPS=['idle','standing_relax','fold_arms'].filter(n=>A[n]);
 const ONCE=['cast_a_spell','slash','greet_01','heart_pose','agree'].filter(n=>A[n]);
 const NOSTAFF=new Set(['fold_arms','greet_01','heart_pose','agree']);
 const staff=O.staff||null;let staffK=1,staffTo=1;
 let cur=null,timer=4+Math.random()*3,loopI=0,onceI=0,busy=false;
 const go=(n,fade=.45)=>{const a=A[n];if(!a)return;const once=!LOOPS.includes(n);
  a.reset();a.setLoop(once?THREE.LoopOnce:THREE.LoopRepeat,Infinity);a.clampWhenFinished=once;a.enabled=true;a.setEffectiveWeight(1);
  if(cur&&cur!==a)a.crossFadeFrom(cur,fade,false);a.play();cur=a;st.cur=n;busy=once;staffTo=NOSTAFF.has(n)?0:1};
 mixer.addEventListener('finished',()=>{busy=false;go(LOOPS[loopI%LOOPS.length]||'idle',.5);timer=5+Math.random()*4});
 go(LOOPS[0]||Object.keys(A)[0],0);
 const play=n=>{if(A[n])go(n,.3)};
 // ---- 彈簧骨（頭髮、裙擺）：每節記住尾端的世界位置，帶慣性往「靜止方向＋重力」靠 ----
 const chains=[];const bones={};root.traverse(o=>{if(o.isBone)bones[o.name]=o});
 const byChain={};for(const n in bones){const m=n.match(/^(hair_[a-z]+|skirt_[a-z]+)(\d+)$/);if(m)(byChain[m[1]]=byChain[m[1]]||[])[+m[2]-1]=bones[n]}
 const V=()=>new THREE.Vector3(),Qn=()=>new THREE.Quaternion();
 for(const k in byChain){const bs=byChain[k].filter(Boolean),skirt=k.startsWith('skirt');
  const js=bs.map((b,i)=>{const nx=bs[i+1];const axis=nx?nx.position.clone():(i?bs[i].position.clone():new THREE.Vector3(0,.1,0));const len=axis.length();axis.normalize();
   return{b,axis,len,rest:b.quaternion.clone(),cur:V(),prev:V(),init:false}});
  chains.push({js,stiff:skirt?5.5:2.2,grav:skirt?.9:1.6,drag:skirt?.5:.32})}
 const tmp=V(),tmp2=V(),wp=V(),pq=Qn(),q=Qn(),inv=new THREE.Matrix4(),impulse=V(),DOWN=new THREE.Vector3(0,-1,0);
 const spring=dt=>{
  for(const c of chains)for(const j of c.js){const b=j.b;
   b.quaternion.copy(j.rest);b.updateMatrix();b.parent.updateWorldMatrix(true,false);b.matrixWorld.multiplyMatrices(b.parent.matrixWorld,b.matrix);
   wp.setFromMatrixPosition(b.matrixWorld);b.parent.getWorldQuaternion(pq);
   const sc=tmp2.setFromMatrixScale(b.matrixWorld).y,len=j.len*sc;
   // 靜止時尾端該在的世界方向
   tmp.copy(j.axis).applyQuaternion(j.rest).applyQuaternion(pq);
   if(!j.init){j.cur.copy(wp).addScaledVector(tmp,len);j.prev.copy(j.cur);j.init=true}
   const nx=V().copy(j.cur).addScaledVector(V().subVectors(j.cur,j.prev),1-c.drag).addScaledVector(tmp,c.stiff*dt*len*8).addScaledVector(DOWN,c.grav*dt*len*8).addScaledVector(impulse,1);
   // 長度固定
   nx.sub(wp).normalize().multiplyScalar(len).add(wp);
   // 別甩太開：跟靜止方向夾角上限
   const d=V().subVectors(nx,wp).normalize(),ang=d.angleTo(tmp),MAX=1.0;if(ang>MAX){const ax=V().crossVectors(tmp,d).normalize();d.copy(tmp).applyAxisAngle(ax,MAX);nx.copy(wp).addScaledVector(d,len)}
   j.prev.copy(j.cur);j.cur.copy(nx);
   // 轉回骨頭的本地旋轉
   inv.copy(b.matrixWorld).invert();const to=V().copy(nx).applyMatrix4(inv).normalize();
   q.setFromUnitVectors(j.axis,to);b.quaternion.copy(j.rest).multiply(q);b.updateMatrix();b.matrixWorld.multiplyMatrices(b.parent.matrixWorld,b.matrix)}
  impulse.multiplyScalar(0)};
 const push=v=>{impulse.add(v)};
 const update=dt=>{if(!st.on)return;
  if(st.auto&&!busy){timer-=dt;if(timer<=0){
   if(Math.random()<.45&&LOOPS.length>1){loopI++;go(LOOPS[loopI%LOOPS.length],.6);timer=7+Math.random()*5}
   else if(ONCE.length){go(ONCE[onceI++%ONCE.length],.35)}}}
  mixer.update(dt);
  if(staff){staffK+=(staffTo-staffK)*(1-Math.exp(-dt*9));staff.visible=staffK>.03;if(staff.material){staff.material.transparent=staffK<.99;staff.material.opacity=staffK}}
  root.updateMatrixWorld(true);if(st.spring)spring(Math.min(dt,1/30))};
 // ---- 點擊反應：頭 → 比心／打招呼；手 → 打招呼；身體 → 受擊 ----
 if(O.dom&&O.camera){const ray=new THREE.Raycaster(),nd=new THREE.Vector2();let dn=null,alt=0;
  O.dom.addEventListener('pointerdown',e=>{dn={x:e.clientX,y:e.clientY,t:performance.now()}});
  addEventListener('pointerup',e=>{if(!dn)return;const mv=Math.hypot(e.clientX-dn.x,e.clientY-dn.y),tt=performance.now()-dn.t;dn=null;if(mv>8||tt>450)return;
   const r=O.dom.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return;
   nd.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height*2-1));ray.setFromCamera(nd,O.camera);
   // 用骨頭位置判斷點到哪（蒙皮後的網格打不準）
   const pick=(n,rad)=>{const b=bones[n];if(!b)return 1e9;b.getWorldPosition(tmp);return ray.ray.distanceToPoint(tmp)/rad};
   const dHead=pick('mixamorig:Head',.09),dHand=Math.min(pick('mixamorig:LeftHand',.07),pick('mixamorig:RightHand',.07)),dBody=Math.min(pick('mixamorig:Spine1',.14),pick('mixamorig:Spine2',.14),pick('mixamorig:Hips',.14));
   const m=Math.min(dHead,dHand,dBody);if(m>1.3)return;
   if(m===dHead)play(alt++%2?'greet_01':'heart_pose');else if(m===dHand)play('greet_01');else play('hit_to_body_01')})}
 return{update,play,push,st,mixer,actions:A,bones};
}
