import * as THREE from './three.module.js';
const M=(c,o={})=>new THREE.MeshStandardMaterial({color:c,flatShading:false,roughness:.75,metalness:0,...o});
const B=(w,h,d)=>new THREE.BoxGeometry(w,h,d),CY=(a,b,h,n=8)=>new THREE.CylinderGeometry(a,b,h,n),SP=(r,w=8,h=6)=>new THREE.SphereGeometry(r,w,h);
function G(){const g=new THREE.Group();g.a=(geo,mat,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);g.add(m);return m;};return g;}
const wood='#b98a5c',dark='#4b3a2e',white='#f4f1e8',steel='#aab3c2',green='#3f8f55',gold='#e7b84a';
export const PROPS={
 espresso:{n:'에스프레소 머신',c:'카페',f:()=>{const g=G();g.a(B(1.6,1,.8),M('#c9ccd4',{metalness:.3}),0,.5,0);g.a(B(1.7,.2,.9),M('#3a3f4d'),0,1.1,0);g.a(CY(.1,.1,.4),M('#222'),-.4,.5,.5);g.a(CY(.1,.1,.4),M('#222'),.4,.5,.5);g.a(B(.5,.2,.4),M('#e8604c'),0,.9,.42);return g;}},
 counter:{n:'카페 카운터(곡선 상판)',c:'카페',f:()=>{const g=G();g.a(B(3,1,.9),M(wood),0,.5,0);g.a(B(3.2,.14,1.1),M('#e8d9bf'),0,1.05,0);g.a(B(3,.3,.05),M(gold),0,.6,.48);return g;}},
 stool:{n:'바 스툴',c:'카페',f:()=>{const g=G();g.a(CY(.4,.4,.14),M('#e8604c'),0,1.1,0);g.a(CY(.06,.06,1.05,6),M(steel),0,.55,0);g.a(CY(.4,.4,.06,8),M(steel),0,.04,0);return g;}},
 sofa:{n:'라운지 소파',c:'카페',f:()=>{const g=G();g.a(B(2,.55,.9),M('#4a7bd6'),0,.45,0);g.a(B(2,.8,.25),M('#3b66b8'),0,.95,-.35);for(const s of[-1,1])g.a(B(.25,.7,.9),M('#3b66b8'),s*1.05,.55,0);return g;}},
 roundtable:{n:'원형 테이블+의자 2',c:'카페',f:()=>{const g=G();g.a(CY(.7,.7,.1),M(white),0,.95,0);g.a(CY(.08,.08,.9,6),M(steel),0,.45,0);g.a(CY(.4,.4,.06),M(steel),0,.03,0);for(const s of[-1,1]){g.a(CY(.28,.28,.1,6),M('#ee8a3c'),s*1.1,.6,0);g.a(CY(.05,.05,.55,5),M(steel),s*1.1,.3,0);}return g;}},
 showcase:{n:'케이크 쇼케이스',c:'카페',f:()=>{const g=G();g.a(B(1.6,.5,.8),M(wood),0,.25,0);g.a(B(1.6,.8,.8),M('#bfe6f5',{transparent:true,opacity:.55}),0,.9,0);for(let i=0;i<3;i++){g.a(CY(.22,.22,.25,8),M(['#f9c3d4','#f4d88a','#e8a77c'][i]),-.5+i*.5,.75,0);g.a(SP(.07,5,4),M('#e8304c'),-.5+i*.5,.95,0);}return g;}},
 chalkboard:{n:'메뉴 칠판 (A형 스탠드)',c:'카페',f:()=>{const g=G();g.a(B(1,1.4,.08),M('#243b34'),0,.9,0,-.12);g.a(B(1.1,1.5,.05),M(wood),0,.9,-.05,-.12);g.a(B(.7,.05,.02),M('#fff'),0,1.2,.06,-.12);g.a(B(.5,.05,.02),M('#fff'),0,1.0,.06,-.12);return g;}},
 monstera:{n:'화분 (몬스테라)',c:'카페·공통',f:()=>{const g=G();g.a(CY(.4,.3,.6),M('#a5583b'),0,.3,0);for(let i=0;i<7;i++){const a=i/7*6.28;g.a(SP(.38,6,4),M(i%2?green:'#57ad6a'),Math.sin(a)*.4,1+(i%3)*.2,Math.cos(a)*.4).scale.set(1,.35,1);}return g;}},
 pendant:{n:'펜던트 조명',c:'카페·공통',f:()=>{const g=G();g.a(CY(.02,.02,1.2,4),M('#222'),0,1.6,0);g.a(CY(.1,.5,.45,8),M('#222'),0,.85,0);g.a(SP(.2,6,4),M('#ffe8a8',{emissive:'#ffcf5c',emissiveIntensity:.9}),0,.78,0);return g;}},
 mugs:{n:'머그·라떼잔·접시 세트',c:'카페',f:()=>{const g=G();for(let i=0;i<3;i++){g.a(CY(.2,.17,.3,8),M(i==1?'#e8604c':white),-.5+i*.5,.15,0);g.a(CY(.17,.17,.02,8),M('#6b4a32'),-.5+i*.5,.3,0);}g.a(CY(.45,.45,.04,10),M(white),0,.02,.55);return g;}},
 easel:{n:'이젤 + 캔버스',c:'아트',f:()=>{const g=G();for(const s of[-1,1])g.a(B(.08,2,.08),M(wood),s*.5,1,s*.0,0,0,s*.15);g.a(B(.08,2,.08),M(wood),0,1,-.5,.3);g.a(B(1.2,1.4,.06),M('#ffffff'),0,1.35,.08);g.a(CY(.35,.35,.02,3),M('#4a7bd6'),-.2,1.3,.12,Math.PI/2);g.a(SP(.2,6,4),M('#e8604c'),.25,1.55,.12).scale.set(1,1,.1);return g;}},
 frame:{n:'전시 액자 (표지·앱 아이콘 전시용)',c:'아트',f:()=>{const g=G();g.a(B(1.3,1.7,.1),M('#1d1a1a'),0,1,0);g.a(B(1.1,1.5,.12),M('#f4f1e8'),0,1,.02);g.a(B(.8,1.0,.13),M('#4a7bd6'),0,1.1,.03);g.a(B(.8,.14,.13),M('#ffcf5c'),0,.4,.03);return g;}},
 pedestal:{n:'조각 받침대 + 조각',c:'아트',f:()=>{const g=G();g.a(B(.9,1.1,.9),M('#e9e6df'),0,.55,0);g.a(new THREE.IcosahedronGeometry(.5,0),M('#c9a96a',{metalness:.3}),0,1.6,0);return g;}},
 desk:{n:'창작 작업대 (스탠드·노트북)',c:'아트',f:()=>{const g=G();g.a(B(2,.12,1),M(wood),0,.9,0);for(const x of[-.9,.9])for(const z of[-.4,.4])g.a(B(.1,.9,.1),M(dark),x,.45,z);g.a(B(.6,.04,.4),M('#2b2f3d'),-.3,.98,0);g.a(B(.6,.4,.03),M('#cfd5e3'),-.3,1.2,-.2,-.25);g.a(CY(.03,.03,.7,4),M('#222'),.7,1.3,-.2);g.a(CY(.0,.2,.2,6),M('#ffcf5c',{emissive:'#ffcf5c',emissiveIntensity:.6}),.7,1.65,-.1,.5);return g;}},
 shelf:{n:'책장 (시집·전자책 진열)',c:'아트',f:()=>{const g=G();g.a(B(1.8,2,.5),M(wood),0,1,0);for(let r=0;r<3;r++){g.a(B(1.64,.05,.46),M(dark),0,.4+r*.6,.03);for(let i=0;i<7;i++)g.a(B(.17,.45,.35),M(['#4a7bd6','#e8604c','#3fa86b','#8a63d2','#ffcf5c','#eef0f5','#ee8a3c'][(i+r)%7]),-.65+i*.21,.65+r*.6,.05);}return g;}},
 rail:{n:'전시 레일 조명',c:'아트',f:()=>{const g=G();g.a(B(2.4,.05,.1),M('#222'),0,1.8,0);for(let i=0;i<3;i++){g.a(CY(.0,.14,.25,6),M('#222'),-.8+i*.8,1.6,0,.3);g.a(CY(.0,.1,.04,6),M('#fff6d8',{emissive:'#ffe8a8',emissiveIntensity:1}),-.8+i*.8,1.46,.06,.3);}return g;}},
 bench:{n:'전시 벤치',c:'아트·카페',f:()=>{const g=G();g.a(B(2,.2,.7),M('#3a3f4d'),0,.6,0);for(const x of[-.8,.8])g.a(B(.15,.6,.6),M(steel),x,.3,0);return g;}},
 lobbyled:{n:'1층 지표 전광판 (기존 데이터 표시면)',c:'로비',f:()=>{const g=G();g.a(B(2.6,1.4,.14),M('#14161f'),0,1.2,0);g.a(B(2.4,1.2,.15),M('#0e2a22',{emissive:'#1fa86a',emissiveIntensity:.35}),0,1.2,.01);for(let i=0;i<4;i++)g.a(B(1.6-i*.3,.1,.16),M('#9af0c5',{emissive:'#32d583',emissiveIntensity:.8}),-.2,1.55-i*.28,.02);return g;}},
};
export function stageP(W=210,H=210){const r=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});r.setSize(W,H);const sc=new THREE.Scene();sc.add(new THREE.HemisphereLight('#ffffff','#8a93b8',1.0));const d=new THREE.DirectionalLight('#fff4e0',1.6);d.position.set(3,5,4);sc.add(d);
 const h=1.55,cam=new THREE.OrthographicCamera(-h*W/H,h*W/H,h,-h,.1,50);
 return {r,render(o,bg){sc.add(o);o.rotation.y=-.6;cam.position.set(6,4.5,6);cam.lookAt(0,1.0,0);r.setClearColor(bg,1);r.render(sc,cam);sc.remove(o);return r.domElement;}};}

for(const k of Object.keys(PROPS)){const f0=PROPS[k].f;PROPS[k].f=()=>{const g=f0();g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});return g;};}
