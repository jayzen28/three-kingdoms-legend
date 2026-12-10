// 有骨架的 3D 卡（周瑜起）：動作全部由骨頭帶，不再用「模型座標範圍」硬切部位。
//  ・待機：手自然放下、呼吸、重心左右換、頭會看向鏡頭
//  ・甩手機／轉角度：上半身和手有慣性地晃
//  ・點頭→點頭歪頭；點手→揮手；點身體→嚇一跳往後縮
//  ・UR 特效：輪廓光、掃光、前後景深的火星光塵（周瑜＝火）
// 骨架是 Tripo 綁的 Mixamo 人形骨架（mixamorig:*）。模型正面朝 +z、y 向上、高度 0..1。
import * as THREE from 'three';
export function createRig(root,{camera,dom,jiggle,isOn,opts={}}){
 const O=Object.assign({armDown:0.36,elbow:0.2,rim:[1,.62,.3],dust:[[1,.5,.18],[1,.86,.5]]},opts);
 const B={};root.traverse(o=>{if(o.isBone)B[o.name.replace(/^mixamorig:?/,'')]=o});
 root.updateMatrixWorld(true);
 const rest={},prest={},pinv={},rpos={};
 for(const k in B){rest[k]=B[k].quaternion.clone();prest[k]=B[k].parent.getWorldQuaternion(new THREE.Quaternion());pinv[k]=prest[k].clone().invert();rpos[k]=B[k].position.clone()}
 const wp=k=>B[k].getWorldPosition(new THREE.Vector3());
 // 哪一隻手在畫面右邊（+x）：L 的正負號
 const sL=Math.sign(wp('LeftArm').x-wp('RightArm').x)||1;
 // 每一幀：各層動作把角度加到 A，最後一次寫回骨頭。角度是「世界座標軸」的旋轉（x＝點頭方向、y＝轉身、z＝側傾），跟骨頭自己的軸向無關
 const A={};for(const k in B)A[k]=[0,0,0];
 const add=(k,x,y,z)=>{const a=A[k];if(a){a[0]+=x;a[1]+=y;a[2]+=z}};
 const q=new THREE.Quaternion(),eu=new THREE.Euler();
 const flush=()=>{for(const k in B){const a=A[k],b=B[k];
  if(a[0]||a[1]||a[2]){q.setFromEuler(eu.set(a[0],a[1],a[2],'YXZ'));b.quaternion.copy(pinv[k]).multiply(q).multiply(prest[k]).multiply(rest[k])}else b.quaternion.copy(rest[k]);
  a[0]=a[1]=a[2]=0}};

 // ---- 著色器：輪廓光＋掃光（接在晃胸的 patch 後面）----
 const U={uT:{value:0},uFx:{value:1},uFlash:{value:0},uHM:{value:null},uHang:{value:new THREE.Vector3()},uCape:{value:new THREE.Vector3()},uDbg:{value:0},uDbgV:{value:0},uRim:{value:new THREE.Vector3().fromArray(O.rim)}};
 const patch=m=>{const prev=m.onBeforeCompile;m.onBeforeCompile=(sh,r)=>{prev&&prev(sh,r);Object.assign(sh.uniforms,U);
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform sampler2D uHM;uniform float uT,uDbgV;uniform vec3 uHang,uCape;varying vec3 vMP,vVN,vVP;varying float vHW;')
   .replace('#include <begin_vertex>',`#include <begin_vertex>
{vec3 p=(uQ*vec4(transformed,1.)).xyz;vMP=p;
 // 頭髮：這個模型頭髮沒有骨頭，用貼圖顏色認（紅色＝頭髮），離頭越遠飄越多；髮根不動
 vec3 tc=texture2D(uHM,uv).rgb;float red=(1.-smoothstep(.22,.42,max(tc.g,tc.b)/max(tc.r,.02)))*smoothstep(.02,.06,tc.r);
 float hw=red*smoothstep(.78,.5,p.y);
 float sk=0.;
 vHW=uDbgV>1.5?red:hw;
 p+=uHang*hw+vec3(sin(uT*2.3+p.y*14.),sin(uT*1.7+p.x*9.)*.3,cos(uT*1.9+p.y*11.))*.007*hw
   +uCape*sk+vec3(sin(uT*2.+p.y*13.+p.x*7.),0.,cos(uT*1.6+p.y*10.))*.006*sk;
 transformed=(uQi*vec4(p,1.)).xyz;}`)
   .replace('#include <project_vertex>','#include <project_vertex>\nvVP=-mvPosition.xyz;vVN=normalize(transformedNormal);');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uT,uFx,uFlash,uDbg;uniform vec3 uRim;varying vec3 vMP,vVN,vVP;varying float vHW;')
   .replace('#include <dithering_fragment>',`
if(uFx>0.){vec3 n=normalize(vVN);if(!gl_FrontFacing)n=-n;vec3 v=normalize(vVP);
 float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
 float side=.5+.5*dot(normalize(n.xy+vec2(1e-4)),normalize(vec2(.5,.85)));   // 光從右上後方來
 vec3 add=uRim*rim*(.12+.6*side)*.8;
 float ph=fract(uT/6.),c=mix(-.25,1.55,ph/.45),s=vMP.y+vMP.x*.5;   // UR 掃光：每 6 秒一道
 float band=ph<.45?exp(-pow((s-c)/.03,2.)):0.;add+=vec3(1.,.94,.8)*band*(.2+.55*rim);
 add+=uRim*uFlash*(.12+.5*rim);
 gl_FragColor.rgb+=add*uFx;}
if(uDbg>.5)gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(0.,1.,.3),clamp(vHW,0.,1.)*.8);
#include <dithering_fragment>`)};
  const pk=m.customProgramCacheKey;m.customProgramCacheKey=()=>(pk?pk.call(m):'')+'+rig';m.needsUpdate=true};
 root.traverse(o=>{if(o.isMesh){o.frustumCulled=false;U.uHM.value=o.material.map;patch(o.material)}});

 // ---- 粒子：往上飄的火星，分佈在人物前後（前面的只放兩側，不擋身體）----
 const pr=Math.min(devicePixelRatio,2),v3=a=>`vec3(${a.map(x=>x.toFixed(3)).join(',')})`;
 const ND=170,dp=[],ds=[];
 while(dp.length<ND*3){const x=(Math.random()*2-1)*0.95,y=Math.random()*1.25-0.12,z=Math.random()*1.9-1.2;
  if(z>-0.3&&Math.abs(x)<0.36)continue;dp.push(x,y,z);ds.push(Math.random(),Math.random(),Math.random(),Math.random())}
 const dg=new THREE.BufferGeometry();dg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(dp),3));dg.setAttribute('sd',new THREE.BufferAttribute(new Float32Array(ds),4));
 const dust=new THREE.Points(dg,new THREE.ShaderMaterial({uniforms:{uT:U.uT,uFx:U.uFx,uFlash:U.uFlash,uPR:{value:pr}},
  vertexShader:`uniform float uT,uFx,uFlash,uPR;attribute vec4 sd;varying float vA;varying vec3 vC;
void main(){vec3 p=position;float ph=fract(uT*(.035+sd.x*.05)+sd.y);p.y=mix(-.12,1.15,fract(position.y+ph));p.x+=sin(uT*.7+sd.z*6.+p.y*4.)*.035;
 vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
 float near=clamp((position.z+1.2)/1.9,0.,1.);gl_PointSize=uPR*(3.+sd.w*5.+near*9.)*(2./-mv.z);
 vA=uFx*(.4+.55*sd.z+uFlash*.5)*(.45+.55*sin(uT*(2.+sd.w*3.)+sd.x*30.))*(1.-near*.45)*smoothstep(1.15,.8,p.y);vC=mix(${v3(O.dust[0])},${v3(O.dust[1])},sd.y);}`,
  fragmentShader:`varying float vA;varying vec3 vC;void main(){vec2 d=gl_PointCoord-.5;float r=length(d);if(r>.5)discard;vec3 c=vC*max(vA,0.)*pow(1.-r*2.,1.8);gl_FragColor=vec4(c,max(c.r,max(c.g,c.b)));}`,
  transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneFactor}));
 dust.frustumCulled=false;dust.renderOrder=1;root.add(dust);

 // ---- 狀態 ----
 const V=()=>new THREE.Vector3();
 const st={t:0,on:true,hang:V(),gv:V(),cape:V(),cv:V(),head:V(),hv:V(),body:V(),bv:V(),arm:V(),av:V(),flinch:0,fv:0,flash:0,wave:{L:0,R:0},waveT:{L:-9,R:-9},bob:0,bobv:0};
 const spring=(x,v,tg,k,d,dt)=>{v.addScaledVector(tg.clone().sub(x).multiplyScalar(k).addScaledVector(v,-d),dt);x.addScaledVector(v,dt)};
 let lastAz=null,lastEl=0;const T=V(),cen=new THREE.Vector3(0,0.5,0),Z=V();
 const ss=x=>x*x*(3-2*x);
 const update=dt=>{dt=Math.min(dt,1/30);st.t+=dt;const t=st.t;U.uT.value=t;
  U.uFx.value+=((isOn()?1:0)-U.uFx.value)*Math.min(1,dt*6);dust.visible=U.uFx.value>0.01;
  st.flash=Math.max(0,st.flash-dt*1.6);U.uFlash.value=st.flash;
  if(!st.on){flush();return}
  const rel=camera.position.clone().sub(cen),az=Math.atan2(rel.x,rel.z),el=Math.asin(THREE.MathUtils.clamp(rel.y/rel.length(),-1,1));
  let daz=0,del=0;if(lastAz!==null){daz=THREE.MathUtils.clamp((az-lastAz)/dt,-4,4);del=THREE.MathUtils.clamp((el-lastEl)/dt,-4,4)}lastAz=az;lastEl=el;
  // 彈簧：頭（看向鏡頭＋待機小動作）、上半身（慣性）、手（慣性，比身體慢半拍）
  T.set(Math.sin(t*.6)*.02-el*.3,Math.sin(t*.43)*.05+Math.sin(t*1.1)*.012+az*.4,Math.sin(t*.31+1)*.035);spring(st.head,st.hv,T,50,8,dt);
  st.bv.z+=daz*.5*dt*8;st.bv.x-=del*.3*dt*8;spring(st.body,st.bv,Z,40,5,dt);if(st.body.length()>.22)st.body.setLength(.22);
  st.av.z+=daz*.9*dt*8;st.av.x-=del*.5*dt*8;spring(st.arm,st.av,Z,22,3,dt);if(st.arm.length()>.35)st.arm.setLength(.35);
  // 頭髮、裙擺：微風＋慣性（轉角度、甩手機會往反方向甩）
  st.gv.x-=daz*.05*dt*8;st.gv.y-=del*.02*dt*8;const gust=Math.pow(Math.max(0,Math.sin(t*.8)),3);
  T.set(Math.sin(t*.9)*.008+Math.sin(t*2.3+1)*.004+gust*.016,0,Math.sin(t*.7+2)*.006+gust*.006);spring(st.hang,st.gv,T,30,3.2,dt);if(st.hang.length()>.05)st.hang.setLength(.05);
  st.cv.x-=daz*.04*dt*8;st.cv.z+=del*.02*dt*8;
  T.set(Math.sin(t*.55+.5)*.006+gust*.012,0,Math.sin(t*.8)*.005+gust*.005);spring(st.cape,st.cv,T,18,2.6,dt);if(st.cape.length()>.04)st.cape.setLength(.04);
  U.uHang.value.copy(st.hang);U.uCape.value.copy(st.cape);
  st.fv+=(-st.flinch*160-st.fv*11)*dt;st.flinch+=st.fv*dt;
  st.bobv+=(-st.bob*200-st.bobv*10)*dt;st.bob+=st.bobv*dt;
  const br=Math.sin(t*1.9),br2=Math.sin(t*1.9-.6),w=Math.sin(t*.5),w2=Math.sin(t*.37+1);
  const bd=st.body,fl=st.flinch;
  // 重心左右換：骨盆側傾、腿反向補回來讓腳不滑；脊椎往回帶，肩膀保持水平
  const hz=w*.035,hy=w2*.05;
  add('Hips',fl*.05,hy,hz);add('LeftUpLeg',-fl*.05,-hy*.9,-hz);add('RightUpLeg',-fl*.05,-hy*.9,-hz);
  B.Hips.position.copy(rpos.Hips);B.Hips.position.x+=w*.006;B.Hips.position.z+=st.bob*.03-Math.abs(w)*.002;   // 骨架根節點有 -90° 轉向：local z＝世界 -y…由 Armature 決定，位移量很小
  add('Spine',-br*.01+bd.x*.35-fl*.1,-hy*.3,-hz*.6+bd.z*.35);
  add('Spine1',-br*.014+bd.x*.35-fl*.14,0,-hz*.3+bd.z*.35);
  add('Spine2',-br2*.018+bd.x*.3-fl*.1,hy*.2,-hz*.1+bd.z*.3);
  // 頭：脖子四成、頭六成
  const h=st.head;add('Neck',h.x*.4+br*.006,h.y*.4,h.z*.4-bd.z*.3);add('Head',h.x*.6-fl*.12,h.y*.6,h.z*.6-bd.z*.3);
  // 手：自然放下、手肘微彎；呼吸時肩膀微抬；慣性擺動；揮手
  for(const [S,sg] of [['Left',sL],['Right',-sL]]){const k=S[0];
   const age=t-st.waveT[k],target=age<1.9?1:0;st.wave[k]+=(target-st.wave[k])*Math.min(1,dt*(target?7:4));const ww=ss(Math.min(1,st.wave[k]));
   const sway=st.arm.z*.5+Math.sin(t*.8+(sg>0?0:1.3))*.02;
   add(S+'Shoulder',0,0,sg*(br2*.03+fl*.12+ww*.18));
   add(S+'Arm',(st.arm.x*.4-.06)*(1-ww)+fl*.1,sg*-.12*(1-ww),THREE.MathUtils.lerp(-sg*(O.armDown-fl*.18)+sway,sg*.95,ww));
   add(S+'ForeArm',THREE.MathUtils.lerp(-O.elbow-fl*.5+st.arm.x*.3,-.15,ww),0,ww*sg*(1.15+Math.sin(age*11)*.32)+(1-ww)*(sg*.08+sway*.4));
   add(S+'Hand',0,0,ww*sg*Math.sin(age*11-.8)*.25+(1-ww)*sg*.1);
   // 手指微彎，比較不像假人
   for(const f of ['Index','Middle','Ring','Pinky'])for(const n of [1,2,3])add(S+'Hand'+f+n,0,0,0);
  }
  flush()};
 // 手指自然彎曲：只做一次，改到 rest（往手掌方向彎：用骨頭自己的軸）
 const curl=new THREE.Quaternion();
 for(const S of ['Left','Right'])for(const f of ['Index','Middle','Ring','Pinky'])for(const n of [1,2,3]){const k=S+'Hand'+f+n;if(!B[k])continue;
  curl.setFromAxisAngle(new THREE.Vector3(1,0,0),(O.curl||0)*(n===1?.7:1));rest[k].multiply(curl)}

 // ---- 點一下的反應：看點的位置離哪個部位最近 ----
 const push=v=>{st.gv.addScaledVector(v,.5);st.cv.addScaledVector(v,.35);st.bv.z+=v.x*14;st.bv.x-=v.y*8;st.av.z+=v.x*26;st.av.x-=v.y*14;st.hv.z+=v.x*8};
 const nod=()=>{st.hv.x+=2.4;st.hv.z+=(Math.random()<.5?-1:1)*1.6};
 const wave=k=>{st.waveT[k]=st.t;st.hv.z+=(k==='L'?sL:-sL)*1.2};
 const flinchDo=()=>{st.fv+=2.6;st.bobv-=.5;st.flash=.8;jiggle&&jiggle.kick(new THREE.Vector3(0,.35,.05))};
 const P=V(),scr=(k,r)=>{B[k].getWorldPosition(P).project(camera);return [(P.x+1)/2*r.width+r.left,(1-P.y)/2*r.height+r.top]};
 let down=null;
 // 卡面會把指標抓走（拖曳換角度用），放開的事件到不了畫布，所以按下聽卡面、放開聽整頁
 (dom.parentElement||dom).addEventListener('pointerdown',e=>{if(e.target.closest&&e.target.closest('button'))return;down={x:e.clientX,y:e.clientY,t:performance.now(),id:e.pointerId}},true);
 addEventListener('pointerup',e=>{if(!down||e.pointerId!==down.id)return;const d=down;down=null;
  if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>8||performance.now()-d.t>400)return;
  const r=dom.getBoundingClientRect(),unit=Math.hypot(...scr('Head',r).map((v,i)=>v-scr('Hips',r)[i]));   // 頭到骨盆的螢幕距離當尺
  let best=null,bd=unit*.34;
  for(const [k,act] of [['HeadTop_End','head'],['Head','head'],['LeftHand','L'],['LeftForeArm','L'],['RightHand','R'],['RightForeArm','R'],['Spine2','body'],['Spine','body'],['Hips','body'],['LeftLeg','body'],['RightLeg','body'],['LeftUpLeg','body'],['RightUpLeg','body']]){
   if(!B[k])continue;const [x,y]=scr(k,r),dd=Math.hypot(e.clientX-x,e.clientY-y);if(dd<bd){bd=dd;best=act}}
  if(best==='head')nod();else if(best==='L'||best==='R')wave(best);else if(best==='body')flinchDo()});
 addEventListener('pointercancel',()=>{down=null});
 return {update,push,nod,wave,flinch:flinchDo,B,U,st,O,sL};
}
