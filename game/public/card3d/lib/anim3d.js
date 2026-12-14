// 3D 卡：動捕動作播放（AnimationMixer）＋彈簧骨（頭髮／裙擺／袖子）＋手臂碰撞＋長杖換手。
// 給有 Mixamo 骨架、帶動作片段的模型用（張郃起）。座標：模型空間 Y 朝上、身高 1、面向 +Z。
// createAnim(root, clips, {camera, dom, staff, base, staffL, col}) → {update(dt), play(name), push(vec3), st}
import * as THREE from 'three';
const MX='mixamorig';   // GLTFLoader 會把名字裡的冒號拿掉
export function createAnim(root,clips,O={}){
 const st={on:true,auto:true,cur:'',spring:true,collide:true,breath:1,micro:1,p2d:0,wind:1,lean:0,lid:0,blush:0,chest:!O.jiggle,big:!!O.big};   // big＝自動播動捕大動作（Jay 2026-12-11：不要大動作，小動作多一點 → 預設關）
 const V=(x,y,z)=>new THREE.Vector3(x,y,z),Qn=()=>new THREE.Quaternion(),M4=()=>new THREE.Matrix4();
 const bones={};root.traverse(o=>{if(o.isBone)bones[o.name]=o});
 const B=n=>bones[MX+n];
 root.updateMatrixWorld(true);
 const armNode=B('Hips').parent;const A0inv=M4().copy(armNode.matrixWorld).invert();
 // 右手肘的關節資料（T 字原姿勢）：手肘只能繞這根軸彎，而且只能往前彎（Jay 2026-12-11：手臂反折）
 // 每節手指的彎曲軸（local）：T 字時掌心朝下，往下捲＝手指方向 × 下方
 const FAX={};for(const sd of ['Left','Right'])for(const f of ['Index','Middle','Ring','Pinky'])for(const k of [1,2,3]){const b=B(sd+'Hand'+f+k);if(!b||!b.children[0])continue;b.updateWorldMatrix(true,true);
  const p0=b.getWorldPosition(new THREE.Vector3()),p1=b.children[0].getWorldPosition(new THREE.Vector3()),d=p1.sub(p0).normalize(),ax=d.cross(new THREE.Vector3(0,-1,0));if(ax.lengthSq()<1e-8)continue;
  FAX[sd+'Hand'+f+k]=ax.normalize().applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert())}
 const P2D=O.p2d||[0,0,0,0,0];
 // 轉場開頭：把比例變成 2D 卡畫的樣子（頭大、胸大、臀腿寬、肩寬），w 從 1 回到 0 就變回 3D 原本的比例（Jay 2026-12-12：輪廓要跟 2D 一樣）
 const P2S=Object.assign({head:1,hips:1,chest:1,sh:1,leg:1},O.p2s||{});
 const p2scale=w=>{const S=Object.assign({},P2S,window.__p2s||{}),L=(v)=>1+(v-1)*w,set=(n,x,y,z)=>{const b=B(n)||bones[n];if(b)b.scale.set(x,y,z)};
  set('Head',L(S.head),L(S.head),L(S.head));
  set('Hips',L(S.hips),1,L(S.hips));set('Spine',1/L(S.hips),1,1/L(S.hips));
  set('Spine2',L(S.sh),1,1);set('Neck',1/L(S.sh),1,1);
  set('LeftUpLeg',L(S.leg),1,L(S.leg));set('RightUpLeg',L(S.leg),1,L(S.leg));
  const c=Array.isArray(S.chest)?S.chest:[S.chest,S.chest,S.chest];for(const n of ['breast_l','breast_r']){const b=bones[n];if(b)b.scale.set(L(c[0]),L(c[1]),L(c[2]))}
  const pt=window.__p2t||O.p2t||{};for(const n in pt){const b=B(n)||bones[n],v=pt[n];if(b){b.position.x+=v[0]*w;b.position.y+=v[1]*w;b.position.z+=v[2]*w}}   // 只給 MOD 清單裡的骨頭用（每格會先還原位置）
  const pb=window.__p2b||O.p2b||{};for(const n in pb){const b=B(n)||bones[n],v=pb[n];if(b)b.scale.set(L(v[0]),L(v[1]),L(v[2]))}
  for(const j of brs){if(!j.off)j.off=V();j.off.set((Math.sign(j.rest.x)*(S.cout||0)+(S.cx||0))*w,-(S.cdn||0)*w,0);j.b.position.copy(j.rest).add(j.off)}};
 const RFA0=B('RightForeArm')?B('RightForeArm').quaternion.clone():null;const RHINGE=new THREE.Vector3(0,1,0);let RHSGN=1;
 if(RFA0){const fa=B('RightForeArm'),ha=B('RightHand');fa.updateWorldMatrix(true,true);const wq=fa.getWorldQuaternion(new THREE.Quaternion());RHINGE.set(0,1,0).applyQuaternion(wq.clone().invert()).normalize();
  const z0=ha.getWorldPosition(new THREE.Vector3()).z;fa.quaternion.copy(RFA0).multiply(new THREE.Quaternion().setFromAxisAngle(RHINGE,.3));fa.updateWorldMatrix(false,true);RHSGN=ha.getWorldPosition(new THREE.Vector3()).z>z0?1:-1;fa.quaternion.copy(RFA0);fa.updateWorldMatrix(false,true)}
 // 靜止姿勢下，把「模型空間的點」換成某根骨頭的本地座標（之後骨頭怎麼動，點都跟著）
 const toLocal=(bone,p)=>p.clone().applyMatrix4(armNode.matrixWorld).applyMatrix4(M4().copy(bone.matrixWorld).invert());
 // ---------- 動作 ----------
 const mixer=new THREE.AnimationMixer(root);const A={};
 for(const c of clips){const n=c.name.replace(/^.*\|/,'').replace(/\.\d+$/,'');
  c.tracks=c.tracks.filter(t=>!/^(hair_|skirt_|sleeve_|breast_)/.test(t.name)&&!/\.scale$/.test(t.name));   // 彈簧骨由程式帶
  // 動捕會走位：水平位移只留 35%，不然會走出卡面
  for(const t of c.tracks)if(/Hips\.position$/.test(t.name)){const v=t.values,x0=v[0],z0=v[2];for(let i=0;i<v.length;i+=3){v[i]=x0+(v[i]-x0)*.35;v[i+2]=z0+(v[i+2]-z0)*.35}}
  A[n]=mixer.clipAction(c)}
 const BASE=A[O.base||'card_pose']?(O.base||'card_pose'):(A.idle?'idle':Object.keys(A)[0]);
 const ONCE=(O.once||['cast_a_spell','heart_pose','agree']).filter(n=>A[n]);
 // 長杖在哪隻手：L＝卡面姿勢（左手扛在肩後）、R＝右手握、0＝收起來、keep＝不變
 const STAFF=Object.assign({card_pose:'L',idle:'R',standing_relax:'R',cast_a_spell:0,slash:'R',hit_to_body_01:0,fold_arms:0,greet_01:0,heart_pose:0,agree:0},O.staffMode||{});
 // 動捕片段頭尾是立正站姿（Jay：立正很醜），只播中間有動作的那段
 const TRIM=Object.assign({heart_pose:[.9,4.3],agree:[1.5,3.3],cast_a_spell:[0,5.2]},O.trim||{});let trimEnd=0;
 let cur=null,timer=5+Math.random()*3,onceI=0,busy=false,holdT=0;
 const go=(n,fade=.45)=>{const a=A[n];if(!a)return;const once=n!==BASE&&n!=='fold_arms'&&n!=='idle'&&n!=='standing_relax';
  a.reset();a.time=once&&TRIM[n]?TRIM[n][0]:0;trimEnd=once&&TRIM[n]?TRIM[n][1]:0;a.setLoop(once?THREE.LoopOnce:THREE.LoopRepeat,Infinity);a.clampWhenFinished=once;a.enabled=true;a.setEffectiveWeight(1);
  if(cur&&cur!==a)a.crossFadeFrom(cur,fade,false);a.play();cur=a;st.cur=n;busy=once;holdT=(!once&&n!==BASE)?4.5:0;
  const m=STAFF[n];if(m!=='keep')staffWant=m===undefined?'R':m;staffHold=cur&&fade>0&&staffWant!==0?fade+.1:0};
 mixer.addEventListener('finished',()=>{busy=false;go(BASE,.6);timer=5+Math.random()*4});
 // ---------- 長杖：改掛在一根自己算位置的骨頭上，才能換手 ----------
 const staff=O.staff||null;let staffWant='L',staffMode='L',staffK=1,staffHold=0;const sBone=new THREE.Bone();sBone.matrixAutoUpdate=false;
 const SL=Object.assign({axis:[0.9542,0.1912,0.2299],grip:[-0.3368,0.8184,0.0074],dir:[0.5,0.86,0.1],slide:0.3,off:[0,0,0]},O.staffL||{});
 let handRest=null;const sAxis=V(...SL.axis).normalize(),sDir=V(...SL.dir).normalize(),sRot=Qn().setFromUnitVectors(sAxis,sDir);
 if(staff&&staff.isSkinnedMesh){const i=staff.skeleton.bones.indexOf(B('RightHand'));
  if(i>=0){handRest=M4().multiplyMatrices(A0inv,B('RightHand').matrixWorld);staff.skeleton.bones[i]=sBone}}
 const sM=M4(),sT=M4(),g1=V(),g2=V(),Hinv=handRest?M4().copy(handRest).invert():M4(),Wm=M4(),piv=V(),sp=V(),spu=V(),sa=V(),sb=V(),qC=Qn(),qS=Qn(),qT=Qn(),mR=M4();
 const TMIN=O.staffT?O.staffT[0]:-.539,TMAX=O.staffT?O.staffT[1]:.541;
 // 長杖碰撞：沿杖身取樣，被身體的球頂到就以握點為軸轉開（修正量做平滑，不會抖）
 const staffCollide=dt=>{Wm.multiplyMatrices(sBone.matrixWorld,Hinv);const sl=staffMode==='L'?SL.slide:0;
  piv.set(SL.grip[0]+sAxis.x*sl,SL.grip[1]+sAxis.y*sl,SL.grip[2]+sAxis.z*sl).applyMatrix4(Wm);qC.identity();
  for(let it=0;it<5;it++){let best=0,bt=0;const bpu=sb.set(0,0,0);
   for(let i=0;i<=14;i++){const tt=TMIN+(TMAX-TMIN)*i/14;if(Math.abs(tt-sl)<.07)continue;
    sp.set(SL.grip[0]+sAxis.x*tt,SL.grip[1]+sAxis.y*tt,SL.grip[2]+sAxis.z*tt).applyMatrix4(Wm).sub(piv).applyQuaternion(qC).add(piv);
    if(pushOut(sp,tt>TMAX-.22?.04:.02,spu,COL)){const d=spu.lengthSq();if(d>best){best=d;bt=tt;sa.copy(sp);bpu.copy(spu)}}}
   if(!best)break;
   sa.sub(piv);spu.copy(sa).add(bpu);const l=sa.length();if(l<1e-4)break;sa.normalize();spu.normalize();qT.setFromUnitVectors(sa,spu);qC.premultiply(qT)}
  qS.slerp(qC,1-Math.exp(-dt*14));
  mR.makeRotationFromQuaternion(qS);sT.makeTranslation(piv.x,piv.y,piv.z);mR.premultiply(sT);sT.makeTranslation(-piv.x,-piv.y,-piv.z);mR.multiply(sT);
  sBone.matrixWorld.premultiply(mR)};
 const placeStaff=()=>{if(!handRest)return;
  if(staffMode==='L'){B('LeftHand').getWorldPosition(g1);B('LeftHandMiddle1').getWorldPosition(g2);g1.add(g2).multiplyScalar(.5);
   // 模型空間：先把握點移到原點、轉到卡面的斜度、再移到左手
   const gl=g1.applyMatrix4(M4().copy(armNode.matrixWorld).invert()).add(V(...SL.off));
   qT.setFromAxisAngle(AX.z,staffRock).multiply(sRot);sM.makeRotationFromQuaternion(qT);sT.makeTranslation(-(SL.grip[0]+sAxis.x*SL.slide),-(SL.grip[1]+sAxis.y*SL.slide),-(SL.grip[2]+sAxis.z*SL.slide));sM.multiply(sT);
   sT.makeTranslation(gl.x,gl.y,gl.z);sM.premultiply(sT);
   sBone.matrixWorld.copy(armNode.matrixWorld).multiply(sM).multiply(handRest)}
  else sBone.matrixWorld.copy(B('RightHand').matrixWorld)};
 // ---------- 碰撞球（模型空間的位置 → 掛在骨頭上）----------
 const sc0=V().setFromMatrixScale(armNode.matrixWorld).y;
 const COL=(O.col||[
  ['Spine2',[ .052,.722,.072],.068],['Spine2',[-.052,.722,.072],.068],   // 胸
  ['Spine2',[0,.775,.03],.075],['Spine1',[0,.70,.035],.072],['Spine',[0,.63,.03],.078],['Spine',[0,.585,.02],.092],   // 軀幹
  ['Hips',[0,.53,.015],.105],['LeftUpLeg',[.058,.43,.02],.072],['RightUpLeg',[-.058,.43,.02],.072],
  ['Head',[0,.93,0],.058]]).map(([bn,p,r])=>({b:B(bn),l:toLocal(B(bn),V(...p)),r:r,w:V()}));
 const HCOL=[['LeftShoulder',[.095,.80,0],.045],['RightShoulder',[-.095,.80,0],.045],['Spine2',[0,.79,-.01],.07]].map(([bn,p,r])=>({b:B(bn),l:toLocal(B(bn),V(...p)),r:r,w:V()}));
 let sc=1;const colUpdate=()=>{sc=V().setFromMatrixScale(armNode.matrixWorld).y/sc0*sc0;for(const c of COL)c.w.copy(c.l).applyMatrix4(c.b.matrixWorld);for(const c of HCOL)c.w.copy(c.l).applyMatrix4(c.b.matrixWorld)};
 const pushOut=(p,r,out,list)=>{out.set(0,0,0);let hit=false;for(const c of list){const dx=p.x-c.w.x,dy=p.y-c.w.y,dz=p.z-c.w.z,d=Math.hypot(dx,dy,dz),R=(c.r+r)*sc;if(d<R&&d>1e-6){const k=(R-d)/d;out.x+=dx*k;out.y+=dy*k;out.z+=dz*k;hit=true}}return hit};
 // ---------- 手臂碰撞：手肘、前臂、手腕、指根被球頂到，就轉上臂／前臂讓開 ----------
 const pF=V(),pS=V(),pE=V(),pW=V(),pT=V(),pM=V(),pu=V(),va=V(),vb=V(),qR=Qn(),qP=Qn(),qPi=Qn();
 const rotWorld=(b,R)=>{b.parent.getWorldQuaternion(qP);qPi.copy(qP).invert();b.quaternion.premultiply(qP).premultiply(R).premultiply(qPi);b.updateMatrixWorld(true)};
 const swing=(b,pivot,p,push,gain=1)=>{va.subVectors(p,pivot);vb.copy(va).addScaledVector(push,gain);const l=va.length();if(l<1e-5)return;va.normalize();vb.normalize();qR.setFromUnitVectors(va,vb);rotWorld(b,qR)};
 const armCollide=side=>{const ar=B(side+'Arm'),fa=B(side+'ForeArm'),ha=B(side+'Hand'),mi=B(side+'HandMiddle1'),tip=B(side+'HandMiddle3')||mi;if(!ar||!fa||!ha)return;
  const rA=.03,rH=.034;
  for(let it=0;it<5;it++){let any=false;
   ar.getWorldPosition(pS);fa.getWorldPosition(pE);
   if(pushOut(pE,rA,pu,COL)){swing(ar,pS,pE,pu);any=true}
   fa.getWorldPosition(pE);ha.getWorldPosition(pW);(mi||ha).getWorldPosition(pT);(tip||ha).getWorldPosition(pF);pM.addVectors(pE,pW).multiplyScalar(.5);
   // 前臂上最深的那一點決定怎麼轉
   let best=0,bp=null;const bpu=vb.clone();
   for(const [p,r] of [[pM,rA],[pW,rH],[pT,rH],[pF,.022]]){if(pushOut(p,r,pu,COL)){const d=pu.lengthSq();if(d>best){best=d;bp=p;bpu.copy(pu)}}}
   if(bp){const pp=bp.clone(),ps=bpu.clone();
    // 一半由上臂讓、一半由前臂讓，手不會只折手肘
    swing(ar,pS,pp,ps,.5);fa.getWorldPosition(pE);swing(fa,pE,pp.add(ps.clone().multiplyScalar(.5)),ps,.6);any=true}
   if(!any)break}};
 // ---------- 彈簧骨 ----------
 // T＝擺動週期（秒）、z＝阻尼比：照真實的擺錘算，跟畫面更新率無關（Jay 2026-12-11：飄的速度不合邏輯）
 const KIND={hair_b:{T:1.3,z:.42,rest:1,grav:.7,max:.32,r:.02,wind:.05},hair_l:{T:1.1,z:.46,rest:1,grav:.7,max:.3,r:.016,wind:.06},hair_r:{T:1.1,z:.46,rest:1,grav:.7,max:.3,r:.016,wind:.06},
  skirt_f:{T:.95,z:.5,rest:1,grav:.25,max:.3,r:0,wind:.03},skirt_b:{T:.95,z:.5,rest:1,grav:.25,max:.3,r:0,wind:.03},sleeve_l:{T:.9,z:.34,rest:.05,grav:1,max:3.2,r:.02,wind:.05},sleeve_r:{T:.9,z:.34,rest:.05,grav:1,max:3.2,r:.02,wind:.05}};
 Object.assign(KIND,O.kind||{});
 const chains=[];const byChain={};for(const n in bones){const m=n.match(/^((?:hair|skirt|sleeve)_[a-z]+)(\d+)$/);if(m)(byChain[m[1]]=byChain[m[1]]||[])[+m[2]-1]=bones[n]}
 for(const k in byChain){const bs=byChain[k].filter(Boolean),K=KIND[k]||KIND.hair_l;
  const js=bs.map((b,i)=>{const nx=bs[i+1];const axis=nx?nx.position.clone():bs[i].position.clone();if(!nx&&i===0)axis.set(0,.1,0);const len=axis.length();axis.normalize();
   return{b,axis,len,rest:b.quaternion.clone(),cur:V(),vel:V(),init:false,f:(i+1)/bs.length}});
  chains.push({js,K,ph:Math.random()*6,col:K.r?(k.startsWith('sleeve')?COL:COL.concat(HCOL)):null})}
 const tmp=V(),tmp2=V(),wp=V(),pq=Qn(),q=Qn(),inv=M4(),impulse=V(),DOWN=V(0,-1,0),goal=V(),nx=V(),dd=V(),ax=V(),to=V(),gp=V(),c0=V(),wind=V();
 const spring=dt=>{if(dt<=0)return;
  for(const c of chains){const K=c.K,w=2*Math.PI/K.T,n=Math.max(1,Math.ceil(dt/(1/120))),h=dt/n;
   // 很慢的微風：讓髮尾、袖口、裙擺靜止時也有一點點起伏
   wind.set(Math.sin(t*.55+c.ph)*.7+Math.sin(t*1.07+c.ph*2)*.3,0,Math.sin(t*.43+c.ph)*.4).multiplyScalar(K.wind*st.wind);
   for(const j of c.js){const b=j.b;
    b.quaternion.copy(j.rest);b.updateMatrix();b.matrixWorld.multiplyMatrices(b.parent.matrixWorld,b.matrix);
    wp.setFromMatrixPosition(b.matrixWorld);b.parent.getWorldQuaternion(pq);
    const len=j.len*tmp2.setFromMatrixScale(b.matrixWorld).y;
    tmp.copy(j.axis).applyQuaternion(j.rest).applyQuaternion(pq);
    goal.copy(tmp).multiplyScalar(K.rest).addScaledVector(DOWN,K.grav).addScaledVector(wind,j.f).normalize();
    gp.copy(wp).addScaledVector(goal,len);
    if(!j.init||t<.6||j.cur.distanceTo(gp)>len*2.5){j.cur.copy(gp);j.vel.set(0,0,0);j.init=true}
    c0.copy(j.cur);nx.copy(j.cur);j.vel.addScaledVector(impulse,len*40);
    for(let i=0;i<n;i++){j.vel.addScaledVector(dd.subVectors(gp,nx),w*w*h).multiplyScalar(Math.exp(-2*K.z*w*h));nx.addScaledVector(j.vel,h)}
    if(c.col&&pushOut(nx,K.r,dd,c.col))nx.add(dd);
    nx.sub(wp).normalize();
    const ang=nx.angleTo(goal);if(ang>K.max){ax.crossVectors(goal,nx).normalize();nx.copy(goal).applyAxisAngle(ax,K.max)}
    nx.multiplyScalar(len).add(wp);
    j.vel.subVectors(nx,c0).divideScalar(dt);j.cur.copy(nx);
    inv.copy(b.matrixWorld).invert();to.copy(nx).applyMatrix4(inv).normalize();
    q.setFromUnitVectors(j.axis,to);b.quaternion.copy(j.rest).multiply(q);b.updateMatrix();b.matrixWorld.multiplyMatrices(b.parent.matrixWorld,b.matrix)}}
  impulse.multiplyScalar(0)};
 // ---------- 胸部彈跳：兩根胸骨各掛一個彈簧，身體一動就慢半拍跟上、回彈 ----------
 const BR=Object.assign({k:170,damp:5.2,max:.03,grav:.0},O.breast||{});
 const brs=['breast_l','breast_r'].map(n=>bones[n]).filter(Boolean).map(b=>({b,rest:b.position.clone(),x:V(),v:V(),init:false}));
 const bt=V(),bo=V(),bq=Qn(),bimp=V();
 const breast=dt=>{const JS=(O.chestP&&O.chestP())||(O.jiggle&&O.jiggle.P);for(const j of brs){const b=j.b;if(!j.off)j.off=V();b.position.copy(j.rest).add(j.off);b.updateMatrix();b.matrixWorld.multiplyMatrices(b.parent.matrixWorld,b.matrix);
   bt.setFromMatrixPosition(b.matrixWorld);const s=V().setFromMatrixScale(b.parent.matrixWorld).y;
   if(!j.init||j.x.distanceTo(bt)>.25*s){j.x.copy(bt);j.v.set(0,0,0);j.init=true}
   j.v.addScaledVector(bimp,s);
   for(let i=0;i<2;i++){const h=dt/2;j.v.addScaledVector(bo.subVectors(bt,j.x),((JS&&JS.k)||BR.k)*h).multiplyScalar(Math.exp(-((JS&&JS.damp)||BR.damp)*h));j.x.addScaledVector(j.v,h)}
   bo.subVectors(j.x,bt);const m=((JS&&JS.max)||BR.max)*s;if(bo.length()>m){bo.setLength(m);j.x.copy(bt).add(bo)}(j.wo||(j.wo=V())).copy(bo);
   b.parent.getWorldQuaternion(bq);bo.applyQuaternion(bq.invert()).divideScalar(s);b.position.copy(j.rest).add(j.off).add(bo);b.updateMatrix();b.matrixWorld.multiplyMatrices(b.parent.matrixWorld,b.matrix)}
  bimp.set(0,0,0);if(O.onChest)O.onChest(brs)};
 const cp=V(),cpv=V(),cpp=V(),cpa=V();let cpi=0;
 const chestInertia=dt=>{const b=B('Spine2');if(!b||dt<=0)return;b.getWorldPosition(cp);if(cpi<2){cpi++;cpp.copy(cp);cpv.set(0,0,0);return}
  cpa.subVectors(cp,cpp).divideScalar(dt);cpp.copy(cp);const dv=tmp2.subVectors(cpa,cpv);cpv.copy(cpa);if(dv.length()<2)O.jiggle.push(dv.multiplyScalar(-(O.jiggleGain||5)))};
 const kickChest=(x,y,z)=>{if(O.jiggle&&!st.chest)O.jiggle.kick(V(x,y,z));else bimp.set(x,y,z)};
 const push=v=>{impulse.add(v);bimp.addScaledVector(v,18)};
 // ---------- 每格 ----------
 // ---------- 小動作（全部疊在卡片姿勢上）：呼吸、重心換腳、看鏡頭、眨眼、手指微動、長杖輕晃，每隔幾秒一個可愛小姿態 ----------
 const AX={x:V(1,0,0),y:V(0,1,0),z:V(0,0,1)},qA=Qn();
 const wr=(n,ax,ang)=>{const b=B(n);if(b&&ang){qA.setFromAxisAngle(AX[ax],ang);rotWorld(b,qA)}};
 const head={y:0,p:0,r:0,ty:0,tp:0,tr:0,next:2};
 const G={name:'',t:0,d:0};const GEST=O.gest||['wave','gaze','tilt','yawn','look','shy','closer','hip'];let gi=Math.floor(Math.random()*GEST.length);
 const GD={tilt:2.4,wave:2.8,look:2.8,hip:2.2,gaze:3.8,yawn:3.6,shy:3.6,closer:3.6,nod:1.1,flinch:1.0,pat:2.0};
 const gesture=n=>{if(O.noArm)n=n==='wave'?'tilt':n==='yawn'?'gaze':n==='hand'?'look':n;G.name=n;G.t=0;G.d=GD[n]||2;if(n==='hip')kickChest(0,.25,.1);if(n==='flinch')kickChest(0,.45,.12)};
 // 右手兩節 IK：把手腕帶到目標點（w＝0~1 的比例），手肘朝 pole 那邊
 const HEADB=B('Head'),tgYawn=HEADB?toLocal(HEADB,V(-.04,.812,.102)):V(),tgWave=V(-.175,.80,.085),poleDn=V(-.32,.55,-.05),iT=V(),iP=V(),iE=V(),iW=V(),iS=V(),iD=V(),iN=V(),iM=V();
 const ikRight=(T,pole,w)=>{const ar=B('RightArm'),fa=B('RightForeArm'),ha=B('RightHand');if(!ar||!fa||!ha||w<=0)return;
  ar.getWorldPosition(iS);fa.getWorldPosition(iE);ha.getWorldPosition(iW);const l1=iS.distanceTo(iE),l2=iE.distanceTo(iW);
  iT.copy(iW).lerp(T,w);iD.subVectors(iT,iS);let d=iD.length();const dm=(l1+l2)*.995;if(d>dm){iD.setLength(dm);iT.copy(iS).add(iD);d=dm}iD.divideScalar(d);
  const a=(l1*l1-l2*l2+d*d)/(2*d),hh=Math.sqrt(Math.max(0,l1*l1-a*a));
  iN.subVectors(pole,iS);iN.addScaledVector(iD,-iN.dot(iD)).normalize();iP.copy(iS).addScaledVector(iD,a).addScaledVector(iN,hh);
  // 手肘位置在原姿勢和 IK 解之間依 w 混合（w 小時幾乎不動）
  iM.copy(iE).lerp(iP,Math.min(1,w*1.5));swing(ar,iS,iE,iM.sub(iE));
  // 前臂＝原姿勢只繞肘軸往前彎（不扭轉、不反折），彎曲角度限制在 3°～150°；再轉上臂（肩關節內外旋）把手腕帶到目標
  fa.getWorldPosition(iE);const d2=Math.min(iS.distanceTo(iT),(l1+l2)*.999);let flex=Math.PI-Math.acos(Math.max(-1,Math.min(1,(l1*l1+l2*l2-d2*d2)/(2*l1*l2))));flex=Math.max(.05,Math.min(2.6,flex));
  fa.quaternion.copy(RFA0).multiply(qA.setFromAxisAngle(RHINGE,flex*RHSGN));fa.updateMatrixWorld(true);
  ha.getWorldPosition(iW);iD.subVectors(iE,iS).normalize();va.subVectors(iW,iE);va.addScaledVector(iD,-va.dot(iD));vb.subVectors(iT,iE);vb.addScaledVector(iD,-vb.dot(iD));
  if(va.lengthSq()>1e-8&&vb.lengthSq()>1e-8){va.normalize();vb.normalize();let ang=Math.acos(Math.max(-1,Math.min(1,va.dot(vb))));if(iN.crossVectors(va,vb).dot(iD)<0)ang=-ang;qA.setFromAxisAngle(iD,ang);rotWorld(ar,qA)}};
 // 手掌指向：讓指根朝 dir（世界方向）
 const aimHand=(dir,w)=>{const ha=B('RightHand'),mi=B('RightHandMiddle1');if(!ha||!mi||w<=0)return;ha.getWorldPosition(iW);mi.getWorldPosition(iM);const L=iW.distanceTo(iM);
  va.subVectors(iM,iW).normalize();const an=va.angleTo(dir);const g=an>.8?.8/an:1;iT.copy(iW).addScaledVector(dir,L).sub(iM);swing(ha,iW,iM,iT,w*g)};
 const hd=V(),camL=V();let blinkT=2+Math.random()*3,blink=0,blinkN=0,lidS=0,blushS=0,leanS=0;
 const env=(x,a,b)=>{const u=Math.min(1,Math.max(0,x));return u<a?.5-.5*Math.cos(Math.PI*u/a):u>b?.5+.5*Math.cos(Math.PI*(u-b)/(1-b)):1};   // 進—停—出
 const micro=dt=>{const k=st.micro;if(!k)return;
  const br=Math.sin(t*1.7),g=G.name,u=g?G.t/G.d:0,e=g?env(u,.25,.72):0;if(g){G.t+=dt;if(G.t>=G.d)G.name=''}
  // 重心換腳
  let w=Math.tanh(2.4*Math.sin(t*.33))*k;if(g==='hip')w+=e*1.1*(w>0?-1:1);
  let lean=0,lid=0,blush=0;
  if(g==='closer'){lean=e;lid=.12*e;blush=.35*e}if(g==='gaze'){lean=.3*e;lid=.4*e;blush=.3*e}if(g==='shy'){lid=.28*e;blush=e}if(g==='yawn'){lid=env(u,.3,.7)}if(g==='flinch'){blush=.6*e;lid=(u<.25?1:0)}if(g==='pat'){lid=e;blush=.5*e}if(g==='wave'){blush=.15*e}
  const hp=B('Hips');if(hp){const dx=.011*w;hp.position.x+=dx/Math.max(.2,sc);hp.position.z+=.035*lean/Math.max(.2,sc);hp.updateMatrixWorld(true);wr('Hips','z',-.035*w);
   const th=Math.asin(Math.max(-.2,Math.min(.2,dx/.5)));wr('LeftUpLeg','z',.035*w-th);wr('RightUpLeg','z',.035*w-th);
   const tl=Math.asin(Math.min(.2,.035*lean/.5));wr('LeftUpLeg','x',-tl);wr('RightUpLeg','x',-tl)}
  wr('Spine','z',.022*w);wr('Spine1','z',.012*w);
  // 呼吸（打哈欠時吸一大口）
  const deep=g==='yawn'?env(u,.35,.6):0;
  wr('Spine1','x',(-br*.012-deep*.05)*k);wr('Spine2','x',(-br*.014-deep*.06)*k);wr('LeftShoulder','z',(br*.012+deep*.05)*k);wr('RightShoulder','z',-(br*.012+deep*.05)*k);
  if(lean){wr('Spine','x',.10*lean);wr('Spine1','x',.05*lean);wr('Spine2','x',.04*lean)}
  if(g==='flinch'){wr('Spine','x',-.06*e);wr('Spine2','x',-.04*e)}
  if(g==='shy'){wr('LeftShoulder','z',.07*e);wr('RightShoulder','z',-.07*e);wr('Spine1','y',.10*e);wr('Spine','z',Math.sin(G.t*5)*.012*e)}
  // 頭：平常會看向鏡頭的方向，每幾秒換一個小角度
  let cy=0,cpit=0;if(O.camera&&HEADB){HEADB.getWorldPosition(hd);camL.copy(O.camera.position).sub(hd);cy=Math.atan2(camL.x,camL.z);cpit=Math.atan2(camL.y,Math.hypot(camL.x,camL.z))}
  head.next-=dt;if(head.next<=0){head.next=2.2+Math.random()*3;const c=Math.random()<.35;head.ty=c?0:(Math.random()-.5)*.3;head.tp=c?0:(Math.random()-.5)*.10;head.tr=c?0:(Math.random()-.5)*.16}
  let ty=head.ty+cy*.5,tp=head.tp-cpit*.35,tr=head.tr;
  if(g==='tilt'||g==='pat'){tr+=.2*e;tp+=.04*e}if(g==='look'){ty+=.3*e}
  if(g==='gaze'){ty=cy*.8;tp=-cpit*.6+.05*e;tr=.13*e}
  if(g==='closer'){ty=cy*.8;tp=-cpit*.6-.16*e;tr=.06*e}
  if(g==='shy'){const gl=env(u,.55,.8)-env(u,.25,.5);ty+=.34*e*(1+gl*.9)*(u<.6?1:.2);tp+=.12*e;tr+=.1*e}
  if(g==='yawn'){tp-=.13*deep;tr-=.05*e}if(g==='nod'){tp+=.16*Math.sin(G.t*11)*e}if(g==='flinch'){tp+=.08*e;ty+=.15*e}if(g==='wave'){tr-=.12*e}
  const hk=1-Math.exp(-dt*3.4);head.y+=(ty-head.y)*hk;head.p+=(tp-head.p)*hk;head.r+=(tr-head.r)*hk;
  wr('Neck','y',head.y*.4*k);wr('Head','y',head.y*.6*k);wr('Head','x',(head.p+br*.012)*k);wr('Head','z',head.r*k);
  // 右手：平常輕輕擺；揮手、打哈欠時用 IK 帶到位置
  const sw=Math.sin(t*.9+1),sw2=Math.sin(t*.57);
  wr('RightArm','z',sw2*.035*k);p2scale(st.p2d);if(st.p2d>0){const P=window.__p2d||P2D,w=st.p2d;wr('RightArm','z',P[0]*w);wr('RightArm','x',P[1]*w);wr('Head','y',P[2]*w);wr('Head','z',P[3]*w);wr('RightForeArm','z',P[4]*w);for(const r of (window.__p2r||O.p2r||[]))wr(r[0],r[1],r[2]*w)}   // 轉場開頭：往 2D 卡面的姿勢靠（右臂張開一點、頭轉正）
  wr('RightArm','x',sw*.025*k);wr('RightForeArm','x',(-.05-sw*.04)*k);
  if(g==='wave'){const we=env(u,.3,.75);iT.copy(tgWave).applyMatrix4(armNode.matrixWorld);iP.copy(poleDn).applyMatrix4(armNode.matrixWorld);ikRight(iT.clone(),iP.clone(),we);
   {const fa=B('RightForeArm'),ha=B('RightHand');fa.getWorldPosition(iE);ha.getWorldPosition(iW);iD.subVectors(iW,iE).normalize();qA.setFromAxisAngle(iD,-1.0*we);rotWorld(fa,qA)}   // 前臂旋前約 75°，掌心朝鏡頭
   const wv=Math.sin(G.t*7.5)*we;wr('RightForeArm','z',wv*.10);wr('RightHand','z',wv*.28)}   // 手腕左右擺，在真人手腕的範圍內
  if(g==='yawn'&&HEADB){const ye=env(u,.3,.7);iT.copy(tgYawn).applyMatrix4(HEADB.matrixWorld);iP.copy(poleDn).applyMatrix4(armNode.matrixWorld);ikRight(iT.clone(),iP.clone(),ye);hd.set(.95,.28,-.1).normalize();aimHand(hd,ye)}
  // 手指：順著彎的方向輕輕開合（兩手同方向才是握）
  const open=(g==='wave')?env(u,.3,.75):0;
  for(let i=0;i<FING.length;i++){const b=B(FING[i]);if(!b)continue;const right=FING[i].startsWith('Right');const fx=FAX[FING[i]];if(fx)b.quaternion.multiply(qA.setFromAxisAngle(fx,((right?.05:.02)+Math.sin(t*(right?1.1:.7)+i*.8)*(right?.05:.02)-(right?open*.42:0))*k))}
  staffRock=Math.sin(t*.8)*.025*k+br*.01*k+(g==='hip'?e*.04:0);
  // 眨眼：每 2~6 秒一次，偶爾連眨兩下；表情另外疊半閉眼和臉紅
  blinkT-=dt;if(blinkT<=0&&blink<=0){blink=.2;if(blinkN>0){blinkN--;blinkT=.28}else{blinkT=2+Math.random()*4;blinkN=Math.random()<.2?1:0}}
  let bl=0;if(blink>0){blink-=dt;const x=1-Math.max(0,blink)/.2;bl=x<.35?x/.35:1-(x-.35)/.65}
  lidS+=(lid-lidS)*(1-Math.exp(-dt*9));blushS+=(blush-blushS)*(1-Math.exp(-dt*4));leanS+=(lean-leanS)*(1-Math.exp(-dt*6));
  st.lid=O.blinkOnly?bl:Math.max(bl,lidS);st.blush=blushS;st.lean=leanS;
  if(O.face){O.face.uLid.value=st.lid;O.face.uBlush.value=st.blush}};
 let staffRock=0;
 let t=Math.random()*10;const play=n=>{if(A[n]){go(n,.3);timer=6}};
 go(BASE,0);staffMode=staffWant;
 // 靜止的動作混合器不會每格重寫骨頭，所以我加的呼吸、碰撞修正要先還原，不然會一直累加
 const FING=[];for(const sd of ['Left','Right'])for(const f of ['Index','Middle','Ring','Pinky'])for(const k of [1,2])FING.push(sd+'Hand'+f+k);
 const MOD=['Hips','Spine','Spine1','Spine2','Neck','Head','LeftShoulder','RightShoulder','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand','LeftUpLeg','RightUpLeg'].concat(FING).map(B).filter(Boolean).map(b=>({b,q:b.quaternion.clone(),p:b.position.clone(),ok:false}));
 const update=dt=>{if(!st.on)return;t+=dt;
  for(const m of MOD)if(m.ok){m.b.quaternion.copy(m.q);m.b.position.copy(m.p)}
  if(st.auto&&!busy){if(holdT>0){holdT-=dt;if(holdT<=0){go(BASE,.6);timer=5+Math.random()*4}}
   else{timer-=dt;if(timer<=0){if(st.big){const n=ONCE[onceI++%Math.max(1,ONCE.length)];if(n)go(n,.4);timer=6}else{gesture(GEST[gi++%GEST.length]);timer=4.5+Math.random()*4}}}}
  mixer.update(dt);
  if(busy&&trimEnd&&cur&&cur.time>=trimEnd){busy=false;trimEnd=0;go(BASE,.6);timer=5+Math.random()*4}
  for(const m of MOD){m.q.copy(m.b.quaternion);m.p.copy(m.b.position);m.ok=true}
  root.updateMatrixWorld(true);micro(dt);
  root.updateMatrixWorld(true);colUpdate();
  if(st.collide){armCollide('Left');armCollide('Right')}
  if(st.spring)spring(Math.min(dt,1/30));
  if(staff){staffHold-=dt;const want=staffWant===staffMode&&staffWant!==0&&staffHold<=0?1:0;staffK+=(want-staffK)*(1-Math.exp(-dt*10));
   if(staffK<.04&&staffWant!==0&&staffWant!==staffMode)staffMode=staffWant;
   staff.visible=staffK>.03;if(staff.material){staff.material.transparent=staffK<.99;staff.material.opacity=staffK}
   placeStaff();if(st.collide&&handRest&&staff.visible)staffCollide(dt)}
  if(st.chest)breast(Math.min(dt,1/30));else if(O.jiggle)chestInertia(dt)};
 // ---------- 點擊反應：頭 → 比心／比讚；手 → 比讚；身體 → 受擊 ----------
 if(O.dom&&O.camera){const ray=new THREE.Raycaster(),nd=new THREE.Vector2();let dn=null,alt=0;
  O.dom.addEventListener('pointerdown',e=>{dn={x:e.clientX,y:e.clientY,t:performance.now()}});
  addEventListener('pointerup',e=>{if(st.noTap){dn=null;return}if(!dn)return;const mv=Math.hypot(e.clientX-dn.x,e.clientY-dn.y),tt=performance.now()-dn.t;dn=null;if(mv>8||tt>450)return;
   const r=O.dom.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return;
   nd.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height*2-1));ray.setFromCamera(nd,O.camera);
   const pick=(n,rad)=>{const b=bones[n];if(!b)return 1e9;b.getWorldPosition(tmp);return ray.ray.distanceToPoint(tmp)/rad};
   const dHead=pick(MX+'Head',.09),dHand=Math.min(pick(MX+'LeftHand',.07),pick(MX+'RightHand',.07)),dBody=Math.min(pick(MX+'Spine1',.14),pick(MX+'Spine2',.14),pick(MX+'Hips',.14));
   const m=Math.min(dHead,dHand,dBody);if(m>1.3)return;
   if(st.big){if(m===dHead)play(alt++%2?'agree':'heart_pose');else if(m===dHand)play('agree');else{play('hit_to_body_01');bimp.set(0,.5,.15)}}
   else if(m===dHead)gesture(alt++%2?'nod':'pat');else if(m===dHand)gesture('wave');else gesture(alt++%2?'shy':'flinch')})}
 return{update,play,push,gesture,G,GD,kickChest,st,mixer,actions:A,bones,COL,HCOL,SL};
}

// 衣服質感：原色不打光，但布料（深色、偏藍紫的地方）加上緞面的柔光、邊緣絨光和細布紋；皮膚和頭髮維持原樣
export function clothMaterial(map,o={}){const m=new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide});
 const U={uCloth:{value:o.amount==null?1:o.amount},uBQ:{value:new THREE.Matrix4()},uCr:{value:new THREE.Vector4(.05,.533,.118,.588)},uCr2:{value:new THREE.Vector4(.0026,-.007,.85,0)}};m.userData.U=U;   // uCr＝大腿根肉痕（靜止座標 x0,y0,x1,y1，左右對稱）；uCr2＝線寬、弧度、深淺、除錯格線
 const mesh=o.mesh;if(mesh&&mesh.isSkinnedMesh){mesh.updateWorldMatrix(true,false);const r=mesh.skeleton.bones[0];r.updateWorldMatrix(true,false);
  let top=mesh;while(top.parent)top=top.parent;U.uBQ.value.copy(top.matrixWorld).invert().multiply(r.matrixWorld).multiply(mesh.skeleton.boneInverses[0])}
 m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,U);
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vCN;varying vec3 vCV;uniform mat4 uBQ;varying vec3 vBP;').replace('#include <begin_vertex>','#include <begin_vertex>\nvBP=(uBQ*vec4(position,1.)).xyz;')
   .replace('#include <project_vertex>','#include <project_vertex>\n#ifdef USE_SKINNING\nvCN=normalize(transformedNormal);\n#else\nvCN=normalize(normalMatrix*normal);\n#endif\nvCV=-mvPosition.xyz;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uCloth;uniform vec4 uCr,uCr2;varying vec3 vCN;varying vec3 vCV;varying vec3 vBP;')
   .replace('#include <map_fragment>',`#include <map_fragment>
   {vec3 c=diffuseColor.rgb;float lum=dot(c,vec3(.3,.55,.15));
    float skin=smoothstep(.02,.10,c.r-c.b)*step(.45,c.r);
    float cloth=(1.-smoothstep(.42,.62,lum))*(1.-skin)*uCloth;
    vec3 N=normalize(vCN);if(!gl_FrontFacing)N=-N;vec3 Vd=normalize(vCV);
    vec3 L=normalize(vec3(.35,.7,.6));vec3 H=normalize(L+Vd);
    float ndl=dot(N,L),ndv=clamp(dot(N,Vd),0.,1.);
    float wrap=.80+.20*smoothstep(-.4,.9,ndl);
    float spec=pow(max(dot(N,H),0.),9.)*.10;
    float rim=pow(1.-ndv,3.)*.30;
    #ifdef USE_MAP
    vec2 w=vMapUv*vec2(1700.);float weave=(sin(w.x)*sin(w.y))*.035;
    #else
    float weave=0.;
    #endif
    vec3 tint=mix(vec3(.72,.68,1.),c*2.2+.15,.5);
    vec3 cc=c*(wrap+weave)+tint*(spec+rim);
    diffuseColor.rgb=mix(c,cc,cloth);
    if(vBP.z>0.&&uCr2.z>0.){float ax=abs(vBP.x),t=(ax-uCr.x)/(uCr.z-uCr.x);
     if(t>-.1&&t<1.1){float yc=mix(uCr.y,uCr.w,t)+uCr2.y*4.*t*(1.-t);float d=vBP.y-yc;
      float ln=(1.-smoothstep(uCr2.x*.35,uCr2.x,abs(d)))*smoothstep(-.1,.15,t)*(1.-smoothstep(.8,1.1,t));
      float sh=(1.-smoothstep(0.,uCr2.x*6.,d))*step(0.,d)*.4*smoothstep(0.,.3,t)*(1.-smoothstep(.7,1.1,t));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.80,.60,.58),skin*uCr2.z*max(ln,sh));}}
    if(uCr2.w>.5){vec2 g=abs(fract(vBP.xy/.02)-.5);if(max(g.x,g.y)>.46)diffuseColor.rgb=mix(diffuseColor.rgb,fract(vBP.y/.1)<.2?vec3(1.,0.,0.):vec3(0.,1.,0.),.7);}}`)};
 m.customProgramCacheKey=()=>'cloth2';return m}

// 臉：不動原本的臉，只在眨眼／半閉眼時把眼皮（膚色＋睫毛線）蓋下來，臉紅是疊一層淡粉。位置用頭部模型的靜止座標（模型空間）。
export function faceMaterial(map,mesh,o={}){const m=new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide});
 const E=Object.assign({ex:.0234,ey:.9005,rx:.0132,ry:.0078,zmax:.0665,zmin:.045,skin:[.949,.875,.843],lash:[.13,.09,.12],bx:.027,by:.8885,brx:.0125,bry:.0062},o);
 const U={uLid:{value:0},uBlush:{value:0},uHQ:{value:new THREE.Matrix4()},uEye:{value:new THREE.Vector4(E.ex,E.ey,E.rx,E.ry)},uEz:{value:new THREE.Vector2(E.zmin,E.zmax)},
  uSkin:{value:new THREE.Vector3(...E.skin)},uLash:{value:new THREE.Vector3(...E.lash)},uBl:{value:new THREE.Vector4(E.bx,E.by,E.brx,E.bry)}};
 if(mesh&&mesh.isSkinnedMesh){mesh.updateWorldMatrix(true,false);const r=mesh.skeleton.bones[0];r.updateWorldMatrix(true,false);
  let top=mesh;while(top.parent)top=top.parent;U.uHQ.value.copy(top.matrixWorld).invert().multiply(r.matrixWorld).multiply(mesh.skeleton.boneInverses[0])}
 m.userData.U=U;
 m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,U);
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform mat4 uHQ;varying vec3 vHP;').replace('#include <begin_vertex>','#include <begin_vertex>\nvHP=(uHQ*vec4(position,1.)).xyz;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uLid,uBlush;uniform vec4 uEye,uBl;uniform vec2 uEz;uniform vec3 uSkin,uLash;varying vec3 vHP;')
   .replace('#include <map_fragment>',`#include <map_fragment>
   {vec3 c=diffuseColor.rgb;float ax=abs(vHP.x);
    if(vHP.z>uEz.x&&vHP.z<uEz.y){
     float u=(ax-uEye.x)/uEye.z;
     if(uLid>.01&&abs(u)<1.12){float s=sqrt(max(0.,1.-u*u/1.2544));float top=uEye.y+uEye.w*1.25*s,bot=uEye.y-uEye.w*.95*s;
      float edge=mix(top,bot,uLid);float aa=uEye.w*.10;
      float cover=smoothstep(edge-aa,edge+aa,vHP.y)*(1.-smoothstep(top+uEye.w*.25,top+uEye.w*.5,vHP.y));
      float sideFade=(1.-smoothstep(1.0,1.12,abs(u)))*(1.-smoothstep(.04,.08,diffuseColor.g-diffuseColor.r));   // 淺藍的頭髮不蓋
      vec3 lidc=uSkin*(.985-.05*smoothstep(edge,top,vHP.y));
      c=mix(c,lidc,cover*sideFade);
      float lw=uEye.w*.16;float line=(1.-smoothstep(lw*.6,lw,abs(vHP.y-edge)))*sideFade*smoothstep(.02,.15,uLid);
      c=mix(c,uLash,line);}
     if(uBlush>.01){vec2 d=vec2((ax-uBl.x)/uBl.z,(vHP.y-uBl.y)/uBl.w);float b=exp(-dot(d,d)*1.6)*uBlush;float skin=step(c.b,c.r);
      c=mix(c,vec3(.98,.60,.62),b*.5*skin);}
    }
    diffuseColor.rgb=c;}`)};
 m.customProgramCacheKey=()=>'face1';return m}

// 2D→3D 轉場：把 2D 原圖從「對好構圖的鏡頭」投影到模型上（uPJ=1 時模型看起來就是原圖），再淡回模型自己的貼圖。
// PJ＝{uPJ,uPJM(投影鏡頭的 viewProj),uPJT(原圖),uPJS(卡面 uv→圖片 uv 的縮放與位移)}，所有材質共用同一份。
export function projPatch(m,PJ){const prev=m.onBeforeCompile,pk=m.customProgramCacheKey?m.customProgramCacheKey():'';
 m.onBeforeCompile=(sh,r)=>{if(prev)prev(sh,r);Object.assign(sh.uniforms,PJ);
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform mat4 uPJM;varying vec4 vPJ;attribute vec4 aPJ;varying vec4 vPJb;').replace('#include <project_vertex>','#include <project_vertex>\nvPJ=uPJM*modelMatrix*vec4(transformed,1.);vPJb=aPJ;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uPJ,uPJB,uPLid,uSHK;uniform vec3 uPJH;uniform sampler2D uPJT;uniform vec4 uPJS;varying vec4 vPJ;varying vec4 vPJb;\n'+THREE.ShaderChunk.tonemapping_pars_fragment.replace('uniform float toneMappingExposure;','const float toneMappingExposure=1.;'))
   .replace('#include <opaque_fragment>',`#include <opaque_fragment>
   gl_FragColor.rgb=NeutralToneMapping(gl_FragColor.rgb);   // 材質關掉內建色調映射、自己做，投影上去的原圖才不會被壓灰
   if(uPJ>.001){vec2 cu=vPJ.xy/vPJ.w*.5+.5;if(cu.x>0.&&cu.x<1.&&cu.y>0.&&cu.y<1.){vec4 t=texture2D(uPJT,cu*uPJS.xy+uPJS.zw);
     float bg=1.-t.a;if(bg>.5&&uPJ>.5)discard;gl_FragColor.rgb=mix(gl_FragColor.rgb,t.rgb,uPJ*(1.-bg));}}
   if(uPJB>.001){if(vPJb.w>.5||vPJb.y>uSHK)discard;   // 2D 沒有的多餘髮絲
    vec3 c0=gl_FragColor.rgb;float l0=dot(c0,vec3(.3,.55,.15));
    float hk=smoothstep(.02,.12,c0.b-c0.r)*smoothstep(.2,.35,l0)*(1.-smoothstep(.12,.22,c0.b-c0.g));c0=mix(c0,c0*uPJH,hk*uPJB);   // 沒貼到原圖的頭髮：調成原圖的髮色
    vec4 t=texture2D(uPJT,vPJb.xy);vec3 a=t.rgb;
    if(uPLid>.01){for(int k=0;k<2;k++){vec4 E=k==0?vec4(.2905,.804,.034,.0123):vec4(.4246,.8048,.028,.0123);vec2 d=(vPJb.xy-E.xy)/E.zw;
      if(abs(d.x)<1.15&&abs(d.y)<1.7){float sq=sqrt(max(0.,1.-d.x*d.x/1.32));float top=1.15*sq+.25,bot=-.95*sq;float edge=mix(top,bot,uPLid);float sd=smoothstep(1.15,1.,abs(d.x));
       float cov=smoothstep(edge-.12,edge+.12,d.y)*(1.-smoothstep(top-.05,top+.3,d.y))*sd;a=mix(a,vec3(.956,.776,.716),cov);
       float ln=(1.-smoothstep(.10,.24,abs(d.y-edge)))*smoothstep(1.1,.9,abs(d.x))*smoothstep(.02,.2,uPLid);a=mix(a,vec3(.03,.02,.035),ln);}}}   // 眨眼畫在原圖的眼睛上
    gl_FragColor.rgb=mix(c0,a,uPJB*t.a*clamp(vPJb.z,0.,1.));}`)};
 m.customProgramCacheKey=()=>pk+'|pj4';m.toneMapped=false;m.needsUpdate=true;return m}
