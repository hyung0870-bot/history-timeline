'use strict';
// 3D로 볼 때의 계산. 화면을 건드리지 않는 순수 함수만 둔다. test/space.test.js가 확인한다.
(function (root) {
  const RAD = Math.PI / 180;

  /* 바닥판(w×h)을 기울이고(tilt) 돌려(turn) 화면 칸(W×H)의 아래쪽에 맞춰 놓는다. 각도는 도.
     바닥의 왼쪽 위가 (0, 0), z는 바닥에서 공중으로. 나오는 값은 화면 칸의 px이다. */
  function camera({ W, H, w, h, tilt, turn }) {
    const d = 3.2 * Math.max(W, H, w, h), [ct, st, cr, sr] = [Math.cos(tilt * RAD), Math.sin(tilt * RAD), Math.cos(turn * RAD), Math.sin(turn * RAD)];
    const raw = (x, y, z) => {
      const a = x - w / 2, b = y - h / 2, far = sr * a + cr * b, s = d / (d - far * st - z * ct);
      return [(cr * a - sr * b) * s, (far * ct - z * st) * s, s];
    };
    const corners = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => raw(x, y, 0)), of = i => corners.map(c => c[i]);
    const [x0, x1, y0, y1] = [Math.min(...of(0)), Math.max(...of(0)), Math.min(...of(1)), Math.max(...of(1))];
    // 다 들어오게 줄이되, 좁은 화면에서 너무 작아지면 오른쪽이 조금 잘리게 둔다
    const k = Math.min(1, Math.max(0.72, (W - 8) / (x1 - x0)), 0.8 * H / (y1 - y0));
    const tx = Math.max(4 - x0 * k, (W - (x0 + x1) * k) / 2), ty = H - 4 - y1 * k;
    const to = (x, y, z = 0) => { const [a, b, s] = raw(x, y, z); return [a * k + tx, b * k + ty, s * k]; };
    // CSS matrix3d로 쓰는 같은 식 (원점은 왼쪽 위)
    const px = -sr * st / d, py = -cr * st / d, X0 = (sr * h - cr * w) / 2, Q0 = -(sr * w + cr * h) / 2, p0 = 1 - Q0 * st / d;
    const m = [k * cr + tx * px, k * sr * ct + ty * px, 0, px, -k * sr + tx * py, k * cr * ct + ty * py, 0, py, 0, 0, 1, 0, k * X0 + tx * p0, k * Q0 * ct + ty * p0, 0, p0];
    // 화면의 점 아래에 있는 바닥의 점
    const from = (sx, sy) => {
      const [a, b, c, e, f, g] = [m[0] - sx * m[3], m[4] - sx * m[7], sx * m[15] - m[12], m[1] - sy * m[3], m[5] - sy * m[7], sy * m[15] - m[13]], D = a * f - b * e;
      return [(c * f - b * g) / D, (a * g - c * e) / D];
    };
    return { to, from, matrix: `matrix3d(${m})`, small: Math.min(...of(2)) * k, up: st * k, flat: ct };
  }

  const cross = (a, b, pad = 0) => a[0] < b[2] + pad && b[0] < a[2] + pad && a[1] < b[3] + pad && b[1] < a[3] + pad;

  /* 공중의 카드가 서로 가리지 않게 자리를 잡는다. 앞의 것이 먼저 앉는다.
     items: [{ id, lane, spots: [{ box: [왼쪽, 위, 오른쪽, 아래], … }], early: 자리가 없으면 묶지 않고 넘어갈 것 }], blocks: 비워 둘 곳, was: 바로 앞 장면에 보이던 것들.
     새로 나오는 카드는 자리가 넉넉할 때만 나온다(끌 때 깜빡이지 않게).
     결과: seats Map(id → 앉은 spot), more Map(id → 그 카드가 막아서 못 나온 id들) */
  function settle(items, blocks = [], was = new Set()) {
    const seats = new Map(), more = new Map(), placed = [];
    for (const it of items) {
      const pad = was.has(it.id) ? 0 : 6;
      const spot = it.spots.find(s => !blocks.some(b => cross(s.box, b)) && !placed.some(p => cross(s.box, p.box, pad))) || (!placed.length && it.spots[0]); // 맨 앞의 것(고른 사건)은 꼭 앉는다
      if (spot) { placed.push({ id: it.id, lane: it.lane, box: spot.box }); seats.set(it.id, spot); continue; }
      if (it.early) continue;
      const [a] = it.spots, far = p => Math.abs(p.box[0] - a.box[0]) + Math.abs(p.box[1] - a.box[1]) + (p.lane === it.lane ? 0 : 400);
      const { id } = placed.reduce((m, p) => far(p) < far(m) ? p : m);
      more.set(id, [...(more.get(id) || []), it.id]);
    }
    return { seats, more };
  }

  // 두 점을 잇는 공중의 휜 선. bump만큼 가운데가 솟는다.
  const arc = (a, b, bump, n = 24) => Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [0, 1, 2].map(j => a[j] + (b[j] - a[j]) * t + (j === 2 ? bump * 4 * t * (1 - t) : 0));
  });

  // 평면에서 카드 옆구리끼리 잇는 휜 선. o0, o1은 두 끝에서 선이 나가는 쪽(오른쪽 1, 왼쪽 -1). 높이가 비슷하면 위로 휜다.
  function bend([x0, y0], [x1, y1], o0 = 1, o1 = -1, n = 24) {
    const reach = Math.max(36, Math.abs(x1 - x0) * 0.45), lift = Math.max(0, 28 - Math.abs(y1 - y0) / 2);
    const p = [[x0, y0], [x0 + reach * o0, y0 - lift], [x1 + reach * o1, y1 - lift], [x1, y1]];
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      return [0, 1].map(j => p.reduce((s, q, k) => s + q[j] * w[k], 0));
    });
  }

  const api = { camera, settle, cross, arc, bend };
  if (typeof module !== 'undefined') module.exports = api; else root.Space = api;
})(this);
