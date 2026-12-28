// Joyce Studios 3D 사옥 — 실시간 지표 전광판 (함도율 server-platform-dev, 2026-12-28)
// 대표 지시(22:1x): 「3D 오피스에서도 각종 지표를 당연히 실시간으로 보여지게 해줘.」
//
// 읽는 길은 2D 오피스와 같은 하나뿐이다: Google 로그인 → Firestore(joycestudios-office) office 컬렉션(board·index·presence)을 구독.
//   - 2D 의 source.js 는 화면(#gate·#bLogin·D·render)에 묶여 있어 import 할 수 없다. 그래서 2D 가 쓰는 Firebase SDK 묶음(vendor/)과
//     firebase-config.js 만 '/2d/' 우선 → '../' 순서로 불러 쓰고, 로그인·구독 코드는 이 파일에 따로 둔다(2D 파일 복사 없음).
//   - 루트가 3D, 2D 가 /2d/ 이면 같은 출처라 2D 에서 한 로그인(브라우저에 24시간)이 여기서도 이어진다.
// 규칙: 비로그인 = 자료를 읽지 않고 모든 화면을 「로그인 필요」로 둔다(민감 수치는 메모리에도 없음). 자료 없음 = 0 이 아니라 「확인 필요」.
// 운영 DB 직접 읽기·서버 호출·키 출력 없음. 새 유료 서비스 없음. 쓰기 없음.
import { THREE } from './core.js';

const NA = '확인 필요';
const FONT = '"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif';
const PI = Math.PI;
const MAX_LOGIN = 24 * 3600 * 1000;

/* ───────── 값 읽기 (2D today.js·console.js 와 같은 규칙: v 가 null 이면 확인 필요) ───────── */
const isNum = (v) => typeof v === 'number' && isFinite(v);
const isM = (x) => x && typeof x === 'object' && !Array.isArray(x) && 'v' in x;
const hasV = (m) => isM(m) && m.v !== null && m.v !== undefined;
function mtxt(m) {
  if (!hasV(m)) return NA;
  const v = m.v; if (!isNum(v)) return String(v);
  const n = Math.abs(Math.round(v)).toLocaleString('ko-KR'), s = v < 0 ? '−' : '';
  return m.unit === 'KRW' ? `${s}₩${n}` : m.unit === 'pct' ? `${s}${n}%` : `${s}${n}`;
}
const STATE_KO = {
  WAITING_FOR_REVIEW: '대기', READY_FOR_REVIEW: '대기', PREPARE_FOR_SUBMISSION: '준비', IN_REVIEW: '심사 중',
  PROCESSING_FOR_APP_STORE: '승인', PENDING_DEVELOPER_RELEASE: '승인', PENDING_APPLE_RELEASE: '승인', ACCEPTED: '승인', APPROVED: '승인',
  READY_FOR_DISTRIBUTION: '출시', READY_FOR_SALE: '출시', REJECTED: '반려', METADATA_REJECTED: '반려', UNRESOLVED_ISSUES: '반려', INVALID_BINARY: '반려',
  DEVELOPER_REJECTED: '철회', REMOVED_FROM_SALE: '판매 중지', COMPLETE: '완료', CANCELED: '취소', CANCELLED: '취소',
  VALID: '빌드 완료', PROCESSING: '빌드 처리 중', INVALID: '빌드 오류', FAILED: '빌드 오류',
};
const stateKo = (s) => STATE_KO[String(s || '').toUpperCase()] || (s ? String(s) : NA);
const sendTone = (s) => /실패|오류|에러|fail/i.test(s || '') ? 'bad' : /성공|200|완료/.test(s || '') ? 'ok' : '';
const kstMs = (s) => { const t = Date.parse(String(s || '').replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(s || '')) ? '' : '+09:00')); return isNum(t) ? t : null; };
const agoMin = (ms) => (isNum(ms) ? Math.max(0, Math.round((Date.now() - ms) / 60000)) : null);

/* 받은 자료(board·index·presence)에서 화면이 쓸 값만 뽑는다. 없는 키는 null → 화면에서 「확인 필요」 */
function derive(parts) {
  const bd = parts.board || {}, B = bd.board || bd, idx = parts.index || {}, t = B.today || idx.today || {};
  const kpi = (id) => ((t.kpis || []).find((x) => x && x.id === id) || {}).value;
  const chan = (r, id) => ((r && r.channels) || []).find((c) => c && c.id === id);
  const apps = Array.isArray(B.apps) ? B.apps : null;
  const count = (rows, s) => rows.filter((r) => stateKo(r.state) === s).length;
  const real = apps && apps.filter((r) => r.kind !== 'build');
  const alerts = B.alerts && Array.isArray(B.alerts.rows) ? B.alerts : null;
  const usage = parts.presence && parts.presence.usage && Array.isArray(parts.presence.usage.windows) ? parts.presence.usage : null;
  const days = ((B.trend && B.trend.days) || []).filter((p) => p && /^\d{4}-\d\d-\d\d$/.test(p.basis || '')).sort((a, b) => a.basis.localeCompare(b.basis));
  const prod = (re) => (t.products || []).find((p) => p && re.test(String(p.name || '')));
  return {
    t, B, kpi, chan, apps, real, count, alerts, usage, days, prod,
    deploys: Array.isArray(bd.deploys) ? bd.deploys : Array.isArray(B.deploys) ? B.deploys : null,
    decisions: Array.isArray(B.decisions) ? B.decisions : Array.isArray(bd.decisions) ? bd.decisions : null,
    built: kstMs(idx.built), asOf: t.asOf ? kstMs(t.asOf) : null,
  };
}
const aText = (X, s) => (X.real ? `${s} ${X.count(X.real, s)}` : `${s} ${NA}`);
const appSummary = (X) => (X.real ? ['대기', '심사 중', '승인', '출시', '반려'].map((s) => `${s} ${X.count(X.real, s)}`).join(' · ') : NA);
function alertSummary(X) {
  if (!X.alerts) return { v: NA, sub: '발송 기록 자료 없음' };
  const r = X.alerts.rows, bad = r.filter((x) => ['kakao', 'mail', 'push'].some((k) => sendTone(x[k]) === 'bad')).length;
  return { v: `최근 ${r.length}건 중 실패 ${bad}`, sub: `전체 ${isNum(X.alerts.total) ? X.alerts.total + '건' : NA}`, tone: bad ? 'bad' : 'ok' };
}

/* ───────── 층별 부서 지표 (자료에 키가 없으면 「확인 필요」 — 지어내지 않는다) ───────── */
const DEPT = {
  3: { name: '개발본부① 개발실', items: (X) => [
    { k: '앱 빌드·심사(스토어)', v: X.apps ? `심사 중 ${X.count(X.apps, '심사 중')} · 반려 ${X.count(X.apps, '반려')} · 빌드 오류 ${X.count(X.apps, '빌드 오류')}` : NA },
    { k: '최근 배포', v: X.deploys && X.deploys[0] ? `${X.deploys[0].target || NA} · ${X.deploys[0].status || NA}` : NA, sub: X.deploys && X.deploys[0] ? String(X.deploys[0].at || '') : '배포 자료 없음' },
    { k: '알림 발송 실패', ...alertSummary(X) },
  ] },
  4: { name: '개발본부② 디자인기획실 · QA팀', items: () => [
    { k: 'QA 판정 대기', v: NA, sub: '지표 파일에 이 키가 아직 없음' },
    { k: '디자인 요청', v: NA, sub: '지표 파일에 이 키가 아직 없음' },
  ] },
  5: { name: '디지털사업본부 · 게임사업', items: (X) => {
    const g = X.prod(/금\s*채굴|황금|Aurum/i), gd = g && g.metrics && (g.metrics.dau ?? g.metrics.dau_today);
    return [
      { k: '금 채굴 DAU', v: mtxt(gd), sub: g ? String(g.name) : '상품 행 없음' },
      { k: '토스 DAU 어제 / 오늘', v: `${mtxt(X.kpi('toss_dau'))} / ${mtxt(X.kpi('toss_dau_today'))}`, sub: '앱 합' },
      { k: '앱 심사 중', v: X.real ? String(X.count(X.real, '심사 중')) : NA, sub: X.real ? `반려 ${X.count(X.real, '반려')}` : '스토어 자료 없음' },
    ];
  } },
  6: { name: '콘텐츠사업본부', items: (X) => {
    const y = X.chan(X.t.revenue_yesterday, 'gumroad'), d = X.chan(X.t.revenue, 'gumroad');
    return [
      { k: 'Gumroad 어제 매출', v: mtxt(y && y.amount), sub: (y && y.amount && y.amount.basis_date) || '' },
      { k: 'Gumroad 오늘(진행 중)', v: mtxt(d && d.amount), sub: '확정 아님' },
      { k: '출간·KDP 지표', v: NA, sub: '지표 파일에 이 키가 아직 없음' },
    ];
  } },
  7: { name: '미디어본부', items: () => [
    { k: '게시·도달 지표', v: NA, sub: '지표 파일에 이 키가 아직 없음' },
    { k: '유튜브·SNS 반응', v: NA, sub: '지표 파일에 이 키가 아직 없음' },
  ] },
  8: { name: '출시운영본부 · 출시 관제', items: (X) => {
    const a = X.alerts && X.alerts.rows, okN = (k) => a.filter((r) => sendTone(r[k]) === 'ok').length, badN = (k) => a.filter((r) => sendTone(r[k]) === 'bad').length;
    return [
      { k: '앱 심사 현황', v: appSummary(X), sub: '대기·심사 중·승인·출시·반려(빌드 행 제외)' },
      { k: '알림 발송(성공 / 실패)', v: a ? `카톡 ${okN('kakao')}/${badN('kakao')} · 메일 ${okN('mail')}/${badN('mail')} · 푸시 ${okN('push')}/${badN('push')}` : NA, sub: a ? `최근 ${a.length}건` : '발송 기록 자료 없음' },
      { k: '최근 배포', v: X.deploys && X.deploys[0] ? `${X.deploys[0].target || NA} · ${X.deploys[0].status || NA}` : NA, sub: X.deploys && X.deploys[0] ? String(X.deploys[0].at || '') : '' },
    ];
  } },
  9: { name: '전략기획본부 · 데이터', items: (X) => {
    const w = X.usage && X.usage.windows;
    return [
      { k: '사용량(한도 대비)', v: w && w.length ? w.map((x) => `${String(x.label).replace('Weekly · all models', '주간').replace('5-hour limit', '5시간')} ${isNum(x.percentUsed) ? x.percentUsed + '%' : NA}`).join(' · ') : NA, sub: X.usage ? `확인 ${String(X.usage.checked || NA).slice(5, 16).replace('T', ' ')}` : '사용량 자료 없음' },
      { k: '결정 대기', v: X.decisions ? `${X.decisions.length}건` : NA, sub: 'board.decisions' },
      { k: '도구 예산 사용', v: mtxt((X.t.expense || {}).tool_budget_pct), sub: '월 한도 대비' },
    ];
  } },
};

/* ───────── 캔버스 그리기 ───────── */
function T(g, s, x, y, size, color, { weight = 700, align = 'left', maxW = 0 } = {}) {
  s = String(s); let sz = size; g.font = `${weight} ${sz}px ${FONT}`;
  if (maxW) { const w = g.measureText(s).width; if (w > maxW) { sz = Math.max(10, Math.floor(size * maxW / w)); g.font = `${weight} ${sz}px ${FONT}`; } }
  g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y);
}
function rr(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
const TONE = { ok: '#4BD69C', bad: '#FF7A7A', warn: '#E8B04A', na: '#E8B04A', '': '#F4F3EF' };
function card(g, x, y, w, h, k, v, sub, tone) {
  rr(g, x, y, w, h, 16); g.fillStyle = 'rgba(255,255,255,0.06)'; g.fill();
  const pad = Math.min(24, h * 0.12), ks = Math.max(16, Math.min(28, h * 0.14));
  T(g, k, x + pad, y + pad + ks * 0.5, ks, '#9FA6B2', { weight: 600, maxW: w - pad * 2 });
  const na = v === NA || /확인 필요$/.test(String(v));
  const vs = Math.max(20, Math.min(68, h * 0.34));
  T(g, v, x + pad, y + h * 0.55, vs, TONE[tone || (na ? 'na' : '')], { weight: 800, maxW: w - pad * 2 });
  if (sub) T(g, sub, x + pad, y + h - pad - ks * 0.4, Math.max(14, ks * 0.82), '#7E8693', { weight: 500, maxW: w - pad * 2 });
}
function spark(g, x, y, w, h, pts) {
  const vals = pts.filter(isNum);
  if (vals.length < 2) { T(g, `추이 ${NA}`, x + w / 2, y + h / 2, 24, TONE.na, { weight: 700, align: 'center' }); return; }
  const mx = Math.max(...vals), mn = Math.min(0, ...vals), sx = (i) => x + i * w / Math.max(1, pts.length - 1), sy = (v) => y + h - (h * (v - mn) / Math.max(1, mx - mn));
  g.strokeStyle = '#4BD69C'; g.lineWidth = 4; g.lineJoin = 'round'; let pen = false; g.beginPath();
  pts.forEach((v, i) => { if (isNum(v)) { pen ? g.lineTo(sx(i), sy(v)) : g.moveTo(sx(i), sy(v)); pen = true; } else pen = false; });
  g.stroke();
  pts.forEach((v, i) => { if (isNum(v)) { g.fillStyle = '#C9A35C'; g.beginPath(); g.arc(sx(i), sy(v), 5, 0, PI * 2); g.fill(); } });
}

/* 화면 틀: 머리(제목·상태) / 본문 / 발(출처·n분 전 갱신) */
function frame(g, W, H, spec, S) {
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0B0F14'); gr.addColorStop(1, '#16202A'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const hh = Math.round(H * 0.13), fh = Math.round(H * 0.085);
  const ac = g.createLinearGradient(0, 0, W, 0); ac.addColorStop(0, '#4BD69C'); ac.addColorStop(1, '#3C6FD8'); g.fillStyle = ac; g.fillRect(0, 0, W, 6);
  T(g, spec.title, W * 0.03, hh * 0.55, hh * 0.46, '#F4F3EF', { weight: 800, maxW: W * 0.64 });
  const live = S.status === 'ok';
  T(g, live ? '● 실시간 (1분 갱신)' : S.status === 'loading' ? '불러오는 중…' : '로그인 필요', W * 0.97, hh * 0.55, hh * 0.3, live ? '#4BD69C' : '#E8B04A', { weight: 700, align: 'right' });
  const bx = W * 0.03, by = hh, bw = W * 0.94, bh = H - hh - fh;
  if (live) spec.body(g, bx, by, bw, bh, S.X, W, H);
  else lock(g, bx, by, bw, bh, S);
  const m = S.status === 'ok' ? agoMin(S.X.built) : null, r = agoMin(S.recvAt);
  const when = S.status !== 'ok' ? '' : m !== null ? ` · ${m}분 전 갱신${r !== null ? ` (수신 ${r}분 전)` : ''}` : ` · 갱신 시각 ${NA}${r !== null ? ` (수신 ${r}분 전)` : ''}`;
  T(g, `출처: ${spec.src}${when}`, W * 0.03, H - fh * 0.5, Math.max(14, fh * 0.42), '#7E8693', { weight: 500, maxW: W * 0.94 });
}
function lock(g, x, y, w, h, S) {
  const msg = { out: '로그인 필요', loading: '자료를 불러오는 중…', nomodule: '로그인 필요', denied: '로그인 필요', err: `${NA}: 자료를 읽지 못했습니다`, empty: `${NA}: 올라온 자료가 없습니다` }[S.status] || '로그인 필요';
  const sub = { out: '매출·수익·사용량 등 모든 수치는 로그인 뒤에만 표시됩니다', nomodule: `${NA}: 로그인 모듈을 불러오지 못했습니다 (2D 오피스에서 로그인하세요)`, denied: '허용된 계정이 아니거나 24시간이 지났습니다. 다시 로그인하세요', loading: '', err: '연결을 확인하세요', empty: 'build.py 가 자료를 올린 뒤 표시됩니다' }[S.status] || '';
  rr(g, x, y + h * 0.12, w, h * 0.76, 22); g.fillStyle = 'rgba(255,255,255,0.05)'; g.fill();
  T(g, '🔒', x + w / 2, y + h * 0.36, Math.min(h * 0.22, 90), '#C9A35C', { align: 'center' });
  T(g, msg, x + w / 2, y + h * 0.6, Math.min(h * 0.17, 84), '#F4F3EF', { weight: 800, align: 'center', maxW: w * 0.9 });
  if (sub) T(g, sub, x + w / 2, y + h * 0.78, Math.min(h * 0.075, 30), '#9FA6B2', { weight: 500, align: 'center', maxW: w * 0.92 });
}

/* 화면 본문 */
function bodyLobby(g, x, y, w, h, X) {
  const gap = 18, cw = (w - gap * 2) / 3, ch = h * 0.34;
  card(g, x, y, cw, ch, '토스 DAU 어제', mtxt(X.kpi('toss_dau')), '앱 합');
  card(g, x + cw + gap, y, cw, ch, '토스 DAU 오늘(진행 중)', mtxt(X.kpi('toss_dau_today')), '확정 아님');
  card(g, x + (cw + gap) * 2, y, cw, ch, '앱 심사 중', X.real ? String(X.count(X.real, '심사 중')) : NA, X.real ? `반려 ${X.count(X.real, '반려')}` : '스토어 자료 없음', X.real && X.count(X.real, '반려') ? 'warn' : '');
  const y2 = y + ch + gap, h2 = h - ch - gap, lw = w * 0.46;
  rr(g, x, y2, lw, h2, 16); g.fillStyle = 'rgba(255,255,255,0.06)'; g.fill();
  T(g, '앱 심사 현황', x + 22, y2 + 34, 26, '#9FA6B2', { weight: 600 });
  ['대기', '심사 중', '승인', '출시', '반려'].forEach((s, i) => {
    const yy = y2 + 78 + i * ((h2 - 96) / 5);
    T(g, s, x + 22, yy, 28, '#F4F3EF', { weight: 600 }); T(g, X.real ? String(X.count(X.real, s)) : NA, x + lw - 22, yy, 34, X.real ? (s === '반려' && X.count(X.real, s) ? TONE.bad : '#F4F3EF') : TONE.na, { weight: 800, align: 'right' });
  });
  const rx = x + lw + gap, rw = w - lw - gap, a = alertSummary(X);
  rr(g, rx, y2, rw, h2, 16); g.fillStyle = 'rgba(255,255,255,0.06)'; g.fill();
  T(g, '알림 (심의·출시 발송)', rx + 22, y2 + 34, 26, '#9FA6B2', { weight: 600 });
  T(g, a.v, rx + 22, y2 + 86, 38, TONE[a.v === NA ? 'na' : a.tone || ''], { weight: 800, maxW: rw - 44 });
  T(g, a.sub, rx + 22, y2 + 124, 22, '#7E8693', { weight: 500, maxW: rw - 44 });
  const rows = (X.alerts ? X.alerts.rows : []).slice(0, 4);
  rows.forEach((r, i) => { const bad = ['kakao', 'mail', 'push'].some((k) => sendTone(r[k]) === 'bad'); T(g, `${bad ? '✕' : '✓'} ${r.service || ''} ${r.version || ''} ${r.kind || ''}`, rx + 22, y2 + 172 + i * 38, 24, bad ? TONE.bad : '#D5D9E0', { weight: 500, maxW: rw - 44 }); });
  if (!rows.length) T(g, X.alerts ? '최근 기록 없음' : NA, rx + 22, y2 + 172, 26, TONE.na, { weight: 700 });
}
function bodyBoard(g, x, y, w, h, X) {
  const gap = 16, cw = (w - gap * 2) / 3, ch = (h - gap) / 2, col = (i) => x + (cw + gap) * i, r2 = y + ch + gap;
  const tc = (X.t.revenue || {}).confirmed_subtotal, yc = (X.t.revenue_yesterday || {}).confirmed_subtotal;
  card(g, col(0), y, cw, ch, 'C1 오늘 매출 (확인된 부분합·진행 중)', mtxt(tc), `어제 ${mtxt(yc)} · 값 없는 채널은 합에 없음`);
  const ta = X.chan(X.t.revenue, 'toss_ad'), ad = X.chan(X.t.revenue, 'admob');
  card(g, col(1), y, cw, ch, 'C1 광고 수익 (토스 광고 · 예상)', mtxt(ta && ta.amount), `AdMob ${mtxt(ad && ad.amount)}`);
  rr(g, col(2), y, cw, ch, 16); g.fillStyle = 'rgba(255,255,255,0.06)'; g.fill();
  const last = X.days.slice(-7);
  T(g, `C1 매출 추이 (최근 ${last.length || 0}일)`, col(2) + 22, y + 34, 22, '#9FA6B2', { weight: 600, maxW: cw - 44 });
  spark(g, col(2) + 30, y + 64, cw - 60, ch - 100, last.map((p) => (isNum(p.rev) ? p.rev : null)));
  card(g, col(0), r2, cw, ch, 'C2 앱 심사 현황', X.real ? `심사 중 ${X.count(X.real, '심사 중')} · 반려 ${X.count(X.real, '반려')}` : NA, appSummary(X), X.real && X.count(X.real, '반려') ? 'warn' : '');
  const a = alertSummary(X);
  card(g, col(1), r2, cw, ch, 'C4 알림 · C3 배포', a.v, `${a.sub} · 배포 ${X.deploys && X.deploys[0] ? (X.deploys[0].target || NA) + ' ' + (X.deploys[0].status || '') : NA}`, a.v === NA ? 'na' : a.tone);
  const w5 = X.usage && X.usage.windows, mx = w5 && w5.filter((q) => isNum(q.percentUsed)).map((q) => q.percentUsed);
  card(g, col(2), r2, cw, ch, 'C5 사용량 (한도 대비 최대)', mx && mx.length ? `${Math.max(...mx)}%` : NA, w5 && w5.length ? w5.map((q) => `${String(q.label).replace('Weekly · all models', '주간').replace('5-hour limit', '5시간')} ${isNum(q.percentUsed) ? q.percentUsed + '%' : NA}`).join(' · ') : '사용량 자료 없음', mx && Math.max(...mx) >= 90 ? 'bad' : mx && Math.max(...mx) >= 75 ? 'warn' : '');
}
function bodyCeo(g, x, y, w, h, X) {
  const gap = 14, cw = (w - gap) / 2, ch = (h - gap) / 2, tc = (X.t.revenue || {}).confirmed_subtotal;
  card(g, x, y, cw, ch, '오늘 매출 (확인분·진행 중)', mtxt(tc), '합계 아님');
  card(g, x + cw + gap, y, cw, ch, '토스 DAU 어제', mtxt(X.kpi('toss_dau')), '앱 합');
  card(g, x, y + ch + gap, cw, ch, '앱 심사 중 / 반려', X.real ? `${X.count(X.real, '심사 중')} / ${X.count(X.real, '반려')}` : NA, '빌드 행 제외');
  const w5 = X.usage && X.usage.windows, mx = w5 && w5.filter((q) => isNum(q.percentUsed)).map((q) => q.percentUsed);
  card(g, x + cw + gap, y + ch + gap, cw, ch, '사용량 (최대)', mx && mx.length ? `${Math.max(...mx)}%` : NA, '한도 대비');
}
const bodyDept = (n) => (g, x, y, w, h, X) => {
  const items = DEPT[n].items(X), ratio = w / h, cols = ratio > 2.8 ? Math.min(3, items.length) : ratio > 1.5 && items.length > 2 ? 2 : 1;
  const rows = Math.ceil(items.length / cols), gap = 14, cw = (w - gap * (cols - 1)) / cols, ch = (h - gap * (rows - 1)) / rows;
  items.forEach((it, i) => card(g, x + (i % cols) * (cw + gap), y + Math.floor(i / cols) * (ch + gap), cw, ch, it.k, it.v, it.sub, it.tone));
};

/* ───────── 전광판 위치 (floors/*.js 의 기존 화면 앞 1cm — 층 그룹 지역 좌표) ───────── */
const SRC_ALL = 'Firestore office/board·index (build.py 집계)';
const SCREENS = [
  { id: 'lobby', floor: 1, w: 4.7, h: 2.94, pos: [-3.165, 2.675, -5.4], ry: -PI / 2, px: [1280, 800], title: '오늘의 Joyce Studios · 로비 전광판', src: `${SRC_ALL} (today·apps·alerts)`, body: bodyLobby },
  { id: 'board', floor: 10, w: 3.0, h: 1.6, pos: [-4.868, 1.65, 1.6], ry: PI / 2, px: [1536, 820], title: '대회의실 · 전사 지표 C1~C5', src: `${SRC_ALL} + presence(사용량)`, body: bodyBoard },
  { id: 'ceo', floor: 10, w: 2.2, h: 1.2, pos: [-8.4, 1.75, -2.868], ry: 0, px: [1100, 600], title: 'Joyce Studios · 전사 현황', src: `${SRC_ALL} + presence`, body: bodyCeo },
  ...[3, 4, 5, 6, 7, 8, 9].map((n) => ({ id: 'dept' + n, floor: n, w: 2.3, h: 1.2, pos: [-9, 1.75, -7.822], ry: 0, px: [1150, 600], title: `${n}F ${DEPT[n].name}`, src: `${SRC_ALL} · ${n}F 부서 지표`, body: bodyDept(n) })),
  { id: 'dept8w', floor: 8, w: 7.0, h: 2.2, pos: [-8, 1.92, -1.815], ry: 0, px: [1792, 563], title: '8F 출시운영본부 · 출시 관제', src: `${SRC_ALL} · 앱 심사·알림·배포`, body: bodyDept(8) },
  { id: 'dept9w', floor: 9, w: 6.9, h: 1.9, pos: [-8, 1.7, -1.848], ry: 0, px: [1656, 456], title: '9F 전략기획본부 · 데이터 벽', src: `${SRC_ALL} + presence(사용량)`, body: bodyDept(9) },
];

/* ───────── 로그인·구독 (2D 와 같은 Firebase SDK 묶음·설정을 '/2d/' 우선 → '../' 순서로 불러온다) ───────── */
async function loadFirebase() {
  for (const base of ['/2d/', '../']) {
    const u = (f) => (base[0] === '/' ? base + f : new URL(base + f, import.meta.url).href);
    try {
      const [app, auth, fs, cfg] = await Promise.all([import(u('vendor/firebase-app.js')), import(u('vendor/firebase-auth.js')), import(u('vendor/firebase-firestore.js')), import(u('firebase-config.js'))]);
      return { app, auth, fs, config: cfg.config };
    } catch (e) { /* 다음 경로 */ }
  }
  return null;
}
const hasSavedLogin = () => { try { for (let i = 0; i < localStorage.length; i++) if (String(localStorage.key(i)).startsWith('firebase:authUser:')) return true; } catch (e) { /* 저장소 막힘 */ } return false; };
const unzipJson = async (blob) => (await new Response(new Blob([blob.toUint8Array()]).stream().pipeThrough(new DecompressionStream('gzip'))).json());

export async function setupMetrics({ scene, floorGroups, camera, Q }) {
  const low = Q && Q.level === 'low', K = low ? 0.6 : 1;
  const S = { status: 'out', X: null, recvAt: null };

  // 전광판 면 만들기
  const screens = [];
  for (const spec of SCREENS) {
    const grp = floorGroups[spec.floor]; if (!grp) continue;
    const c = document.createElement('canvas'); c.width = Math.round(spec.px[0] * K); c.height = Math.round(spec.px[1] * K);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = low ? 2 : 8;
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(spec.w, spec.h), mat);
    m.position.set(...spec.pos); m.rotation.y = spec.ry; m.name = 'metrics_' + spec.id; m.userData.noPick = true;
    grp.add(m); screens.push({ spec, c, tex, g: c.getContext('2d') });
  }
  function redraw() {
    for (const s of screens) {
      const [W, H] = s.spec.px, g = s.g; g.setTransform(K, 0, 0, K, 0, 0); g.clearRect(0, 0, W, H);
      try { frame(g, W, H, s.spec, S); } catch (e) { console.warn('[metrics] 그리기 실패', s.spec.id, e); }
      s.tex.needsUpdate = true;
    }
  }
  redraw();
  setInterval(redraw, 60000); // 1분마다 다시 그림 (「n분 전」 갱신 포함)

  // 로그인 버튼 (2D 와 같은 Google 팝업 로그인)
  const top = document.querySelector('#top'), to2d = document.querySelector('#to2d');
  const mob = matchMedia('(max-width: 820px)');
  const BTN = { height: '44px', boxSizing: 'border-box', padding: '0 14px', border: '1px solid #C9A35C', borderRadius: '999px', background: 'rgba(17,18,20,0.88)', color: '#F4F3EF', font: `600 13px ${FONT}`, cursor: 'pointer', pointerEvents: 'auto', whiteSpace: 'nowrap', flex: '0 0 auto' };
  // 상단 헤더(#top) 오른쪽, 「2D 오피스」 왼쪽. 헤더가 없으면 화면 오른쪽 위에 둔다.
  function dock(el) {
    Object.assign(el.style, BTN, { marginLeft: 'auto' });
    if (top && to2d) { to2d.style.marginLeft = '0'; top.insertBefore(el, to2d); }
    else { Object.assign(el.style, { position: 'fixed', top: '8px', right: '110px', zIndex: '30' }); document.body.appendChild(el); }
  }
  const btn = document.createElement('button'); btn.id = 'metricsLogin'; btn.title = 'Google로 로그인 (실시간 지표)'; btn.setAttribute('aria-label', btn.title);
  const labelBtn = () => { btn.textContent = mob.matches ? '🔐' : 'Google로 로그인 (실시간 지표)'; if (mob.matches) btn.style.padding = '0 12px'; else btn.style.padding = '0 14px'; };
  labelBtn(); mob.addEventListener('change', labelBtn); dock(btn);
  const note = document.createElement('div');
  Object.assign(note.style, { position: 'fixed', top: '60px', right: '12px', zIndex: '30', color: '#E8B04A', font: `600 12px ${FONT}`, textShadow: '0 1px 3px #000', pointerEvents: 'none' });
  document.body.appendChild(note);
  const say = (t) => { note.textContent = t || ''; };

  let FB = null, fbp = null, auth = null, db = null, stop = null, deadline = 0, leaving = false;
  const parts = {};
  const ensureFB = () => fbp || (fbp = loadFirebase().then((m) => {
    if (!m) return null;
    FB = m; const emulator = location.hostname === '127.0.0.1' || location.hostname === 'localhost'; // 2D 와 같은 규칙
    const app = m.app.initializeApp(emulator ? { apiKey: 'demo-key', authDomain: 'demo-office.firebaseapp.com', projectId: 'demo-office' } : m.config, '3d-metrics');
    auth = m.auth.initializeAuth(app, { persistence: m.auth.browserLocalPersistence }); // 팝업 해석기는 로그인 누를 때만 붙임(비로그인 중 외부 요청 없음)
    db = m.fs.initializeFirestore(app, { localCache: m.fs.memoryLocalCache() });
    if (emulator) { m.auth.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); m.fs.connectFirestoreEmulator(db, '127.0.0.1', 8085); }
    return m;
  }).catch(() => null));

  function clearData() { for (const k of Object.keys(parts)) delete parts[k]; S.X = null; S.recvAt = null; }
  function setStatus(s, msg) { S.status = s; say(msg); btn.hidden = s === 'ok' || s === 'loading'; redraw(); }
  function unsub() { if (stop) { stop(); stop = null; } }
  function listen() {
    if (stop || !db) return;
    setStatus(S.X ? 'ok' : 'loading');
    stop = FB.fs.onSnapshot(FB.fs.collection(db, 'office'), async (snap) => {
      try {
        for (const ch of snap.docChanges()) if (ch.type !== 'removed') parts[ch.doc.id] = await unzipJson(ch.doc.data().gz);
      } catch (e) { setStatus('err'); return; }
      if (!parts.board || !parts.index) { if (!snap.metadata.fromCache) setStatus('empty'); return; }
      S.X = derive(parts); S.recvAt = Date.now(); setStatus('ok'); addOut(true);
    }, (e) => {
      if (e && e.code === 'permission-denied') { signOutNow('denied'); }
      else setStatus(S.X ? 'ok' : 'err', e && e.code === 'resource-exhausted' ? `${NA}: 오늘 사용 한도` : `${NA}: 자료를 읽지 못했습니다`);
    });
  }
  async function signOutNow(why) {
    if (leaving) return; leaving = true; unsub(); clearData();
    try { await FB.auth.signOut(auth); } catch (e) { /* 이미 로그아웃 */ }
    leaving = false; addOut(false); setStatus(why || 'out', why === 'denied' ? '허용된 계정이 아니거나 로그인한 지 24시간이 지났습니다.' : '');
  }
  // 로그인 시각(auth_time)에서 24시간이 지나면 로그아웃 (2D 와 같은 규칙)
  setInterval(() => { if (deadline && Date.now() >= deadline && auth && auth.currentUser) signOutNow('denied'); }, 60000);
  let outBtn = null;
  function addOut(on) {
    if (on && !outBtn) {
      outBtn = document.createElement('button'); outBtn.id = 'metricsLogout'; outBtn.textContent = mob.matches ? '🔓' : '지표 로그아웃'; outBtn.title = '지표 로그아웃'; dock(outBtn); outBtn.style.border = '1px solid #777';
      outBtn.onclick = () => signOutNow('out');
    } else if (!on && outBtn) { outBtn.remove(); outBtn = null; }
  }
  let attached = false;
  async function attach() {
    if (attached) return; attached = true;
    const m = await ensureFB();
    if (!m) { setStatus('nomodule'); return; }
    m.auth.onAuthStateChanged(auth, async (user) => {
      if (leaving) return;
      if (!user) { unsub(); clearData(); addOut(false); setStatus('out'); return; }
      try { deadline = Date.parse((await user.getIdTokenResult()).authTime) + MAX_LOGIN; } catch (e) { setStatus('err'); return; }
      if (!isNum(deadline) || Date.now() >= deadline) { signOutNow('denied'); return; }
      listen();
    });
  }
  const preload = () => { ensureFB(); };
  btn.addEventListener('pointerenter', preload); btn.addEventListener('focus', preload); btn.addEventListener('touchstart', preload, { passive: true });
  btn.onclick = async () => {
    const m = await ensureFB();
    if (!m) { setStatus('nomodule', `${NA}: 로그인 모듈을 불러오지 못했습니다`); return; }
    attach();
    try { await m.auth.signInWithPopup(auth, new m.auth.GoogleAuthProvider(), m.auth.browserPopupRedirectResolver); say(''); }
    catch (e) { say('로그인하지 못했습니다. 팝업 차단을 확인하고 다시 눌러 주세요.'); }
  };
  // 숨은 탭이 5분 지나면 구독 해제, 다시 보이면 재구독 (2D 와 같은 규칙)
  let hidT = 0;
  document.addEventListener('visibilitychange', () => {
    clearTimeout(hidT);
    if (document.hidden) hidT = setTimeout(unsub, 300000);
    else if (auth && auth.currentUser && !stop) listen();
  });

  // 2D 에서 한 로그인이 저장돼 있으면 곧바로 이어 받는다. 없으면 외부 요청 없이 「로그인 필요」로 둔다.
  if (hasSavedLogin()) attach();
  else setStatus('out');
  return { redraw, status: () => S.status };
}
