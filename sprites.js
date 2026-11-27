/* 캐릭터와 손에 든 물건만 그리는 곳 (자체 제작). 2차에서 스프라이트 시트로 바꿀 때 이 파일의 sprite()·pose()만 교체한다.
   약속: 발밑 중앙 (x,y), 서 있으면 높이 약 42, 앉으면 약 32. office.js 의 px·text·steam·hash 를 쓴다. */
/* 발밑 중앙 (x,y) 기준 3등신 도트 캐릭터: 머리 14 : 몸통·다리 28. 앉으면 다리를 접어 10px 낮아진다 */
const INK = "#171a26";
function ink(c, x, y, w, h, col) { px(c, x - 1, y - 1, w + 2, h + 2, INK); px(c, x, y, w, h, col); }
function sprite(c, x, y, l, o = {}) {
  x = Math.round(x); y = Math.round(y);
  const sit = o.sit, f = o.walk ? Math.floor(o.t * 4) % 4 : -1, liftL = f === 0 ? 3 : 0, liftR = f === 2 ? 3 : 0, swing = f === 0 ? 1 : f === 2 ? -1 : 0;
  const bob = o.typing ? Math.floor(o.t * 5 + x) % 2 : f === 1 || f === 3 ? 1 : 0;
  c.fillStyle = "rgba(0,0,0,.25)"; c.fillRect(x - 10, y - 2, 20, 4);
  if (!sit) [[x - 6, liftL], [x + 1, liftR]].forEach(([lx, up]) => { ink(c, lx, y - 12, 5, 11 - up, "#2f3a5c"); px(c, lx, y - 4 - up, 5, 3, "#14161f"); });
  const by = y - (sit ? 18 : 28) - bob;
  ink(c, x - 10, by + 1 + swing, 3, 12, l.shirt); ink(c, x + 7, by + 1 - swing, 3, 12, l.shirt);
  ink(c, x - 7, by, 14, 16, l.shirt); px(c, x + 3, by, 4, 16, "#00000026"); px(c, x - 7, by + 13, 14, 3, "#00000033");
  const key = o.typing ? Math.floor(o.t * 5 + x) % 2 : 0;
  px(c, x - 10, by + 11 + swing - key * 2, 3, 3, l.skin); px(c, x + 7, by + 11 - swing - (o.typing ? (1 - key) * 2 : 0), 3, 3, l.skin);
  if (l.skirt && !sit) { ink(c, x - 8, by + 14, 16, 6, l.skirt); px(c, x - 10, by + 18, 20, 3, l.skirt); }
  if (l.tie) { px(c, x - 3, by, 6, 3, "#fff"); px(c, x - 1, by + 2, 2, 9, l.tie); } else { px(c, x - 3, by, 6, 2, l.accent); px(c, x - 1, by + 2, 2, 2, l.accent); }
  const hy = by - 14;
  ink(c, x - 7, hy, 14, 14, l.skin); px(c, x + 4, hy + 3, 3, 11, "#0000001c");
  px(c, x - 8, hy - 3, 16, 6, l.hair); px(c, x - 6, hy - 3, 8, 2, "#ffffff24");
  if (l.style === 0) px(c, x - 8, hy + 3, 3, 4, l.hair);
  if (l.style === 1) { px(c, x - 8, hy + 3, 3, 5, l.hair); px(c, x + 5, hy + 3, 3, 3, l.hair); px(c, x - 5, hy + 3, 5, 1, l.hair); }
  if (l.style === 2) { px(c, x - 5, hy - 6, 11, 4, l.hair); px(c, x + 5, hy + 3, 3, 5, l.hair); }
  if (l.style === 3) { px(c, x - 9, hy, 4, 18, l.hair); px(c, x + 5, hy, 4, 18, l.hair); }
  if (l.style === 4) { px(c, x - 9, hy + 1, 4, 10, l.hair); px(c, x + 5, hy + 1, 4, 10, l.hair); px(c, x + 8, hy - 2, 5, 7, l.hair); }
  if (l.style === 5) { px(c, x - 4, hy - 7, 8, 5, l.hair); px(c, x - 8, hy + 3, 3, 3, l.hair); px(c, x + 5, hy + 3, 3, 3, l.hair); }
  const blink = Math.floor(o.t * 2 + x * .37) % 9 === 0 || o.sleep;
  [x - 4, x + 2].forEach(ex => { px(c, ex, hy + (blink ? 8 : 6), 2, blink ? 1 : 4, INK); if (!blink) px(c, ex, hy + 6, 1, 1, "#fff"); });
  px(c, x - 6, hy + 10, 2, 1, "#e8837a88"); px(c, x + 4, hy + 10, 2, 1, "#e8837a88");
  if (l.glasses) { c.strokeStyle = "#20242f"; c.lineWidth = 1; c.strokeRect(x - 5.5, hy + 4.5, 5, 7); c.strokeRect(x + .5, hy + 4.5, 5, 7); }
  if (o.talk && Math.floor(o.t * 6) % 2) px(c, x - 1, hy + 11, 2, 2, "#8a3b3b"); else px(c, x - 1, hy + 11, 3, 1, "#a8564a");
  if (l.phones) { px(c, x - 9, hy + 4, 3, 6, "#ffcf5c"); px(c, x + 6, hy + 4, 3, 6, "#ffcf5c"); px(c, x - 7, hy - 4, 14, 2, "#ffcf5c"); }
  if (l.clip) { ink(c, x + 8, by + 6, 6, 9, "#f4f1e8"); px(c, x + 9, by + 8, 4, 1, "#555"); px(c, x + 9, by + 11, 4, 1, "#555"); }
  if (l.female) { [x - 4, x + 2].forEach(ex => px(c, ex - 1, hy + 5, 4, 1, INK)); px(c, x - 2, hy + 11, 4, 1, "#d6455f"); }
  if (l.ribbon) { px(c, x + 3, hy - 4, 3, 4, l.ribbon); px(c, x + 8, hy - 4, 3, 4, l.ribbon); px(c, x + 6, hy - 3, 2, 2, "#c98a1d"); }
  if (l.beauty) beauty(c, x, hy, by, l, blink, sit);
  if (l.crown) { px(c, x - 5, hy - 10, 10, 4, "#ffcf5c"); [-5, -1, 3].forEach(i => px(c, x + i, hy - 13, 2, 3, "#ffcf5c")); }
}
/* 비서실장·COO: 머리 모양·음영·눈·옷·장신구를 따로 그린다(자체 제작). COO=긴 웨이브+정장+진주, 비서=높이 묶은 머리+리본+카디건 */
function beauty(c, x, hy, by, l, blink, sit) {
  const H = l.hair, L = l.hairLight, coo = l.beauty === "coo";
  /* 앞머리와 윤기 */
  px(c, x - 8, hy - 4, 16, 5, H); px(c, x - 7, hy - 5, 14, 1, INK); px(c, x - 7, hy + 1, 5, 2, H); px(c, x + 3, hy + 1, 4, 2, H); px(c, x - 2, hy + 1, 3, 1, H);
  px(c, x - 5, hy - 3, 6, 1, L); px(c, x - 6, hy - 2, 2, 1, L); px(c, x + 2, hy - 2, 3, 1, L);
  if (coo) { /* 어깨 아래로 흐르는 웨이브 */
    [[-10, 0, 3, 8], [-11, 8, 4, 6], [-10, 14, 4, 5], [-12, 17, 3, 3], [7, 0, 3, 8], [7, 8, 4, 6], [6, 14, 4, 5], [9, 17, 3, 3]].forEach(([dx, dy, w, h]) => { px(c, x + dx, hy + dy, w, h, H); px(c, x + dx + 1, hy + dy + 1, 1, Math.max(1, h - 3), L); });
  } else { /* 높이 묶은 머리와 리본 */
    px(c, x - 9, hy, 2, 11, H); px(c, x + 7, hy, 2, 9, H); px(c, x + 6, hy - 6, 6, 6, H); px(c, x + 10, hy - 3, 4, 9, H); px(c, x + 11, hy + 5, 3, 6, H); px(c, x + 11, hy - 1, 1, 8, L);
    px(c, x + 4, hy - 7, 3, 4, "#ff5d8f"); px(c, x + 10, hy - 8, 3, 4, "#ff5d8f"); px(c, x + 7, hy - 6, 3, 3, "#c9336a");
  }
  /* 눈: 속눈썹·눈동자 빛, 볼, 입술 */
  px(c, x - 5, hy + 5, 4, 5, l.skin); px(c, x + 1, hy + 5, 4, 5, l.skin);
  [x - 5, x + 1].forEach((ex, i) => { px(c, ex, hy + (blink ? 8 : 5), 4, 1, INK); px(c, ex + (i ? 3 : 0), hy + 4, 1, 1, INK); if (!blink) { px(c, ex + 1, hy + 6, 2, 3, coo ? "#4a2a55" : "#5a3418"); px(c, ex + 1, hy + 6, 1, 1, "#fff"); } });
  px(c, x - 6, hy + 10, 2, 1, "#ff8fa3"); px(c, x + 4, hy + 10, 2, 1, "#ff8fa3"); px(c, x - 2, hy + 11, 4, 1, coo ? "#b3243f" : "#e0527a"); px(c, x - 1, hy + 12, 2, 1, coo ? "#d8546b" : "#f28aa6");
  /* 옷과 장신구 */
  px(c, x - 4, by, 8, 2, l.accent);
  if (coo) { px(c, x - 3, by + 2, 1, 5, "#ffd9ec"); px(c, x + 2, by + 2, 1, 5, "#ffd9ec"); [-3, -1, 1].forEach(i => px(c, x + i, by + 2, 1, 1, "#fff")); px(c, x - 1, by + 8, 2, 2, "#ffcf5c"); px(c, x - 8, hy + 10, 1, 2, "#fff"); px(c, x + 7, hy + 10, 1, 2, "#fff"); }
  else { px(c, x - 2, by + 2, 4, 2, "#ff5d8f"); px(c, x - 1, by + 4, 2, 3, "#ff5d8f"); px(c, x - 1, by + 9, 1, 1, "#fff"); px(c, x - 1, by + 12, 1, 1, "#fff"); px(c, x + 6, hy + 10, 1, 2, "#ffcf5c"); }
  if (!sit) px(c, x - 9, by + 20, 18, 1, "#ffffff2e");
}
/* 손에 든 것·자세 */
function pose(c, p, act, t, sit) {
  const x = Math.round(p.x), y = Math.round(p.y) + (sit ? 10 : 0), beat = Math.floor(t * 2 + hash(p.id)) % 4;
  const cup = (cx, cy) => { ink(c, cx, cy, 5, 6, "#fff"); px(c, cx, cy + 2, 5, 2, "#a5683b"); };
  if (act === "table") { if (beat === 0) cup(x + 4, y - 31); else { cup(x + 9, y - 17); steam(c, x + 11, y - 19, t); } }
  else if (act === "cafeQ" || act === "cafe") ink(c, x + 9, y - 18, 6, 5, "#e6d3b3");
  else if (act === "water") { ink(c, x + 9, y - 21, 5, 6, "#dff4ff"); px(c, x + 9, y - 18, 5, 3, "#4aa3df"); }
  else if (act === "print") { ink(c, x + 6, y - 25, 10, 13, "#fff"); px(c, x + 8, y - 21, 6, 1, "#556"); px(c, x + 8, y - 17, 6, 1, "#556"); }
  else if (act === "parcel") { ink(c, x - 9, y - 22, 18, 12, "#b98a5c"); px(c, x - 2, y - 22, 4, 12, "#e2c9a0"); }
  else if (act === "plant") { ink(c, x + 9, y - 18, 8, 6, "#4aa3df"); px(c, x + 17, y - 19, 4, 2, "#4aa3df"); if (beat % 2) px(c, x + 20, y - 16, 1, 6, "#8fd3ff"); }
  else if (act === "wb") ink(c, x + 10, y - 32 - (beat % 2) * 3, 2, 9, "#e8604c");
  else if (act === "snack") ink(c, x + (beat < 2 ? 4 : 9), y - (beat < 2 ? 31 : 17), 6, 6, "#d39a52");
  else if (act === "stretch" || act === "stretchDesk") { const up = beat < 2 ? 8 : 3; [x - 11, x + 8].forEach(ax => { ink(c, ax, y - 32 - up, 3, 12, p.look.shirt); px(c, ax, y - 35 - up, 3, 3, p.look.skin); }); }
  else if (act === "nap") text(c, beat % 2 ? "z Z" : "Z z", x + 17, y - 40, "#fff", 9);
  else if (act === "phone") ink(c, x + 7, y - 37, 3, 10, "#2b2f3d");
  else if (act === "brush") { ink(c, x + (beat % 2 ? 2 : 4), y - 31, 10, 2, "#4aa3df"); px(c, x + (beat % 2), y - 32, 4, 4, "#fff"); }
  else if (act === "wash") for (let i = 0; i < 4; i++) px(c, x - 8 + i * 5, y - 12 - ((i + beat) % 3) * 3, 2, 2, "#dff4ff");
}
