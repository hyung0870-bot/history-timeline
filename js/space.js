'use strict';
// 3D로 볼 때의 계산. 화면을 건드리지 않는 순수 함수만 둔다. test/space.test.js가 확인한다.
(function (root) {
  const RAD = Math.PI / 180;

  /* 연표 판을 보는 카메라. 판의 한 점(초점)이 늘 화면의 (cx, cy)에 오고, 판을 그 점을 축으로 기울이고(tilt) 돌린다(turn). 각도는 도.
     판의 자리는 초점에서 잰 px(a 오른쪽, b 아래), z는 판에서 공중으로. d는 눈까지의 거리, k는 배율. 평면 보기는 기울기가 0인 카메라다. */
  function camera({ cx, cy, d, k = 1, tilt = 0, turn = 0 }) {
    const [ct, st, cr, sr] = [Math.cos(tilt * RAD), Math.sin(tilt * RAD), Math.cos(turn * RAD), Math.sin(turn * RAD)], t = st / d;
    const to = (a, b, z = 0) => {
      const far = sr * a + cr * b, s = k * d / (d - far * st - z * ct);
      return [cx + (cr * a - sr * b) * s, cy + (far * ct - z * st) * s, s];
    };
    const farAt = sy => { const y = Math.max((sy - cy) / k, t ? (0.05 - ct) / t : -Infinity); return y / (ct + y * t); }; // 지평선 위는 아주 먼 곳으로 친다
    // 화면의 점 아래에 있는 판의 점
    const from = (sx, sy) => { const f = farAt(sy), g = (sx - cx) / k * (1 - f * t); return [cr * g + sr * f, cr * f - sr * g]; };
    // 세로줄 a가 화면의 가로선 sy와 만나는 b. 거의 옆으로 돌렸을 때는 쓰지 않는다
    const down = (sy, a) => (farAt(sy) - sr * a) / cr;
    // 왼쪽 위가 판의 (ox, oy)인 요소를 그 자리에 눕히는 CSS 값
    const matrix = (ox, oy) => {
      const [px, py, p0, g0, f0] = [-sr * t, -cr * t, 1 - (sr * ox + cr * oy) * t, cr * ox - sr * oy, sr * ox + cr * oy];
      return `matrix3d(${[k * cr + cx * px, k * sr * ct + cy * px, 0, px, -k * sr + cx * py, k * cr * ct + cy * py, 0, py, 0, 0, 1, 0, k * g0 + cx * p0, k * f0 * ct + cy * p0, 0, p0]})`;
    };
    return { to, from, down, matrix, ahead: (a, b) => 1 - (sr * a + cr * b) * t > 0.1, near: (a, b) => sr * a + cr * b, up: st * k, right: [cr, sr], below: [-sr, cr], eye: { cx, cy, d, k, ct, st, cr, sr } }; // right, below: 판의 오른쪽과 아래가 화면에서 가는 쪽. eye: 모형(models.js)을 같은 눈으로 그리는 값
  }

  // 볼록한 조각(점들)을 네모 [x0, y0, x1, y1] 안만 남기고 자른다.
  function cut(shape, box) {
    for (const [i, edge, sign] of [[0, box[0], 1], [1, box[1], 1], [0, box[2], -1], [1, box[3], -1]]) {
      const next = [];
      shape.forEach((p, n) => {
        const q = shape[(n + 1) % shape.length], a = (p[i] - edge) * sign, b = (q[i] - edge) * sign;
        if (a >= 0) next.push(p);
        if (a * b < 0) next.push([0, 1].map(j => j === i ? edge : p[j] + (q[j] - p[j]) * a / (a - b)));
      });
      shape = next;
    }
    return shape;
  }
  // 볼록한 조각을 i번째 값이 v인 선이 지나는 동안, 다른 값이 어디에서 어디까지인지. 안 지나면 null.
  function chord(shape, i, v) {
    let [lo, hi] = [Infinity, -Infinity];
    shape.forEach((p, n) => {
      const q = shape[(n + 1) % shape.length], [a, b] = [p[i] - v, q[i] - v];
      if (a * b > 0) return;
      for (const t of a === b ? [0, 1] : [a / (a - b)]) { const o = p[1 - i] + (q[1 - i] - p[1 - i]) * t; lo = Math.min(lo, o); hi = Math.max(hi, o); }
    });
    return lo <= hi ? [lo, hi] : null;
  }
  const range = (shape, i) => [Math.min(...shape.map(p => p[i])), Math.max(...shape.map(p => p[i]))];

  const cross = (a, b, pad = 0) => a[0] < b[2] + pad && b[0] < a[2] + pad && a[1] < b[3] + pad && b[1] < a[3] + pad;

  /* 공중의 카드가 서로 가리지 않게 자리를 잡는다. 앞의 것이 먼저 앉는다.
     items: [{ id, lane, spots: [{ box: [왼쪽, 위, 오른쪽, 아래], … }], early: 자리가 없으면 묶지 않고 넘어갈 것 }], blocks: 비워 둘 곳, was: 바로 앞 장면에 보이던 것들.
     새로 나오는 카드는 자리가 넉넉할 때만 나온다(끌 때 깜빡이지 않게).
     결과: seats Map(id → 앉은 spot), more Map(id → 그 카드가 막아서 못 나온 id들) */
  function settle(items, blocks = [], was = new Set()) {
    const seats = new Map(), more = new Map(), placed = [];
    for (const it of items) {
      const pad = was.has(it.id) ? 0 : 6;
      const spot = it.spots.find(s => !blocks.some(b => cross(s.box, b)) && !placed.some(p => cross(s.box, p.box, pad))) || (!placed.length && it.pin !== 99 && it.spots[0]); // 맨 앞의 것(고른 사건)은 꼭 앉는다
      if (spot) { placed.push({ id: it.id, lane: it.lane, box: spot.box }); seats.set(it.id, spot); continue; }
      if (it.early) continue;
      const [a] = it.spots, far = p => Math.abs(p.box[0] - a.box[0]) + Math.abs(p.box[1] - a.box[1]) + (p.lane === it.lane ? 0 : 400);
      if (!placed.length) continue;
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

  const api = { camera, cut, chord, range, settle, cross, arc, bend };
  if (typeof module !== 'undefined') module.exports = api; else root.Space = api;
})(this);
