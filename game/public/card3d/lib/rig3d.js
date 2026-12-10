// 有骨架的 3D 卡（周瑜起）：動作全部由骨頭帶，不再用「模型座標範圍」硬切部位。
//  ・待機：手自然放下、呼吸、重心左右換、頭會看向鏡頭
//  ・甩手機／轉角度：上半身和手有慣性地晃
//  ・點頭→點頭歪頭；點手→揮手；點身體→嚇一跳往後縮
//  ・UR 特效：輪廓光、掃光、前後景深的火星光塵（周瑜＝火）
// 骨架是 Tripo 綁的 Mixamo 人形骨架（mixamorig:*）。模型正面朝 +z、y 向上、高度 0..1。
import * as THREE from 'three';
export function createRig(root,{camera,dom,jiggle,isOn,opts={}}){
 const O=Object.assign({bust:.02,waist:.07,hipw:.05,flare:.028,lit:1,outline:.0016,mouth:['0.0','0.8335','0.0135'],eye:['0.0205','0.8625','0.0165','0.0120'],skin:'.933,.875,.816',rim:[1,.62,.3],dust:[[1,.5,.18],[1,.86,.5]]},opts);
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
 const U={uFT:{value:null},uGaze:{value:new THREE.Vector2()},uFace:{value:1},uHeadY:{value:0},uOut:{value:0},uBody:{value:new THREE.Vector4(O.bust,O.waist,O.hipw,O.flare)},uLit:{value:O.lit},uEye:{value:new THREE.Vector4()},uHandV:{value:new THREE.Vector3()},uFlame:{value:0},uT:{value:0},uFx:{value:1},uFlash:{value:0},uHM:{value:null},uHang:{value:new THREE.Vector3()},uCape:{value:new THREE.Vector3()},uDbg:{value:0},uDbgV:{value:0},uRim:{value:new THREE.Vector3().fromArray(O.rim)}};
 const patch=m=>{const prev=m.onBeforeCompile;m.onBeforeCompile=(sh,r)=>{prev&&prev(sh,r);Object.assign(sh.uniforms,U);
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform sampler2D uHM;uniform float uT,uDbgV,uOut;uniform vec4 uBody;uniform vec3 uHang,uCape;varying vec3 vMP,vVN,vVP;varying float vHW;')
   .replace('#include <begin_vertex>',`#include <begin_vertex>
{vec3 p=(uQ*vec4(transformed,1.)).xyz;vMP=p;
 // 頭髮：這個模型頭髮沒有骨頭，用貼圖顏色認（紅色＝頭髮），離頭越遠飄越多；髮根不動
 vec3 tc=texture2D(uHM,uv).rgb;float red=(1.-smoothstep(.22,.42,max(tc.g,tc.b)/max(tc.r,.02)))*smoothstep(.02,.06,tc.r);
 float hw=red*smoothstep(.78,.5,p.y);
 float sk=0.;
 // 身材：Tripo 把比例縮成普通人，這裡照 2D 卡面拉回來（胸部往前外撐、腰收、臀寬）。手臂（|x| 大）不動
 float torso=1.-smoothstep(.1,.135,abs(p.x));
 for(int i=0;i<2;i++){float sx=i==0?-1.:1.;vec3 c=vec3(sx*.043,.706,.1),b=vec3(sx*.03,.71,.02);
  vec3 dd=(p-c)/vec3(.07,.075,.075);float w=(1.-smoothstep(.35,1.,length(dd)))*step(.03,p.z)*torso;
  p+=normalize(p-b)*uBody.x*w;p.y-=uBody.x*.25*w;}
 float wy=(1.-smoothstep(0.,.05,abs(p.y-.628)))*torso;p.xz=mix(p.xz,vec2(0.,.03)+(p.xz-vec2(0.,.03))*(1.-uBody.y),wy);
 float hy=(1.-smoothstep(0.,.07,abs(p.y-.535)))*torso;p.x*=1.+uBody.z*hy;p.z=mix(p.z,.03+(p.z-.03)*(1.+uBody.z*.6),hy*step(p.z,.03));
 // 頭髮往外飛散（2D 卡面是大片散開）
 p.x+=sign(p.x)*hw*hw*uBody.w*(.8+.2*sin(uT*.8));p.z-=hw*hw*uBody.w*.4;
 vHW=uDbgV>1.5?red:hw;
 p+=uHang*hw+vec3(sin(uT*2.3+p.y*14.),sin(uT*1.7+p.x*9.)*.3,cos(uT*1.9+p.y*11.))*.011*hw
   +uCape*sk+vec3(sin(uT*2.+p.y*13.+p.x*7.),0.,cos(uT*1.6+p.y*10.))*.006*sk;
 transformed=(uQi*vec4(p,1.)).xyz;}`)
   .replace('#include <project_vertex>','#include <project_vertex>\nvVP=-mvPosition.xyz;vVN=normalize(transformedNormal);if(uOut>0.){mvPosition.xyz+=vVN*uOut*(.6+.4*clamp(-mvPosition.z/2.,.3,1.2));vec4 mv2=mvPosition;mv2.z-=uOut*4.;gl_Position=projectionMatrix*mvPosition;gl_Position.z=(projectionMatrix*mv2).z*gl_Position.w/(projectionMatrix*mv2).w;}')   // 深度往後推，內層的面才不會穿出來變黑塊;
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uT,uFx,uFlash,uDbg,uFlame,uOut,uLit;uniform vec3 uRim,uHandV;uniform vec4 uEye;uniform vec2 uGaze;uniform float uFace;uniform sampler2D uFT;uniform float uHeadY;varying vec3 vMP,vVN,vVP;varying float vHW;')
   .replace('#include <dithering_fragment>',`
vec3 fxFlat=vec3(0.);
if(uHeadY>0.&&vMP.y>uHeadY)discard;   // 2D 頭：3D 的頭整顆不畫
if(uOut>0.){gl_FragColor.rgb=vec3(.17,.07,.06);}else{
// 賽璐璐光影：左上來光，背光面壓一層偏紫的陰影；皮膚、金屬有硬邊亮面（2D 卡面的畫法），不是寫實打光
if(uLit>0.){vec3 n=normalize(vVN);if(!gl_FrontFacing)n=-n;vec3 l=normalize(vec3(-.45,.6,.66)),v=normalize(vVP),hh=normalize(l+v);
 vec3 c0=gl_FragColor.rgb;float lum=dot(c0,vec3(.3,.59,.11)),sat=max(c0.r,max(c0.g,c0.b))-min(c0.r,min(c0.g,c0.b));
 float sh=smoothstep(-.12,.1,dot(n,l));gl_FragColor.rgb*=mix(vec3(.8,.7,.76),vec3(1.),mix(1.,sh,uLit*(1.-.75*smoothstep(.82,.84,vMP.y)*step(.045,vMP.z))));   // 臉上的陰影減到很淡，免得臉髒
 float skin=smoothstep(.62,.78,lum)*smoothstep(.34,.2,sat)*smoothstep(.02,.07,c0.r-c0.b);
 float gold=smoothstep(.2,.4,c0.r-c0.b)*smoothstep(.45,.65,c0.r)*step(c0.b,c0.g)*step(c0.r*.55,c0.g);
 float sp=dot(n,hh);skin*=1.-smoothstep(.79,.81,vMP.y);   // 頭部不加亮面（臉和頭髮會出現白塊）
 gl_FragColor.rgb+=vec3(1.,.97,.94)*smoothstep(.972,.985,sp)*skin*.5*uLit+vec3(1.,.9,.6)*smoothstep(.93,.97,sp)*gold*.45*uLit;}
if(uFx>0.){vec3 n=normalize(vVN);if(!gl_FrontFacing)n=-n;vec3 v=normalize(vVP);
 float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
 float side=.5+.5*dot(normalize(n.xy+vec2(1e-4)),normalize(vec2(.5,.85)));   // 光從右上後方來
 vec3 add=uRim*rim*(.12+.6*side)*.8;
 float ph=fract(uT/6.),c=mix(-.25,1.55,ph/.45),s=vMP.y+vMP.x*.5;   // UR 掃光：每 6 秒一道
 float band=ph<.45?exp(-pow((s-c)/.03,2.)):0.;add+=vec3(1.,.94,.8)*band*(.2+.55*rim);fxFlat+=vec3(1.,.94,.8)*band*.2;
 add+=uRim*uFlash*(.12+.5*rim);
 float hd=length(-vVP-uHandV);add+=vec3(1.,.55,.2)*uFlame*(exp(-hd*hd/.012)*.55+exp(-hd*hd/.09)*.12*(.6+.4*sin(uT*17.)));   // 掌心火光照在身上
 float hg=exp(-hd*hd/.012)*.55+exp(-hd*hd/.09)*.12;fxFlat=(fxFlat+vec3(1.,.55,.2)*uFlame*hg+uRim*uFlash*.12)*uFx;   // 重畫的眼睛和嘴也要吃到同樣的掃光、火光，不然會像補丁
 gl_FragColor.rgb+=add*uFx;}
// 臉：Tripo 生出來的是圓圓的娃娃眼，跟 2D 卡面完全不像（✅ Jay 2026-12-10：臉最重要，要原圖的臉，不要手畫）。
// 所以把原圖的眼睛和嘴（face.png，已轉正、對好膚色）依模型座標直接貼在臉上；瀏海比臉突出，用深度排除。
// 臉沒有表情骨架，眨眼是在貼上去的眼睛上再畫眼皮。uEye＝(左眼閉合, 右眼閉合, 未用, 閉眼弧度)
if(uFace>0.&&vMP.z>.05&&vMP.y>.818&&vMP.y<.89&&abs(vMP.x)<.04&&vMP.z<.086-12.*vMP.x*vMP.x){
 vec3 SK=vec3(${O.skin})+fxFlat,LASH=vec3(.25,.13,.11);
 vec4 ft=texture2D(uFT,vec2((vMP.x+.04)/.08,(vMP.y-.815)/.08));
 for(int i=0;i<2;i++){float sx=i==0?-1.:1.;float c=i==0?uEye.x:uEye.y;
  vec2 m=(vMP.xy-vec2(sx*${O.eye[0]},${O.eye[1]}))/${O.eye[2]};float rr=length((m-vec2(sx*.2,.0))/vec2(1.62,.9));if(rr>1.)continue;
  gl_FragColor.rgb=mix(gl_FragColor.rgb,SK,1.-smoothstep(.8,1.,rr));          // 先把模型原本的眼睛蓋成皮膚
  gl_FragColor.rgb=mix(gl_FragColor.rgb,ft.rgb+fxFlat,ft.a);
  if(c>.02){float t=m.x/.95,k=max(1.-t*t,0.),line=mix(.62,-.3+uEye.w*k*.45,c);
   float in_=1.-smoothstep(.8,1.,length(m/vec2(1.05,.7)));
   float lid=max(smoothstep(-.05,.05,m.y-line),smoothstep(.7,.95,c))*in_;
   gl_FragColor.rgb=mix(gl_FragColor.rgb,SK*(1.-.05*smoothstep(.4,0.,abs(m.y-line))),lid);
   gl_FragColor.rgb=mix(gl_FragColor.rgb,LASH,(1.-smoothstep(.05,.13,abs(m.y-line)))*in_*smoothstep(.05,.3,c)*(1.-smoothstep(.7,.95,abs(t))));}}
 {vec2 m=(vMP.xy-vec2(${O.mouth[0]},${O.mouth[1]}))/${O.mouth[2]};float rr=length((m+vec2(0.,.12))/vec2(1.3,.85));
  if(rr<1.){gl_FragColor.rgb=mix(gl_FragColor.rgb,SK,1.-smoothstep(.7,1.,rr));gl_FragColor.rgb=mix(gl_FragColor.rgb,ft.rgb+fxFlat,ft.a);}}}
}
if(uHeadY>0.&&uOut<=0.){vec3 c=gl_FragColor.rgb;float hm=smoothstep(.55,.35,max(c.g,c.b)/max(c.r,.001))*step(.12,c.r);gl_FragColor.rgb=mix(c,c*vec3(.97,1.,1.)+vec3(.02,.2,.2)*c.r,hm);}   // 3D 後髮的顏色往原圖頭髮靠
if(uDbg>.5)gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(0.,1.,.3),clamp(vHW,0.,1.)*.8);
#include <dithering_fragment>`)};
  const pk=m.customProgramCacheKey;m.customProgramCacheKey=()=>(pk?pk.call(m):'')+'+rig';m.needsUpdate=true};
 root.traverse(o=>{if(o.isMesh){o.frustumCulled=false;U.uHM.value=o.material.map;patch(o.material)}});
 // 墨線勾邊：同一個模型再畫一次背面、沿法線往外推一點點、塗成深色（跟著骨架、頭髮、胸部一起動）
 let outline=null;
 if(O.outline>0){let src=null;root.traverse(o=>{if(o.isSkinnedMesh&&!src)src=o});
  if(src){const om=new THREE.MeshBasicMaterial({map:src.material.map,side:THREE.BackSide});jiggle&&jiggle.patch(om);patch(om);
   const prev=om.onBeforeCompile;om.onBeforeCompile=(sh,r)=>{prev(sh,r);sh.uniforms.uOut={value:O.outline}};
   const pk=om.customProgramCacheKey;om.customProgramCacheKey=()=>pk.call(om)+'+out';
   outline=new THREE.SkinnedMesh(src.geometry,om);outline.bind(src.skeleton,src.bindMatrix);outline.frustumCulled=false;outline.renderOrder=-1;src.parent.add(outline)}}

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

 // ---- 掌心火焰（跟著手走）----
 const NF=70,fs_=new Float32Array(NF*4);for(let i=0;i<NF*4;i++)fs_[i]=Math.random();
 const fg=new THREE.BufferGeometry();fg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(NF*3),3));fg.setAttribute('sd',new THREE.BufferAttribute(fs_,4));
 const UF={uHand:{value:new THREE.Vector3()}};
 const flame=new THREE.Points(fg,new THREE.ShaderMaterial({uniforms:{uT:U.uT,uFlame:U.uFlame,uPR:{value:pr},uHand:UF.uHand},
  vertexShader:`uniform float uT,uFlame,uPR;uniform vec3 uHand;attribute vec4 sd;varying float vA;varying vec3 vC;
void main(){float ph=fract(uT*(.9+sd.y*.9)+sd.x);float w=1.-ph;
 vec3 p=uHand+vec3((sd.z-.5)*.045*w+sin(uT*5.+sd.w*20.)*.006*ph,.012+ph*(.07+sd.w*.06),(sd.w-.5)*.045*w);
 vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
 gl_PointSize=uPR*(10.+sd.z*16.)*(.35+w*.65)*(2./-mv.z);vA=uFlame*sin(min(ph*6.,1.)*1.5708)*w*.55;
 vC=mix(vec3(1.,.28,.05),vec3(1.,.85,.4),w*w);}`,
  fragmentShader:`varying float vA;varying vec3 vC;void main(){vec2 d=gl_PointCoord-.5;float r=length(d);if(r>.5)discard;vec3 c=vC*max(vA,0.)*pow(1.-r*2.,1.5);gl_FragColor=vec4(c,max(c.r,max(c.g,c.b)));}`,
  transparent:true,depthWrite:false,depthTest:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneFactor}));
 flame.frustumCulled=false;flame.renderOrder=3;root.add(flame);

 // ---- 手臂：指定「手要放哪裡」，用兩段骨頭的 IK 算出上臂、前臂方向 ----
 // 座標是模型座標、寫的是畫面右邊（+x）那隻手，另一隻自動鏡射。pole＝手肘朝哪邊。dir＝手指朝哪邊。loose＝放鬆程度（會跟著慣性晃）
 const POSE={
  relaxed:{hand:[.165,.5,.06],pole:[.6,0,-.8],dir:[.15,-1,.15],loose:1},
  hip:{hand:[.112,.6,.035],pole:[1,.1,-.55],dir:[-.45,-.85,.3],loose:0},
  flame:{hand:[.125,.69,.2],pole:[.5,-1,-.3],dir:[.25,.35,1],loose:.1},
  chin:{hand:[.045,.752,.125],pole:[.7,-1,.3],dir:[-.25,1,-.1],loose:0},
  point:{hand:[.08,.76,.3],pole:[.6,-1,0],dir:[0,.12,1],loose:0},
  flip0:{hand:[.07,.87,.02],pole:[1,.1,0],dir:[-.3,1,-.2],loose:0},
  flip1:{hand:[.25,.8,.02],pole:[.3,-1,-.2],dir:[1,.35,0],loose:.3},
  wave:{hand:[.2,.9,.05],pole:[1,-.5,0],dir:[.1,1,0],loose:0},
 };
 // 身體姿勢：hip＝骨盆側傾（正＝畫面右邊翹高）、tw＝轉身、lean＝前傾、hy/hz/hx＝頭轉／歪／抬下巴、knee＝哪隻腳放鬆彎膝（+1＝畫面右）
 const BODY={
  stand:{hip:-.075,tw:.1,lean:-.03,hy:-.26,hz:.2,hx:.04,knee:1},   // 頭的角度照 2D 卡面：微側、歪頭、收下巴
  flame:{hip:-.05,tw:-.16,lean:.0,hy:.22,hz:-.06,hx:.06,knee:1},
  chin:{hip:-.08,tw:.06,lean:.02,hy:-.05,hz:-.13,hx:-.03,knee:1},
  point:{hip:-.03,tw:-.22,lean:.1,hy:.12,hz:.0,hx:-.1,knee:1},
  flip:{hip:-.06,tw:.05,lean:-.05,hy:-.2,hz:.14,hx:-.14,knee:1},
  wave:{hip:-.04,tw:0,lean:0,hy:0,hz:.1,hx:-.03,knee:1},
 };
 const V=()=>new THREE.Vector3(),v=a=>new THREE.Vector3().fromArray(a);
 const arms={};
 for(const [S,sg] of [['Left',sL],['Right',-sL]]){const k=sg>0?'p':'n';
  const sh=wp(S+'Arm'),el=wp(S+'ForeArm'),ha=wp(S+'Hand'),mid=B[S+'HandMiddle1']?wp(S+'HandMiddle1'):ha.clone().add(ha.clone().sub(el));
  arms[k]={S,sg,sh,a:sh.distanceTo(el),b:el.distanceTo(ha),armRest:el.clone().sub(sh).normalize(),foreRest:ha.clone().sub(el).normalize(),handRest:mid.clone().sub(ha).normalize(),
   pose:k==='n'?'hip':'relaxed',hand:V(),pole:V(),dir:V(),loose:1,init:false,wv:0};}
 const mir=(a,sg)=>new THREE.Vector3(a[0]*sg,a[1],a[2]);
 const qa=new THREE.Quaternion(),qf=new THREE.Quaternion(),qh=new THREE.Quaternion(),qt=new THREE.Quaternion(),tv=V(),tv2=V(),tv3=V();
 const setLocal=(k,Q)=>{B[k].quaternion.copy(pinv[k]).multiply(Q).multiply(prest[k]).multiply(rest[k])};
 const solveArm=(A_,dt,extra)=>{const P=POSE[A_.pose],r=A_.init?1-Math.exp(-dt*5.5):1;A_.init=true;
  A_.hand.lerp(mir(P.hand,A_.sg),r);A_.pole.lerp(mir(P.pole,A_.sg),r);A_.dir.lerp(mir(P.dir,A_.sg),r);A_.loose+=(P.loose-A_.loose)*r;
  const T=tv.copy(A_.hand).add(extra).sub(A_.sh);let d=T.length();d=Math.min(d,(A_.a+A_.b)*.995);const dir=T.normalize();
  const cs=THREE.MathUtils.clamp((A_.a*A_.a+d*d-A_.b*A_.b)/(2*A_.a*d),-1,1),sn=Math.sqrt(1-cs*cs);
  const perp=tv2.copy(A_.pole).addScaledVector(dir,-A_.pole.dot(dir)).normalize();
  const armDir=tv3.copy(dir).multiplyScalar(cs).addScaledVector(perp,sn);                       // 上臂方向
  const foreDir=dir.multiplyScalar(d).addScaledVector(armDir,-A_.a).normalize();                // 前臂方向
  qa.setFromUnitVectors(A_.armRest,armDir);
  qf.setFromUnitVectors(tv2.copy(A_.foreRest).applyQuaternion(qa),foreDir).multiply(qa);
  qh.setFromUnitVectors(tv2.copy(A_.handRest).applyQuaternion(qf),tv.copy(A_.dir).normalize()).multiply(qf);
  setLocal(A_.S+'Arm',qa);setLocal(A_.S+'ForeArm',qt.copy(qa).invert().multiply(qf));setLocal(A_.S+'Hand',qt.copy(qf).invert().multiply(qh))};

 // ---- 狀態 ----
 const st={t:0,on:true,hang:V(),gv:V(),cape:V(),cv:V(),head:V(),hv:V(),body:V(),bv:V(),arm:V(),av:V(),flinch:0,fv:0,flash:0,bob:0,bobv:0,
  bodyPose:'stand',bp:Object.assign({},BODY.stand),act:null,actT:0,next:2.2,seq:0,auto:true,
  blink:0,blinkAt:1.5,wink:0,winkEye:0,happy:0,cool:0,gaze:new THREE.Vector2(),flame:0};
 const spring=(x,vv,tg,k,d,dt)=>{vv.addScaledVector(tg.clone().sub(x).multiplyScalar(k).addScaledVector(vv,-d),dt);x.addScaledVector(vv,dt)};
 let lastAz=null,lastEl=0;const T=V(),cen=new THREE.Vector3(0,0.5,0),Z=V(),ex=V();
 // ---- 招牌動作：會自己輪流做，也可以用點的觸發 ----
 const ACTS={
  flame:{dur:4.6,arm:'flame',body:'flame'},      // 掌心生火，低頭看火
  flip:{dur:1.9,arm:'flip0',body:'flip'},        // 撥頭髮
  chin:{dur:3.4,arm:'chin',body:'chin'},         // 手托下巴打量你
  point:{dur:2.6,arm:'point',body:'point'},      // 指向前方（下令）
  wave:{dur:2.0,arm:'wave',body:'wave'},
 };
 const ORDER=O.head?['flame','flip','point']:['flame','flip','chin','point'];   // 2D 頭時不做托下巴（手會擋到臉）
 const play=(name,side)=>{const a=ACTS[name];if(!a)return;if(st.act)endAct();st.act={name,side:side||'p',fired:false};st.actT=0;arms[st.act.side].pose=a.arm;st.bodyPose=a.body};
 const endAct=()=>{if(!st.act)return;const A_=arms[st.act.side];A_.pose=st.act.side==='n'?'hip':'relaxed';st.bodyPose='stand';st.act=null;st.next=st.t+3.2+Math.random()*2.5};
 const update=dt=>{dt=Math.min(dt,1/30);st.t+=dt;const t=st.t;U.uT.value=t;
  U.uFx.value+=((isOn()?1:0)-U.uFx.value)*Math.min(1,dt*6);dust.visible=U.uFx.value>0.01;
  st.flash=Math.max(0,st.flash-dt*1.6);U.uFlash.value=st.flash;
  if(!st.on){flush();flame.visible=false;return}
  const rel=camera.position.clone().sub(cen),az=Math.atan2(rel.x,rel.z),el=Math.asin(THREE.MathUtils.clamp(rel.y/rel.length(),-1,1));
  let daz=0,del=0;if(lastAz!==null){daz=THREE.MathUtils.clamp((az-lastAz)/dt,-4,4);del=THREE.MathUtils.clamp((el-lastEl)/dt,-4,4)}lastAz=az;lastEl=el;
  // 動作排程
  if(st.act){st.actT+=dt;const a=ACTS[st.act.name],A_=arms[st.act.side];
   if(st.act.name==='flip'&&st.actT>.75&&!st.act.fired){st.act.fired=true;A_.pose='flip1';st.gv.addScaledVector(new THREE.Vector3(A_.sg*.5,.12,-.1),1);st.hv.z+=A_.sg*1.5}
   if(st.actT>a.dur)endAct()}
  else if(st.auto&&t>st.next){play(ORDER[st.seq++%ORDER.length])}
  const wantFlame=st.act&&st.act.name==='flame'&&st.actT>.7&&st.actT<ACTS.flame.dur-.5?1:0;st.flame+=(wantFlame-st.flame)*Math.min(1,dt*(wantFlame?3:6));
  // 眼睛：平常半瞇（自信）、定時眨眼、被點到會單眼眨一下或笑瞇眼
  if(t>st.blinkAt){st.blink=1;st.blinkAt=t+1.8+Math.random()*3.5+(Math.random()<.2?-1.5:0)}
  st.blink=Math.max(0,st.blink-dt*7);st.wink=Math.max(0,st.wink-dt*1.5);st.happy=Math.max(0,st.happy-dt*1.3);
  const bl=Math.sin(Math.min(1,st.blink)*Math.PI),wk=Math.min(1,st.wink*2.5),hp=Math.min(1,st.happy*2.5);
  const coolNow=st.cool+(st.act&&(st.act.name==='point'||st.act.name==='chin')?0:0);
  const base=Math.max(coolNow,0),cl=[Math.max(base,bl,hp,st.winkEye===0?wk:0),Math.max(base,bl,hp,st.winkEye===1?wk:0)];
  // 眼珠看向鏡頭（轉手機時眼睛會跟著你）
  st.gaze.x+=(THREE.MathUtils.clamp(az*.55-st.head.y*.5,-.16,.16)-st.gaze.x)*Math.min(1,dt*8);st.gaze.y+=(THREE.MathUtils.clamp(el*.4+st.head.x*.4,-.07,.08)-st.gaze.y)*Math.min(1,dt*8);U.uGaze.value.copy(st.gaze);
  U.uEye.value.set(cl[0],cl[1],1-Math.max(hp,wk),THREE.MathUtils.lerp(-.22,.6,Math.max(hp,wk)));
  // 彈簧
  const bp=st.bp,bt=BODY[st.bodyPose],rb=1-Math.exp(-dt*4.5);for(const k in bt)if(k!=='knee')bp[k]+=(bt[k]-bp[k])*rb;
  T.set(Math.sin(t*.6)*.02-el*.3+bp.hx,Math.sin(t*.43)*.04+Math.sin(t*1.1)*.012+az*.4+bp.hy,Math.sin(t*.31+1)*.025+bp.hz);spring(st.head,st.hv,T,50,8,dt);
  st.bv.z+=daz*.5*dt*8;st.bv.x-=del*.3*dt*8;spring(st.body,st.bv,Z,40,5,dt);if(st.body.length()>.22)st.body.setLength(.22);
  st.av.x-=daz*.02*dt*8;spring(st.arm,st.av,Z,22,3,dt);if(st.arm.length()>.05)st.arm.setLength(.05);
  st.gv.x-=daz*.05*dt*8;st.gv.y-=del*.02*dt*8;const gust=Math.pow(Math.max(0,Math.sin(t*.8)),3);
  T.set(Math.sin(t*.9)*.008+Math.sin(t*2.3+1)*.004+gust*.016,0,Math.sin(t*.7+2)*.006+gust*.006);spring(st.hang,st.gv,T,30,3.2,dt);if(st.hang.length()>.06)st.hang.setLength(.06);
  U.uHang.value.copy(st.hang);
  st.fv+=(-st.flinch*160-st.fv*11)*dt;st.flinch+=st.fv*dt;
  st.bobv+=(-st.bob*200-st.bobv*10)*dt;st.bob+=st.bobv*dt;
  const br=Math.sin(t*1.9),br2=Math.sin(t*1.9-.6),w=Math.sin(t*.5),bd=st.body,fl=st.flinch;
  // 站姿：重心放一腳（骨盆側傾、另一腳膝蓋微彎），脊椎往回帶讓肩膀反向傾，才有曲線
  const hz=bp.hip+w*.012,hy=bp.tw+Math.sin(t*.37+1)*.03;
  add('Hips',fl*.05+bp.lean*.3,hy,hz);
  const kp=sL>0?'Left':'Right',kn=sL>0?'Right':'Left';   // kp＝畫面右邊那隻腳（放鬆、微彎），kn＝支撐腳
  add(kp+'UpLeg',-fl*.05-bp.lean*.3-.16,-hy*.9+.1,-hz+.05);add(kp+'Leg',.3,0,0);add(kp+'Foot',-.14,0,0);
  add(kn+'UpLeg',-fl*.05-bp.lean*.3,-hy*.9,-hz);
  B.Hips.position.copy(rpos.Hips);B.Hips.position.x+=-.012+w*.003;
  add('Spine',-br*.01+bd.x*.35-fl*.1+bp.lean*.4,-hy*.2,-hz*.75+bd.z*.35);
  add('Spine1',-br*.014+bd.x*.35-fl*.14+bp.lean*.4,hy*.1,-hz*.5+bd.z*.35);
  add('Spine2',-br2*.018+bd.x*.3-fl*.1+bp.lean*.2,hy*.25,-hz*.3+bd.z*.3);
  const h=st.head;add('Neck',h.x*.4+br*.006,h.y*.4,h.z*.4-bd.z*.3);add('Head',h.x*.6-fl*.12,h.y*.6,h.z*.6-bd.z*.3);
  for(const k of ['p','n']){const A_=arms[k];add(A_.S+'Shoulder',0,0,A_.sg*(br2*.03+fl*.12))}
  flush();
  for(const k of ['p','n']){const A_=arms[k];
   ex.set(st.arm.x*A_.loose+A_.sg*fl*.03,br2*.004+fl*.03,Math.sin(t*.8+(k==='p'?0:1.3))*.006*A_.loose);
   if(A_.pose==='wave')ex.x+=Math.sin(st.actT*11)*.045;
   if(A_.pose==='flame')ex.y+=Math.sin(t*1.9)*.006;
   solveArm(A_,dt,ex)}
  // 火焰跟著手
  flame.visible=st.flame>.01&&U.uFx.value>.01;U.uFlame.value=st.flame*U.uFx.value;
  if(st.flame>.01){const A_=arms[st.act?st.act.side:'p'];root.updateMatrixWorld(true);const hb=B[A_.S+'HandMiddle1']||B[A_.S+'Hand'];
   hb.getWorldPosition(UF.uHand.value);U.uHandV.value.copy(UF.uHand.value).applyMatrix4(camera.matrixWorldInverse);root.worldToLocal(UF.uHand.value)}
 };

 // ---- 點一下的反應：看點的位置離哪個部位最近 ----
 const push=vv=>{st.gv.addScaledVector(vv,.5);st.bv.z+=vv.x*14;st.bv.x-=vv.y*8;st.av.x+=vv.x*3;st.hv.z+=vv.x*8};
 const nod=()=>{st.hv.x+=2.2;st.hv.z+=(Math.random()<.5?-1:1)*1.4;st.wink=1;st.winkEye=Math.random()<.5?0:1};
 const wave=k=>{play('wave',k);st.happy=.9};
 const flinchDo=()=>{st.fv+=2.6;st.bobv-=.5;st.flash=.8;st.happy=1;jiggle&&jiggle.kick(new THREE.Vector3(0,.35,.05))};
 const P=V(),scr=(k,r)=>{B[k].getWorldPosition(P).project(camera);return [(P.x+1)/2*r.width+r.left,(1-P.y)/2*r.height+r.top]};
 let down=null;
 // 卡面會把指標抓走（拖曳換角度用），放開的事件到不了畫布，所以按下聽卡面、放開聽整頁
 (dom.parentElement||dom).addEventListener('pointerdown',e=>{if(e.target.closest&&e.target.closest('button'))return;down={x:e.clientX,y:e.clientY,t:performance.now(),id:e.pointerId}},true);
 addEventListener('pointerup',e=>{if(!down||e.pointerId!==down.id)return;const d=down;down=null;
  if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>8||performance.now()-d.t>400)return;
  const r=dom.getBoundingClientRect(),unit=Math.hypot(...scr('Head',r).map((vv,i)=>vv-scr('Hips',r)[i]));   // 頭到骨盆的螢幕距離當尺
  let best=null,bd=unit*.34;
  for(const [k,act] of [['HeadTop_End','head'],['Head','head'],['LeftHand','L'],['LeftForeArm','L'],['RightHand','R'],['RightForeArm','R'],['Spine2','body'],['Spine','body'],['Hips','body'],['LeftLeg','body'],['RightLeg','body'],['LeftUpLeg','body'],['RightUpLeg','body']]){
   if(!B[k])continue;const [x,y]=scr(k,r),dd=Math.hypot(e.clientX-x,e.clientY-y);if(dd<bd){bd=dd;best=act}}
  if(best==='head')nod();else if(best==='L'||best==='R')wave((best==='L')===(sL>0)?'p':'n');else if(best==='body')flinchDo()});
 addEventListener('pointercancel',()=>{down=null});
 if(O.face){const ft=new THREE.TextureLoader().load(O.face);ft.colorSpace=THREE.NoColorSpace;ft.generateMipmaps=false;ft.minFilter=THREE.LinearFilter;U.uFT.value=ft}else U.uFace.value=0;
 // ── 2D 頭：原圖的頭（臉＋頭髮＋髮飾）做成一片，永遠正對鏡頭，跟著 3D 的頭骨移動和歪頭 ──
 let head=null;
 if(O.head){const H=Object.assign({src:'head.png',w:600,h:430,px:300,py:330,unit:.00035,scale:1,fwd:.03,up:0,roll0:0,rollK:.8,cut:.805},O.head);
  root.updateMatrixWorld(true);const S=(wp('HeadTop_End').y-wp('LeftToeBase').y)/.95;   // 模型單位→世界
  const tx=new THREE.TextureLoader().load(H.src);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=4;
  const u=H.unit*S*H.scale,g=new THREE.PlaneGeometry(H.w*u,H.h*u);g.translate((H.w/2-H.px)*u,(H.py-H.h/2)*u,0);
  const mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:tx,transparent:true,depthWrite:false,toneMapped:false}));mesh.renderOrder=2;mesh.frustumCulled=false;
  const rw=prest.Head.clone().multiply(rest.Head).invert(),q=new THREE.Quaternion(),v=V(),ci=new THREE.Quaternion(),rz=new THREE.Quaternion(),Z=new THREE.Vector3(0,0,1);
  U.uHeadY.value=H.cut;U.uFace.value=0;
  head={mesh,H,S,roll:0,update(){if(!mesh.parent){let p=root;while(p.parent)p=p.parent;p.add(mesh)}
    B.Head.getWorldQuaternion(q).multiply(rw);ci.copy(camera.quaternion).invert();v.set(0,1,0).applyQuaternion(q).applyQuaternion(ci);
    head.roll=Math.atan2(-v.x,v.y);rz.setFromAxisAngle(Z,(head.roll-H.roll0)*H.rollK);mesh.quaternion.copy(camera.quaternion).multiply(rz);
    B.Head.getWorldPosition(mesh.position);v.set(0,H.up*S,H.fwd*S).applyQuaternion(camera.quaternion);mesh.position.add(v)}}}
 return {outline,update:dt=>{update(dt);if(head){root.updateMatrixWorld(true);head.update()}},push,nod,wave,flinch:flinchDo,play,ACTS,POSE,BODY,arms,B,U,st,O,sL,get head(){return head}};
}
