// Joyce Studios 3D 사옥 — 구역 목록 (곽태린, 2026-12-28)
// 층 그룹 기준 지역 좌표: x(−12~12), z(−8~8). x,z = 걸어 들어갈 수 있는 중심점(walk.js 용).
// sx,sz(선택) = 표지판을 매달 위치(없으면 x,z). temp:true = 임시 좌표(옥태윤 f2arts.js 확정 뒤 23:00 이후 맞춤).
const C = { meet: '#4A7BD6', focus: '#8A63D2', pantry: '#E5584A', hall: '#8A8F98' };
const hall = (z = -1.8) => ({ id: 'hall', name: '엘리베이터 홀', icon: '🛗', color: C.hall, x: 0, z, desc: '엘리베이터와 계단 · 층 안내' });

function common() {
  return [
    hall(),
    { id: 'meetA', name: '회의실 A', icon: '👥', color: C.meet, x: -9, z: -4.2, sx: -9, sz: -5.5, desc: '팀 회의 · 8인 · 예약제' },
    { id: 'meetB', name: '회의실 B', icon: '👥', color: C.meet, x: 7.2, z: -6.6, sx: 5.5, sz: -6.25, desc: '소규모 회의 · 4인' },
    { id: 'focus', name: '집중 부스', icon: '🎧', color: C.focus, x: 5.6, z: -2.4, sx: 5.6, sz: -3.5, desc: '혼자 집중하는 1인 부스' },
    { id: 'pantry', name: '탕비실', icon: '☕', color: C.pantry, x: 10, z: -3.2, sx: 10, sz: -4.7, desc: '커피 · 간식 · 쉬는 라운지' },
  ];
}
// 2단계(12/29): 걸어갈 점은 책상 묶음 한가운데(z 5.9, 책상 안)가 아니라 바로 앞 통로(z 4.15), 표지판은 그대로 묶음 위
const unit = (id, name, color, x, icon = '💻') => ({ id, name, icon, color, x, z: 4.15, sx: x, sz: 5.9, desc: '우리 팀 자리' });

// 층 이름 표기(층 버튼·표지판 머리말용)
export const FLOOR_TITLES = { 1: 'Joyce Cafe · 로비', 2: 'Joyce Arts' };

export const ZONES = {
  1: [
    { id: 'desk', name: '로비 · 안내 데스크', icon: '🛎️', color: '#C8A27A', x: 7, z: -3.4, sx: 7, sz: -4.6, desc: '방문 접수 · 안내' },
    hall(),
    { id: 'counter', name: 'Joyce Cafe 카운터', icon: '☕', color: '#8A6446', x: -6.5, z: -0.05, sx: -6.5, sz: -2.6, desc: '주문 · 픽업' } /* 2단계: 주문은 카운터 앞(손님 쪽). 안쪽 통로는 기둥(−8,−2)으로 막혀 직원 전용 */,
    { id: 'seats', name: 'Joyce Cafe 좌석', icon: '🪑', color: '#C8A27A', x: -5.5, z: 3.2, desc: '창가 좌석 · 한강 전망' },
    { id: 'sofa', name: '소파 라운지', icon: '🛋️', color: '#6B7C8F', x: 8, z: 2.5, desc: '편하게 앉아 쉬는 곳' },
    { id: 'roast', name: '로스터리', icon: '🫘', color: '#7A5638', x: -10.6, z: -1.85, sx: -9, sz: -5, desc: '원두를 볶는 공방' },
    { id: 'terrace', name: '강 테라스', icon: '🌊', color: '#3A8FB7', x: 0, z: 7.2, desc: '한강이 보이는 야외 자리' },
  ],
  2: [
    hall(),
    { id: 'study', name: '문학 · 서재', icon: '📖', color: '#8A6446', x: -10.9, z: 1.5, sx: -8, sz: 1.5, desc: '책과 함께하는 조용한 서재' },
    { id: 'write', name: '문학 · 집필실', icon: '✍️', color: '#7A5638', x: -8, z: -5.2, desc: '글을 쓰는 방' },
    { id: 'hall2', name: '음악 · 공연홀', icon: '🎵', color: '#6B2E35', x: 8, z: -4.5, desc: '무대와 객석 · 작은 공연' },
    { id: 'gallery', name: '미술 · 전시', icon: '🖼️', color: '#2F6FB2', x: 0, z: 1.2, desc: '우리 앱과 전자책 전시' },
    { id: 'artstudio', name: '그림 작업실', icon: '🎨', color: '#C8553D', x: 7.9, z: 3.45, desc: '이젤과 캔버스가 있는 그림 작업 공간' },
    { id: 'lounge', name: 'Joyce Arts 창가 라운지', icon: '🪟', color: '#B98B5E', x: 0, z: 5.5, desc: '한강을 보며 쉬는 창가' },
    // 옥태윤 신규 3구역 — 임시 좌표
    { id: 'rec', name: '녹음실', icon: '🎙️', color: '#6B2E35', x: 6.2, z: -2.0, desc: '목소리와 음악을 담는 방' },
    { id: 'writing', name: '작품실', icon: '✍️', color: '#7A5638', x: -10.05, z: -5.2, desc: '작품을 쓰는 방 · 원고와 책장' },
  ],
  3: [...common(), unit('dev', '개발실', '#2F8A86', -10.7), { id: 'server', name: '서버룸', icon: '🖥️', color: '#2F8A86', x: -8, z: 0.3, sx: -8, sz: -0.5, desc: '서버 랙이 모여 있는 방' }],
  4: [...common(), unit('design', '디자인기획실', '#7A55B8', -10.7, '🎨'), unit('qa', 'QA팀', '#7A55B8', 2.1, '🔍'),
    { id: 'pin', name: '디자인 핀 보드', icon: '📌', color: '#7A55B8', x: -5.2, z: -5.4, sx: -4.2, sz: -5.4, desc: '시안을 붙여 두는 벽' },
    { id: 'qalab', name: '검수실', icon: '📱', color: '#7A55B8', x: -8, z: -1.0, sx: -8, sz: -0.5, desc: '기기로 앱을 점검하는 방' }],
  5: [...common(), unit('game', '게임사업실', '#2F8A5A', -10.7, '🎮'), unit('digital', '디지털서비스실', '#2F8A5A', 2.1, '📲'),
    { id: 'gamecorner', name: '게임 코너', icon: '🕹️', color: '#2F8A5A', x: 8, z: 1.4, sx: 8, sz: -0.5, desc: '오락기와 휴대폰 진열대' }],
  6: [...common(), unit('content', '콘텐츠사업실', '#9A6B34', -10.7, '📚'),
    { id: 'edit', name: '서고 · 편집 테이블', icon: '📖', color: '#9A6B34', x: -7.7, z: 1.6, sx: -7.7, sz: -0.5, desc: '책장과 편집 큰 테이블' }],
  7: [...common(), unit('media', '미디어실', '#A1457A', -10.7, '🎬'),
    { id: 'studio7', name: '스튜디오 코너', icon: '🎥', color: '#A1457A', x: 6.4, z: 1.6, sx: 8, sz: -0.5, desc: '촬영 조명과 배경' }],
  8: [...common(), unit('release', '출시관리실', '#D9822B', -10.7, '🚀'), unit('monitor', '출시·모니터링팀', '#D9822B', 2.1, '📡'),
    { id: 'control', name: '출시 관제실', icon: '📡', color: '#D9822B', x: -8, z: 1.8, sx: -8, sz: -0.5, desc: '출시 상태를 보는 화면 벽' }],
  9: [...common(), unit('ops', '경영지원실', '#3A5BA9', -10.7, '🗂️'), unit('research', '리서치보고실', '#3A5BA9', 2.1, '📊'),
    { id: 'data', name: '데이터 벽', icon: '📊', color: '#3A5BA9', x: -8, z: 1.8, sx: -8, sz: -0.5, desc: '지표를 한눈에 보는 벽' },
    { id: 'archive', name: '기록보관소', icon: '🗄️', color: '#3A5BA9', x: 10.9, z: -0.3, sx: 10.9, sz: -1.2, desc: '기록을 모아 두는 서랍장' }],
  10: [
    { id: 'ceo', name: 'CEO실', icon: '👔', color: '#2B2E33', x: -8.4, z: 0.5, desc: 'CEO · 사업 방향을 정하는 방' },
    { id: 'coo', name: 'COO실', icon: '🧭', color: '#3A5BA9', x: 8.4, z: 0.5, desc: 'COO · 운영 총괄' },
    { id: 'main', name: '대회의실', icon: '🏛️', color: '#C9A15A', x: -3.4, z: 1.5, sx: 0, sz: 1.5, desc: '전사 회의 · 큰 테이블' },
    { id: 'conf', name: 'Conference', icon: '💬', color: '#4A7BD6', x: 7.45, z: -5.4, desc: '외부 손님과 하는 회의' },
    { id: 'strategy', name: '전략실', icon: '♟️', color: '#7A55B8', x: -6.4, z: -4.3, sx: -8.4, sz: -5.4, desc: '전략을 짜는 방' },
    { id: 'sec', name: 'CEO 비서팀', icon: '🗒️', color: '#8A8F98', x: 0, z: -1.8, desc: '일정 · 연락 창구 · 엘리베이터 홀' },
    { id: 'terrace10', name: '테라스', icon: '🌆', color: '#3A8FB7', x: 0, z: 5.9, desc: '한강이 보이는 옥상 정원' },
  ],
};
export const zonesOf = (n) => ZONES[n] || [];
