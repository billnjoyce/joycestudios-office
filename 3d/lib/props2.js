import * as THREE from './three.module.js';
import {PROPS} from './props.js';
const M=(c,o={})=>new THREE.MeshStandardMaterial({color:c,flatShading:false,roughness:.8,metalness:0,...o});
const B=(w,h,d)=>new THREE.BoxGeometry(w,h,d),CY=(a,b,h,n=6)=>new THREE.CylinderGeometry(a,b,h,n),IC=(r)=>new THREE.IcosahedronGeometry(r,0);
function G(){const g=new THREE.Group();g.a=(geo,mat,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);g.add(m);return m;};return g;}
const FR='#2B2E33',DW='#8A6446';
const bubble=(col,inner)=>()=>{const g=G();g.a(CY(.5,.5,.16,10),M('#ffffff'),0,0,0,Math.PI/2);g.a(CY(.0,.16,.22,4),M('#ffffff'),0,-.52,0,0,.78);inner(g,col);const o=G();g.rotation.y=1.79;g.scale.setScalar(1.3);g.position.y=.8;o.add(g);return o;};
export const PROPS2={
 st_work:{n:'말풍선 · 진행 중',c:'상태',f:bubble('#4BD69C',(g,c)=>{for(let i=-1;i<=1;i++)g.a(CY(.07,.07,.1,6),M(c,{emissive:c,emissiveIntensity:.5}),i*.22,0,.09,Math.PI/2);})},
 st_wait:{n:'말풍선 · 대기',c:'상태',f:bubble('#F2C14E',(g,c)=>{g.a(CY(.2,.2,.1,6),M(c,{emissive:c,emissiveIntensity:.5}),0,0,.09,Math.PI/2);})},
 st_done:{n:'말풍선 · 완료·쉼',c:'상태',f:bubble('#9AA0A6',(g,c)=>{g.a(B(.34,.08,.1),M(c),-.08,-.02,.09,0,0,-.7);g.a(B(.2,.08,.1),M(c),.2,.04,.09,0,0,.7);})},
 st_away:{n:'말풍선 · 자리 비움',c:'상태',f:bubble('#4A4F57',(g,c)=>{g.a(B(.4,.07,.1),M(c),0,0,.09);})},
 rack:{n:'서버 랙 (4대 1열)',c:'3층 서버룸',f:()=>{const g=G();for(let i=0;i<4;i++){const x=(i-1.5)*.75;g.a(B(.68,2,.7),M(FR),x,1,0);g.a(B(.6,1.84,.04),M('#1B1D21'),x,1,.36);for(let r=0;r<6;r++){g.a(B(.5,.08,.03),M('#3A3F47'),x,.35+r*.26,.39);const on=(i+r)%3;g.a(B(.07,.07,.04),M(on===0?'#4BD69C':on===1?'#5AA9FF':'#4BD69C',{emissive:on===1?'#5AA9FF':'#4BD69C',emissiveIntensity:.9}),x+.2,.35+r*.26,.4);}}return g;}},
 arcade:{n:'오락기 (가상 디자인)',c:'5층 게임 코너',f:()=>{const g=G();g.a(B(1,2.2,.9),M('#2F8A5A'),0,1.1,0);g.a(B(1.04,.3,.95),M('#1F5E3D'),0,2.2,0);g.a(B(.8,.6,.06),M('#0B1020',{emissive:'#4BD69C',emissiveIntensity:.5}),0,1.55,.46,-.2);g.a(B(.9,.2,.5),M('#1F5E3D'),0,1.05,.5,-.3);g.a(CY(.04,.04,.25,5),M('#222'),-.2,1.25,.6);g.a(IC(.1),M('#E5584A'),-.2,1.4,.6);for(const x of[.1,.3])g.a(CY(.07,.07,.05,6),M(x>.2?'#F2C14E':'#5AA9FF'),x,1.2,.62,.3);g.a(B(.7,.28,.04),M('#F2C14E',{emissive:'#F2C14E',emissiveIntensity:.5}),0,2.2,.5);return g;}},
 tree_spring:{n:'나무 · 봄(벚꽃)',c:'외부',f:()=>{const g=G();g.a(CY(.15,.22,1.2,5),M(DW),0,.6,0);for(const [x,y,z,r] of[[0,1.7,0,.8],[.5,1.4,.2,.55],[-.5,1.5,-.1,.55],[.1,2.2,-.2,.5]])g.a(IC(r),M('#F4C6D0'),x,y,z);return g;}},
 tree_summer:{n:'나무 · 여름',c:'외부',f:()=>{const g=G();g.a(CY(.15,.22,1.2,5),M(DW),0,.6,0);for(const [x,y,z,r] of[[0,1.7,0,.9],[.5,1.4,.2,.6],[-.5,1.5,-.1,.6],[.1,2.3,-.2,.55]])g.a(IC(r),M(['#4F8A4B','#7DB36A'][(x>0)?1:0]),x,y,z);return g;}},
 tree_autumn:{n:'나무 · 가을',c:'외부',f:()=>{const g=G();g.a(CY(.15,.22,1.2,5),M(DW),0,.6,0);const cs=['#E08A3C','#C9503A','#E5C04A','#E08A3C'];[[0,1.7,0,.85],[.5,1.4,.2,.55],[-.5,1.5,-.1,.55],[.1,2.2,-.2,.5]].forEach(([x,y,z,r],i)=>g.a(IC(r),M(cs[i]),x,y,z));return g;}},
 tree_winter:{n:'나무 · 겨울(눈)',c:'외부',f:()=>{const g=G();g.a(CY(.15,.22,1.4,5),M(DW),0,.7,0);for(const [x,z,a] of[[.5,0,.8],[-.5,.1,-.8],[0,.5,.2],[0,-.5,-.2]]){g.a(CY(.04,.08,1,4),M(DW),x*.6,1.7,z*.6,z?a:0,0,z?0:-a);g.a(B(.3,.08,.3),M('#EEF1F4'),x*1.1,2.15,z*1.1);}g.a(B(.45,.1,.45),M('#EEF1F4'),0,1.35,0);return g;}},
 petal:{n:'꽃잎 입자 (40개)',c:'입자',f:()=>{const g=G();for(let i=0;i<5;i++)g.a(new THREE.PlaneGeometry(.5,.35),M('#F4C6D0',{side:THREE.DoubleSide}),(i-2)*.5,.4+(i%2)*.4,0,i*.7,i*.9,i*.5);return g;}},
 leaf:{n:'낙엽 입자 (30개)',c:'입자',f:()=>{const g=G();const cs=['#E08A3C','#C9503A','#E5C04A'];for(let i=0;i<5;i++)g.a(new THREE.CircleGeometry(.28,5),M(cs[i%3],{side:THREE.DoubleSide}),(i-2)*.5,.4+(i%2)*.4,0,i*.7,i*.9,i*.5);return g;}},
};

const W1='#D9C3A5',W2='#8A6446';
Object.assign(PROPS2,{
 meet_table:{n:'회의실 탁자 (8인)',c:'회의실',f:()=>{const g=G();g.a(B(3.4,.12,1.4),M(W2),0,.95,0);g.a(B(3.3,.05,1.3),M('#F2EFE9'),0,1.02,0);for(const x of[-1.4,1.4])g.a(B(.2,.9,1.1),M(FR),x,.45,0);return g;}},
 meet_chair:{n:'회의 의자',c:'회의실',f:()=>{const g=G();g.a(B(.62,.1,.6),M('#3A3F47'),0,.62,0);g.a(B(.6,.7,.1),M('#3A3F47'),0,1.0,-.28,-.1);g.a(CY(.05,.05,.55,5),M('#aab3c2',{metalness:.5,roughness:.4}),0,.3,0);g.a(CY(.35,.35,.05,5),M('#aab3c2',{metalness:.5,roughness:.4}),0,.04,0);return g;}},
 meet_screen:{n:'회의실 화면 (벽걸이)',c:'회의실',f:()=>{const g=G();g.a(B(2.4,1.4,.1),M('#111214'),0,1.6,0);g.a(B(2.25,1.25,.11),M('#1B2A24',{emissive:'#4BD69C',emissiveIntensity:.22}),0,1.6,.01);for(let i=0;i<3;i++)g.a(B(1.4-i*.35,.09,.12),M('#F4F3EF'),-.3,1.95-i*.28,.02);g.a(B(.5,.5,.12),M('#4BD69C',{emissive:'#4BD69C',emissiveIntensity:.5}),.75,1.3,.02);return g;}},
 piano:{n:'피아노 (업라이트)',c:'음악실',f:()=>{const g=G();g.a(B(1.9,1.5,.7),M('#14161f',{roughness:.35}),0,.9,0);g.a(B(1.9,.1,.9),M('#14161f',{roughness:.35}),0,1.68,.05);g.a(B(1.7,.12,.35),M('#F4F3EF'),0,1.05,.52);for(let i=0;i<8;i++)g.a(B(.08,.1,.22),M('#111214'),-.7+i*.2,1.13,.5);for(const x of[-.8,.8])g.a(B(.1,.55,.1),M('#14161f'),x,.3,.2);g.a(B(1.9,.08,.9),M('#14161f'),0,.55,.1);g.a(CY(.35,.35,.1,8),M('#8A6446'),0,.62,1.3);g.a(B(.5,.05,.4),M('#8A6446'),0,.7,1.3);return g;}},
 guitar:{n:'기타 + 스탠드',c:'음악실',f:()=>{const g=G();g.a(B(.8,.05,.05),M('#2B2E33'),0,.02,0);g.a(CY(.4,.4,.2,10),M('#C9822B'),0,.75,0,Math.PI/2).scale.set(1,1,1);g.a(CY(.28,.28,.2,8),M('#C9822B'),0,1.2,0,Math.PI/2);g.a(CY(.1,.1,.22,8),M('#14161f'),0,.9,.04,Math.PI/2);g.a(B(.08,1.1,.05),M('#8A6446'),0,1.8,0);g.a(B(.14,.22,.06),M('#2B2E33'),0,2.45,0);g.rotation.z=0;return g;}},
 mic:{n:'마이크 스탠드',c:'음악실·서재',f:()=>{const g=G();g.a(CY(.3,.3,.05,8),M('#2B2E33'),0,.03,0);g.a(CY(.03,.03,1.6,5),M('#aab3c2',{metalness:.6,roughness:.4}),0,.85,0);g.a(IC(.12),M('#2B2E33',{roughness:.4}),0,1.75,.05);g.a(CY(.14,.1,.1,6),M('#2B2E33'),0,1.65,.05);return g;}},
 soundwall:{n:'방음벽 패널 (2×2 묶음)',c:'음악실',f:()=>{const g=G();for(let x=0;x<2;x++)for(let y=0;y<2;y++){g.a(B(.95,.95,.12),M('#3A3F47'),x*1-.5,.5+y,0);for(let k=-1;k<=1;k++)g.a(B(.8,.12,.14),M('#4A4F57'),x-.5,.5+y+k*.28,0.03);}return g;}},
 shelf_study:{n:'서재 책장 (벽 일체형 4단)',c:'서재',f:()=>{const g=G();g.a(B(2.4,2.6,.5),M(W2),0,1.3,0);for(let r=0;r<4;r++){g.a(B(2.2,.05,.46),M('#5E4430'),0,.4+r*.6,.03);for(let i=0;i<9;i++)g.a(B(.17,.46,.36),M(['#4A7BD6','#E5584A','#3FA86B','#8A63D2','#F2C14E','#EEF1F4','#EE8A3C','#2F8A86','#A1457A'][(i+r*2)%9]),-.92+i*.23,.68+r*.6,.05);}return g;}},
 stage:{n:'낭독 무대 + 낭독대',c:'서재',f:()=>{const g=G();g.a(CY(1.3,1.35,.25,10),M(W1),0,.13,0);g.a(CY(1.3,1.3,.03,10),M(W2),0,.27,0);g.a(B(.6,1.0,.4),M(W2),0,.8,-.3);g.a(B(.7,.08,.5),M('#5E4430'),0,1.33,-.28,-.35);g.a(B(.45,.02,.3),M('#F4F3EF'),0,1.38,-.26,-.35);return g;}},
 easel_work:{n:'작업실 이젤 (팔레트 포함)',c:'작업실',f:()=>{const g=PROPS.easel.f();g.a(CY(.35,.35,.05,6),M(W1),1.1,.9,0.2);for(let i=0;i<4;i++)g.a(IC(.07),M(['#E5584A','#F2C14E','#4A7BD6','#3FA86B'][i]),1.1+Math.cos(i*1.6)*.2,.95,.2+Math.sin(i*1.6)*.2);g.a(B(.8,.9,.7),M(W2),1.1,.45,0.2);return g;}},
});

for(const k of Object.keys(PROPS2)){const f0=PROPS2[k].f;PROPS2[k].f=()=>{const g=f0();g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});return g;};}
