// 둥근 모서리 상자 (2단계 ④ · 박서준 2026-12-29). three 의 RoundedBoxGeometry 와 같은 방식을 직접 구현(외부 파일 없음).
// 격자선을 모서리 r 안쪽에 몰아 두고, 안쪽 상자 밖으로 나온 점을 r 만큼 둥글게 밀어낸다. 법선도 곡면 방향으로.
import * as THREE from './three.module.js';
export function roundedBox(w, h, d, r, seg = 2) {
  r = Math.max(0, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
  if (r < 0.002 || seg < 1) return new THREE.BoxGeometry(w, h, d);
  const n = seg * 2 + 1, g = new THREE.BoxGeometry(w, h, d, n, n, n), P = g.attributes.position, N = g.attributes.normal;
  const half = [w / 2, h / 2, d / 2], inner = half.map((v) => v - r), v = new THREE.Vector3(), q = new THREE.Vector3(), nn = new THREE.Vector3();
  const remap = (x, H) => { const t = Math.round((x + H) / (2 * H) * n); return t <= seg ? -H + r * t / seg : H - r * (n - t) / seg; };
  for (let i = 0; i < P.count; i++) {
    v.set(remap(P.getX(i), half[0]), remap(P.getY(i), half[1]), remap(P.getZ(i), half[2]));
    q.set(Math.max(-inner[0], Math.min(inner[0], v.x)), Math.max(-inner[1], Math.min(inner[1], v.y)), Math.max(-inner[2], Math.min(inner[2], v.z)));
    nn.subVectors(v, q); const L = nn.length();
    if (L > 1e-6) { nn.multiplyScalar(1 / L); v.copy(q).addScaledVector(nn, r); N.setXYZ(i, nn.x, nn.y, nn.z); }
    P.setXYZ(i, v.x, v.y, v.z);
  }
  P.needsUpdate = true; N.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
