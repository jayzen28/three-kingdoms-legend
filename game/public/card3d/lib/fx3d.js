// 3D 卡的其他效果（✅ Jay 2026-12-10：技能特寫、抽卡登場以外都做）
//  ・頭髮、袖子、裙擺飄動（彈簧，跟著轉角度／甩手機／微風）
//  ・呼吸、待機輕微擺頭（會稍微看向鏡頭）、點頭點身體有反應
//  ・UR 特效：金色輪廓光、掃光、錘子發光＋火星、前後有景深的光塵
// 部位用模型座標的範圍分（這個模型沒有骨架）：模型寬 x ±0.34、高 y 0..1、正面朝 +z。
// 換模型時要重量下面 R 的範圍。
import * as THREE from 'three';
const R={
 neck:[-0.01,0.74,0.0],        // 擺頭的支點
 headY:[0.69,0.79],            // 這個高度以上跟著頭動
 hammerX:-0.2,                 // 這個 x 以左是錘子（不跟頭動、會發光）
 hammerY:0.72,
 hammerC:[-0.28,0.86,0.02],    // 錘頭中心（火星從這裡冒）
};
export function createFX(root,{camera,dom,jiggle,isOn}){
 const U={uT:{value:0},uBr:{value:0},uHR:{value:new THREE.Vector3()},uHang:{value:new THREE.Vector3()},uCape:{value:new THREE.Vector3()},
  uSq:{value:0},uFx:{value:1},uFlash:{value:0}};
 const n3=a=>`vec3(${a.map(v=>v.toFixed(3)).join(',')})`;
 const VDECL=`
uniform float uT,uBr,uSq,uFx,uFlash;uniform vec3 uHR,uHang,uCape;varying vec3 vMP,vVN,vVP;
mat3 fxRot(vec3 a){float cx=cos(a.x),sx=sin(a.x),cy=cos(a.y),sy=sin(a.y),cz=cos(a.z),sz=sin(a.z);
 return mat3(cy,0.,-sy, 0.,1.,0., sy,0.,cy)*mat3(1.,0.,0., 0.,cx,sx, 0.,-sx,cx)*mat3(cz,sz,0., -sz,cz,0., 0.,0.,1.);}`;
 const VBODY=`
{vec3 p=(uQ*vec4(transformed,1.)).xyz;vMP=p;
 // 呼吸：上半身微微起伏
 p.y+=uBr*.006*smoothstep(.28,.7,p.y);
 // 頭：繞脖子轉（錘子那側不跟著動）
 float hw=smoothstep(${R.headY[0]},${R.headY[1]},p.y)*smoothstep(${(R.hammerX-0.035).toFixed(3)},${(R.hammerX+0.03).toFixed(3)},p.x);
 vec3 pv=${n3(R.neck)};p=pv+fxRot(uHR*hw)*(p-pv);
 // 右邊那圈頭髮＋垂下來的袖子：離頭越遠飄越多
 float hl=pow(smoothstep(.14,.34,p.x),1.5)*smoothstep(.56,.68,p.y);
 float sl=smoothstep(.2,.34,p.x)*smoothstep(.33,.42,p.y)*(1.-smoothstep(.5,.6,p.y));
 p+=uHang*(hl+sl*.6)+vec3(sin(uT*2.3+p.y*14.),sin(uT*1.7+p.x*9.)*.4,cos(uT*1.9+p.y*11.))*.012*(hl+sl*.7);   // 加一點波浪，才像在飄而不是整塊平移
 // 裙擺：越下面飄越多（握錘的手和錘柄不動）
 float cw=smoothstep(.5,.04,p.y)*smoothstep(${(R.hammerX+0.01).toFixed(3)},${(R.hammerX+0.09).toFixed(3)},p.x);
 float cw2=cw*cw*(.6+.4*smoothstep(-.1,.3,p.x));p+=uCape*cw2+vec3(sin(uT*2.+p.y*13.+p.x*7.),0.,cos(uT*1.6+p.y*10.))*.011*cw2;
 // 點身體的小彈跳（腳底不動）
 p.y*=1.-uSq;p.xz*=1.+uSq*.5;
 transformed=(uQi*vec4(p,1.)).xyz;}
#include <project_vertex>
vVP=-mvPosition.xyz;vVN=normalize(normalMatrix*normal);`;
 const FDECL=`uniform float uT,uFx,uFlash;varying vec3 vMP,vVN,vVP;`;
 const FBODY=`
if(uFx>0.){vec3 n=normalize(vVN);if(!gl_FrontFacing)n=-n;vec3 v=normalize(vVP);
 float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
 float side=.5+.5*dot(normalize(n.xy+vec2(1e-4)),normalize(vec2(-.45,.9)));   // 光從左上後方來
 vec3 add=vec3(1.,.8,.45)*rim*(.15+.55*side)*.75;
 // UR 掃光：每 6 秒一道斜光從下往上掃過全身
 float ph=fract(uT/6.),c=mix(-.25,1.55,ph/.45),s=vMP.y+vMP.x*.5;
 float band=ph<.45?exp(-pow((s-c)/.03,2.)):0.;add+=vec3(1.,.94,.78)*band*(.2+.55*rim);
 // 錘子發光（呼吸般明暗），點錘子時閃一下
 float hm=smoothstep(${(R.hammerX+0.02).toFixed(3)},${(R.hammerX-0.03).toFixed(3)},vMP.x)*smoothstep(${R.hammerY.toFixed(3)},${(R.hammerY+0.05).toFixed(3)},vMP.y);
 float pulse=.55+.45*sin(uT*2.4);add+=vec3(1.,.72,.32)*hm*((.1+.7*rim)*pulse+uFlash*.6);
 gl_FragColor.rgb+=add*uFx;}
#include <dithering_fragment>`;
 const patch=m=>{const prev=m.onBeforeCompile;m.onBeforeCompile=(sh,r)=>{prev&&prev(sh,r);Object.assign(sh.uniforms,U);
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>'+VDECL).replace('#include <project_vertex>',VBODY);
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\n'+FDECL).replace('#include <dithering_fragment>',FBODY)};
  const pk=m.customProgramCacheKey;m.customProgramCacheKey=()=>(pk?pk.call(m):'')+'+fx';m.needsUpdate=true};
 let mesh=null;
 root.traverse(o=>{if(o.isMesh){mesh=o;if(!o.geometry.attributes.normal)o.geometry.computeVertexNormals();patch(o.material)}});

 // ---- 粒子：錘子火星＋前後景深光塵（跟著鏡頭轉，自然有遠近視差）----
 const pr=Math.min(devicePixelRatio,2);
 const ptsMat=(vs,fs)=>new THREE.ShaderMaterial({uniforms:{uT:U.uT,uFx:U.uFx,uFlash:U.uFlash,uPR:{value:pr}},vertexShader:vs,fragmentShader:fs,
  transparent:true,depthWrite:false,blending:THREE.CustomBlending,
  // 畫布是透明的：顏色和不透明度都用相加，粒子在背景上才是亮點而不是黑點
  blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneFactor});
 const FS=`varying float vA;varying vec3 vC;void main(){vec2 d=gl_PointCoord-.5;float r=length(d);if(r>.5)discard;vec3 c=vC*max(vA,0.)*pow(1.-r*2.,1.8);gl_FragColor=vec4(c,max(c.r,max(c.g,c.b)));}`;
 // 錘子火星
 const NS=48,sd=new Float32Array(NS*4);for(let i=0;i<NS*4;i++)sd[i]=Math.random();
 const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(NS*3),3));sg.setAttribute('sd',new THREE.BufferAttribute(sd,4));
 const sparks=new THREE.Points(sg,ptsMat(`uniform float uT,uFx,uFlash,uPR;attribute vec4 sd;varying float vA;varying vec3 vC;
void main(){float sp=.35+sd.y*.4+uFlash*.8;float ph=fract(uT*sp*.5+sd.x);
 vec3 p=${n3(R.hammerC)}+vec3((sd.z-.5)*.16+sin(uT*1.3+sd.w*6.)*.02*ph,(sd.w-.5)*.12+ph*(.22+uFlash*.15),(sd.y-.5)*.16);
 vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
 gl_PointSize=uPR*(5.+sd.z*6.)*(1.+uFlash)*(2./-mv.z);vA=uFx*sin(ph*3.1416)*(.5+.5*sin(uT*9.+sd.x*20.))*(.7+uFlash);
 vC=mix(vec3(1.,.55,.2),vec3(1.,.92,.6),sd.w);}`,FS));
 sparks.frustumCulled=false;sparks.renderOrder=2;
 // 光塵：分佈在人物前後，前面那些只放兩側，不擋身體
 const ND=150,dp=[],ds=[];
 while(dp.length<ND*3){const x=(Math.random()*2-1)*0.95,y=Math.random()*1.2-0.1,z=Math.random()*1.9-1.2;
  if(z>-0.3&&Math.abs(x)<0.42)continue;dp.push(x,y,z);ds.push(Math.random(),Math.random(),Math.random(),Math.random())}
 const dg=new THREE.BufferGeometry();dg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(dp),3));dg.setAttribute('sd',new THREE.BufferAttribute(new Float32Array(ds),4));
 const dust=new THREE.Points(dg,ptsMat(`uniform float uT,uFx,uPR;attribute vec4 sd;varying float vA;varying vec3 vC;
void main(){vec3 p=position;p.y+=mod(uT*(.015+sd.x*.02)+sd.y,1.)*.3-.15;p.x+=sin(uT*.4+sd.z*6.)*.03;
 vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
 float near=clamp((position.z+1.2)/1.9,0.,1.);gl_PointSize=uPR*(3.+sd.w*5.+near*9.)*(2./-mv.z);
 vA=uFx*(.45+.5*sd.z)*(.5+.5*sin(uT*(1.+sd.w)+sd.x*30.))*(1.-near*.45);vC=mix(vec3(1.,.82,.5),vec3(.75,1.,.85),sd.y*.6);}`,FS));
 dust.frustumCulled=false;dust.renderOrder=1;
 root.add(sparks,dust);

 // ---- 彈簧狀態 ----
 const st={t:0,head:new THREE.Vector3(),hv:new THREE.Vector3(),hang:new THREE.Vector3(),gv:new THREE.Vector3(),
  cape:new THREE.Vector3(),cv:new THREE.Vector3(),sq:0,sv:0,flash:0};
 const spring=(x,v,tg,k,d,dt)=>{v.addScaledVector(tg.clone().sub(x).multiplyScalar(k).addScaledVector(v,-d),dt);x.addScaledVector(v,dt)};
 let lastAz=null,lastEl=0;const T=new THREE.Vector3(),cen=new THREE.Vector3(0,0.5,0);
 const update=dt=>{dt=Math.min(dt,1/30);st.t+=dt;const t=st.t;U.uT.value=t;
  U.uFx.value+=((isOn()?1:0)-U.uFx.value)*Math.min(1,dt*6);
  sparks.visible=dust.visible=U.uFx.value>0.01;
  U.uBr.value=Math.sin(t*1.9);
  // 鏡頭轉動的角速度 → 頭髮、裙擺往反方向甩
  const rel=camera.position.clone().sub(cen),az=Math.atan2(rel.x,rel.z),el=Math.asin(THREE.MathUtils.clamp(rel.y/rel.length(),-1,1));
  let daz=0,del=0;if(lastAz!==null){daz=THREE.MathUtils.clamp((az-lastAz)/dt,-4,4);del=THREE.MathUtils.clamp((el-lastEl)/dt,-4,4)}lastAz=az;lastEl=el;
  // 頭：待機輕擺＋稍微看向鏡頭（x＝點頭、y＝轉頭、z＝歪頭）
  T.set(Math.sin(t*.6)*.012-el*.18,Math.sin(t*.43)*.03+Math.sin(t*1.1)*.008+az*.22,Math.sin(t*.31+1)*.022);
  spring(st.head,st.hv,T,55,7,dt);
  // 頭髮、袖子：微風＋慣性
  st.gv.x-=daz*.13*dt*8;st.gv.y-=del*.07*dt*8;
  const gust=Math.pow(Math.max(0,Math.sin(t*.8)),3);   // 每 8 秒左右一陣風
  T.set(Math.sin(t*.9)*.014+Math.sin(t*2.3+1)*.007+gust*.03,Math.sin(t*1.3)*.006,Math.sin(t*.7+2)*.012+gust*.012);
  spring(st.hang,st.gv,T,30,3.2,dt);if(st.hang.length()>.1)st.hang.setLength(.1);
  st.cv.x-=daz*.08*dt*8;st.cv.z+=del*.05*dt*8;
  T.set(Math.sin(t*.55+.5)*.011+Math.sin(t*1.7)*.005+gust*.022,0,Math.sin(t*.8)*.009+gust*.01);
  spring(st.cape,st.cv,T,18,2.6,dt);if(st.cape.length()>.075)st.cape.setLength(.075);
  st.sv+=(-st.sq*220-st.sv*9)*dt;st.sq+=st.sv*dt;
  st.flash=Math.max(0,st.flash-dt*1.4);
  U.uHR.value.copy(st.head);U.uHang.value.copy(st.hang);U.uCape.value.copy(st.cape);U.uSq.value=st.sq;U.uFlash.value=st.flash};

 // ---- 點一下的反應（拖曳不算；胸部那邊由晃胸處理）----
 const push=v=>{st.gv.addScaledVector(v,1.2);st.cv.addScaledVector(v,.8)};
 const nod=()=>{st.hv.x+=1.6;st.hv.z+=(Math.random()-.5)*.8;push(new THREE.Vector3(.04,.05,0))};
 const bounce=()=>{st.sv-=.32;push(new THREE.Vector3(.05,.08,.03));jiggle&&jiggle.kick(new THREE.Vector3(0,.35,.05))};
 const hammer=()=>{st.flash=1;bounce()};
 const rc=new THREE.Raycaster(),ndc=new THREE.Vector2();let down=null;
 // 卡面會把指標抓走（拖曳換角度用），放開的事件到不了畫布，所以按下聽卡面、放開聽整頁
 (dom.parentElement||dom).addEventListener('pointerdown',e=>{if(e.target.closest&&e.target.closest('button'))return;down={x:e.clientX,y:e.clientY,t:performance.now(),id:e.pointerId}},true);
 addEventListener('pointerup',e=>{if(!down||e.pointerId!==down.id)return;const d=down;down=null;
  if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>8||performance.now()-d.t>400||!mesh)return;
  const r=dom.getBoundingClientRect();ndc.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
  rc.setFromCamera(ndc,camera);const h=rc.intersectObject(mesh,false)[0];if(!h)return;
  const p=mesh.parent.worldToLocal(h.point.clone());
  if(p.x<R.hammerX&&p.y>R.hammerY-0.04)hammer();else if(p.y>R.headY[0]+0.02)nod();else bounce()});
 addEventListener('pointercancel',()=>{down=null});
 return {update,push,nod,bounce,hammer,U,st};
}
