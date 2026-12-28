// 저폴리 3D 캐릭터 빌더 (직접 제작, three.js MIT). 3등신, flatShading. 소속=셔츠색, 직급=목걸이줄·재킷·넥타이·장식.
import * as THREE from './three.module.js';
const M=(c,o={})=>new THREE.MeshStandardMaterial({color:c,flatShading:false,roughness:.7,metalness:0,...o});
const B=(w,h,d)=>new THREE.BoxGeometry(w,h,d), CY=(a,b,h,n=6)=>new THREE.CylinderGeometry(a,b,h,n), SP=(r,w=8,h=6)=>new THREE.SphereGeometry(r,w,h);
export function makeChar(l){
  const g=new THREE.Group();
  const add=(geo,mat,x,y,z,p=g,rx=0,ry=0,rz=0)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);p.add(m);return m;};
  const skin=M(l.skin),shirt=M(l.shirt),hair=M(l.hair),ink=M('#171a26',{roughness:.5}),pants=M(l.pants||'#2f3a5c'),shoe=M('#14161f');
  const skirt=l.skirt;
  // 다리·신발
  const P={legs:{},arms:{}};
  for(const s of[-1,1]){ const lg=new THREE.Group(); lg.position.set(s*.26,.95,0); g.add(lg); P.legs[s]=lg;
    if(!skirt) add(CY(.22,.19,.82),pants,0,-.45,0,lg); else add(CY(.17,.15,.8,4),skin,0,-.45,0,lg); add(B(.42,.2,.64),shoe,0,-.85,.1,lg); }
  if(skirt){ add(CY(.5,.78,.62,8),M(skirt),0,1.0,0); }
  // 몸통(소속색 셔츠)
  if(!l.jacket){const torso=add(CY(.64,.56,1.22,8),shirt,0,1.55,0); torso.scale.z=.74;}
  // 팔
  const sleeve=l.jacket?M(l.jacket):shirt;
  for(const s of[-1,1]){ const ar=new THREE.Group(); ar.position.set(s*.74,2.0,0); g.add(ar); P.arms[s]=ar; add(CY(.15,.12,.9),sleeve,s*.06,-.48,0,ar,0,0,s*.13); add(new THREE.OctahedronGeometry(.16,0),skin,s*.14,-.98,.02,ar); }
  // 재킷(직급: 실장 이상): 몸통 바깥 + 라펠 V 아래 셔츠색 보이게
  if(l.jacket){ const j=add(CY(.68,.6,1.1,8),M(l.jacket),0,1.5,0); j.scale.z=.8; add(B(.62,.78,.05),shirt,0,1.74,.5,g,0,0,0); // 셔츠 V
    for(const s of[-1,1]) add(B(.12,.62,.06),M(l.lapel||'#ffffff'),s*.3,1.8,.55,g,0,0,s*.4); }
  // 넥타이
  if(l.tie){ add(B(.14,.1,.05),M(l.tie),0,2.02,.6); add(B(.16,.62,.05),M(l.tie),0,1.7,.61); }
  // 목걸이줄 + 명찰(직급색)
  if(l.lanyard){ for(const s of[-1,1]) add(B(.05,.62,.04),M(l.lanyard),s*.22,1.88,.57,g,0,0,s*-.28); add(B(.3,.38,.05),M('#ffffff'),0,1.42,.62); add(B(.22,.07,.06),M(l.lanyard),0,1.52,.64); }
  // 머리
  const head=add(new THREE.IcosahedronGeometry(.74,1),skin,0,2.62,0); head.scale.set(1,.96,.95);
  add(CY(.17,.2,.2),skin,0,2.12,0);
  const PL=(w,h)=>new THREE.PlaneGeometry(w,h);
  for(const s of[-1,1]){ add(PL(.11,.22),ink,s*.27,2.58,.69); add(PL(.07,.06),M('#ffffff'),s*.27+.02,2.65,.695); add(PL(.17,.08),M('#ee8a85'),s*.42,2.4,.62); }
  add(PL(.2,.05),M(l.female?'#d6455f':'#a8564a'),0,2.33,.71);
  if(l.glasses) for(const s of[-1,1]) add(new THREE.RingGeometry(.13,.19,6),M('#20242f'),s*.27,2.58,.705);
  // 머리카락: 윗면 캡 + 스타일
  const cap=add(new THREE.SphereGeometry(.79,8,6,0,Math.PI*2,0,Math.PI*.52),hair,0,2.66,-.02); cap.scale.set(1,1,1.02);
  add(B(1.18,.2,.3),hair,0,2.98,.42,g,.35); // 앞머리
  const st=l.style;
  if(st===0||st===1){ for(const s of[-1,1]) add(B(.14,.5,.5),hair,s*.7,2.5,-.1); }
  if(st===1) add(B(.6,.22,.3),hair,-.25,3.0,.55,g,.4,0,.2);
  if(st===2) add(B(.8,.4,.5),hair,0,3.22,.2,g,.5);
  if(st===3){ for(const s of[-1,1]) add(B(.2,1.4,.55),hair,s*.72,2.15,-.05); add(B(1.3,1.5,.2),hair,0,2.2,-.55); }
  if(st===4){ add(new THREE.IcosahedronGeometry(.32,0),hair,0,2.95,-.72); add(CY(.14,.2,.9),hair,0,2.35,-.82,g,.2); }
  if(st===5){ add(new THREE.IcosahedronGeometry(.34,0),hair,0,3.45,-.05); }
  if(l.wave){ for(const s of[-1,1]){ add(B(.24,1.5,.5),hair,s*.74,2.1,-.1); add(B(.3,.5,.5),hair,s*.8,1.3,-.1); } add(B(1.4,1.7,.25),hair,0,2.0,-.58); }
  if(l.ponytail){ add(new THREE.IcosahedronGeometry(.36,0),hair,.15,3.2,-.6); add(CY(.17,.3,1.3),hair,.15,2.5,-.9,g,.35); add(B(.42,.2,.12),M('#ff5d8f'),.15,3.05,-.45); add(B(.22,.16,.12),M('#c9336a'),.15,3.05,-.4); }
  if(l.crown){ const c=M('#ffcf5c',{metalness:.3,roughness:.5}); add(CY(.46,.5,.16,8),c,0,3.5,0); for(let i=0;i<5;i++){const a=i/5*Math.PI*2; add(new THREE.ConeGeometry(.09,.3,4),c,Math.sin(a)*.44,3.7,Math.cos(a)*.44);} }
  if(l.tiara){ const c=M('#f2f3f7',{metalness:.4,roughness:.4}); add(CY(.4,.44,.1,8),c,0,3.38,.15); add(CY(.0,.14,.3,4),M('#ff8fb8'),0,3.6,.15); }
  if(l.pearl){ for(let i=-3;i<=3;i++) add(new THREE.OctahedronGeometry(.07,0),M('#fff6fb'),i*.12,2.08-Math.abs(i)*.03,.5); }
  if(l.clip){ add(B(.5,.7,.06),M('#f4f1e8'),-1.02,1.1,.2,g,0,.4); add(B(.4,.08,.07),M('#777'),-1.02,1.4,.2,g,0,.4); }
  if(l.badgeStar){ add(CY(.14,.14,.05,5),M('#ffcf5c'),-.38,1.95,.62,g,Math.PI/2); }
  g.userData.top=3.7; g.userData.P=P; g.userData.parts=P;
  g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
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

// 포즈: name = 'stand'|'walk'|'sit'|'type', t = 초(걷기·타이핑 위상). 같은 g에 반복 호출 가능(매 프레임 OK).
export function setPose(g,name,t=0){
  const {legs,arms}=g.userData.P; const sw=Math.sin(t*6);
  g.position.y=0; for(const s of[-1,1]){legs[s].rotation.set(0,0,0);arms[s].rotation.set(0,0,0);}
  if(name==='walk'){ legs[-1].rotation.x=sw*.7; legs[1].rotation.x=-sw*.7; arms[-1].rotation.x=-sw*.6; arms[1].rotation.x=sw*.6; g.position.y=Math.abs(Math.sin(t*6))*.06; }
  if(name==='sit'||name==='type'){ g.position.y=-.42; for(const s of[-1,1]){legs[s].rotation.x=-Math.PI/2*.95;}
    if(name==='sit'){ for(const s of[-1,1]) arms[s].rotation.x=-.5; }
    else { arms[-1].rotation.x=-1.05+Math.sin(t*14)*.08; arms[1].rotation.x=-1.05+Math.sin(t*14+Math.PI)*.08; } }
  return g;
}
