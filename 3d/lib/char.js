// 저폴리 3D 캐릭터 빌더 (직접 제작, three.js MIT). 3등신. 소속=셔츠색, 직급=목걸이줄·재킷·넥타이·장식.
// 2026-12-28 개정(옥태윤): 부품을 꼭짓점 색으로 병합해 사람 1명 = 메시 5개(몸통·다리 2·팔 2), 재질 1개 공유.
// makeChar(cfg, lod='high'|'mobile', S=1): lod 'mobile' 은 분할·작은 장식을 줄인 가벼운 판. S = 전체 크기(약 0.44 → 키 1.6m).
import * as THREE from './three.module.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
const B=(w,h,d)=>new THREE.BoxGeometry(w,h,d), CY=(a,b,h,n=6,op=false)=>new THREE.CylinderGeometry(a,b,h,n,1,op), SP=(r,w=8,h=6)=>new THREE.SphereGeometry(r,w,h);
const PL=(w,h)=>new THREE.PlaneGeometry(w,h);
export const CHAR_S=0.44;                 // 층 안 표준 크기(키 약 1.55~1.6m)
export const SIT_HIP=(.95-.42)*CHAR_S;    // 앉았을 때 엉덩이 높이(받침 기준). 의자 앞좌석 높이+0.06-SIT_HIP = 사람 y
let _mat=null;
const charMat=()=>_mat||(_mat=new THREE.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:.7,metalness:0}));
const _m4=new THREE.Matrix4(),_q=new THREE.Quaternion(),_e=new THREE.Euler(),_p=new THREE.Vector3(),_s=new THREE.Vector3(),_c=new THREE.Color();
function piece(list,geo,color,x,y,z,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1){
  const g=geo.index?geo.toNonIndexed():geo; if(g!==geo)geo.dispose();
  _e.set(rx,ry,rz); _q.setFromEuler(_e); _p.set(x,y,z); _s.set(sx,sy,sz); _m4.compose(_p,_q,_s); g.applyMatrix4(_m4);
  const n=g.attributes.position.count,a=new Float32Array(n*3); _c.set(color);
  for(let i=0;i<n;i++){a[i*3]=_c.r;a[i*3+1]=_c.g;a[i*3+2]=_c.b;}
  g.setAttribute('color',new THREE.BufferAttribute(a,3)); g.deleteAttribute('uv'); list.push(g); return g;
}
const merge=(list)=>{const g=mergeGeometries(list,false);list.forEach(x=>x.dispose());return g;};
export function makeChar(l,lod='high',S=1){
  const hq=lod!=='mobile', sg=n=>hq?n:Math.max(5,n-2), op=!hq; // mobile: 가려지는 원기둥 뚜껑을 뺀다
  const body=[],legs={'-1':[],'1':[]},arms={'-1':[],'1':[]};
  const A=piece, skirt=l.skirt, pants=l.pants||'#2f3a5c';
  // 다리·신발
  for(const s of[-1,1]){ const L=legs[s];
    if(!skirt) A(L,CY(.22,.19,.82,sg(6),op),pants,0,-.45,0); else A(L,CY(.17,.15,.8,4,op),l.skin,0,-.45,0);
    A(L,B(.42,.2,.64),'#14161f',0,-.85,.1); }
  if(skirt) A(body,CY(.5,.78,.62,sg(8),op),skirt,0,1.0,0);
  // 몸통(소속색 셔츠)
  if(!l.jacket) A(body,CY(.64,.56,1.22,sg(8),op),l.shirt,0,1.55,0,0,0,0,1,1,.74);
  // 팔
  const sleeve=l.jacket||l.shirt;
  for(const s of[-1,1]){ const R=arms[s]; A(R,CY(.15,.12,.9,sg(6),op),sleeve,s*.06,-.48,0,0,0,s*.13); A(R,new THREE.OctahedronGeometry(.16,0),l.skin,s*.14,-.98,.02);
    if(l.cup&&s===1){ A(R,CY(.12,.09,.3,8),'#F4F1EA',s*.14,-1.02,.26); A(R,CY(.125,.125,.05,8),'#3A3C40',s*.14,-.85,.26); } }
  // 재킷(직급: 실장 이상): 몸통 바깥 + 라펠 V 아래 셔츠색
  if(l.jacket){ A(body,CY(.68,.6,1.1,sg(8),op),l.jacket,0,1.5,0,0,0,0,1,1,.8); A(body,B(.62,.78,.05),l.shirt,0,1.74,.5);
    for(const s of[-1,1]) A(body,B(.12,.62,.06),l.lapel||'#ffffff',s*.3,1.8,.55,0,0,s*.4); }
  if(l.apron){ A(body,B(.92,1.05,.06),l.apron,0,1.38,.5); for(const s of[-1,1]) A(body,B(.1,.55,.05),l.apron,s*.26,1.92,.5); }
  if(l.tie){ A(body,B(.14,.1,.05),l.tie,0,2.02,.6); A(body,B(.16,.62,.05),l.tie,0,1.7,.61); }
  if(l.scarf){ A(body,CY(.4,.5,.3,8),l.scarf,0,2.1,0); A(body,B(.2,.55,.06),l.scarf,.2,1.85,.5); }
  if(l.bag){ A(body,B(.8,.9,.3),l.bag,0,1.6,-.56); }
  if(l.parcel){ A(body,B(.95,.75,.7),l.parcel,0,1.3,.78); A(body,B(.12,.76,.72),'#E9DFC8',0,1.3,.78); }
  // 목걸이줄 + 명찰(직급색)
  if(l.lanyard){ if(hq) for(const s of[-1,1]) A(body,B(.05,.62,.04),l.lanyard,s*.22,1.88,.57,0,0,s*-.28); A(body,B(.3,.38,.05),'#ffffff',0,1.42,.62); A(body,B(.22,.07,.06),l.lanyard,0,1.52,.64); }
  // 머리
  A(body,hq?new THREE.IcosahedronGeometry(.74,1):new THREE.SphereGeometry(.74,8,5),l.skin,0,2.62,0,0,0,0,1,.96,.95);
  if(hq) A(body,CY(.17,.2,.2,6),l.skin,0,2.12,0);
  for(const s of[-1,1]){ A(body,PL(.11,.22),'#171a26',s*.27,2.58,.69); if(hq){ A(body,PL(.07,.06),'#ffffff',s*.27+.02,2.65,.695); A(body,PL(.17,.08),'#ee8a85',s*.42,2.4,.62); } }
  A(body,PL(.2,.05),l.female?'#d6455f':'#a8564a',0,2.33,.71);
  if(l.glasses) for(const s of[-1,1]) A(body,new THREE.RingGeometry(.13,.19,6),'#20242f',s*.27,2.58,.705);
  // 머리카락: 윗면 캡 + 스타일
  A(body,new THREE.SphereGeometry(.79,hq?8:7,hq?6:4,0,Math.PI*2,0,Math.PI*.52),l.hair,0,2.66,-.02,0,0,0,1,1,1.02);
  A(body,B(1.18,.2,.3),l.hair,0,2.98,.42,.35);
  const st=l.style;
  if(st===0||st===1){ for(const s of[-1,1]) A(body,B(.14,.5,.5),l.hair,s*.7,2.5,-.1); }
  if(st===1) A(body,B(.6,.22,.3),l.hair,-.25,3.0,.55,.4,0,.2);
  if(st===2) A(body,B(.8,.4,.5),l.hair,0,3.22,.2,.5);
  if(st===3){ for(const s of[-1,1]) A(body,B(.2,1.4,.55),l.hair,s*.72,2.15,-.05); A(body,B(1.3,1.5,.2),l.hair,0,2.2,-.55); }
  if(st===4){ A(body,new THREE.IcosahedronGeometry(.32,0),l.hair,0,2.95,-.72); A(body,CY(.14,.2,.9,5),l.hair,0,2.35,-.82,.2); }
  if(st===5) A(body,new THREE.IcosahedronGeometry(.34,0),l.hair,0,3.45,-.05);
  if(l.wave){ for(const s of[-1,1]){ A(body,B(.24,1.5,.5),l.hair,s*.74,2.1,-.1); A(body,B(.3,.5,.5),l.hair,s*.8,1.3,-.1); } A(body,B(1.4,1.7,.25),l.hair,0,2.0,-.58); }
  if(l.ponytail){ A(body,new THREE.IcosahedronGeometry(.36,0),l.hair,.15,3.2,-.6); A(body,CY(.17,.3,1.3,5),l.hair,.15,2.5,-.9,.35); A(body,B(.42,.2,.12),'#ff5d8f',.15,3.05,-.45); if(hq) A(body,B(.22,.16,.12),'#c9336a',.15,3.05,-.4); }
  if(l.cap){ A(body,CY(.82,.84,.34,10),l.cap,0,3.17,-.02); A(body,B(.95,.06,.55),l.cap,0,3.05,.78,.12); }
  if(l.crown){ A(body,CY(.46,.5,.16,8),'#ffcf5c',0,3.5,0); for(let i=0;i<5;i++){const a=i/5*Math.PI*2; A(body,new THREE.ConeGeometry(.09,.3,4),'#ffcf5c',Math.sin(a)*.44,3.7,Math.cos(a)*.44);} }
  if(l.tiara){ A(body,CY(.4,.44,.1,8),'#f2f3f7',0,3.38,.15); A(body,CY(.0,.14,.3,4),'#ff8fb8',0,3.6,.15); }
  if(l.pearl&&hq){ for(let i=-3;i<=3;i++) A(body,new THREE.OctahedronGeometry(.07,0),'#fff6fb',i*.12,2.08-Math.abs(i)*.03,.5); }
  if(l.clip&&hq){ A(body,B(.5,.7,.06),'#f4f1e8',-1.02,1.1,.2,0,.4); A(body,B(.4,.08,.07),'#777777',-1.02,1.4,.2,0,.4); }
  if(l.badgeStar&&hq){ A(body,CY(.14,.14,.05,5),'#ffcf5c',-.38,1.95,.62,Math.PI/2); }
  // 조립: g > upper(엉덩이 높이 축, 상체 기울임·비틀기) > 몸통·팔 / 다리
  const g=new THREE.Group(), upper=new THREE.Group(); upper.position.set(0,.95,0); g.add(upper);
  const mk=(list)=>{const m=new THREE.Mesh(merge(list),charMat()); m.castShadow=hq; m.receiveShadow=true; return m;};
  const bm=mk(body); bm.position.y=-.95; upper.add(bm);
  const P={legs:{},arms:{}};
  for(const s of[-1,1]){
    const lg=new THREE.Group(); lg.position.set(s*.26,.95,0); lg.add(mk(legs[s])); g.add(lg); P.legs[s]=lg;
    const ar=new THREE.Group(); ar.position.set(s*.74,2.0-.95,0); ar.add(mk(arms[s])); upper.add(ar); P.arms[s]=ar; }
  g.scale.setScalar(S);
  g.userData={top:3.7*S,P,parts:P,upper,S,sitDrop:.42};
  return g;
}
export const SKIN=['#f6d3b3','#eebf98','#d9a47c','#fbe0c8'];
export const ROLES={
 // 소속색 예시: 개발(파랑)·디자인(보라)·출시(주황)·미디어(초록)
 CEO:(c)=>({skin:'#f6d3b3',hair:'#1d1a1a',style:1,glasses:true,shirt:'#ffffff',jacket:'#1f2a44',lapel:'#334468',tie:'#ffcf5c',crown:true,pants:'#1f2a44',lanyard:null}),
 COO:()=>({skin:'#fbe0c8',hair:'#3a1f2b',style:-1,wave:true,shirt:'#fff6fb',jacket:'#6d2a58',lapel:'#8a3d72',skirt:'#3f1836',pearl:true,tiara:true,female:true}),
 SEC:()=>({skin:'#fde4d0',hair:'#6b3f24',style:-1,ponytail:true,shirt:'#e8789a',skirt:'#2f3a63',clip:true,female:true,lanyard:'#ffffff'}),
 HEAD:(c)=>({skin:'#eebf98',hair:'#2b2f4a',style:0,shirt:c,jacket:'#2b3550',lapel:'#e6e9f2',tie:c==='#ffffff'?'#222':'#ffcf5c',lanyard:'#ffcf5c',badgeStar:true,pants:'#252b3f'}),
 MGR:(c)=>({skin:'#d9a47c',hair:'#1d1a1a',style:2,glasses:true,shirt:c,jacket:'#434c66',lapel:'#e6e9f2',lanyard:'#cfd5e3',pants:'#2f3a5c'}),
 LEAD:(c)=>({skin:'#fbe0c8',hair:'#6b4226',style:3,shirt:c,lanyard:'#2fc9b8',female:true,pants:'#2f3a5c'}),
 STAFF:(c)=>({skin:'#f6d3b3',hair:'#a8672f',style:4,shirt:c,lanyard:'#eef0f5',pants:'#2f3a5c',female:true}),
 STAFF2:(c)=>({skin:'#eebf98',hair:'#3b2a20',style:5,shirt:c,lanyard:'#eef0f5',pants:'#2f3a5c',glasses:true}),
};
export function stage(THREE_, W=300,H=420){
  const r=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});r.setSize(W,H);r.setPixelRatio(1);r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;r.outputColorSpace=THREE.SRGBColorSpace;r.toneMapping=THREE.ACESFilmicToneMapping;
  const sc=new THREE.Scene();sc.add(new THREE.HemisphereLight('#ffffff','#8a93b8',1.0));
  const d=new THREE.DirectionalLight('#fff4e0',1.6);d.position.set(3,5,4);d.castShadow=true;d.shadow.mapSize.set(1024,1024);d.shadow.camera.left=-3;d.shadow.camera.right=3;d.shadow.camera.top=5;d.shadow.camera.bottom=-1;sc.add(d);const fl=new THREE.Mesh(new THREE.PlaneGeometry(10,10),new THREE.ShadowMaterial({opacity:.25}));fl.rotation.x=-Math.PI/2;fl.receiveShadow=true;sc.add(fl);
  const cam=new THREE.OrthographicCamera(-2.2*W/H,2.2*W/H,2.2+.5,-2.2+.5,.1,50);
  return {r,sc,cam,render(obj,az,bgcol){ sc.add(obj);obj.rotation.y=az;const R=8;cam.position.set(0,2,R);cam.lookAt(0,1.7,0);r.setClearColor(bgcol||'#000',bgcol?1:0);r.render(sc,cam);sc.remove(obj);return r.domElement;}};
}
export {THREE};

// 포즈: name = 'stand'|'walk'|'sit'|'type' + 방문객 동작 'talk'|'sip'|'listen'|'play'|'write'|'read'|'work'|'paint'|'sing'|'look'|'cup'(정적).
// t = 초(위상). 같은 g에 매 프레임 호출 OK.
const SITS=['sit','type','talk','sip','listen','play','write','read','cup'];
export function setPose(g,name,t=0){
  const u=g.userData,{legs,arms}=u.P,S=u.S||1,up=u.upper,sw=Math.sin(t*6),Lh=arms[-1],Rh=arms[1],mx=Math.max;
  for(const s of[-1,1]){legs[s].rotation.set(0,0,0);arms[s].rotation.set(0,0,0);} up.rotation.set(0,0,0);
  let y=0;
  if(SITS.includes(name)){ y=-(u.sitDrop??.42); for(const s of[-1,1]) legs[s].rotation.x=-Math.PI/2*.95; }
  switch(name){
    case 'walk': legs[-1].rotation.x=sw*.7; legs[1].rotation.x=-sw*.7; Lh.rotation.x=-sw*.6; Rh.rotation.x=sw*.6; y=Math.abs(sw)*.06; break;
    case 'stand': Rh.rotation.x=-.15; break;
    case 'sit': Lh.rotation.x=Rh.rotation.x=-.5; break;
    case 'type': Lh.rotation.x=-1.05+Math.sin(t*14)*.08; Rh.rotation.x=-1.05+Math.sin(t*14+Math.PI)*.08; break;
    case 'cup': Rh.rotation.x=-1.2; Rh.rotation.z=-.2; Lh.rotation.x=-.5; break;
    case 'sip': Rh.rotation.x=-1.35-mx(0,Math.sin(t*.6))*.35; Rh.rotation.z=-.3; Lh.rotation.x=-.6; break;
    case 'talk': Rh.rotation.x=-.7-mx(0,Math.sin(t*1.7))*.5; Lh.rotation.x=-.5; up.rotation.y=Math.sin(t*.7)*.12; break;
    case 'listen': Lh.rotation.x=Rh.rotation.x=-.55; up.rotation.y=Math.sin(t*.5)*.08; break;
    case 'play': Lh.rotation.x=-1.05+Math.sin(t*9)*.1; Rh.rotation.x=-1.05+Math.sin(t*8+1)*.1; Lh.rotation.z=Math.sin(t*1.3)*.15; Rh.rotation.z=Math.sin(t*1.1)*.15; up.rotation.z=Math.sin(t*1.2)*.04; break;
    case 'write': Rh.rotation.x=-1.1+Math.sin(t*5)*.05; Rh.rotation.z=Math.sin(t*3)*.08; Lh.rotation.x=-.95; up.rotation.x=.12; break;
    case 'read': Lh.rotation.x=Rh.rotation.x=-1.25; Lh.rotation.z=.35; Rh.rotation.z=-.35; up.rotation.x=.08; break;
    case 'work': Lh.rotation.x=-.9+Math.sin(t*3)*.25; Rh.rotation.x=-.8+Math.sin(t*2.3+1)*.3; up.rotation.y=Math.sin(t*.4)*.35; break;
    case 'paint': Rh.rotation.x=-1.6+Math.sin(t*2.2)*.25; Rh.rotation.z=Math.sin(t*1.4)*.3; Lh.rotation.x=-.7; break;
    case 'sing': Rh.rotation.x=-1.5; Rh.rotation.z=.5; Lh.rotation.x=-.3-mx(0,Math.sin(t*.9))*.9; up.rotation.y=Math.sin(t*.6)*.15; break;
    case 'look': Lh.rotation.x=Rh.rotation.x=.1; up.rotation.y=Math.sin(t*.3)*.25; break;
  }
  g.position.y=y*S;
  return g;
}
// 배치용 껍데기: root(호출자가 위치·회전·높이를 정함) > 캐릭터. root.userData.inner = 캐릭터(setPose 가 y 를 덮어쓰므로 높이는 root 에).
export function makeActor(l,lod='high',S=CHAR_S,o={}){
  const g=makeChar(l,lod,S); if(o.sitDrop!==undefined) g.userData.sitDrop=o.sitDrop;
  const root=new THREE.Group(); root.add(g); root.userData={P:g.userData.P,inner:g,ph:o.ph||0};
  return root;
}
export function actorPose(root,name,t=0){ return setPose(root.userData.inner,name,t+(root.userData.ph||0)); }
// 방문객 옵션({shirt,pants,skin,hair,style,glasses,coat,skirt,apron,scarf,bag,capColor,cup,parcel})을 lib 캐릭터 설정으로 바꾼다(소속색·명찰 없음).
const VSK={'#F3D2B5':SKIN[0],'#E8BE98':SKIN[1],'#D6A27A':SKIN[2],'#F7DCC6':SKIN[3]};
export function visitorCfg(o){
  const fem=!!o.skirt||o.style===1, cap=o.style===3;
  const l={...(fem?ROLES.STAFF:ROLES.STAFF2)(o.shirt),lanyard:null,glasses:!!o.glasses,female:fem,
    skin:VSK[(o.skin||'').toUpperCase()]||o.skin||SKIN[0],hair:o.hair||'#2A211C',shirt:o.shirt,pants:o.pants||'#3A3C40',
    style:fem?(o.style===2?4:3):cap?0:o.style===2?5:1};
  if(o.skirt) l.skirt=o.skirt; if(cap) l.cap=o.capColor||'#3A3C40';
  if(o.coat){ l.jacket=o.coat; _c.set(o.coat).lerp(new THREE.Color('#ffffff'),.3); l.lapel='#'+_c.getHexString(); }
  for(const k of['apron','scarf','bag','cup','parcel']) if(o[k]) l[k]=o[k];
  return l;
}
