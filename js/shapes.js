'use strict';
// 사건을 대표하는 카툰 모형의 모양. 그리는 일은 models.js가 한다.
// 모형의 자리: x 오른쪽, y 보는 사람 쪽, z 위. 받침의 반지름은 모두 0.56, 모형의 높이는 0.4~1.2.
(function (root) {
  /* ---------- 깎는 도구: 모형은 면 { p: 점들, c: 색, soft: 그늘이 옅은 면 }의 목록이다 ---------- */
  const RAD = Math.PI / 180;
  const each = (faces, f) => faces.map(g => ({ ...g, p: g.p.map(f) }));
  const move = (faces, x = 0, y = 0, z = 0) => each(faces, p => [p[0] + x, p[1] + y, p[2] + z]);
  const turn = (faces, axis, deg) => {
    const [c, s] = [Math.cos(deg * RAD), Math.sin(deg * RAD)], [i, j] = [[1, 2], [2, 0], [0, 1]]['xyz'.indexOf(axis)];
    return each(faces, p => { const q = [...p]; q[i] = p[i] * c - p[j] * s; q[j] = p[i] * s + p[j] * c; return q; });
  };
  // 같은 수의 점으로 된 단면들을 차례로 잇는다. 양 끝은 막는다. 막힌 덩어리는 면의 앞이 늘 바깥을 보게 감는다
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function loft(rings, c, open) {
    const out = [], n = rings[0].length;
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < (open ? n - 1 : n); k++) { const m = (k + 1) % n; out.push({ c, p: [rings[i - 1][k], rings[i - 1][m], rings[i][m], rings[i][k]] }); }
    if (open) return out;
    out.push({ c, p: [...rings[0]].reverse() }, { c, p: rings[rings.length - 1] });
    const o = rings[0][0]; let big = 0;
    for (const { p } of out) for (let i = 2; i < p.length; i++) { const [a, b, d] = [p[0], p[i - 1], p[i]].map(q => q.map((x, k) => x - o[k])); big += dot3(a, cross(b, d)); }
    return big < 0 ? out.map(({ p }) => ({ c, p: [...p].reverse() })) : out;
  }
  // 상자. 큰 것은 모서리를 둥글린다
  function box(w, d, h, c, r = Math.min(0.03, Math.min(w, d, h) * 0.24)) {
    const at = (k, z) => { const [a, b] = [w / 2 - k, d / 2 - k]; return r < 0.018 ? [[-a, -b, z], [a, -b, z], [a, b, z], [-a, b, z]] : [[-a + r, -b, z], [a - r, -b, z], [a, -b + r, z], [a, b - r, z], [a - r, b, z], [-a + r, b, z], [-a, b - r, z], [-a, -b + r, z]]; };
    return loft(r < 0.018 ? [at(0, 0), at(0, h)] : [at(r * 0.8, 0), at(0, r), at(0, h - r), at(r * 0.8, h)], c);
  }
  const ring = (r, z, n, from = 0) => Array.from({ length: n }, (_, i) => { const a = from + i / n * 2 * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r, z]; });
  // 통. 굵은 것은 위아래 테를 둥글린다
  const tube = (r0, r1, h, c, n = 12, from = 0) => { const r = Math.min(0.03, r0 * 0.3, r1 * 0.3, h * 0.3); return loft(r < 0.011 || n < 7 ? [ring(r0, 0, n, from), ring(r1, h, n, from)] : [ring(r0 - r * 0.8, 0, n, from), ring(r0, r, n, from), ring(r1, h - r, n, from), ring(r1 - r * 0.8, h, n, from)], c); };
  const ball = (r, c, n = 10, m = 6) => loft(Array.from({ length: m + 1 }, (_, i) => { const a = (i / m - 0.5) * Math.PI; return ring(Math.max(1e-4, Math.cos(a) * r), Math.sin(a) * r, n); }), c);
  // 두 점을 잇는 막대. 그림체에 맞춰 조금 굵게
  function beam(a, b, t, c, u = t) {
    const d = [0, 1, 2].map(i => b[i] - a[i]), l = Math.hypot(...d), flat = Math.hypot(d[0], d[1]), s = flat > 1e-6 ? [-d[1] / flat, d[0] / flat, 0] : [1, 0, 0];
    const up = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]].map(v => v / l), fat = v => v * 1.2 + (v > 0.011 ? 0.005 : 0);
    const at = p => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [0, 1, 2].map(k => p[k] + s[k] * i * fat(t) / 2 + up[k] * j * fat(u) / 2));
    return loft([at(a), at(b)], c);
  }
  const slab = (pts, d, c) => loft([-d / 2, d / 2].map(y => pts.map(([x, z]) => [x, y, z])), c); // 옆에서 본 볼록한 모양(x, z)을 두께 d로
  const row = (n, f) => Array.from({ length: n }, (_, i) => f(i, n > 1 ? i / (n - 1) : 0.5)).flat();

  /* ---------- 모형 ---------- */
  const STONE = '#cdbfa8', DARK = '#3b3a5a', WOOD = '#c48a52', PALE = '#fff3d8', IRON = '#6d83a3', GOLD = '#f0b43c', RED = '#e0574b', GREEN = '#93c874', SAIL = '#fff6e2';
  /* ---------- 더한 도구 ---------- */
  const scale = (faces, x, y = x, z = x) => each(faces, p => [p[0] * x, p[1] * y, p[2] * z]);
  const four = f => [0, 90, 180, 270].flatMap(a => turn(f, 'z', a));
  const both = f => [-1, 1].flatMap(f);
  // 점들을 따라가는 관. 점은 [x, y, z, 굵기(, 위아래 굵기)]
  function hose(path, c, n = 7, closed) {
    const N = path.length, rings = path.map((p, i) => {
      const a = path[closed ? (i + N - 1) % N : Math.max(0, i - 1)], b = path[closed ? (i + 1) % N : Math.min(N - 1, i + 1)], d = [0, 1, 2].map(k => b[k] - a[k]), l = Math.hypot(...d) || 1, flat = Math.hypot(d[0], d[1]);
      const s = flat > 1e-3 * l ? [-d[1] / flat, d[0] / flat, 0] : [0, 1, 0], up = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]].map(v => v / l);
      return ring(1, 0, n, Math.PI / n).map(([u, v]) => [0, 1, 2].map(k => p[k] + s[k] * u * p[3] + up[k] * v * (p[4] ?? p[3])));
    });
    return loft(closed ? [...rings, rings[0]] : rings, c);
  }
  // 불꽃: 가운데 큰 혀와 둘레의 작은 혀
  function flame(h, r = h * 0.3) {
    const tongue = (r, h, lean, c, n = 8) => loft([[0.55, 0], [1, 0.22], [0.85, 0.45], [0.42, 0.75], [0.01, 1]].map(([k, t]) => ring(r * k, h * t, n).map(p => [p[0] + lean * Math.sin(t * 2.6), p[1], p[2]])), c);
    return [...tongue(r, h, r * 0.35, '#ee9a3a'), ...row(5, i => turn(move(tongue(r * 0.5, h * (i % 2 ? 0.5 : 0.66), r * 0.2, i % 2 ? '#f8d467' : '#e2703a', 6), r * 0.62), 'z', i * 72 + 20))];
  }
  // 동양의 기와지붕: 처마 끝이 들린 모임지붕. w, d: 처마의 너비와 깊이, h: 높이, k: 용마루의 길이 비율
  function tiles(w, d, h, c = '#4d535e', k = 0.5, edge = '#7d838c') {
    const at = t => { const a = w / 2 * (1 - (1 - k) * t ** 0.8), b = d / 2 * (1 - t ** 0.8) + 0.012, z = h * t ** 1.25, up = h * 0.2 * (1 - t) ** 3; return [[-a, -b, z + up], [0, -b, z], [a, -b, z + up], [a, 0, z], [a, b, z + up], [0, b, z], [-a, b, z + up], [-a, 0, z]]; }, T = [0, 0.25, 0.5, 0.75, 1], R = T.map(at);
    const under = R[0].map(([x, y, z]) => [x * 0.93, y * 0.93, z - h * 0.14]);
    return [...loft([under, ...R], c), ...[0, 2, 4, 6].flatMap(i => R.slice(1).flatMap((r, j) => beam([R[j][i][0], R[j][i][1], R[j][i][2] + 0.006], [r[i][0], r[i][1], r[i][2] + 0.006], 0.016, edge))), ...beam([-w * k / 2 - 0.015, 0, h + 0.012], [w * k / 2 + 0.015, 0, h + 0.012], 0.026, edge, 0.036), ...both(s => move(box(0.026, 0.03, 0.06, edge), s * (w * k / 2 + 0.005), 0, h))];
  }
  // 앞뒤로 보이는 아치 문. 폭, 높이, 벽의 깊이
  const arch = (w, h, d, c = DARK, rim) => { const top = [0, 1, 2, 3, 4, 5, 6].map(i => { const a = i / 6 * Math.PI; return [Math.cos(a) * w / 2, h - w / 2 + Math.sin(a) * w / 2]; }); return [...slab([[w / 2, 0], ...top, [-w / 2, 0]], d, c), ...(rim ? [[w / 2, 0], ...top, [-w / 2, 0]].flatMap((p, i, l) => i ? both(s => beam([l[i - 1][0] * 1.08, s * d / 2, l[i - 1][1]], [p[0] * 1.08, s * d / 2, p[1]], 0.026, rim)) : []) : [])]; };
  const steps = (w, d, h, n, c, c2 = c) => row(n, i => move(box(w, d * (1 - i / n), h / n, i % 2 ? c2 : c), 0, -d / 2 * i / n, i * h / n)); // 앞(y)으로 내려오는 계단
  // 바람에 날리는 깃발. 그림은 천의 두 면에 얇게 얹는다. u, v: 천의 왼쪽 아래가 0
  function flag(W, H, base, draw = () => []) {
    const wave = x => 0.024 * Math.sin(x / W * 7.2) * Math.min(1, x / W * 2.5), on = (u, v, off) => [u, wave(u) + off, v];
    const sheet = (u0, u1, v0, v1, c, lift = 0) => { const n = Math.max(1, Math.round((u1 - u0) / W * 14)), x = i => u0 + (u1 - u0) * i / n; return row(n, i => (lift ? [-lift, lift] : [0]).map(o => ({ c, p: [on(x(i), v0, o), on(x(i + 1), v0, o), on(x(i + 1), v1, o), on(x(i), v1, o)] }))); };
    const shape = (list, c, lift) => { // 긴 변과 넓은 면은 잘게 나눠 천의 물결을 따라간다
      const m = [0, 1].map(k => list.reduce((a, p) => a + p[k], 0) / list.length), pts = list.flatMap((p, i) => { const q = list[(i + 1) % list.length], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.06); return row(n, k => [[p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]]); }), N = Math.ceil(Math.max(...pts.map(p => Math.hypot(p[0] - m[0], p[1] - m[1]))) / 0.075);
      return both(s => pts.flatMap((p, i) => { const q = pts[(i + 1) % pts.length], f = (a, t) => on(m[0] + (a[0] - m[0]) * t, m[1] + (a[1] - m[1]) * t, s * lift); return row(N, k => [{ c, p: k ? [f(p, k / N), f(p, (k + 1) / N), f(q, (k + 1) / N), f(q, k / N)] : [f(p, 0), f(p, 1 / N), f(q, 1 / N)] }]); }));
    };
    const disc = (u, v, r, c, lift, a0 = 0, a1 = 360, n = 14) => shape(Array.from({ length: a1 - a0 === 360 ? n : n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * RAD; return [u + Math.cos(a) * r, v + Math.sin(a) * r]; }), c, lift);
    const bar = (u, v, l, t, deg, c, lift) => { const e = [Math.cos(deg * RAD) * l / 2, Math.sin(deg * RAD) * l / 2], f = [-Math.sin(deg * RAD) * t / 2, Math.cos(deg * RAD) * t / 2]; return shape([[u - e[0] - f[0], v - e[1] - f[1]], [u + e[0] - f[0], v + e[1] - f[1]], [u + e[0] + f[0], v + e[1] + f[1]], [u - e[0] + f[0], v - e[1] + f[1]]], c, lift); };
    const Z = 1.06 - H;
    return [...move([...sheet(0, W, 0, H, base), ...draw({ sheet, shape, disc, bar, W, H })], -W / 2 + 0.03, 0, Z).map(f => ({ ...f, soft: 1 })), ...beam([-W / 2 + 0.01, 0, 0.05], [-W / 2 + 0.01, 0, 1.1], 0.026, '#d8d3c7'), ...move(ball(0.026, GOLD, 8, 4), -W / 2 + 0.01, 0, 1.115), ...move(tube(0.13, 0.1, 0.06, STONE, 8), -W / 2 + 0.01, 0, 0), ...move(tube(0.06, 0.05, 0.05, '#978f83', 8), -W / 2 + 0.01, 0, 0.06)];
  }
  const puff = (x, y, z, r, c = '#d9d8d6') => move(ball(r, c, 7, 5), x, y, z);
  const bloom = (r, c, heart = '#e9c35a', n = 6) => [...row(n, i => turn(move(scale(ball(r * 0.5, c, 6, 4), 1, 0.75, 0.45), r * 0.55), 'z', i * 360 / n)), ...move(ball(r * 0.3, heart, 6, 4), 0, 0, r * 0.12)];
  // 두 끝이 위를 보는 초승달. 옆(x, z)에서 본 모양
  const moon = (r, t, d, c) => row(12, i => { const at = k => { const a = (k / 12 * 260 + 140) * RAD, w = t * Math.sin(k / 12 * Math.PI); return [[Math.cos(a) * r, Math.sin(a) * r], [Math.cos(a) * (r - w - 0.002), Math.sin(a) * (r - w - 0.002)]]; }, [p, q] = at(i), [s, u] = at(i + 1); return slab([p, s, u, q], d, c); });
  const wheel = (r, t, c, spoke, hub = GOLD, n = 8) => { const o = ring(r, 0, 16), i = ring(r * 0.82, 0, 16), flip = p => [p[0], p[2], p[1]]; return [...o.flatMap((p, k) => { const m = (k + 1) % 16, q = [p, o[m], i[m], i[k]].map(flip); return loft([q.map(v => [v[0], -t / 2, v[2]]), q.map(v => [v[0], t / 2, v[2]])], c); }), ...row(n / 2, k => { const a = k / n * 2 * Math.PI; return beam([Math.cos(a) * r * 0.85, 0, Math.sin(a) * r * 0.85], [-Math.cos(a) * r * 0.85, 0, -Math.sin(a) * r * 0.85], r * 0.08, spoke); }), ...move(turn(tube(r * 0.16, r * 0.16, t * 1.5, hub, 8), 'x', -90), 0, -t * 0.75, 0)]; }; // 옆(x, z)으로 선 바퀴
  // 두 층 기와지붕 궁궐
  const palace = (c, edge) => [
    ...move(box(0.98, 0.7, 0.07, '#dccdb0'), 0, 0, 0), ...move(box(0.86, 0.58, 0.06, '#f3e6c8'), 0, 0, 0.065), ...move(steps(0.28, 0.16, 0.125, 3, '#fff3d8', '#e9d8b4'), 0, 0.42, 0),
    ...row(4, (i, t) => both(s => move(tube(0.042, 0.038, 0.22, RED, 10), (t - 0.5) * 0.64, s * 0.19, 0.12))), ...move(box(0.6, 0.27, 0.22, '#8fc4a8'), 0, 0, 0.12), ...row(3, i => both(s => move(box(0.13, 0.014, 0.16, i === 1 ? '#a5623a' : '#dff0d8'), (i - 1) * 0.213, s * 0.137, 0.12))), ...move(box(0.8, 0.5, 0.05, '#3f9a80'), 0, 0, 0.33),
    ...move(tiles(1.0, 0.74, 0.2, c, 0.62, edge), 0, 0, 0.41), ...move(box(0.46, 0.23, 0.18, RED), 0, 0, 0.5), ...row(3, i => both(s => move(box(0.09, 0.014, 0.07, '#dff0d8'), (i - 1) * 0.14, s * 0.117, 0.6))), ...move(box(0.58, 0.34, 0.045, '#3f9a80'), 0, 0, 0.675), ...move(tiles(0.82, 0.58, 0.28, c, 0.52, edge), 0, 0, 0.745),
  ];
  // 성벽과 아치 문, 탑 둘. n: 탑이 몇 모인지
  function castle(n, c, d) {
    const round = n > 4, tower = (x, y, r, h) => { const f = round ? 12 : 4, a = round ? 0 : Math.PI / 4, k = round ? 1 : 1.3; return move([...tube(r * k * 1.06, r * k, h, c, f, a), ...move(tube(r * k, r * k * 1.16, 0.04, d, f, a), 0, 0, h), ...move(tube(r * k * 1.16, r * k * 1.16, 0.035, c, f, a), 0, 0, h + 0.04), ...row(round ? 6 : 8, i => { const t = i / (round ? 6 : 8) * 2 * Math.PI, q = r * 1.02; return round ? move(turn(box(0.06, 0.075, 0.07, c), 'z', i * 60), Math.cos(t) * q, Math.sin(t) * q, h + 0.075) : move(box(0.045, 0.045, 0.05, c), Math.round(Math.cos(t)) * q * 0.95, Math.round(Math.sin(t)) * q * 0.95, h + 0.075); }), ...[0.45, 0.72].flatMap(k => both(s => move(box(0.045, 0.014, 0.085, DARK), 0, s * r * (round ? 1.03 : 0.95), h * k)))], x, y); };
    const wall = (a, b, h) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), deg = Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD, k = Math.round(l / 0.15); return move(turn([...box(l, 0.09, h, d), ...both(s => row(k, (i, t) => move(box(0.085, 0.03, 0.06, c), (t - 0.5) * (l - 0.1), s * 0.035, h)))], 'z', deg), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); };
    const B = [[-0.33, 0.24], [0.33, 0.24], [0.33, -0.24], [-0.33, -0.24]];
    return [...wall(B[0], B[1], 0.3), ...wall(B[1], B[2], 0.27), ...wall(B[2], B[3], 0.27), ...wall(B[3], B[0], 0.27), ...tower(...B[0], 0.125, 0.5), ...tower(...B[1], 0.125, 0.5), ...tower(...B[2], 0.1, 0.42), ...tower(...B[3], 0.1, 0.42), ...move(box(0.26, 0.15, 0.4, c), 0, 0.24, 0), ...row(3, (i, t) => both(s => move(box(0.05, 0.03, 0.045, c), (t - 0.5) * 0.2, 0.24 + s * 0.06, 0.4))), ...move(arch(0.15, 0.24, 0.16, '#6b4a30', d), 0, 0.24, 0), ...row(3, i => beam([(i - 1) * 0.04, 0.324, 0.01], [(i - 1) * 0.04, 0.324, 0.2], 0.008, '#4a3220')), ...move(box(0.24, 0.22, 0.34, d), 0.02, -0.06, 0), ...(round ? move(tube(0.19, 0.005, 0.2, '#7b4a41', 4, Math.PI / 4), 0.02, -0.06, 0.34) : move(ball(0.1, '#c9a765', 10, 6), 0.02, -0.06, 0.34))];
  }
  // 넓게 퍼진 나무. c: 잎의 색 셋, k: 잎 뭉치의 크기, fruit: 열매의 색
  function tree(c, k, fruit) {
    const B = '#7f6248', crowns = [[0, 0, 0.82, 1.05], [-0.25, 0.05, 0.68, 0.86], [0.26, 0.02, 0.7, 0.88], [0.05, 0.24, 0.66, 0.8], [-0.05, -0.24, 0.68, 0.82], [-0.2, -0.18, 0.78, 0.7], [0.19, 0.18, 0.8, 0.66]];
    return [...move(tube(0.5, 0.46, 0.03, '#a9bb83', 18), 0, 0, 0), ...hose([[0, 0, 0.02, 0.13], [0.01, 0, 0.1, 0.09], [-0.01, 0, 0.3, 0.07], [0.0, 0, 0.5, 0.06], [0, 0, 0.7, 0.03]], B, 8), ...row(5, i => turn(hose([[0.06, 0, 0.07, 0.04], [0.14, 0.01, 0.045, 0.028], [0.23, 0.03, 0.025, 0.006]], B, 5), 'z', i * 72 + 15)), ...[[-0.25, 0.05], [0.26, 0.02], [0.05, 0.22], [-0.05, -0.22]].flatMap(([x, y]) => hose([[0, 0, 0.34, 0.045], [x * 0.55, y * 0.55, 0.5, 0.035], [x, y, 0.64, 0.02]], B, 6)),
      ...crowns.flatMap(([x, y, z, s], i) => move(scale(ball(k * s, c[i % 3], 9, 6), 1, 1, 0.72), x, y, z)), ...(fruit ? row(14, i => { const [x, y, z, s] = crowns[i % 7], a = i * 2.1, b = i % 2 ? -0.25 : 0.3; return move(ball(0.018, fruit, 5, 3), x + Math.cos(a) * k * s * Math.cos(b) * 1.0, y + Math.sin(a) * k * s * Math.cos(b) * 1.0, z + Math.sin(b) * k * s * 0.72); }) : [])];
  }
  // 그림이 그려진 콘크리트 벽. open: 가운데가 뚫림
  // 통통한 범선
  function galleon(cross) {
    const at = [-0.42, -0.3, -0.05, 0.2, 0.36, 0.45], half = [0.17, 0.22, 0.24, 0.2, 0.12, 0.02], top = [0.44, 0.35, 0.27, 0.3, 0.37, 0.43], hull = at.map((x, i) => [[x * 0.84, -half[i] * 0.3, 0.02], [x * 0.84, half[i] * 0.3, 0.02], [x * 0.95, half[i] * 0.9, top[i] * 0.45], [x, half[i], top[i]], [x, -half[i], top[i]], [x * 0.95, -half[i] * 0.9, top[i] * 0.45]]);
    const sail = (x, z, w, h, mark) => { const at = (i, j, o = 0) => { const u = i / 6 - 0.5, v = j / 5; return [x + 0.02 + o + 0.13 * Math.sin(v * Math.PI) * (1 - u * u * 2.2), u * w * (1 - 0.14 * v), z + h * v]; }, strip = (i0, i1, j0, j1, c) => both(s => row(j1 - j0, j => row(i1 - i0, i => [{ c, p: [at(i0 + i, j0 + j, s * 0.006), at(i0 + i + 1, j0 + j, s * 0.006), at(i0 + i + 1, j0 + j + 1, s * 0.006), at(i0 + i, j0 + j + 1, s * 0.006)] }])));
      return [...loft(Array.from({ length: 6 }, (_, j) => Array.from({ length: 7 }, (_, i) => at(i, j))), '#fff6e2', true), ...beam([x, -w * 0.5, z + h], [x, w * 0.5, z + h], 0.026, '#9a6238'), ...beam([x + 0.01, -w * 0.54, z], [x + 0.01, w * 0.54, z], 0.018, '#9a6238'), ...(mark ? [...strip(2.6, 3.6, 0, 5, RED), ...strip(1, 5, 2, 3, RED)].map(f => f) : [])]; };
    const mast = (x, h) => [...beam([x, 0, 0.2], [x, 0, h], 0.036, '#9a6238'), ...move(slab([[0, 0], [-0.13, 0.03], [0, 0.07]], 0.014, RED), x, 0, h - 0.07)];
    return [...loft(hull, '#b9703a'), ...both(s => [0.5, 0.98].flatMap((k, j) => at.slice(1).flatMap((x, i) => { const q = (x, w, t) => [x * (j ? 1 : 0.96), s * w * (j ? 1.02 : 0.94), t * k]; return beam(q(at[i], half[i], top[i]), q(x, half[i + 1], top[i + 1]), 0.03, j ? '#8a5232' : '#f0b43c'); }))), ...move(box(0.2, 0.3, 0.1, '#d98f4f'), -0.33, 0, 0.38), ...move(box(0.24, 0.34, 0.035, '#8a5232'), -0.33, 0, 0.47), ...both(s => move(box(0.05, 0.02, 0.06, '#ffe9a8'), -0.33, s * 0.152, 0.4)), ...move(box(0.02, 0.18, 0.06, '#ffe9a8'), -0.435, 0, 0.4), ...mast(-0.1, 1.12), ...mast(0.24, 0.88), ...sail(-0.1, 0.42, 0.5, 0.36, cross), ...sail(-0.1, 0.82, 0.32, 0.18), ...sail(0.24, 0.42, 0.36, 0.3), ...hose([[0.4, 0, 0.38, 0.026], [0.6, 0, 0.52, 0.016]], '#9a6238', 6)];
  }
  // 베를린 장벽: 1961년은 이어진 벽, 1989년은 가운데가 뚫린 벽
  function WALL(open) {
    const C = '#cfd0dc', art = [['#e0574b', '#f6cf6a'], ['#4f9fd0', '#ffffff'], ['#f0b43c', '#6fbf7a'], ['#9a6fc0', '#f2a7b5']], X = open ? [-0.41, -0.17, 0.17, 0.41] : [-0.39, -0.13, 0.13, 0.39], w = open ? 0.235 : 0.25, h = 0.58;
    const disc = (r, c, y) => move(turn(tube(r, r, 0.006, c, 14), 'x', y > 0 ? -90 : 90), 0, y, 0);
    const mark = (i, s) => { const [a, b] = art[i], y = s * 0.046; return i === 0 ? [...move(disc(0.085, a, y), 0, 0, 0.3), ...move(disc(0.045, b, y + s * 0.006), 0, 0, 0.3)] : i === 1 ? row(3, k => beam([-0.08, y, 0.16 + k * 0.11], [0.08, y, 0.22 + k * 0.11], 0.008, k % 2 ? b : a, 0.05)) : i === 2 ? [...move(turn(slab([[-0.085, 0], [0.085, 0], [0, 0.15]], 0.008, a), 'z', 0), 0, y, 0.3), ...beam([-0.085, y, 0.2], [0.085, y, 0.2], 0.008, b, 0.06)] : [...both(t => move(disc(0.045, a, y), t * 0.04, 0, 0.34)), ...move(slab([[-0.08, 0.0], [0, -0.11], [0.08, 0.0]], 0.01, a), 0, y, 0.335), ...beam([-0.07, y, 0.15], [0.07, y, 0.15], 0.008, b, 0.04)]; };
    const slabOf = i => open && (i === 1 || i === 2) ? slab((i === 1 ? p => p : p => [-p[0], p[1]])([0, 0]) && [[-w / 2, 0], [w / 2, 0], [w / 2, 0.24], [0.02, 0.3], [0.04, 0.42], [-0.04, 0.46], [-w / 2, h]].map(([x, z]) => [i === 1 ? x : -x, z]), 0.085, C) : box(w - 0.006, 0.085, h, C);
    return [...move(box(1.08, 0.5, 0.03, open ? '#a8d37a' : '#b5b9a6'), 0, 0, 0), ...row(4, i => move(turn([...slabOf(i), ...move(box(w - 0.006, 0.26, 0.05, '#b4b6c6'), 0, 0.03, 0), ...(open && (i === 1 || i === 2) ? both(s => move(i === 1 ? disc(0.05, art[1][0], s * 0.046) : disc(0.05, art[2][0], s * 0.046), i === 1 ? -0.035 : 0.035, 0, 0.18)) : both(s => mark(i, s))), ...(open ? [] : move(turn(tube(0.055, 0.055, w - 0.006, '#b4b6c6', 10), 'y', 90), -(w - 0.006) / 2, 0, h))], 'y', open && i === 1 ? -4 : open && i === 2 ? 4 : 0), X[i], 0, 0.03)),
      ...(open ? [...[[-0.05, 0.14, 20, 0.13], [0.07, 0.2, -35, 0.1], [0.0, -0.1, 50, 0.11]].flatMap(([x, y, a, k]) => move(turn(turn(box(k, k * 0.8, 0.07, C), 'z', a), 'x', 8), x, y, 0.03)), ...[[-0.36, 0.2, '#e0574b'], [0.26, 0.21, '#ffffff'], [0.44, 0.19, '#f6cf6a'], [-0.2, 0.22, '#f2a7b5']].flatMap(([x, y, c]) => [...beam([x, y, 0.03], [x, y, 0.1], 0.014, '#5f9a4a'), ...move(ball(0.042, c, 7, 4), x, y, 0.12)])] : [])];
  }

  /* ---------- 모형 ---------- */
  const SHAPES = {
    // 고인돌
    dolmen: () => [
      ...move(turn(box(0.11, 0.5, 0.44, '#a39b8e'), 'y', 4), -0.21, 0, 0), ...move(turn(box(0.12, 0.46, 0.44, '#aaa295'), 'y', -3), 0.2, 0.01, 0),
      ...move(box(0.34, 0.08, 0.34, '#978f83'), 0, -0.17, 0),
      ...move(turn(loft([ring(1, 0, 9, 0.3).map(p => [p[0] * 0.47, p[1] * 0.35, 0]), ring(1, 0, 9, 0.35).map(p => [p[0] * 0.5, p[1] * 0.38, 0.07]), ring(1, 0, 9, 0.3).map(p => [p[0] * 0.41, p[1] * 0.3, 0.17])], '#bdb5a7'), 'y', -3), 0, 0, 0.42),
      ...move(ball(0.05, '#978f83', 6, 4), 0.34, 0.27, 0.02), ...move(ball(0.04, '#a39b8e', 6, 4), -0.36, 0.25, 0.02),
    ],
    // 금속 활자
    type() {
      const block = (strokes, h) => [...box(0.34, 0.34, h, '#a8874f'), ...move(box(0.28, 0.28, 0.02, '#8f7040'), 0, 0, h), ...strokes.flatMap(([a, b, c, d]) => beam([a, b, h + 0.035], [c, d, h + 0.035], 0.036, '#e3c27e', 0.05))];
      const big = [[-0.1, -0.03, 0.1, -0.03], [0, -0.11, 0, -0.02], [0, -0.02, -0.1, 0.11], [0, -0.02, 0.1, 0.11]], sun = [[-0.08, -0.1, -0.08, 0.1], [0.08, -0.1, 0.08, 0.1], [-0.08, -0.1, 0.08, -0.1], [-0.08, 0, 0.08, 0], [-0.08, 0.1, 0.08, 0.1]], man = [[0, -0.11, -0.1, 0.11], [0, -0.03, 0.1, 0.11]];
      return [...move(turn(block(big, 0.5), 'z', 8), -0.15, 0.1), ...move(turn(block(sun, 0.36), 'z', -10), 0.22, 0.06), ...move(turn(block(man, 0.62), 'z', -4), 0.03, -0.24)];
    },
    // 훈민정음 책
    book() {
      const ink = (x, y, list) => list.flatMap(([a, b, c, d]) => beam([x + a, y + b, 0.062], [x + c, y + d, 0.062], 0.032, DARK, 0.012)), k = 0.07;
      const g = [[-k, -k, k, -k], [k, -k, k, k]], n = [[-k, -k, -k, k], [-k, k, k, k]], m = [[-k, -k, k, -k], [k, -k, k, k], [k, k, -k, k], [-k, k, -k, -k]], a = [[0, -k * 1.2, 0, k * 1.2], [0, 0, k * 0.8, 0]];
      const page = (s, glyphs) => move(turn([...move(box(0.42, 0.62, 0.02, '#5b7394'), s * 0.215, 0, -0.02), ...move(box(0.38, 0.56, 0.055, PALE), s * 0.195, 0, 0), ...glyphs], 'y', -s * 9), 0, 0, 0.03);
      const open = [...page(-1, [...ink(-0.2, -0.13, g), ...ink(-0.2, 0.13, n)]), ...page(1, [...ink(0.2, -0.13, m), ...ink(0.18, 0.13, a)])];
      return [...move(turn(open, 'x', -38), 0, 0.02, 0.42), ...move(turn(box(0.5, 0.06, 0.5, WOOD), 'x', 0), 0, -0.1, 0), ...move(box(0.62, 0.34, 0.06, '#8d6743'), 0, -0.02, 0), ...move(box(0.66, 0.05, 0.1, '#8d6743'), 0, 0.27, 0.12), ...move(box(0.06, 0.34, 0.14, WOOD), -0.24, 0.1, 0.03), ...move(box(0.06, 0.34, 0.14, WOOD), 0.24, 0.1, 0.03)];
    },
    // 거북선
    turtle() {
      const at = [-0.44, -0.36, -0.12, 0.16, 0.32, 0.4], half = [0.13, 0.2, 0.25, 0.23, 0.17, 0.1], hull = at.map((x, i) => [[x * 0.9, -half[i] * 0.55, 0.04], [x * 0.9, half[i] * 0.55, 0.04], [x, half[i], 0.26], [x, -half[i], 0.26]]), shell = at.map((x, i) => Array.from({ length: 11 }, (_, k) => { const a = k / 10 * Math.PI; return [x * 0.99, Math.cos(a) * half[i] * 1.06, 0.25 + Math.sin(a) * (0.07 + half[i] * 0.8)]; }));
      const sail = (x, h) => [...beam([x, 0, 0.3], [x, 0, h], 0.03, '#8a5a34'), ...move(box(0.03, 0.34, 0.3, '#ffe2a0'), x + 0.03, 0, h - 0.34), ...row(3, i => beam([x + 0.05, -0.18, h - 0.3 + i * 0.11], [x + 0.05, 0.18, h - 0.3 + i * 0.11], 0.016, '#c98f4a'))];
      return [
        ...loft(hull, '#b0703c'), ...loft(shell, '#4f9a78'), ...both(s => at.slice(1).flatMap((x, i) => beam([at[i], s * half[i] * 1.04, 0.255], [x, s * half[i + 1] * 1.04, 0.255], 0.035, '#8a5a34'))), ...[-0.26, -0.03, 0.2].flatMap((x, i) => [-52, 0, 52].flatMap(a => { const r = [0.22, 0.24, 0.2][i]; return turn(move(tube(0.03, 0.002, 0.08, '#fff3d8', 6), 0, 0, r + 0.035), 'x', a).map(f => ({ ...f, p: f.p.map(p => [p[0] + x, p[1], p[2] + 0.24]) })); })),
        ...hose([[0.34, 0, 0.26, 0.09], [0.42, 0, 0.36, 0.08], [0.45, 0, 0.47, 0.085]], '#6fb256', 10), ...move(scale(ball(0.125, '#7cc05f', 12, 8), 1.15, 1, 0.92), 0.43, 0, 0.54), ...move(scale(ball(0.085, '#9bd67c', 10, 6), 1.1, 1.1, 0.7), 0.55, 0, 0.5), ...move(box(0.1, 0.1, 0.02, RED), 0.56, 0, 0.445), ...both(s => [...move(ball(0.034, '#ffffff', 8, 6), 0.5, s * 0.082, 0.6), ...move(ball(0.018, '#2c2a44', 6, 4), 0.525, s * 0.096, 0.608), ...hose([[0.39, s * 0.05, 0.62, 0.03], [0.32, s * 0.08, 0.7, 0.024], [0.3, s * 0.09, 0.76, 0.006]], '#ffe2a0', 6), ...move(ball(0.014, '#4f9a78', 5, 3), 0.62, s * 0.03, 0.53)]),
        ...row(4, (i, t) => both(s => [...beam([-0.27 + t * 0.48, s * 0.2, 0.19], [-0.33 + t * 0.48, s * 0.4, 0.07], 0.024, '#e0b070'), ...move(turn(box(0.06, 0.12, 0.02, '#e0b070'), 'x', s * -30), -0.335 + t * 0.48, s * 0.42, 0.045)])), ...sail(-0.2, 0.98), ...sail(0.1, 0.9),
      ];
    },
    // 피라미드
    pyramid() {
      const heap = (w, h, n) => row(n, i => move(box(w * (1 - i / n), w * (1 - i / n), h / n, i % 2 ? '#d8bf8c' : '#cfb47e'), 0, 0, i * h / n));
      return [...move(heap(0.66, 0.5, 11), -0.06, -0.08, 0), ...move(heap(0.24, 0.18, 6), 0.3, 0.22, 0), ...move(heap(0.18, 0.13, 5), 0.02, 0.34, 0)];
    },
    // 파르테논 신전
    temple() {
      const w = 0.84, d = 0.54, M = '#fffaf0', col = (x, y) => [...move(loft([[0.05, 0], [0.055, 0.1], [0.05, 0.22], [0.04, 0.32]].map(([r, z]) => ring(r, z, 10)), M), x, y, 0.13), ...move(box(0.12, 0.12, 0.035, '#ffe9c4'), x, y, 0.44)];
      return [...row(3, i => move(box(w + 0.16 - i * 0.07, d + 0.16 - i * 0.07, 0.045, i % 2 ? '#fff1d6' : '#f3dfb8'), 0, 0, i * 0.043)), ...move(box(w * 0.6, d * 0.45, 0.34, '#dcc6a4'), 0, 0, 0.12), ...row(5, (i, t) => both(s => col((t - 0.5) * (w - 0.12), s * (d / 2 - 0.05)))), ...both(s => col(s * (w / 2 - 0.06), 0)), ...move(box(w + 0.02, d + 0.02, 0.08, '#fff1d6'), 0, 0, 0.475), ...turn(slab([[-d / 2 - 0.05, 0.55], [d / 2 + 0.05, 0.55], [0, 0.76]], w + 0.08, '#ffe6bd'), 'z', 90), ...both(s => turn(slab([[-d / 2 + 0.06, 0.575], [d / 2 - 0.06, 0.575], [0, 0.7]], 0.012, '#fffaf0'), 'z', 90).map(f => ({ ...f, p: f.p.map(p => [p[0] + s * (w / 2 + 0.042), p[1], p[2]]) })))];
    },
    // 만리장성
    wall() {
      const path = [[-0.46, 0.2, 0.06], [-0.3, 0.14, 0.14], [-0.12, 0.02, 0.24], [0.06, -0.04, 0.3], [0.22, -0.02, 0.25], [0.36, -0.14, 0.16], [0.45, -0.26, 0.08]], BRICK = '#bda98a';
      const part = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), s = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], up = (p, k, z) => [p[0] + s[0] * k, p[1] + s[1] * k, z]; return [
        ...loft([a, b].map(p => [up(p, -0.055, 0), up(p, 0.055, 0), up(p, 0.045, p[2] + 0.13), up(p, -0.045, p[2] + 0.13)]), BRICK),
        ...[0.15, 0.5, 0.85].flatMap(t => { const m = [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t); return [-0.04, 0.04].flatMap(k => move(turn(box(0.04, 0.02, 0.035, '#a8936f'), 'z', Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD), m[0] + s[0] * k, m[1] + s[1] * k, m[2] + 0.13)); })]; };
      const tower = ([x, y, z], h) => [...move(tube(0.13, 0.11, h + z, '#b39d7b', 4, Math.PI / 4), x, y, 0), ...move(box(0.2, 0.2, 0.025, '#9c8661'), x, y, z + h), ...[-1, 1].flatMap(i => [-1, 1].flatMap(j => move(box(0.045, 0.045, 0.045, '#b39d7b'), x + i * 0.075, y + j * 0.075, z + h + 0.025))), ...move(box(0.05, 0.005, 0.07, DARK), x, y + 0.088, z + h - 0.11)];
      const hill = loft([ring(0.49, 0, 14), ring(0.4, 0.07, 14), ring(0.22, 0.17, 14), ring(0.03, 0.22, 14)], GREEN);
      return [...hill, ...path.slice(1).flatMap((b, i) => part(path[i], b)), ...tower(path[1], 0.26), ...tower(path[4], 0.28)];
    },
    // 범선
    ship: () => galleon(false),
    // 증기 기관차
    train() {
      const w = (x, y, r, n = 12) => move(turn([...tube(r, r, 0.05, '#c9463c', n), ...move(tube(r * 0.74, r * 0.74, 0.012, '#f07a5c', n), 0, 0, 0.046), ...move(tube(r * 0.26, r * 0.26, 0.03, GOLD, 8), 0, 0, 0.046)], 'x', -90), x, y, r + 0.05), lay = (f, x, z) => move(turn(f, 'y', 90), x, 0, z), pair = (x, r) => [...w(x, 0.14, r), ...turn(w(-x, 0.14, r), 'z', 180)];
      return [
        ...row(6, (i, t) => move(box(0.07, 0.42, 0.025, '#b97a45'), (t - 0.5) * 0.9, 0, 0)), ...both(s => beam([-0.5, s * 0.165, 0.04], [0.5, s * 0.165, 0.04], 0.03, '#8a97b0')), ...lay(loft([[0.12, 0], [0.155, 0.03], [0.175, 0.2], [0.17, 0.36], [0.14, 0.45], [0.05, 0.475]].map(([r, z]) => ring(r, z, 16)), '#3f7fb0'), -0.06, 0.4), ...[0.06, 0.32].flatMap(x => lay(tube(0.184, 0.184, 0.035, GOLD, 16), -0.06 + x, 0.4)), ...lay(tube(0.06, 0.07, 0.05, '#ffe9a8', 12), 0.38, 0.42),
        ...move(box(0.6, 0.24, 0.07, '#d9503f'), 0.1, 0, 0.19), ...move(loft([ring(0.055, 0, 14), ring(0.05, 0.12, 14), ring(0.075, 0.2, 14), ring(0.12, 0.27, 14), ring(0.11, 0.31, 14)], '#3a3f5c'), 0.26, 0, 0.54), ...move(loft([ring(0.06, 0, 12), ring(0.06, 0.05, 12), ring(0.03, 0.1, 12)], GOLD), 0.06, 0, 0.55), ...pair(0.24, 0.12), ...pair(-0.03, 0.15), ...beam([-0.03, 0.215, 0.2], [0.24, 0.215, 0.17], 0.025, '#fff3d8'),
        ...move(box(0.3, 0.32, 0.24, '#d9503f'), -0.34, 0, 0.19), ...move(box(0.34, 0.36, 0.04, '#b93a33'), -0.34, 0, 0.42), ...row(5, i => move(ball(0.075, '#3a3f5c', 7, 5), [-0.42, -0.26, -0.34, -0.42, -0.26][i], [-0.08, -0.08, 0, 0.08, 0.08][i], i === 2 ? 0.52 : 0.47)), ...pair(-0.34, 0.1), ...slab([[0.38, 0.07], [0.53, 0.07], [0.4, 0.19]], 0.24, '#f0b43c'), ...puff(0.2, 0, 0.94, 0.07, '#ffffff'), ...puff(0.08, 0, 1.02, 0.09, '#f4f4f8'),
      ];
    },
    // 에펠탑
    tower() {
      const P = [[0, 0.36, 0.11], [0.16, 0.25, 0.095], [0.34, 0.16, 0.08], [0.55, 0.095, 0.065], [0.8, 0.045, 0.05], [1.0, 0.018, 0.034]], C = '#a3765a', D = '#cfa27c';
      return [
        ...four(hose(P.map(([z, w, t]) => [w, w, z, t / 1.5]), C, 4)), ...four(P.slice(1, 4).flatMap(([z, w], i) => { const [z0, w0] = P[i + 1], [z1, w1] = P[i + 2]; return z1 > 0.6 ? [...beam([-w0, w0 + 0.01, z0], [w1, w1 + 0.01, z1], 0.022, D), ...beam([w0, w0 + 0.01, z0], [-w1, w1 + 0.01, z1], 0.022, D)] : [...beam([-w0, w0 + 0.02, z0], [w1, w1 + 0.02, z1], 0.026, D), ...beam([w0, w0 + 0.02, z0], [-w1, w1 + 0.02, z1], 0.026, D)]; })),
        ...four(hose(row(9, i => { const a = i / 8 * Math.PI; return [[Math.cos(a) * 0.23, 0.31 - 0.07 * Math.sin(a), 0.04 + Math.sin(a) * 0.17, 0.026]]; }), D, 6)), ...move(box(0.6, 0.6, 0.06, D), 0, 0, 0.22), ...move(box(0.36, 0.36, 0.05, D), 0, 0, 0.5), ...move(box(0.14, 0.14, 0.06, D), 0, 0, 0.9), ...move(ball(0.05, D, 10, 6), 0, 0, 0.99), ...beam([0, 0, 1], [0, 0, 1.13], 0.018, C), ...four(move(box(0.22, 0.22, 0.06, '#e6d3b0'), 0.36, 0.36, 0)),
      ];
    },
    // 라이트 형제 비행기
    plane() {
      const wing = z => [...row(6, (i, t) => move(turn(box(0.19, 0.2, 0.014, SAIL), 'x', 4), (t - 0.5) * 0.94, 0, z)), ...[-0.095, 0.095].flatMap(y => beam([-0.56, y, z], [0.56, y, z], 0.014, WOOD))], prop = x => move([...turn(box(0.03, 0.012, 0.2, '#8d6743'), 'y', 25), ...turn(box(0.03, 0.012, 0.2, '#8d6743'), 'y', 205)], x, -0.15, 0.47);
      return [
        ...wing(0.34), ...wing(0.6), ...row(6, (i, t) => [-0.09, 0.09].flatMap(y => beam([(t - 0.5) * 1.08, y, 0.34], [(t - 0.5) * 1.08, y, 0.6], 0.012, WOOD))), ...prop(-0.2), ...prop(0.2),
        ...[-0.1, 0.1].flatMap(x => [...beam([x, -0.3, 0.16], [x, 0.3, 0.16], 0.014, WOOD), ...beam([x, 0.3, 0.16], [x, 0.44, 0.34], 0.014, WOOD), ...beam([x, 0.08, 0.16], [x, 0.08, 0.34], 0.012, WOOD), ...beam([x, -0.1, 0.34], [x, -0.42, 0.44], 0.01, WOOD), ...beam([x, 0.09, 0.34], [x, 0.42, 0.38], 0.01, WOOD)]),
        ...[0.35, 0.46].flatMap(z => move(box(0.42, 0.09, 0.012, SAIL), 0, 0.45, z)), ...[-0.05, 0.05].flatMap(x => move(box(0.012, 0.1, 0.2, SAIL), x, -0.43, 0.36)), ...move(box(0.1, 0.12, 0.06, IRON), 0.07, 0, 0.36), ...move(tube(0.03, 0.02, 0.17, STONE, 8), 0, 0, 0), ...move(box(0.24, 0.24, 0.02, STONE), 0, 0, 0),
      ];
    },
    // 달 착륙선
    lander: () => [
      ...move(loft([ring(0.5, 0, 16), ring(0.47, 0.035, 16)], '#c9ccd8'), 0, 0, 0), ...[[0.28, -0.2, 0.07], [-0.34, 0.1, 0.06], [0.05, 0.4, 0.045]].flatMap(([x, y, r]) => move(tube(r, r, 0.008, '#a7acbf', 10), x, y, 0.035)),
      ...[45, 135, 225, 315].flatMap(a => turn([...beam([0.2, 0, 0.36], [0.45, 0, 0.07], 0.04, GOLD), ...beam([0.22, 0, 0.2], [0.4, 0, 0.13], 0.026, GOLD), ...move(tube(0.085, 0.07, 0.03, '#f6cf6a', 10), 0.45, 0, 0.04)], 'z', a)),
      ...move(loft([ring(0.2, 0, 8, Math.PI / 8), ring(0.28, 0.05, 8, Math.PI / 8), ring(0.28, 0.2, 8, Math.PI / 8), ring(0.22, 0.25, 8, Math.PI / 8)], '#f0b43c'), 0, 0, 0.18), ...move(loft([ring(0.07, 0, 10), ring(0.1, -0.07, 10)], '#6d7390'), 0, 0, 0.18),
      ...move(loft([ring(0.17, 0, 8, Math.PI / 8), ring(0.23, 0.07, 8, Math.PI / 8), ring(0.23, 0.22, 8, Math.PI / 8), ring(0.14, 0.33, 8, Math.PI / 8)], '#e8edf5'), 0, 0, 0.43), ...move(box(0.13, 0.03, 0.15, '#8d97b5'), 0, 0.215, 0.475), ...both(s => turn(move(box(0.09, 0.02, 0.08, '#35365a'), 0, 0.218, 0.6), 'z', s * 48)), ...move(box(0.16, 0.05, 0.02, '#f6cf6a'), 0, 0.25, 0.44),
      ...beam([0.1, -0.05, 0.74], [0.16, -0.07, 0.92], 0.014, '#8d97b5'), ...move(turn(loft([ring(0.02, 0, 12), ring(0.085, 0.035, 12), ring(0.095, 0.05, 12)], '#ffffff'), 'y', 25), 0.16, -0.07, 0.91), ...beam([-0.1, -0.04, 0.74], [-0.14, -0.05, 0.95], 0.012, '#8d97b5'),
    ],
    // 꽃 놓인 철모
    helmet: () => [
      ...tube(0.47, 0.43, 0.03, GREEN, 16), ...row(9, i => turn(beam([0.4, 0, 0.02], [0.43, 0.02, 0.11], 0.02, '#7d9a6b'), 'z', i * 40 + 10)),
      ...move(turn(scale([...loft([ring(0.41, -0.012, 20), ring(0.425, 0.006, 20), ring(0.32, 0.05, 20)], '#545d47'), ...loft([ring(0.32, 0.05, 20), ring(0.315, 0.15, 20), ring(0.28, 0.26, 20), ring(0.2, 0.34, 20), ring(0.1, 0.375, 20), ring(0.001, 0.38, 20)], '#79845f'), ...loft([ring(0.327, 0.06, 20), ring(0.326, 0.1, 20)], '#a08a5e'), ...move(loft([ring(0.37, 0, 20), ring(0.3, 0.005, 20)], DARK), 0, 0, -0.022)], 1.02, 0.86, 1), 'x', -9), 0, -0.03, 0.11), ...hose([[-0.38, 0.06, 0.1, 0.016], [-0.36, 0.25, 0.05, 0.016], [-0.18, 0.37, 0.04, 0.016], [0.03, 0.41, 0.04, 0.016]], '#a77b52', 4), ...move(box(0.05, 0.05, 0.02, GOLD), 0.04, 0.41, 0.03),
      ...hose([[0.34, 0.27, 0.05, 0.014], [0.25, 0.24, 0.32, 0.014], [0.13, 0.12, 0.5, 0.014], [0.06, 0.06, 0.55, 0.014]], '#6d9152', 5), ...move(turn(scale(ball(0.08, '#7fa463', 6, 4), 1, 0.45, 0.2), 'y', 50), 0.27, 0.27, 0.27), ...move(turn(bloom(0.17, '#fbf8f0', '#eebf4a', 7), 'x', -32), 0.04, 0.05, 0.57),
    ],
    // 횃불
    torch: () => [
      ...move(tube(0.34, 0.3, 0.07, '#a39b8e', 8), 0, 0, 0), ...move(tube(0.24, 0.17, 0.16, STONE, 8), 0, 0, 0.07), ...loft([ring(0.04, 0.2, 8), ring(0.055, 0.6, 8)], '#8b623f'), ...[0.3, 0.42, 0.54].flatMap(z => move(tube(0.056, 0.056, 0.022, '#5f4229', 8), 0, 0, z)),
      ...loft([ring(0.06, 0.58, 10), ring(0.12, 0.66, 10), ring(0.13, 0.72, 10)], IRON), ...move(flame(0.42, 0.13), 0, 0, 0.7),
    ],
    // 회담 탁자와 문서
    table() {
      const chair = x => move([...both(s => both(t => beam([s * 0.1, t * 0.08, 0], [s * 0.1, t * 0.08, 0.26], 0.026, '#7a5233'))), ...move(box(0.25, 0.21, 0.05, '#a5483f'), 0, 0, 0.25), ...move(box(0.25, 0.03, 0.34, '#7a5233'), 0, -0.1, 0.29), ...move(box(0.18, 0.02, 0.22, '#a5483f'), 0, -0.083, 0.35)], x, -0.31);
      return [...chair(-0.21), ...chair(0.21), ...move([...loft([[[-0.45, -0.2, 0], [0.45, -0.2, 0], [0.45, 0.24, 0], [-0.45, 0.24, 0]], [[-0.42, -0.17, 0.36], [0.42, -0.17, 0.36], [0.42, 0.2, 0.36], [-0.42, 0.2, 0.36]]], '#41614f'), ...move(box(0.86, 0.39, 0.02, '#4c7160'), 0, 0.015, 0.355), ...both(s => both(t => beam([s * 0.445, t * 0.215 + 0.02, 0.03], [s * 0.42, t * 0.185 + 0.015, 0.34], 0.012, GOLD))),
        ...move([...both(s => move(turn(box(0.2, 0.25, 0.014, '#fbf8ef'), 'y', -s * 5), s * 0.105, 0, 0.004)), ...both(s => row(4, i => beam([s * 0.105 - 0.065, -0.07 + i * 0.045, 0.03], [s * 0.105 + (i === 3 ? 0.01 : 0.065), -0.07 + i * 0.045, 0.03], 0.012, '#7d828c', 0.004))), ...beam([0.05, 0.09, 0.03], [0.14, 0.09, 0.034], 0.014, '#3f5f92', 0.005)], 0, 0.04, 0.38),
        ...beam([0.28, 0.1, 0.395], [0.35, -0.05, 0.41], 0.016, DARK), ...move(tube(0.032, 0.026, 0.05, '#3f4d63', 8), 0.33, -0.1, 0.375)], 0, 0.08, 0)];
    },
    // 나라 깃발(무늬 없음)
    flagPlain: () => flag(0.84, 0.56, '#9a5b2c'),
    // 기와 궁궐
    palace: () => palace('#454b5b', '#9298a8'),
    // 기와 성문
    gate() {
      const merlon = (x0, x1, z, y) => row(Math.round((x1 - x0) / 0.1), (i, t) => move(box(0.055, 0.035, 0.05, '#948c80'), x0 + 0.05 + t * (x1 - x0 - 0.1), y, z));
      return [...loft([[[-0.3, -0.17, 0], [0.3, -0.17, 0], [0.3, 0.17, 0], [-0.3, 0.17, 0]], [[-0.27, -0.14, 0.42], [0.27, -0.14, 0.42], [0.27, 0.14, 0.42], [-0.27, 0.14, 0.42]]], '#aba396'), ...[0.1, 0.2, 0.3].flatMap(z => both(s => beam([-0.285, s * (0.172 - z * 0.07), z], [0.285, s * (0.172 - z * 0.07), z], 0.008, '#8f877a'))), ...arch(0.2, 0.27, 0.345, DARK, '#cfc7b8'),
        ...both(s => [...move(box(0.22, 0.2, 0.27, '#a19989'), s * 0.38, 0, 0), ...both(t => merlon(s > 0 ? 0.28 : -0.48, s > 0 ? 0.48 : -0.28, 0.27, t * 0.08))]), ...both(t => merlon(-0.27, 0.27, 0.42, t * 0.12)),
        ...row(4, (i, t) => both(s => beam([(t - 0.5) * 0.38, s * 0.075, 0.42], [(t - 0.5) * 0.38, s * 0.075, 0.58], 0.026, RED))), ...move(box(0.34, 0.1, 0.16, '#7c9481'), 0, 0, 0.42), ...move(box(0.44, 0.19, 0.03, '#58806e'), 0, 0, 0.58), ...move(tiles(0.66, 0.42, 0.22, '#454b5b', 0.5, '#9298a8'), 0, 0, 0.63)];
    },
    // 촛불
    candles() {
      const one = (x, y, h, r = 0.045) => move([...tube(r, r * 0.96, h, '#f7f2e4', 10), ...move(tube(r * 0.7, r * 0.5, 0.012, '#e6dcc2', 8), 0, 0, h), ...beam([0, 0, h], [0, 0, h + 0.035], 0.01, DARK), ...move(loft([[0.01, 0], [0.026, 0.03], [0.02, 0.06], [0.001, 0.12]].map(([r, z]) => ring(r, z, 7)), '#f3b23f'), 0, 0, h + 0.025)], x, y, 0.1);
      return [...loft([ring(1, 0, 11, 0.2).map(p => [p[0] * 0.48, p[1] * 0.42, 0]), ring(1, 0, 11, 0.2).map(p => [p[0] * 0.44, p[1] * 0.38, 0.1])], '#a39b8e'), ...one(0, -0.06, 0.44, 0.058), ...one(-0.2, 0.02, 0.3, 0.05), ...one(0.2, -0.02, 0.35, 0.05), ...one(-0.08, 0.18, 0.2), ...one(0.14, 0.2, 0.15), ...one(-0.3, 0.17, 0.12), ...one(0.32, 0.13, 0.2), ...one(-0.18, -0.2, 0.22), ...one(0.16, -0.22, 0.26)];
    },
    // 두루마리와 도장
    scroll() {
      const rod = z => [...move(turn(tube(0.05, 0.05, 0.56, '#e2cfa3', 12), 'y', 90), -0.28, 0.01, z), ...both(s => move(turn(tube(0.026, 0.026, 0.07, '#7a5233', 8), 'y', 90), s > 0 ? 0.28 : -0.35, 0.01, z))];
      const sheet = [...move(box(0.52, 0.014, 0.66, '#f0e3c2'), 0, 0, 0.06), ...rod(0.05), ...rod(0.74), ...row(6, i => beam([-0.19, 0.012, 0.64 - i * 0.065], [i === 5 ? 0.02 : 0.19, 0.012, 0.64 - i * 0.065], 0.008, '#8a7a5c', 0.014)), ...both(s => slab([[0.1, 0.2], [0.1 + s * 0.05, 0.05], [0.1 + s * 0.085, 0.07], [0.13, 0.2]], 0.01, '#8e2f2c').map(f => ({ ...f, p: f.p.map(p => [p[0], p[1] + 0.016, p[2]]) }))), ...move(turn(tube(0.075, 0.07, 0.03, '#b43d35', 12), 'x', -90), 0.11, 0.012, 0.21), ...move(turn(tube(0.045, 0.045, 0.006, '#cf5a4e', 10), 'x', -90), 0.11, 0.04, 0.21)];
      return [...move(turn(sheet, 'x', 24), 0, 0.14, 0.06), ...both(s => [...beam([s * 0.17, 0.2, 0.03], [s * 0.17, -0.24, 0.5], 0.026, WOOD), ...beam([s * 0.17, -0.3, 0.02], [s * 0.17, -0.2, 0.46], 0.026, '#8d6743'), ...beam([s * 0.17, 0.24, 0.02], [s * 0.17, -0.32, 0.02], 0.03, '#8d6743')]), ...beam([-0.24, 0.23, 0.05], [0.24, 0.23, 0.05], 0.035, WOOD)];
    },
    // 추모비
    memorial: () => [
      ...move(box(0.74, 0.62, 0.05, '#c4beb2'), 0, 0, 0), ...move(box(0.5, 0.42, 0.06, '#d6d0c4'), 0, -0.07, 0.05), ...move(loft([[0.13, 0], [0.1, 0.72], [0.001, 0.84]].map(([r, z]) => [[-r, -r, z], [r, -r, z], [r, r, z], [-r, r, z]]), '#efebe2'), 0, -0.1, 0.11), ...move(turn(box(0.15, 0.008, 0.16, '#5b6470'), 'x', 2), 0, 0.027, 0.22),
      ...move(turn([...loft([ring(0.016, 0, 8), ring(0.085, 0.2, 8)], '#f3e9d8'), ...move(tube(0.045, 0.045, 0.02, '#b8606a', 8), 0, 0, 0.09), ...row(8, i => move(ball(i ? 0.045 : 0.055, ['#f6f1e6', '#e6a3ad', '#f0cf6a', '#f6f1e6', '#d97f86', '#f0cf6a', '#f6f1e6', '#e6a3ad'][i], 7, 5), i ? Math.cos(i * 0.9) * 0.075 : 0, i ? Math.sin(i * 0.9) * 0.075 : 0, i ? 0.2 : 0.235))], 'x', -58), 0, 0.08, 0.12), ...both(s => move(tube(0.045, 0.035, 0.06, '#b8b2a6', 8), s * 0.29, 0.02, 0.05)), ...both(s => move(ball(0.075, '#8fae7a', 7, 5), s * 0.29, 0.02, 0.15)), ...both(s => row(4, i => move(ball(0.026, i % 2 ? '#f6f1e6' : '#e6a3ad', 6, 4), s * 0.29 + Math.cos(i * 1.57) * 0.05, 0.03 + Math.sin(i * 1.57) * 0.05, 0.2))),
    ],
    // 강철 군함
    warship() {
      const at = [-0.6, -0.48, -0.1, 0.24, 0.46, 0.63], half = [0.07, 0.12, 0.145, 0.125, 0.07, 0.004], top = [0.2, 0.19, 0.18, 0.2, 0.24, 0.27], G = '#8b95a1', L = '#a8b1bb', D = '#66707c';
      const level = k => at.map((x, i) => [x * (k ? 1 : 0.94), half[i] * (k ? 1 : 0.6), k ? top[i] : 0.02]), hull = at.map((x, i) => [[x * 0.94, -half[i] * 0.55, 0.02], [x * 0.94, half[i] * 0.55, 0.02], [x * 0.97, half[i] * 0.85, 0.08], [x, half[i], top[i]], [x, -half[i], top[i]], [x * 0.97, -half[i] * 0.85, 0.08]]);
      const gun = (x, z, s) => move(turn([...tube(0.062, 0.055, 0.055, L, 8), ...both(t => beam([0.03, t * 0.02, 0.035], [0.17, t * 0.02, 0.055], 0.014, D))], 'z', s > 0 ? 0 : 180), x, 0, z), stack = x => [...move(tube(0.048, 0.044, 0.22, G, 10), x, 0, 0.28), ...move(tube(0.047, 0.047, 0.035, DARK, 10), x, 0, 0.48)];
      return [...loft(hull, G), ...at.slice(1).flatMap((x, i) => both(s => beam([at[i] * 0.965, s * half[i] * 0.83, 0.075], [x * 0.965, s * half[i + 1] * 0.83, 0.075], 0.014, '#8d4a43'))), ...move(box(0.5, 0.17, 0.09, L), -0.04, 0, 0.19), ...move(box(0.13, 0.14, 0.12, '#b9c1c9'), 0.17, 0, 0.28), ...move(box(0.11, 0.2, 0.05, L), 0.17, 0, 0.4), ...move(box(0.095, 0.18, 0.022, DARK), 0.18, 0, 0.415), ...stack(0.0), ...stack(-0.15), ...beam([0.14, 0, 0.44], [0.14, 0, 0.74], 0.018, D), ...beam([0.14, -0.1, 0.62], [0.14, 0.1, 0.62], 0.012, D), ...beam([-0.27, 0, 0.26], [-0.27, 0, 0.56], 0.016, D), ...beam([0.14, 0, 0.72], [-0.27, 0, 0.55], 0.006, DARK), ...beam([0.14, 0, 0.72], [0.58, 0, 0.27], 0.006, DARK), ...gun(0.37, 0.22, 1), ...gun(-0.42, 0.19, -1), ...row(5, (i, t) => both(s => move(box(0.02, 0.006, 0.02, DARK), -0.22 + t * 0.34, s * 0.087, 0.225)))];
    },
    // 금괴와 동전
    gold() {
      const bar = c => loft([[[-0.17, -0.085, 0], [0.17, -0.085, 0], [0.17, 0.085, 0], [-0.17, 0.085, 0]], [[-0.14, -0.055, 0.1], [0.14, -0.055, 0.1], [0.14, 0.055, 0.1], [-0.14, 0.055, 0.1]]], c), heap = (x, y, n, c, c2) => move(row(n, i => move(tube(0.07, 0.07, 0.028, i % 2 ? c : c2, 14), Math.sin(i * 2.3) * 0.006, Math.cos(i * 1.7) * 0.006, i * 0.03)), x, y);
      return scale([...move(bar('#d9a93f'), -0.14, -0.19), ...move(bar('#cf9d35'), -0.14, 0.0), ...move(bar('#d9a93f'), -0.14, 0.19), ...move(bar('#e3b851'), -0.14, -0.095, 0.1), ...move(bar('#dcae45'), -0.14, 0.095, 0.1), ...move(bar('#eac566'), -0.14, 0, 0.2), ...heap(0.16, -0.15, 9, '#e0b24a', '#c99632'), ...heap(0.32, -0.06, 6, '#d5d8da', '#b4b9be'), ...heap(0.16, 0.02, 4, '#e0b24a', '#c99632'), ...move(turn([...box(0.27, 0.13, 0.1, '#b9cbaa'), ...move(box(0.275, 0.05, 0.103, '#f1ead8'), 0, 0, 0), ...move(box(0.2, 0.08, 0.004, '#9fb58e'), 0, 0, 0.1)], 'z', 28), 0.24, 0.22)], 1.12, 1.12, 1.4);
    },
    // 돌 성(아시아)
    castleEast: () => castle(4, '#f0cf94', '#dcb674'),
    // 태극기
    taegukgi: () => flag(0.84, 0.56, '#fbfaf6', ({ shape, disc, bar, W, H }) => {
      const [u, v, r, dir] = [W / 2, H / 2, H / 4, -Math.atan2(2, 3) / RAD], R = '#cd3a44', B = '#2f5597', d = [Math.cos(dir * RAD), Math.sin(dir * RAD)];
      const trio = (deg, list) => { const e = [Math.cos(deg * RAD), Math.sin(deg * RAD)], far = H * 0.5; return list.flatMap((whole, i) => { const k = far + (i - 1) * H * 0.062, x = u + e[0] * k, y = v + e[1] * k, n = [-e[1], e[0]]; return whole ? bar(x, y, H * 0.25, H * 0.042, deg + 90, '#2b2d33', 0.005) : both(s => bar(x + n[0] * s * H * 0.068, y + n[1] * s * H * 0.068, H * 0.114, H * 0.042, deg + 90, '#2b2d33', 0.005)); }); }; // 안쪽부터
      const a = -dir; // 네 귀의 괘
      return [...disc(u, v, r, R, 0.005, dir, dir + 180), ...disc(u, v, r, B, 0.005, dir + 180, dir + 360), ...disc(u - d[0] * r / 2, v - d[1] * r / 2, r / 2, R, 0.008), ...disc(u + d[0] * r / 2, v + d[1] * r / 2, r / 2, B, 0.008), ...trio(180 - a, [1, 1, 1]), ...trio(-a, [0, 0, 0]), ...trio(a, [0, 1, 0]), ...trio(180 + a, [1, 0, 1])];
    }),
    // 초승달 사원
    mosque: () => [
      ...move(box(0.9, 0.66, 0.05, '#f3dfb8'), 0, 0, 0), ...move(box(0.6, 0.48, 0.25, '#ffffff'), -0.07, 0, 0.05), ...move(box(0.66, 0.54, 0.05, '#ffe9c4'), -0.07, 0, 0.29), ...move(tube(0.235, 0.235, 0.09, '#ffffff', 16), -0.07, 0, 0.33), ...row(8, i => move(turn(move(box(0.065, 0.012, 0.055, '#4a8fc0'), 0, 0.235, 0), 'z', i * 45 + 22), -0.07, 0, 0.35)),
      ...move(loft([[0.24, 0], [0.275, 0.06], [0.28, 0.13], [0.24, 0.23], [0.15, 0.31], [0.06, 0.36], [0.015, 0.41]].map(([r, z]) => ring(r, z, 20)), '#3fb0c4'), -0.07, 0, 0.41), ...beam([-0.07, 0, 0.8], [-0.07, 0, 0.87], 0.02, GOLD), ...move(moon(0.07, 0.042, 0.03, GOLD), -0.07, 0, 0.93), ...move(arch(0.19, 0.25, 0.5, '#35708f', '#3fb0c4'), -0.07, 0, 0.05), ...both(s => move(arch(0.09, 0.15, 0.49, '#4a8fc0', '#3fb0c4'), -0.07 + s * 0.205, 0, 0.1)),
      ...move([...loft([ring(0.085, 0, 14), ring(0.07, 0.3, 14), ring(0.068, 0.55, 14)], '#ffffff'), ...move(loft([ring(0.07, 0, 14), ring(0.11, 0.05, 14), ring(0.11, 0.1, 14)], '#3fb0c4'), 0, 0, 0.5), ...move(tube(0.062, 0.06, 0.12, '#ffffff', 14), 0, 0, 0.58), ...move(loft([ring(0.085, 0, 14), ring(0.06, 0.08, 14), ring(0.006, 0.2, 14)], '#3fb0c4'), 0, 0, 0.69), ...move(moon(0.042, 0.026, 0.02, GOLD), 0, 0, 0.935)], 0.34, 0.12, 0.05),
    ],
    // 글자 새긴 돌
    stele: () => [
      ...move(box(0.66, 0.42, 0.08, '#b9a98f'), -0.06, 0, 0), ...move(box(0.52, 0.32, 0.07, '#cdbfa8'), -0.06, 0, 0.08), ...move(slab([[-0.19, 0], [0.19, 0], [0.18, 0.6], [0.13, 0.72], [0, 0.78], [-0.13, 0.72], [-0.18, 0.6]], 0.19, '#4d5272'), -0.06, 0, 0.15),
      ...row(5, j => row(4, i => { const k = (i * 3 + j * 5) % 4, x = -0.06 + (i - 1.5) * 0.085, z = 0.72 - j * 0.115; return [...(k !== 1 ? beam([x - 0.024, 0.097, z], [x + 0.024, 0.097, z + (k === 2 ? 0.03 : 0)], 0.012, '#dfe3f2', 0.014) : []), ...(k !== 0 ? beam([x, 0.097, z - 0.03], [x, 0.097, z + 0.03], 0.014, '#dfe3f2', 0.012) : [])]; })),
      ...move(turn([...move(slab([[-0.11, 0], [0.11, 0], [0.11, 0.2], [0.08, 0.24], [-0.08, 0.24], [-0.11, 0.2]], 0.07, '#d98f52'), 0, 0, 0), ...row(3, j => row(3, i => beam([-0.065 + i * 0.065 - 0.015, 0.038, 0.19 - j * 0.06], [-0.065 + i * 0.065 + 0.015, 0.038, 0.175 - j * 0.06 + (i % 2) * 0.02], 0.012, '#9a5a30', 0.014)))], 'x', 12), 0.34, 0.24, 0.0),
    ],
    // 맞잡은 손
    hands() {
      const arm = (s, sleeve, skin) => turn([...hose([[-0.46, 0, 0.08, 0.12, 0.1], [-0.34, 0, 0.18, 0.12, 0.11], [-0.2, 0, 0.36, 0.1, 0.09]], sleeve, 10), ...hose([[-0.215, 0, 0.34, 0.085, 0.08], [-0.165, 0, 0.405, 0.08, 0.075]], '#f6f2e8', 10), ...hose([[-0.18, 0, 0.385, 0.055, 0.06], [-0.11, 0, 0.47, 0.055, 0.07], [0.0, 0.015, 0.52, 0.045, 0.085], [0.07, 0.022, 0.505, 0.035, 0.08]], skin, 8),
        ...row(4, i => hose([[0.05, 0.035, 0.57 - i * 0.042, 0.021], [0.1, 0.055, 0.565 - i * 0.042, 0.02], [0.115, -0.015, 0.56 - i * 0.042, 0.02], [0.07, -0.062, 0.555 - i * 0.042, 0.018]], skin, 6)), ...hose([[-0.07, 0.015, 0.55, 0.024], [-0.01, 0.01, 0.62, 0.023], [0.05, -0.005, 0.635, 0.02]], skin, 6)], 'z', s > 0 ? 0 : 180);
      return scale([...arm(1, '#3f5f92', '#d9a884'), ...arm(-1, '#a5483f', '#c99069'), ...move(tube(0.16, 0.14, 0.03, '#c4beb2', 12), -0.44, 0, 0), ...move(tube(0.16, 0.14, 0.03, '#c4beb2', 12), 0.44, 0, 0)], 0.92, 1.2, 1.0);
    },
    // 투표함
    ballot: () => [
      ...move(box(0.66, 0.46, 0.04, '#c9c3b7'), 0, 0, 0), ...move(box(0.58, 0.4, 0.4, '#f6f3ea'), 0, 0, 0.04), ...move(box(0.62, 0.44, 0.05, '#e3ded2'), 0, 0, 0.44), ...move(box(0.34, 0.06, 0.006, DARK), 0, 0, 0.488), ...move(turn(box(0.26, 0.012, 0.28, '#fffdf6'), 'y', 6), 0, 0, 0.42), ...beam([-0.09, 0.011, 0.6], [-0.03, 0.011, 0.55], 0.008, '#c5393f', 0.022), ...beam([-0.03, 0.011, 0.55], [0.08, 0.011, 0.66], 0.008, '#c5393f', 0.022),
      ...move(turn(tube(0.12, 0.12, 0.006, '#3f5f92', 20), 'x', -90), 0, 0.2, 0.24), ...move(turn(tube(0.092, 0.092, 0.008, '#f6f3ea', 20), 'x', -90), 0, 0.2, 0.24), ...beam([-0.05, 0.21, 0.24], [-0.01, 0.21, 0.195], 0.01, '#3f5f92', 0.03), ...beam([-0.015, 0.21, 0.195], [0.06, 0.21, 0.29], 0.01, '#3f5f92', 0.03), ...move(box(0.07, 0.03, 0.07, GOLD), 0.24, 0.21, 0.41), ...both(s => move(box(0.02, 0.16, 0.025, '#a9a296'), s * 0.3, 0, 0.27)),
    ],
    // 왕관
    crown: () => [
      ...move(scale(loft([ring(0.36, 0, 4, Math.PI / 4), ring(0.5, 0.05, 4, Math.PI / 4), ring(0.53, 0.1, 4, Math.PI / 4), ring(0.48, 0.15, 4, Math.PI / 4), ring(0.3, 0.19, 4, Math.PI / 4)], '#a5403c'), 1.05, 0.95, 1), 0, 0, 0.02), ...four(beam([-0.385, 0.35, 0.12], [0.385, 0.35, 0.12], 0.022, GOLD)).map(f => ({ ...f, p: f.p.map(p => [p[0] * 1.03, p[1] * 0.97, p[2]]) })), ...four([...move(ball(0.04, GOLD, 8, 5), 0.38, 0.36, 0.12), ...move(tube(0.018, 0.035, 0.08, '#d9b665', 7), 0.4, 0.38, 0.015)]),
      ...move([...loft([ring(0.26, 0, 20), ring(0.275, 0.1, 20)], '#dcb04b'), ...[0.005, 0.095].flatMap(z => move(tube(0.285, 0.285, 0.018, '#c28f32', 20), 0, 0, z - 0.005)), ...move(tube(0.25, 0.25, 0.02, '#7e2f33', 16), 0, 0, 0.1), ...row(8, i => turn([...move(turn(slab([[-0.085, 0], [0.085, 0], [0.03, 0.1], [0, 0.2], [-0.03, 0.1]], 0.016, i % 2 ? '#dcb04b' : '#e5bd5d'), 'x', -12), 0, 0.27, 0.1), ...move(ball(0.03, '#f3ead6', 8, 5), 0, 0.318, 0.32), ...move(ball(0.026, i % 2 ? '#3f6fa5' : '#b43d45', 6, 4), 0, 0.283, 0.055)], 'z', i * 45)), ...move(loft([ring(0.24, 0, 14), ring(0.22, 0.1, 14), ring(0.13, 0.17, 14), ring(0.02, 0.19, 14)], '#97393c'), 0, 0, 0.1)], 0, 0, 0.19),
    ],
    // 유리 건물과 깃대
    glass: () => [
      ...move(box(0.92, 0.66, 0.03, '#cfcabd'), 0, 0, 0), ...move(box(0.22, 0.26, 0.96, '#6f9dbb'), 0.14, -0.14, 0.03), ...both(s => move(box(0.02, 0.28, 0.98, '#eef0ee'), 0.14 + s * 0.118, -0.14, 0.03)), ...move(box(0.256, 0.28, 0.02, '#eef0ee'), 0.14, -0.14, 0.99), ...row(11, i => both(s => beam([0.035, -0.14 + s * 0.131, 0.11 + i * 0.08], [0.245, -0.14 + s * 0.131, 0.11 + i * 0.08], 0.006, '#4f7d9c', 0.012))), ...both(t => both(s => beam([0.14 + t * 0.035, -0.14 + s * 0.131, 0.05], [0.14 + t * 0.035, -0.14 + s * 0.131, 0.98], 0.008, '#b9d3e0', 0.006))),
      ...move(box(0.36, 0.34, 0.16, '#e9e6dc'), -0.2, -0.12, 0.03), ...row(6, i => move(box(0.035, 0.008, 0.1, '#6f9dbb'), -0.34 + i * 0.056, 0.052, 0.05)), ...move(loft([ring(0.12, 0, 12), ring(0.1, 0.05, 12), ring(0.03, 0.08, 12)], '#b9c4c9'), -0.2, -0.12, 0.19),
      ...row(6, (i, t) => { const x = (t - 0.5) * 0.78; return [...beam([x, 0.24, 0.03], [x, 0.24, 0.44], 0.012, '#f4f2ea'), ...move(box(0.1, 0.006, 0.065, ['#c5393f', '#3f5f92', '#edc643', '#2f7a4d', '#9a5b2c', '#77598f'][i]), x + 0.055, 0.24, 0.37)]; }),
    ],
    // 올림픽 성화대
    cauldron: () => [
      ...row(4, i => move(box(0.86 - i * 0.15, 0.7 - i * 0.13, 0.055, i % 2 ? '#e2dccf' : '#d2cbbd'), 0, 0, i * 0.055)), ...move(tube(0.1, 0.075, 0.2, '#efebe2', 10), 0, 0, 0.22), ...move(tube(0.11, 0.11, 0.025, '#d2cbbd', 10), 0, 0, 0.22), ...move(loft([ring(0.07, 0, 14), ring(0.19, 0.06, 14), ring(0.24, 0.13, 14)], '#b98b45'), 0, 0, 0.41), ...move(tube(0.25, 0.25, 0.022, '#d9b35c', 14), 0, 0, 0.53), ...move(flame(0.54, 0.16), 0, 0, 0.54), ...both(s => [...move(tube(0.045, 0.035, 0.14, '#efebe2', 8), s * 0.33, 0.24, 0.05), ...move(ball(0.05, '#8fae7a', 7, 5), s * 0.33, 0.24, 0.22)]),
    ],
    // 빈 투구와 방패
    armor() {
      const B = '#b98b45', D = '#8d6a33';
      const disc = [...loft([ring(0.27, 0, 20), ring(0.275, 0.02, 20), ring(0.2, 0.055, 20), ring(0.001, 0.07, 20)], '#8d4a43'), ...loft([ring(0.27, 0.0, 20), ring(0.285, 0.014, 20), ring(0.235, 0.046, 20)], B), ...move(loft([ring(0.075, 0, 12), ring(0.05, 0.04, 12), ring(0.01, 0.055, 12)], B), 0, 0, 0.05), ...row(8, i => turn(beam([0.08, 0, 0.066], [0.2, 0, 0.055], 0.022, B, 0.012), 'z', i * 45))];
      const face = (pts, c, o) => both(s => slab(pts.map(([x, z]) => [x * s, z]), 0.012, c)).map(f => ({ ...f, p: f.p.map(p => [p[0], p[1] + o, p[2]]) }));
      return [...move(tube(0.05, 0.05, 0.2, WOOD, 8), -0.14, -0.06, 0), ...move(tube(0.17, 0.15, 0.03, '#8d6743', 12), -0.14, -0.06, 0),
        ...move([...loft([ring(0.15, 0, 14).map(p => [p[0], p[1] * 1.1 - 0.02, p[2]]), ring(0.165, 0.12, 14).map(p => [p[0], p[1] * 1.15, p[2]]), ring(0.18, 0.26, 14).map(p => [p[0], p[1] * 1.15, p[2]]), ring(0.15, 0.37, 14).map(p => [p[0], p[1] * 1.15, p[2]]), ring(0.07, 0.43, 14), ring(0.01, 0.445, 14)], B), ...face([[0.022, 0.19], [0.095, 0.215], [0.1, 0.235], [0.022, 0.235]], DARK, 0.196), ...face([[0.0, 0.0], [0.05, 0.0], [0.03, 0.17], [0.018, 0.2], [0, 0.2]], DARK, 0.19), ...beam([0, 0.212, 0.1], [0, 0.208, 0.27], 0.022, D, 0.02), ...beam([-0.11, 0.18, 0.262], [0.11, 0.18, 0.262], 0.02, D),
          ...row(11, i => { const a = (i / 10 * 150 + 52) * RAD, at = r => [0, Math.cos(a) * r * 1.05, 0.24 + Math.sin(a) * r]; return beam(at(0.19), at(0.3), 0.055, i % 2 ? '#b43d35' : '#9c332e', 0.062); })], -0.14, -0.06, 0.16), ...move(turn(disc, 'x', -66), 0.2, 0.1, 0.27), ...beam([0.2, -0.1, 0.01], [0.2, 0.08, 0.3], 0.03, WOOD)];
    },
    // 계단 신전
    stepped: () => [
      ...move(tube(0.56, 0.54, 0.025, '#a9bb83', 20), 0, 0, 0), ...row(6, i => move(box(0.72 - i * 0.1, 0.66 - i * 0.1, 0.075, i % 2 ? '#cdb98d' : '#d9c79d'), 0, -0.06, 0.025 + i * 0.075)), ...row(5, i => move(box(0.74 - i * 0.1, 0.68 - i * 0.1, 0.014, '#b7a176'), 0, -0.06, 0.088 + i * 0.075)), ...row(12, i => move(box(0.15, 0.05, 0.0375 * (i + 1), i % 2 ? '#efe2c0' : '#dccba2'), 0, 0.345 - i * 0.025, 0.025)), ...both(s => beam([s * 0.09, 0.37, 0.05], [s * 0.09, 0.075, 0.51], 0.028, '#b7a176', 0.05)),
      ...move(box(0.2, 0.15, 0.13, '#d9c79d'), 0, -0.07, 0.475), ...move(box(0.07, 0.01, 0.09, DARK), 0, 0.008, 0.475), ...move(box(0.24, 0.19, 0.03, '#b7a176'), 0, -0.07, 0.605), ...move(box(0.16, 0.03, 0.1, '#cdb98d'), 0, -0.07, 0.635),
      ...both(s => row(3, i => move(box(0.13, 0.022, 0.018, i % 2 ? '#7f9a5c' : '#8fae6a'), s * 0.26, 0.35 + i * 0.04, 0.025))), ...both(s => row(4, i => [...move(tube(0.006, 0.006, 0.05, '#7f9a5c', 4), s * (0.21 + i * 0.033), 0.35, 0.04), ...move(ball(0.014, '#e0bb55', 5, 4), s * (0.21 + i * 0.033), 0.35, 0.095)])),
    ],
    // 네모 돛 나무배
    junk() {
      const at = [-0.5, -0.36, -0.06, 0.24, 0.42, 0.52], half = [0.17, 0.21, 0.23, 0.19, 0.13, 0.09], top = [0.42, 0.32, 0.25, 0.27, 0.33, 0.38], hull = at.map((x, i) => [[x * 0.86, -half[i] * 0.55, 0.02], [x * 0.86, half[i] * 0.55, 0.02], [x * 0.96, half[i] * 0.92, top[i] * 0.5], [x, half[i], top[i]], [x, -half[i], top[i]], [x * 0.96, -half[i] * 0.92, top[i] * 0.5]]);
      const sail = (x, z, w, h, l) => { const e = t => [-w * (0.42 + 0.06 * t), w * (0.58 + 0.08 * t)], top = t => z + h * t; return [...beam([x, 0, 0.2], [x, 0, z + h + l], 0.04, '#8a5232'), ...row(4, i => { const [a, b] = e(i / 4), [c, d] = e((i + 1) / 4); return slab([[x + a, top(i / 4)], [x + b, top(i / 4) + 0.02], [x + d, top((i + 1) / 4) + 0.03], [x + c, top((i + 1) / 4)]], 0.02, i % 2 ? '#f6d98a' : '#ffe9b0').map(f => ({ ...f, p: f.p.map(p => [p[0], p[1] + 0.035, p[2]]) })); }), ...row(5, i => { const [a, b] = e(i / 4); return beam([x + a - 0.015, 0.035, top(i / 4)], [x + b + 0.015, 0.035, top(i / 4) + 0.02 + i * 0.0025], 0.034, '#b9693a', 0.022); })]; };
      return [...loft(hull, '#c07a42'), ...both(s => [0.55, 0.98].flatMap((k, j) => at.slice(1).flatMap((x, i) => beam([at[i] * (j ? 1 : 0.97), s * half[i] * (j ? 1.01 : 0.95), top[i] * k], [x * (j ? 1 : 0.97), s * half[i + 1] * (j ? 1.01 : 0.95), top[i + 1] * k], 0.03, j ? '#8a5232' : '#e0664a')))), ...move(box(0.24, 0.28, 0.11, '#e0a05c'), -0.33, 0, 0.3), ...move(turn(slab([[-0.17, 0], [0.17, 0], [0.12, 0.07], [-0.12, 0.07]], 0.36, '#8a5232'), 'y', -4), -0.33, 0, 0.42), ...sail(-0.1, 0.42, 0.44, 0.52, 0.06), ...sail(0.32, 0.42, 0.28, 0.34, 0.06), ...move(slab([[0, 0], [-0.15, 0.03], [0, 0.07]], 0.014, RED), -0.1, 0, 0.98)];
    },
    // 군마
    horse() {
      const C = '#a9673c', D = '#553527', leg = (x, y, f) => [...hose([[x, y, 0.36, 0.085, 0.075], [x + f * 0.5, y, 0.22, 0.056], [x + f, y, 0.09, 0.046]], C, 8), ...move(tube(0.062, 0.05, 0.08, D, 8), x + f, y, 0)];
      return [...hose([[-0.35, 0, 0.45, 0.06], [-0.31, 0, 0.46, 0.15, 0.15], [-0.15, 0, 0.45, 0.18, 0.18], [0.04, 0, 0.44, 0.175, 0.175], [0.17, 0, 0.47, 0.15, 0.16], [0.23, 0, 0.49, 0.06]], C, 14), ...hose([[0.12, 0, 0.5, 0.13, 0.14], [0.22, 0, 0.66, 0.095, 0.12], [0.27, 0, 0.8, 0.085, 0.1]], C, 12), ...hose([[0.18, 0, 0.84, 0.06], [0.24, 0, 0.85, 0.105, 0.11], [0.36, 0, 0.8, 0.09, 0.095], [0.46, 0, 0.73, 0.075, 0.07], [0.5, 0, 0.71, 0.04]], C, 12), ...move(scale(ball(0.075, '#e9b98a', 10, 6), 1, 1, 0.85), 0.46, 0, 0.715), ...both(s => [...move(loft([ring(0.035, 0, 7), ring(0.03, 0.05, 7), ring(0.003, 0.11, 7)], C), 0.2, s * 0.055, 0.93), ...move(ball(0.02, '#2c2a44', 7, 5), 0.34, s * 0.085, 0.84), ...move(ball(0.011, D, 5, 3), 0.515, s * 0.03, 0.74)]),
        ...row(5, (i, t) => move(ball(0.07, D, 8, 5), 0.02 + t * 0.14, 0, 0.64 + t * 0.28)), ...move(ball(0.06, D, 8, 5), 0.25, 0, 0.96), ...hose([[-0.34, 0, 0.54, 0.035], [-0.45, 0, 0.5, 0.065], [-0.49, 0, 0.34, 0.075], [-0.47, 0, 0.18, 0.015]], D, 9), ...leg(0.13, 0.095, 0.01), ...leg(0.15, -0.095, 0.02), ...leg(-0.24, 0.1, -0.01), ...leg(-0.23, -0.1, 0), ...loft([-0.17, 0.02].map(x => Array.from({ length: 11 }, (_, k) => { const a = (k / 10 * 210 - 15) * RAD; return [x, Math.cos(a) * 0.195, 0.45 + Math.sin(a) * 0.2]; })), RED, true), ...hose([[-0.2, 0, 0.68, 0.07, 0.045], [-0.08, 0, 0.645, 0.095, 0.03], [0.03, 0, 0.68, 0.06, 0.045]], '#8a5232', 10), ...both(s => [...beam([-0.07, s * 0.19, 0.5], [-0.07, s * 0.2, 0.3], 0.02, '#8a5232'), ...move(box(0.09, 0.04, 0.025, GOLD), -0.07, s * 0.2, 0.28), ...beam([0.42, s * 0.085, 0.76], [0.02, s * 0.15, 0.62], 0.016, '#8a5232')])];
    },
    // 옛 책과 붓
    books: () => [
      ...[['#5b7394', 6], ['#c2a26b', -5], ['#5b7394', 3]].flatMap(([c, a], i) => move(turn([...box(0.56, 0.4, 0.014, c), ...move(box(0.54, 0.38, 0.07, '#f0e6cd'), 0.004, 0, 0.014), ...[0.3, 0.55, 0.8].flatMap(k => beam([-0.265, 0.192, 0.014 + k * 0.07], [0.27, 0.192, 0.014 + k * 0.07], 0.003, '#cdbf9d')), ...move(box(0.56, 0.4, 0.014, c), 0, 0, 0.084), ...row(4, j => [...beam([-0.24, -0.15 + j * 0.1, 0.1], [-0.285, -0.15 + j * 0.1, 0.1], 0.01, '#f6f1e6', 0.005), ...beam([-0.283, -0.15 + j * 0.1, 0], [-0.283, -0.15 + j * 0.1, 0.1], 0.01, '#f6f1e6', 0.005)]), ...beam([-0.24, -0.19, 0.1], [-0.24, 0.19, 0.1], 0.008, '#f6f1e6', 0.005), ...move(box(0.07, 0.24, 0.005, '#f0e6cd'), -0.16, -0.05, 0.098)], 'z', a), -0.08, -0.1, i * 0.1)),
      ...move([...box(0.3, 0.2, 0.05, '#3b3f4a'), ...move(box(0.25, 0.15, 0.006, '#5b6470'), 0, 0, 0.048), ...move(box(0.07, 0.13, 0.008, '#1f2126'), 0.08, 0, 0.049)], 0.2, 0.3, 0), ...hose([[-0.34, 0.36, 0.06, 0.016], [-0.02, 0.24, 0.1, 0.018], [0.02, 0.225, 0.105, 0.02]], '#b98d5f', 7), ...hose([[0.02, 0.225, 0.105, 0.024], [0.07, 0.205, 0.108, 0.026], [0.14, 0.18, 0.1, 0.002]], '#2b2d33', 7), ...move(tube(0.05, 0.05, 0.05, '#b9c9c4', 8), -0.3, 0.345, 0),
      ...move([...tube(0.065, 0.06, 0.16, '#b98d5f', 10), ...row(3, i => hose([[0.02 * (i - 1), 0, 0.1, 0.01], [0.04 * (i - 1), 0.01, 0.36, 0.011]], ['#8b623f', '#d9b665', '#a5483f'][i], 6)), ...row(3, i => hose([[0.04 * (i - 1), 0.01, 0.36, 0.016], [0.044 * (i - 1), 0.012, 0.4, 0.018], [0.047 * (i - 1), 0.014, 0.46, 0.001]], '#2b2d33', 6))], 0.38, -0.16, 0),
    ],
    // 펼친 지도
    map() {
      const X = [-0.52, -0.26, 0, 0.26, 0.52], Y = [0.08, -0.06, 0.08, -0.06, 0.08], H = [0.66, 0.72, 0.68, 0.74, 0.68], at = (x, z, o = 0) => { const i = Math.min(3, Math.max(0, Math.floor((x + 0.52) / 0.26))), t = (x - X[i]) / 0.26; return [x, Y[i] + (Y[i + 1] - Y[i]) * t + o, z]; };
      // 위와 아래 가장자리를 점으로 준 땅. 접힌 면을 따라 세로로 잘라 붙인다
      const edge = (pts, x) => { const i = Math.min(pts.length - 2, Math.max(0, pts.findIndex(p => p[0] >= x) - 1)), [a, b] = [pts[i], pts[i + 1]]; return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))); };
      const land = (lo, hi, c, o) => { const a = lo[0][0], b = lo[lo.length - 1][0], n = Math.round((b - a) / 0.052), x = i => a + (b - a) * i / n; return row(n, i => [{ c, p: [at(x(i), edge(lo, x(i)), o), at(x(i + 1), edge(lo, x(i + 1)), o), at(x(i + 1), edge(hi, x(i + 1)), o), at(x(i), edge(hi, x(i)), o)].reverse() }]); };
      const line = (pts, c, t) => pts.slice(1).flatMap((q, i) => { const p = pts[i]; return row(3, k => beam(at(p[0] + (q[0] - p[0]) * k / 3, p[1] + (q[1] - p[1]) * k / 3, 0.03), at(p[0] + (q[0] - p[0]) * (k + 1) / 3, p[1] + (q[1] - p[1]) * (k + 1) / 3, 0.03), 0.008, c, t)); });
      const peak = (x, z) => { const [a, b] = at(x, z, 0.03); return move(slab([[-0.055, 0], [0.055, 0], [0, 0.1]], 0.016, '#5f9a4a'), a, b, z); };
      return [...move(box(1.1, 0.36, 0.06, '#a5623a'), 0, 0, 0), ...row(4, i => loft([[[X[i], Y[i] - 0.012, 0.05], [X[i + 1], Y[i + 1] - 0.012, 0.05], [X[i + 1], Y[i + 1] + 0.012, 0.05], [X[i], Y[i] + 0.012, 0.05]], [[X[i], Y[i] - 0.012, H[i]], [X[i + 1], Y[i + 1] - 0.012, H[i + 1]], [X[i + 1], Y[i + 1] + 0.012, H[i + 1]], [X[i], Y[i] + 0.012, H[i]]]], '#8fd0e6')),
        ...land([[-0.468, 0.36], [-0.364, 0.2], [-0.156, 0.14], [0, 0.24], [0.208, 0.15], [0.416, 0.24], [0.468, 0.36]], [[-0.468, 0.42], [-0.364, 0.58], [-0.156, 0.62], [0, 0.54], [0.208, 0.6], [0.364, 0.64], [0.468, 0.44]], '#ffe9b0', 0.018), ...land([[-0.416, 0.34], [-0.312, 0.24], [-0.104, 0.26], [-0.052, 0.34]], [[-0.416, 0.44], [-0.312, 0.54], [-0.156, 0.54], [-0.052, 0.42]], '#a8d37a', 0.024), ...line([[0.0, 0.53], [0.05, 0.44], [0.0, 0.35], [0.03, 0.24]], '#4f9fd0', 0.036), ...peak(-0.3, 0.32), ...peak(-0.17, 0.32), ...line([[-0.06, 0.46], [0.02, 0.45]], '#e0574b', 0.03), ...line([[0.09, 0.42], [0.16, 0.38]], '#e0574b', 0.03), ...both(s => line([[0.3 - 0.055, 0.34 - s * 0.055], [0.3 + 0.055, 0.34 + s * 0.055]], '#e0574b', 0.036))];
    },
    // 마이크와 연단
    podium: () => [
      ...move(box(0.92, 0.74, 0.07, '#f3dfb8'), 0, 0, 0), ...move(box(0.72, 0.52, 0.07, '#fff3d8'), 0, -0.05, 0.07), ...move(loft([[[-0.19, -0.13, 0], [0.19, -0.13, 0], [0.19, 0.13, 0], [-0.19, 0.13, 0]], [[-0.26, -0.16, 0.46], [0.26, -0.16, 0.46], [0.26, 0.16, 0.46], [-0.26, 0.16, 0.46]]], '#b9693a'), 0, -0.04, 0.14), ...move(turn(box(0.62, 0.4, 0.06, '#8a4a2c'), 'x', 12), 0, -0.04, 0.6), ...move(turn(box(0.3, 0.02, 0.22, '#e0a05c'), 'x', -4), 0, 0.118, 0.27),
      ...[-1, 0, 1].flatMap(i => [...hose([[i * 0.08, 0.02, 0.64, 0.018], [i * 0.13, 0.05, 0.78 + (i ? 0 : 0.05), 0.018], [i * 0.17, 0.1, 0.84 + (i ? 0 : 0.07), 0.018]], '#6d83a3', 6), ...move(turn(loft([ring(0.035, 0, 10), ring(0.055, 0.03, 10), ring(0.06, 0.09, 10), ring(0.055, 0.14, 10), ring(0.03, 0.17, 10)], '#dfe6f2'), 'x', -35), i * 0.17, 0.07, 0.82 + (i ? 0 : 0.07)), ...move(turn(tube(0.064, 0.064, 0.02, '#6d83a3', 10), 'x', -35), i * 0.17, 0.099, 0.862 + (i ? 0 : 0.07))]),
    ],
    // 의사당
    parliament: () => [
      ...move(box(1.02, 0.6, 0.05, '#c9c3b7'), 0, 0, 0), ...move(steps(0.44, 0.2, 0.1, 5, '#e6e1d6', '#d2ccbf'), 0, 0.5, 0), ...move(box(0.94, 0.38, 0.26, '#eeeae0'), 0, -0.05, 0.05), ...move(box(0.98, 0.42, 0.03, '#d8d2c5'), 0, -0.05, 0.31), ...both(s => row(4, i => both(t => move(box(0.045, 0.01, 0.13, '#7d8c9a'), s * (0.24 + i * 0.065), -0.05 + t * 0.191, 0.12)))), ...move(box(0.42, 0.2, 0.05, '#d8d2c5'), 0, 0.2, 0.05), ...move(box(0.38, 0.06, 0.24, '#8d99a5'), 0, 0.12, 0.08),
      ...row(6, (i, t) => move(tube(0.02, 0.017, 0.23, '#f6f3ea', 8), (t - 0.5) * 0.37, 0.265, 0.1)), ...move(box(0.44, 0.2, 0.03, '#e6e1d6'), 0, 0.2, 0.33), ...move(slab([[-0.24, 0], [0.24, 0], [0, 0.1]], 0.2, '#eeeae0'), 0, 0.2, 0.36), ...move(slab([[-0.17, 0.02], [0.17, 0.02], [0, 0.085]], 0.206, '#cfc8ba'), 0, 0.2, 0.36),
      ...move([...tube(0.19, 0.19, 0.05, '#d8d2c5', 16), ...move(tube(0.16, 0.16, 0.13, '#eeeae0', 16), 0, 0, 0.05), ...row(12, i => turn(beam([0.168, 0, 0.05], [0.168, 0, 0.18], 0.022, '#f6f3ea'), 'z', i * 30)), ...move(tube(0.185, 0.185, 0.025, '#d8d2c5', 16), 0, 0, 0.18), ...move(loft([[0.17, 0], [0.165, 0.07], [0.135, 0.14], [0.085, 0.195], [0.035, 0.22]].map(([r, z]) => ring(r, z, 16)), '#a9bcc4'), 0, 0, 0.205), ...move(tube(0.035, 0.03, 0.07, '#f6f3ea', 8), 0, 0, 0.42), ...move(tube(0.035, 0.002, 0.07, '#a9bcc4', 8), 0, 0, 0.49)], 0, -0.05, 0.33),
    ],
    // 끊어진 쇠사슬
    chain() {
      const link = (r, l, t) => hose(Array.from({ length: 14 }, (_, i) => { const a = (i + 0.5) / 14 * 2 * Math.PI; return [Math.cos(a) * r + Math.sign(Math.cos(a)) * l, 0, Math.sin(a) * r, t]; }), '#7f95ba', 7, true);
      const half = s => hose([[0.13, 0, 0.1], [0.05, 0, 0.105], [-0.02, 0, 0.09], [-0.075, 0, 0.045], [-0.09, 0, 0], [-0.075, 0, -0.045], [-0.02, 0, -0.09], [0.05, 0, -0.105]].map(([x, y, z]) => [x * -s, y, z, 0.038]), '#8fa3c4', 8);
      const stone = x => move(loft([ring(0.16, 0, 8, 0.2), ring(0.14, 0.1, 8, 0.2), ring(0.09, 0.15, 8, 0.2)], '#cdbfa8'), x, 0, 0);
      return [...both(s => stone(s * 0.4)), ...both(s => [...move(turn(turn(link(0.085, 0.06, 0.036), 'x', 90), 'y', s * -78), s * 0.39, 0, 0.25), ...move(turn(link(0.095, 0.07, 0.038), 'y', s * 62), s * 0.33, 0, 0.47), ...move(turn(turn(half(s), 'x', 55), 'y', s * 26), s * 0.19, 0, 0.68)]), ...row(6, i => { const a = (i * 60 + 30) * RAD; return beam([Math.cos(a) * 0.055, 0.0, 0.86 + Math.sin(a) * 0.055], [Math.cos(a) * 0.125, 0.0, 0.86 + Math.sin(a) * 0.125], 0.026, i % 2 ? '#f6b62f' : '#f0764a'); })];
    },
    // 교회
    church: () => [
      ...move(box(0.9, 0.62, 0.03, '#a9bb83'), 0, 0, 0), ...move(box(0.36, 0.5, 0.32, '#ddd3bf'), 0.1, -0.03, 0.03), ...move(turn(slab([[-0.26, 0], [0.26, 0], [0, 0.21]], 0.46, '#ddd3bf'), 'z', 0), 0.1, -0.03, 0.35).map(f => ({ ...f, p: f.p.map(p => [0.1 + (p[0] - 0.1) * 0.69, p[1] * 1.07, p[2]]) })), ...both(s => move(turn(box(0.31, 0.57, 0.022, '#8a5a44'), 'y', s * 49), 0.1 + s * 0.105, -0.03, 0.445)),
      ...move(arch(0.13, 0.22, 0.53, '#7a5233', '#b8ab92'), 0.1, -0.03, 0.03), ...move(turn(tube(0.045, 0.045, 0.53, '#5f7f95', 12), 'x', -90), 0.1, -0.295, 0.37), ...row(3, i => both(s => move(box(0.012, 0.05, 0.12, '#5f7f95'), 0.1 + s * 0.182, -0.19 + i * 0.15, 0.14))),
      ...move([...box(0.2, 0.2, 0.56, '#cfc4ae'), ...move(box(0.23, 0.23, 0.025, '#b8ab92'), 0, 0, 0.56), ...move(arch(0.09, 0.13, 0.206, DARK), 0, 0, 0.4), ...move(turn(arch(0.09, 0.13, 0.206, DARK), 'z', 90), 0, 0, 0.4), ...move(tube(0.155, 0.004, 0.22, '#8a5a44', 4, Math.PI / 4), 0, 0, 0.585), ...beam([0, 0, 0.78], [0, 0, 0.96], 0.022, GOLD), ...beam([-0.05, 0, 0.9], [0.05, 0, 0.9], 0.022, GOLD)], -0.2, 0.06, 0.03), ...[[-0.36, 0.24, 0.07], [0.37, 0.2, 0.06], [0.39, -0.16, 0.08]].flatMap(([x, y, r]) => [...move(tube(0.016, 0.014, 0.08, '#7a5233', 6), x, y, 0.03), ...move(loft([ring(r, 0, 7), ring(r * 1.1, 0.05, 7), ring(0.005, 0.2, 7)], '#7f9a5c'), x, y, 0.09)]),
    ],
    // 공장과 증기 기관
    factory: () => [
      ...move(box(0.98, 0.7, 0.04, '#e0cfae'), 0, 0, 0), ...move(box(0.54, 0.36, 0.26, '#e0664a'), 0.14, -0.1, 0.04), ...row(2, i => [...move(slab([[-0.14, 0], [0.14, 0], [-0.14, 0.18]], 0.38, '#b9473c'), 0.0 + i * 0.28, -0.1, 0.29), ...move(turn(box(0.3, 0.32, 0.02, '#8fd0ea'), 'y', 33), 0.0 + i * 0.28, -0.1, 0.375)]), ...row(3, i => both(s => move(box(0.1, 0.016, 0.12, '#ffe9a8'), -0.03 + i * 0.16, -0.1 + s * 0.182, 0.12))),
      ...[[-0.27, -0.2, 0.7], [-0.27, 0.05, 0.56]].flatMap(([x, y, h]) => [...move(loft([ring(0.1, 0, 14), ring(0.085, h * 0.4, 14), ring(0.065, h * 0.85, 14), ring(0.07, h, 14)], '#e0664a'), x, y, 0.04), ...move(tube(0.09, 0.09, 0.05, '#b9473c', 14), x, y, h), ...move(tube(0.08, 0.077, 0.05, '#fff3d8', 14), x, y, h - 0.14), ...puff(x + 0.02, y, h + 0.12, 0.08, '#ffffff'), ...puff(x + 0.12, y - 0.01, h + 0.22, 0.1, '#f4f4f8'), ...puff(x + 0.25, y - 0.02, h + 0.28, 0.07, '#ffffff')]),
      ...move(wheel(0.21, 0.06, '#5c8fc4', '#8fb8de', GOLD, 8), 0.2, 0.24, 0.26), ...move(box(0.08, 0.08, 0.2, '#6d83a3'), 0.2, 0.17, 0.04), ...move(turn(tube(0.09, 0.09, 0.24, '#5c8fc4', 14), 'y', 90), -0.3, 0.26, 0.17), ...move(box(0.28, 0.14, 0.08, '#6d83a3'), -0.18, 0.26, 0.04), ...beam([-0.07, 0.27, 0.17], [0.09, 0.29, 0.34], 0.032, '#fff3d8'), ...move(ball(0.035, GOLD, 8, 5), 0.09, 0.3, 0.34),
    ],
    // 군악대 북
    drum: () => [
      ...move(turn([...tube(0.33, 0.33, 0.44, '#a93f3a', 20), ...[0, 0.38].flatMap(z => move(tube(0.35, 0.35, 0.06, '#d9ae48', 20), 0, 0, z)), ...move(tube(0.315, 0.315, 0.012, '#f6f1e2', 20), 0, 0, 0.437), ...row(10, i => { const a = i * 36 * RAD, b = (i * 36 + 18) * RAD, c = (i * 36 + 36) * RAD, q = (t, z) => [Math.cos(t) * 0.345, Math.sin(t) * 0.345, z]; return [...beam(q(a, 0.39), q(b, 0.06), 0.014, '#f0e6cd'), ...beam(q(b, 0.06), q(c, 0.39), 0.014, '#f0e6cd'), ...move(box(0.03, 0.03, 0.05, '#7a5233'), ...q(b, 0.1))]; })], 'x', -8), 0, 0, 0.05),
      ...[[-0.3, 0.14, 0.24, -0.1], [0.3, 0.16, -0.22, -0.08]].flatMap(([a, b, c, d], i) => { const z = y => 0.52 - y * 0.14 + i * 0.03; return [...hose([[a, b, z(b), 0.019], [c, d, z(d), 0.013]], '#b98d5f', 7), ...move(ball(0.034, '#d9b27c', 7, 5), c, d, z(d))]; }),
    ],
    // 운하와 배
    canal: () => [
      ...both(s => [...loft([[[-0.5, s * 0.17, 0], [0.5, s * 0.17, 0], [0.38, s * 0.42, 0], [-0.38, s * 0.42, 0]], [[-0.5, s * 0.21, 0.13], [0.5, s * 0.21, 0.13], [0.37, s * 0.41, 0.13], [-0.37, s * 0.41, 0.13]]], '#d8bf8c'), ...beam([-0.5, s * 0.215, 0.135], [0.5, s * 0.215, 0.135], 0.03, '#b9a273', 0.03)]), ...move(box(1.02, 0.36, 0.06, '#4f8fb0'), 0, 0, 0), ...row(4, i => beam([-0.4 + i * 0.24, 0.1 - (i % 2) * 0.22, 0.062], [-0.28 + i * 0.24, 0.1 - (i % 2) * 0.22, 0.062], 0.012, '#a9cfe0', 0.004)),
      ...move([...loft([[-0.32, 0.05, 0.14], [-0.26, 0.085, 0.13], [0.16, 0.085, 0.13], [0.28, 0.05, 0.15], [0.35, 0.003, 0.17]].map(([x, w, t]) => [[x * 0.94, -w * 0.7, 0], [x * 0.94, w * 0.7, 0], [x, w, t], [x, -w, t]]), '#3f4d63'), ...move(box(0.5, 0.13, 0.015, '#b98d5f'), -0.04, 0, 0.12), ...move(box(0.3, 0.12, 0.08, '#f4f0e6'), -0.06, 0, 0.13), ...row(4, i => both(s => move(box(0.03, 0.006, 0.03, '#5f7f95'), -0.165 + i * 0.07, s * 0.061, 0.16))), ...move(box(0.14, 0.1, 0.06, '#f4f0e6'), -0.02, 0, 0.21), ...move(tube(0.04, 0.036, 0.16, '#b43d35', 10), -0.05, 0, 0.27), ...move(tube(0.041, 0.041, 0.035, DARK, 10), -0.05, 0, 0.41), ...both(s => beam([s * 0.22, 0, 0.13], [s * 0.22, 0, 0.44], 0.012, '#8b623f')), ...puff(-0.09, 0, 0.5, 0.04), ...puff(-0.15, 0.01, 0.56, 0.05, '#e3e2e0')], 0, 0, 0.05),
      ...[[-0.24, 0.32], [0.26, -0.33], [0.05, 0.34]].flatMap(([x, y], i) => [...hose([[x, y, 0.12, 0.018], [x + 0.015, y, 0.24, 0.014], [x + 0.03, y, 0.34 + i * 0.03, 0.011]], '#8b623f', 6), ...row(6, k => move(turn(hose([[0, 0, 0, 0.012, 0.006], [0.07, 0, 0.02, 0.024, 0.006], [0.13, 0, -0.04, 0.004, 0.003]], '#6f9a5c', 5), 'z', k * 60), x + 0.03, y, 0.34 + i * 0.03))]),
    ],
    // 석유 시추탑
    derrick() {
      const w = z => 0.24 - z * 0.19, C = '#6a737d';
      return [...move(box(0.8, 0.66, 0.03, '#b9a273'), 0, 0, 0), ...move([...four(beam([w(0), w(0), 0], [w(0.92), w(0.92), 0.92], 0.03, IRON)), ...[0.18, 0.36, 0.54, 0.72, 0.9].flatMap(z => four(beam([-w(z), w(z), z], [w(z), w(z), z], 0.018, C))), ...[0, 0.18, 0.36, 0.54, 0.72].flatMap(z => four([...beam([-w(z), w(z), z], [w(z + 0.18), w(z + 0.18), z + 0.18], 0.012, C), ...beam([w(z), w(z), z], [-w(z + 0.18), w(z + 0.18), z + 0.18], 0.012, C)])), ...move(box(0.2, 0.2, 0.03, IRON), 0, 0, 0.92), ...beam([0, 0, 0.02], [0, 0, 0.95], 0.016, DARK), ...move(wheel(0.07, 0.03, DARK, C, GOLD), 0, 0, 1.0), ...move(box(0.34, 0.34, 0.03, '#8d6743'), 0, 0, 0.18)], -0.08, -0.06, 0.03),
        ...[[0.3, 0.06], [0.33, 0.24], [0.16, 0.28]].flatMap(([x, y], i) => move([...tube(0.08, 0.08, 0.2, i === 1 ? '#a5483f' : '#2f323a', 12), ...[0.005, 0.07, 0.13, 0.19].flatMap(z => move(tube(0.084, 0.084, 0.01, '#5b6470', 12), 0, 0, z)), ...move(tube(0.02, 0.02, 0.008, GOLD, 8), 0.035, 0, 0.2)], x, y, 0.03)), ...hose([[-0.08, 0.0, 0.07, 0.022], [-0.3, 0.16, 0.07, 0.022], [-0.34, 0.24, 0.07, 0.022]], C, 7)];
    },
    // 옛 금관
    goldcrown() {
      const G = '#ffc93f', D = '#e8a52c', J = '#4fc08a', R = 0.3, branch = [...beam([0, 0, 0], [0, 0, 0.56], 0.05, G), ...[0.17, 0.37].flatMap((z, i) => [...beam([-0.1, 0, z], [0.1, 0, z], 0.045, G), ...both(s => beam([s * 0.1, 0, z - 0.02], [s * 0.1, 0, z + 0.12], 0.042, G))]), ...move(ball(0.05, G, 8, 5), 0, 0, 0.58), ...[0.08, 0.27, 0.47].flatMap(z => move(ball(0.032, J, 6, 4), 0, 0.03, z))];
      const horn = s => [...hose([[0, 0, 0, 0.026], [s * 0.03, 0, 0.2, 0.026], [s * 0.01, 0, 0.42, 0.024], [s * 0.05, 0, 0.58, 0.016]], D, 6), ...beam([s * 0.03, 0, 0.18], [s * 0.13, 0, 0.3], 0.026, D), ...beam([s * 0.015, 0, 0.34], [-s * 0.09, 0, 0.45], 0.026, D)];
      return [...move(tube(0.42, 0.4, 0.05, '#c8453f', 20), 0, 0, 0), ...move(tube(0.34, 0.27, 0.05, '#e0574b', 20), 0, 0, 0.05), ...loft([ring(R, 0.07, 20), ring(R + 0.01, 0.21, 20), ring(R - 0.02, 0.21, 20), ring(R - 0.03, 0.07, 20), ring(R, 0.07, 20)].map(l => [...l, l[0]]), G, true), ...[0.09, 0.19].flatMap(z => loft([ring(R + 0.012, z - 0.014, 20), ring(R + 0.018, z + 0.014, 20)].map(l => [...l, l[0]]), D, true)), ...row(8, i => turn(move(ball(0.034, i % 2 ? '#ffffff' : J, 6, 4), 0, R + 0.014, 0.14), 'z', i * 45 + 22)), ...[0, 70, -70].flatMap(a => turn(move(branch, 0, R + 0.005, 0.19), 'z', a)), ...both(s => turn(move(horn(s), 0, -R, 0.19), 'z', s * 24))];
    },
    // 방패와 깃발
    shields() {
      const one = (c, d) => [...loft([ring(0.24, 0, 20), ring(0.245, 0.02, 20), ring(0.17, 0.05, 20), ring(0.001, 0.065, 20)], c), ...loft([ring(0.235, 0.0, 20), ring(0.255, 0.014, 20), ring(0.215, 0.04, 20)], d), ...move(loft([ring(0.07, 0, 12), ring(0.045, 0.035, 12), ring(0.008, 0.05, 12)], IRON), 0, 0, 0.045), ...row(8, i => turn(move(ball(0.014, '#d4d0c4', 5, 3), 0.185, 0, 0.048), 'z', i * 45)), ...[-0.1, 0, 0.1].flatMap(x => both(s => beam([x, s * 0.08, 0.06 - Math.abs(x) * 0.1], [x, s * 0.17, 0.046 - Math.abs(x) * 0.1], 0.008, d, 0.006)))];
      return [...move(turn(turn(one('#a77b52', '#6f4a2c'), 'x', -74), 'z', 14), -0.22, 0.12, 0.25), ...move(turn(turn(one('#8d4a43', '#c9a04e'), 'x', -74), 'z', -16), 0.24, 0.14, 0.25), ...beam([0, -0.08, 0], [0, -0.08, 1.02], 0.03, '#7a5233'), ...move(tube(0.03, 0.002, 0.1, '#aeb5bb', 4), 0, -0.08, 1.02), ...move(tube(0.1, 0.07, 0.05, '#978f83', 7), 0, -0.08, 0),
        ...row(7, i => { const y = k => -0.08 + 0.028 * Math.sin(k * 1.3) * Math.min(1, k / 2), q = (k, s) => [0.015 + k * 0.07, y(k), 0.83 + s * 0.14 * (1 - k / 7)]; return [{ c: i % 2 ? '#b43d35' : '#bd4840', p: [q(i, -1), q(i + 1, -1), q(i + 1, 1), q(i, 1)] }]; }), ...row(5, i => turn(beam([0.1, 0, 0], [0.13, 0, 0.09], 0.018, '#7d9a6b'), 'z', i * 72))];
    },
    // 학생 모자와 책
    cap: () => scale([
      ...[['#8d4a43', 4, 0.56], ['#5b7394', -7, 0.52]].flatMap(([c, a, w], i) => move(turn([...box(w, 0.42, 0.016, c), ...move(box(w - 0.02, 0.4, 0.085, '#f0e6cd'), 0.01, -0.005, 0.016), ...move(box(w, 0.42, 0.016, c), 0, 0, 0.1), ...move(box(0.02, 0.42, 0.116, c), -w / 2, 0, 0), ...[0.3, 0.6].flatMap(k => beam([-w / 2 + 0.03, 0.197, 0.016 + k * 0.085], [w / 2 - 0.005, 0.197, 0.016 + k * 0.085], 0.003, '#cdbf9d'))], 'z', a), 0, 0, i * 0.116)),
      ...move([...loft([ring(0.19, 0, 18), ring(0.195, 0.09, 18)], '#2f333d'), ...move(tube(0.2, 0.2, 0.03, '#4d535e', 18), 0, 0, 0.005), ...loft([ring(0.195, 0.09, 18), ring(0.27, 0.14, 18).map(p => [p[0], p[1], p[2] + p[1] * 0.1]), ring(0.255, 0.175, 18).map(p => [p[0], p[1], p[2] + p[1] * 0.1]), ring(0.05, 0.2, 18)], '#3b3f4a'), ...loft([0, 1, 2, 3, 4, 5, 6].map(i => { const a = (30 + i * 20) * RAD, c = Math.cos(a), s = Math.sin(a), k = Math.sin(i / 6 * Math.PI) * 0.13; return [[c * 0.19, s * 0.19, 0.02], [c * 0.19, s * 0.19 + k, 0.02 - k * 0.45], [c * 0.19, s * 0.19 + k, 0.032 - k * 0.45], [c * 0.19, s * 0.19, 0.035]]; }), '#1f2228'), ...move(turn(tube(0.035, 0.03, 0.014, GOLD, 10), 'x', -80), 0, 0.2, 0.085), ...both(s => move(ball(0.014, GOLD, 6, 4), s * 0.17, 0.1, 0.03))], 0.02, 0, 0.235),
    ], 1.3),
    // 금 간 투표함
    cracked() {
      const J = [[0.05, 0.02], [-0.03, 0.1], [0.045, 0.19], [-0.025, 0.28], [0.04, 0.37], [-0.02, 0.44]], half = s => { const out = [[s * 0.3, 0.02], [s * 0.3, 0.44]], body = J.slice(1).flatMap((p, i) => slab([J[i], [s * 0.3, J[i][1]], [s * 0.3, p[1]], p], 0.4, '#f6f3ea')); return [...body, ...J.slice(1).flatMap((p, i) => slab([[J[i][0] - s * 0.004, J[i][1]], [J[i][0] + s * 0.012, J[i][1]], [p[0] + s * 0.012, p[1]], [p[0] - s * 0.004, p[1]]], 0.403, '#3b3f4a')), ...move(slab([[-0.02, 0.44], [s * 0.33, 0.44], [s * 0.33, 0.49], [-0.005, 0.49]], 0.44, '#e3ded2'), 0, 0, 0), ...move(box(0.13, 0.06, 0.006, DARK), s * 0.1, 0, 0.488), ...move(box(0.02, 0.15, 0.025, '#a9a296'), s * 0.31, 0, 0.27)]; };
      return [...move(box(0.84, 0.5, 0.03, '#c9c3b7'), 0, 0, 0), ...move(turn(half(-1), 'y', -11), -0.1, 0, 0.05), ...move(turn(half(1), 'y', 11), 0.1, 0, 0.05), ...[[-0.12, 0.34, 20, 8], [0.16, 0.36, -25, 5], [0.32, 0.3, 50, 3], [-0.34, 0.31, -14, 4]].flatMap(([x, y, a, b]) => move(turn(turn(box(0.13, 0.09, 0.008, '#fffdf6'), 'x', b), 'z', a), x, y, 0.035)), ...move(turn(box(0.14, 0.008, 0.1, '#fffdf6'), 'y', 24), 0.0, 0.05, 0.5), ...move(slab([[-0.02, 0], [0.03, 0], [0.01, 0.035]], 0.04, '#e3ded2'), 0.02, 0.24, 0.03)];
    },
    // 무너진 기둥
    ruins() {
      const M = '#e9e2d3', D = '#d2cabb', flute = (r, h, k = 1) => loft([0, 1].map(z => ring(1, 0, 20).map(([x, y], i) => [x * r * (i % 2 ? 0.9 : 1) * (z ? k : 1), y * r * (i % 2 ? 0.9 : 1) * (z ? k : 1), z * h])), M);
      return [...move(box(0.96, 0.66, 0.035, '#bdb5a7'), 0, 0, 0), ...move([...box(0.26, 0.26, 0.05, D), ...move(tube(0.115, 0.1, 0.04, M, 16), 0, 0, 0.05), ...move(flute(0.088, 0.62, 0.86), 0, 0, 0.09), ...move(tube(0.075, 0.12, 0.05, M, 16), 0, 0, 0.71), ...move(box(0.25, 0.25, 0.045, D), 0, 0, 0.76), ...move(turn(slab([[-0.13, 0], [0.16, 0], [0.1, 0.07], [-0.03, 0.1], [-0.13, 0.05]], 0.2, M), 'z', 8), 0.02, 0, 0.805)], -0.26, -0.14, 0.035),
        ...move(turn(turn(flute(0.09, 0.24), 'y', 90), 'z', 24), -0.2, 0.2, 0.12), ...move(turn(turn(flute(0.09, 0.2), 'y', 84), 'z', 38), 0.08, 0.13, 0.12), ...move(turn(turn(flute(0.088, 0.17), 'y', 90), 'z', 62), 0.32, -0.02, 0.12), ...move(turn([...box(0.25, 0.25, 0.045, D), ...move(tube(0.12, 0.08, 0.05, M, 16), 0, 0, 0.045)], 'x', 34), 0.3, 0.27, 0.1), ...move([...box(0.22, 0.22, 0.05, D), ...move(tube(0.11, 0.1, 0.04, M, 16), 0, 0, 0.05), ...move(loft([ring(0.088, 0, 16), ring(0.085, 0.06, 16), ring(0.06, 0.13, 16).map(p => [p[0] - 0.02, p[1], p[2] - p[0] * 0.6])], M), 0, 0, 0.09)], 0.2, -0.22, 0.035),
        ...[[-0.38, 0.18, 0.04], [0.05, 0.29, 0.03], [-0.05, -0.2, 0.035], [0.4, 0.14, 0.03]].flatMap(([x, y, r]) => move(ball(r, D, 5, 3), x, y, 0.045)), ...[[-0.4, -0.24], [0.42, -0.22], [-0.06, 0.02]].flatMap(([x, y]) => row(4, i => move(turn(beam([0, 0, 0], [0.035, 0, 0.09], 0.012, '#7d9a6b'), 'z', i * 90), x, y, 0.03)))];
    },
    // 약절구와 약병
    medicine() {
      const bottle = (x, y, h, r, c, liquid) => move([...loft([ring(r, 0, 12), ring(r, h * 0.52, 12)], liquid), ...loft([ring(r, h * 0.52, 12), ring(r, h * 0.66, 12), ring(r * 0.42, h * 0.8, 12), ring(r * 0.42, h * 0.95, 12)], c), ...move(tube(r * 0.56, r * 0.56, h * 0.04, c, 12), 0, 0, h * 0.91), ...move(tube(r * 0.36, r * 0.4, h * 0.12, '#b98d5f', 8), 0, 0, h * 0.94), ...move(box(r * 1.1, 0.012, h * 0.24, '#f6f1e6'), 0, r * 0.96, h * 0.16), ...both(s => beam([-r * 0.38, r * 1.01, h * (0.28 + s * 0.045)], [r * 0.38, r * 1.01, h * (0.28 + s * 0.045)], 0.006, '#8d99a5'))], x, y);
      return [...move([...loft([ring(0.15, 0, 16), ring(0.13, 0.03, 16), ring(0.09, 0.07, 16), ring(0.19, 0.17, 16), ring(0.235, 0.32, 16)], '#9a6c43'), ...loft([ring(0.235, 0.32, 16), ring(0.205, 0.32, 16), ring(0.17, 0.25, 16), ring(0.01, 0.235, 16)], '#7a5233').filter(f => f.p.length < 16), ...move(tube(0.17, 0.16, 0.01, '#8fae6a', 12), 0, 0, 0.25), ...row(7, i => move(ball(0.03, i % 2 ? '#7f9a5c' : '#a9bb83', 5, 3), Math.cos(i * 0.9) * 0.1, Math.sin(i * 0.9) * 0.1, 0.265)), ...hose([[0.02, 0, 0.27, 0.05], [0.07, -0.02, 0.38, 0.036], [0.16, -0.05, 0.6, 0.032], [0.19, -0.06, 0.67, 0.044], [0.2, -0.063, 0.7, 0.03]], '#c9a77c', 9)], -0.17, 0.04), ...bottle(0.2, -0.16, 0.56, 0.11, '#b9d5da', '#6fa5a0'), ...bottle(0.3, 0.13, 0.4, 0.095, '#cfe0dc', '#c98a4f'), ...row(5, i => move(scale(ball(0.03, i % 2 ? '#f6f1e6' : '#b43d35', 7, 4), 1, 1, 0.6), 0.02 + i * 0.055, 0.34 - (i % 2) * 0.05, 0.02)), ...row(3, i => turn(hose([[-0.34, 0.22, 0.01, 0.006], [-0.27, 0.3 + i * 0.02, 0.05, 0.03, 0.006], [-0.2, 0.34 + i * 0.03, 0.02, 0.003]], '#7f9a5c', 5), 'z', i * 7))];
    },
    // 옛 자동차
    car() {
      const w = (x, y) => move(wheel(0.145, 0.04, '#2f323a', GOLD, '#d7d2c6', 12), x, y, 0.145), B = '#2f4f7a', D = '#264063';
      return [...both(s => [...w(-0.3, s * 0.2), ...w(0.31, s * 0.2), ...row(6, i => { const q = (cx, k) => { const a = (k / 6 * 150 + 15) * RAD; return [cx + Math.cos(a) * 0.185, s * 0.2, 0.145 + Math.sin(a) * 0.185]; }; return [...beam(q(-0.3, i), q(-0.3, i + 1), 0.075, D, 0.014), ...beam(q(0.31, i), q(0.31, i + 1), 0.075, D, 0.014)]; }), ...beam([-0.12, s * 0.2, 0.17], [0.13, s * 0.2, 0.17], 0.09, D, 0.016)]), ...move(box(0.86, 0.2, 0.05, '#3b3f4a'), 0, 0, 0.15),
        ...loft([[-0.42, 0.13, 0.2, 0.4], [-0.1, 0.15, 0.2, 0.4], [0.1, 0.15, 0.2, 0.38]].map(([x, y, a, b]) => [[x, -y, a], [x, y, a], [x, y, b], [x, -y, b]]), B), ...loft([[0.1, 0.13, 0.2, 0.37], [0.4, 0.1, 0.2, 0.35]].map(([x, y, a, b]) => [[x, -y, a], [x, y, a], [x, y, b - 0.04], [x, y * 0.5, b], [x, -y * 0.5, b], [x, -y, b - 0.04]]), '#3a5d8c'), ...move(box(0.025, 0.2, 0.17, '#d7b46a'), 0.41, 0, 0.19), ...row(5, i => beam([0.425, -0.07 + i * 0.035, 0.2], [0.425, -0.07 + i * 0.035, 0.35], 0.008, '#8d6f35')), ...both(s => [...move(turn(tube(0.03, 0.042, 0.04, GOLD, 10), 'y', 90), 0.41, s * 0.135, 0.33), ...move(turn(tube(0.034, 0.034, 0.006, '#fbf3d8', 10), 'y', 90), 0.45, s * 0.135, 0.33)]),
        ...[-0.3, -0.03].flatMap(x => [...move(box(0.18, 0.25, 0.05, '#7a4636'), x, 0, 0.39), ...move(turn(box(0.05, 0.25, 0.16, '#8d5340'), 'y', -12), x - 0.1, 0, 0.4)]), ...both(s => beam([0.1, s * 0.13, 0.38], [0.07, s * 0.13, 0.6], 0.014, GOLD)), ...beam([0.07, -0.13, 0.6], [0.07, 0.13, 0.6], 0.014, GOLD), ...beam([0.085, -0.13, 0.48], [0.085, 0.13, 0.48], 0.01, GOLD), ...beam([0.1, 0.06, 0.38], [0.04, 0.06, 0.48], 0.012, DARK), ...move(turn(tube(0.055, 0.055, 0.01, DARK, 12), 'y', -35), 0.035, 0.06, 0.485), ...row(4, i => move(turn(box(0.04, 0.3, 0.05, i % 2 ? '#c9bb9a' : '#b8a988'), 'y', 20), -0.46 + i * 0.03, 0, 0.42 + i * 0.012))];
    },
    // 떨어지는 그래프
    graph() {
      const P = [[-0.34, 0.66], [-0.24, 0.76], [-0.14, 0.7], [-0.05, 0.8], [0.04, 0.6], [0.11, 0.66], [0.2, 0.38], [0.3, 0.24]], y = 0.03;
      return [...move(box(0.84, 0.03, 0.66, '#fbf8ef'), 0, 0, 0.2), ...[0.86, 0.2].flatMap(z => beam([-0.44, 0, z], [0.44, 0, z], 0.045, '#8d6743')), ...both(s => beam([s * 0.43, 0, 0.18], [s * 0.43, 0, 0.88], 0.045, '#8d6743')), ...row(4, i => beam([-0.38, 0.018, 0.33 + i * 0.13], [0.38, 0.018, 0.33 + i * 0.13], 0.004, '#cfd3d6', 0.006)), ...row(6, i => beam([-0.32 + i * 0.128, 0.018, 0.25], [-0.32 + i * 0.128, 0.018, 0.82], 0.006, '#dfe2e4', 0.004)), ...beam([-0.38, 0.02, 0.25], [0.39, 0.02, 0.25], 0.008, '#5b6470', 0.014), ...beam([-0.38, 0.02, 0.25], [-0.38, 0.02, 0.83], 0.014, '#5b6470', 0.008),
        ...P.slice(1).flatMap((p, i) => beam([P[i][0], y, P[i][1]], [p[0], y, p[1]], 0.02, '#c5393f', 0.036)), ...P.slice(0, -1).flatMap(([a, b]) => move(turn(tube(0.021, 0.021, 0.012, '#c5393f', 8), 'x', -90), a, y, b)), ...move(turn(slab([[-0.055, 0], [0.055, 0], [0, 0.1]], 0.022, '#c5393f'), 'y', 145), 0.285, y, 0.262), ...both(s => beam([s * 0.3, 0.16, 0], [s * 0.34, 0, 0.3], 0.035, WOOD)), ...beam([0, -0.3, 0], [0, -0.02, 0.84], 0.035, WOOD)];
    },
    // 큰 나무
    tree: () => tree(['#6f9a5c', '#7fa867', '#5f8a50'], 0.3),
    // 게르
    ger: () => [
      ...move(tube(0.54, 0.52, 0.025, '#a9bb83', 20), 0, 0, 0), ...move(tube(0.42, 0.42, 0.28, '#f4f0e6', 20), 0, 0, 0.025), ...move(loft([ring(0.45, -0.012, 20), ring(0.44, 0.02, 20), ring(0.28, 0.15, 20), ring(0.1, 0.235, 20)], '#e9e3d5'), 0, 0, 0.3), ...move(tube(0.11, 0.1, 0.035, '#c97a3a', 12), 0, 0, 0.53), ...move(tube(0.075, 0.07, 0.01, DARK, 12), 0, 0, 0.563), ...four(beam([0, 0, 0.575], [0.1, 0, 0.57], 0.014, '#c97a3a')), ...[0.09, 0.2].flatMap(z => move(tube(0.426, 0.426, 0.018, '#a77b52', 20), 0, 0, z)),
      ...row(10, i => turn(beam([0.445, 0, 0.32], [0.13, 0, 0.54], 0.012, '#a77b52'), 'z', i * 36 + 18)), ...move([...box(0.2, 0.05, 0.27, '#a5532f'), ...move(box(0.15, 0.056, 0.22, '#d9843f'), 0, 0, 0.015), ...both(s => move(box(0.05, 0.062, 0.08, '#eabf62'), s * 0.036, 0, 0.13)), ...both(s => move(box(0.05, 0.062, 0.06, '#eabf62'), s * 0.036, 0, 0.045)), ...move(box(0.24, 0.08, 0.03, '#a5532f'), 0, 0.01, 0.27)], 0, 0.42, 0.025), ...move(box(0.24, 0.12, 0.02, '#c4beb2'), 0, 0.5, 0.02), ...move(tube(0.026, 0.026, 0.2, '#5b6470', 8), -0.03, 0, 0.56), ...puff(-0.02, 0, 0.82, 0.04), ...puff(0.05, 0, 0.9, 0.055, '#e3e2e0'),
    ],
    // 사무라이 투구
    kabuto: () => [
      ...move(box(0.44, 0.4, 0.2, '#7a3f36'), 0, -0.03, 0), ...move(box(0.48, 0.44, 0.03, '#2f323a'), 0, -0.03, 0.2), ...four(beam([0.215, 0.195, 0], [0.215, 0.195, 0.2], 0.03, '#2f323a')).map(f => ({ ...f, p: f.p.map(p => [p[0], p[1] - 0.03, p[2]]) })), ...move(tube(0.06, 0.06, 0.2, '#2f323a', 8), 0, -0.04, 0.23),
      ...move([...row(4, i => loft([0, 1].map(k => Array.from({ length: 15 }, (_, j) => { const a = (j / 14 * 250 - 215) * RAD, r = (0.235 + (3 - i) * 0.026) + (k ? 0 : 0.032); return [Math.cos(a) * r * 1.05, Math.sin(a) * r, 0.045 + i * 0.045 + k * 0.045]; })), i % 2 ? '#2f323a' : '#a5403c', true)), ...loft([[0.235, 0.2], [0.24, 0.26], [0.215, 0.35], [0.15, 0.42], [0.06, 0.455], [0.01, 0.46]].map(([r, z]) => ring(r, z, 16).map(p => [p[0], p[1] * 1.05, p[2]])), '#33363f'), ...row(12, i => turn(row(4, k => { const Q = [[0.243, 0.24], [0.22, 0.35], [0.155, 0.42], [0.065, 0.457], [0.03, 0.465]]; return beam([Q[k][0], 0, Q[k][1]], [Q[k + 1][0], 0, Q[k + 1][1]], 0.01, '#5b6470'); }), 'z', i * 30 + 15)), ...move(tube(0.04, 0.03, 0.03, GOLD, 10), 0, 0, 0.455), ...loft([0, 1, 2, 3, 4, 5, 6].map(i => { const a = (25 + i * 21.7) * RAD, k = 1 + 0.32 * Math.sin(i / 6 * Math.PI); return [[Math.cos(a) * 0.235, Math.sin(a) * 0.245, 0.225], [Math.cos(a) * 0.235 * k, Math.sin(a) * 0.245 * k, 0.2], [Math.cos(a) * 0.235 * k, Math.sin(a) * 0.245 * k, 0.212], [Math.cos(a) * 0.235, Math.sin(a) * 0.245, 0.24]]; }), '#2f323a'),
        ...both(s => move(turn(box(0.07, 0.016, 0.13, '#a5403c'), 'y', s * 28), s * 0.27, 0.07, 0.17)), ...move(moon(0.27, 0.085, 0.016, '#e0b24a'), 0, 0, 0.55).map(f => ({ ...f, p: f.p.map(p => [p[0], p[1] + 0.262 - Math.abs(p[0]) * 0.12, p[2]]) })), ...move(tube(0.03, 0.03, 0.02, GOLD, 10), 0, 0.255, 0.27), ...beam([0, 0.25, 0.25], [0, 0.25, 0.3], 0.03, GOLD)], 0, -0.04, 0.24),
    ],
    // 석탑
    pagoda() {
      const S = '#efe3cd', T = '#c9b9a0', roof = (w, z, k) => move(loft([[w * 0.34, 0], [w * 0.5, 0.045], [w * 0.51, 0.08], [k, 0.13]].map(([r, h], j) => [[-r, -r], [0, -r], [r, -r], [r, 0], [r, r], [0, r], [-r, r], [-r, 0]].map(([x, y], i) => [x, y, h + ((j === 1 || j === 2) && i % 2 === 0 ? 0.022 : 0)])), T), 0, 0, z);
      return [...move(box(0.78, 0.78, 0.05, '#b9a98f'), 0, 0, 0), ...move(box(0.62, 0.62, 0.09, S), 0, 0, 0.05), ...move(box(0.67, 0.67, 0.03, T), 0, 0, 0.135), ...both(s => both(t => move(box(0.06, 0.06, 0.21, T), s * 0.18, t * 0.18, 0.16))), ...move(box(0.38, 0.38, 0.21, S), 0, 0, 0.16), ...move(box(0.13, 0.02, 0.14, '#a5937c'), 0, 0.19, 0.19), ...roof(0.6, 0.365, 0.17), ...move(box(0.3, 0.3, 0.13, S), 0, 0, 0.485), ...roof(0.49, 0.605, 0.135), ...move(box(0.235, 0.235, 0.11, S), 0, 0, 0.725), ...roof(0.39, 0.825, 0.07), ...move(tube(0.06, 0.075, 0.04, T, 10), 0, 0, 0.95), ...move(ball(0.052, S, 10, 6), 0, 0, 1.02), ...move(loft([ring(0.03, 0, 8), ring(0.01, 0.07, 8)], T), 0, 0, 1.06)];
    },
    // 접어 놓은 깃발
    foldedflag: () => [
      ...move(box(0.9, 0.52, 0.05, '#cfc7bd'), 0.02, 0, 0), ...move(tube(0.1, 0.07, 0.07, '#a9a3ab', 10), -0.3, 0, 0.05), ...beam([-0.3, 0, 0.1], [-0.3, 0, 1.08], 0.04, '#a9afc0'), ...move(ball(0.04, '#a9afc0', 8, 5), -0.3, 0, 1.1), ...beam([-0.27, 0.03, 0.3], [-0.27, 0.03, 1.02], 0.008, '#dcd8e0'), ...move(box(0.03, 0.06, 0.05, '#7f8499'), -0.27, 0.02, 0.28),
      ...move(box(0.44, 0.36, 0.26, '#b59f8d'), 0.18, 0, 0.05), ...move(box(0.5, 0.42, 0.045, '#8f7b70'), 0.18, 0, 0.3), ...row(4, i => move(box(0.4 - i * 0.012, 0.3 - i * 0.01, 0.042, i % 2 ? '#e9e2d6' : '#fffaf0'), 0.18 + (i % 2) * 0.006, 0, 0.345 + i * 0.042)), ...move(box(0.06, 0.31, 0.176, '#9fa7bd'), 0.18, 0, 0.343),
    ],
    // 오두막과 울타리
    huts() {
      const hut = (x, y, s, a) => move(turn(scale([...move(tube(0.2, 0.2, 0.22, '#c9a77c', 10), 0, 0, 0), ...row(10, i => turn(beam([0.2, 0, 0], [0.2, 0, 0.22], 0.02, '#8b623f'), 'z', i * 36)), ...move(loft([ring(0.29, 0, 12), ring(0.27, 0.05, 12), ring(0.15, 0.2, 12), ring(0.03, 0.3, 12), ring(0.045, 0.34, 12)], '#d3b268'), 0, 0, 0.18), ...[0.09, 0.19].flatMap(z => move(tube(0.245 - z * 0.62, 0.23 - z * 0.62, 0.02, '#b08f4b', 12), 0, 0, 0.18 + z)), ...move(box(0.1, 0.02, 0.16, DARK), 0, 0.195, 0)], s), 'z', a), x, y, 0.03);
      return [...move(tube(0.54, 0.52, 0.03, '#a9bb83', 20), 0, 0, 0), ...hut(-0.16, -0.1, 1.1, 10), ...hut(0.2, 0.05, 0.9, -15), ...row(24, i => i > 5 && i < 8 ? [] : turn(move([...tube(0.026, 0.024, 0.2, i % 2 ? '#9a6c43' : '#8b623f', 4), ...move(tube(0.024, 0.001, 0.05, '#d9b27c', 4), 0, 0, 0.2)], 0.47, 0, 0.03), 'z', i * 15)), ...[0.15].flatMap(z => row(12, i => i === 3 ? [] : beam([Math.cos(i * 30 * RAD) * 0.455, Math.sin(i * 30 * RAD) * 0.455, z], [Math.cos((i + 1) * 30 * RAD) * 0.455, Math.sin((i + 1) * 30 * RAD) * 0.455, z], 0.014, '#6f4a2c'))), ...move(row(5, i => turn(beam([0.02, 0, 0.01], [0.08, 0, 0.03], 0.022, '#7a5233'), 'z', i * 72)), 0.06, 0.26, 0.03), ...move(flame(0.1, 0.03), 0.06, 0.26, 0.04)];
    },
    // 향신료와 저울
    spices() {
      const sack = (x, y, r, h, c, dust) => move([...loft([[0.85, 0], [1.05, 0.25], [1, 0.6], [0.82, 0.88], [0.95, 1]].map(([k, z]) => ring(r * k, h * z, 12)), c), ...move(tube(r * 1.02, r * 0.98, 0.03, '#c2a67a', 12), 0, 0, h - 0.015), ...move(loft([ring(r * 0.9, 0, 12), ring(r * 0.55, 0.05, 12), ring(0.01, 0.08, 12)], dust), 0, 0, h + 0.01)], x, y);
      const pan = (x, z) => [...move(loft([ring(0.02, 0, 12), ring(0.09, 0.015, 12), ring(0.1, 0.04, 12)], GOLD), x, 0, z), ...row(3, i => { const a = i * 2.1 + 0.5; return beam([x + Math.cos(a) * 0.095, Math.sin(a) * 0.095, z + 0.04], [x, 0, z + 0.24], 0.006, '#8d6f35'); })];
      return [...sack(-0.27, -0.1, 0.15, 0.26, '#d3bc92', '#3f3a36'), ...sack(-0.05, 0.16, 0.15, 0.22, '#c9ae80', '#a5532f'), ...sack(-0.32, 0.24, 0.12, 0.17, '#d9c6a0', '#d99a3a'), ...move([...move(tube(0.13, 0.1, 0.03, '#8d6f35', 12), 0, 0, 0), ...beam([0, 0, 0.02], [0, 0, 0.62], 0.026, GOLD), ...move(ball(0.03, GOLD, 8, 5), 0, 0, 0.64), ...beam([-0.2, 0, 0.54], [0.2, 0, 0.6], 0.018, GOLD), ...pan(-0.2, 0.28), ...pan(0.2, 0.34), ...move(loft([ring(0.06, 0, 8), ring(0.01, 0.04, 8)], '#3f3a36'), -0.2, 0, 0.31), ...move(tube(0.03, 0.03, 0.05, '#8d6f35', 8), 0.2, 0, 0.36)], 0.26, -0.12), ...row(5, i => move(turn(turn(tube(0.022, 0.022, 0.2, i % 2 ? '#9a5b32' : '#b06d3c', 7), 'y', 90), 'z', 20 + i * 5), 0.16 + (i % 2) * 0.03, 0.27 + (i % 3) * 0.045, 0.022 + (i > 2 ? 0.04 : 0))), ...row(7, i => move(ball(0.014, '#3f3a36', 5, 3), 0.02 + i * 0.04, 0.4 - (i % 3) * 0.035, 0.014))];
    },
    // 체스판
    chess() {
      const W = '#f0e8d6', K = '#3b3f4a', lathe = (P, c) => loft(P.map(([r, z]) => ring(r, z, 9)), c), base = [[0.075, 0], [0.078, 0.025], [0.06, 0.045], [0.035, 0.07]];
      const king = c => [...lathe([...base, [0.026, 0.2], [0.05, 0.225], [0.03, 0.24], [0.045, 0.32], [0.02, 0.34], [0.001, 0.35]], c), ...beam([0, 0, 0.34], [0, 0, 0.42], 0.018, c), ...beam([-0.028, 0, 0.39], [0.028, 0, 0.39], 0.018, c)], pawn = c => scale([...lathe([...base, [0.024, 0.13], [0.042, 0.145], [0.02, 0.155]], c), ...move(ball(0.042, c, 8, 5), 0, 0, 0.185)], 0.9);
      const knight = (c, s) => turn([...lathe([...base, [0.03, 0.085]], c), ...hose([[0, 0, 0.08, 0.04, 0.045], [-0.015, 0, 0.16, 0.03, 0.05], [0, 0, 0.24, 0.028, 0.045], [0.04, 0, 0.265, 0.026, 0.035], [0.1, 0, 0.22, 0.018, 0.022]], c, 8), ...both(t => beam([-0.005, t * 0.015, 0.265], [-0.02, t * 0.018, 0.31], 0.018, c))], 'z', s);
      const at = (i, j) => [(i - 2.5) * 0.135, (j - 2.5) * 0.135, 0.07];
      return [...move(box(0.9, 0.9, 0.05, '#7a5233'), 0, 0, 0), ...move(box(0.81, 0.81, 0.016, '#8d6743'), 0, 0, 0.05), ...row(6, i => row(6, j => (i + j) % 2 ? move(box(0.135, 0.135, 0.02, '#e6d6b4'), ...at(i, j).slice(0, 2), 0.05) : [])), ...move(king(K), ...at(1, 3)), ...move(king(W), ...at(4, 2)), ...move(knight(K, -10), ...at(0, 4)), ...move(knight(W, 170), ...at(5, 1)), ...[[1, 1], [2, 4]].flatMap(p => move(pawn(K), ...at(...p))), ...[[4, 4], [3, 1], [5, 3]].flatMap(p => move(pawn(W), ...at(...p)))];
    },
    // 프로펠러 비행기
    airplane() {
      const S = '#c3cad0', D = '#8b95a1', wing = s => loft([[0.06, 0.13, 0.0], [0.34, 0.1, 0.03], [0.55, 0.055, 0.05]].map(([y, w, z]) => [[w * 0.9 + 0.02, s * y, z], [0, s * y, z + 0.016], [-w * 1.1 + 0.02, s * y, z], [0, s * y, z - 0.016]]), S);
      return [...beam([0, 0, 0], [0, 0, 0.4], 0.03, D), ...move(tube(0.16, 0.13, 0.03, STONE, 12), 0, 0, 0), ...turn(move(turn([...hose([[0.4, 0, 0, 0.075], [0.3, 0, 0, 0.095], [0.1, 0, 0.005, 0.09, 0.1], [-0.15, 0, 0.015, 0.065, 0.08], [-0.42, 0, 0.04, 0.025, 0.035]], S, 12), ...hose([[0.475, 0, 0, 0.004], [0.44, 0, 0, 0.03], [0.4, 0, 0, 0.035]], '#a5403c', 10), ...move(turn(tube(0.078, 0.078, 0.02, D, 12), 'y', 90), 0.385, 0, 0), ...both(s => move(wing(s), 0.1, 0, -0.03)), ...both(s => loft([[0.02, 0.06, 0.05], [0.2, 0.035, 0.055]].map(([y, w, z]) => [[-0.34 + w * 0.3, s * y, z], [-0.38, s * y, z + 0.01], [-0.4 - w * 0.4, s * y, z], [-0.38, s * y, z - 0.01]]), S)), ...slab([[-0.3, 0.06], [-0.43, 0.06], [-0.46, 0.2], [-0.4, 0.21]], 0.018, S), ...hose([[0.13, 0, 0.09, 0.03, 0.02], [0.05, 0, 0.12, 0.045, 0.045], [-0.06, 0, 0.1, 0.03, 0.03]], '#7fa6bd', 8), ...both(s => turn(box(0.014, 0.05, 0.21, DARK), 'x', s > 0 ? 25 : 205).map(f => ({ ...f, p: f.p.map(p => [p[0] + 0.445, p[1], p[2]]) }))), ...row(4, i => both(s => move(box(0.02, 0.02, 0.012, D), 0.33 - i * 0.03, s * 0.09, -0.005)))], 'x', 12), 0, 0, 0.5), 'y', -8)];
    },
    // 비둘기
    dove() {
      const W = '#f8f5ee', G = '#e3dfd6', wing = s => turn(row(6, i => move(turn(scale(loft([ring(0.02, 0, 6), ring(0.05, 0.12, 6), ring(0.045, 0.3, 6), ring(0.004, 0.4 - i * 0.03, 6)], i % 2 ? W : G), 1, 0.35, 1), 'y', -8 - i * 14), 0.05 - i * 0.045, 0, 0)), 'x', s * -30);
      return [...beam([0, 0, 0], [0, 0, 0.4], 0.024, '#a39b8e'), ...move(tube(0.18, 0.14, 0.035, STONE, 12), 0, 0, 0), ...move(turn([...hose([[-0.26, 0, -0.02, 0.05, 0.03], [-0.12, 0, 0, 0.1, 0.095], [0.06, 0, 0.02, 0.115, 0.115], [0.18, 0, 0.07, 0.085, 0.09], [0.26, 0, 0.14, 0.055, 0.06]], W, 10), ...move(ball(0.072, W, 10, 6), 0.29, 0, 0.18), ...hose([[0.35, 0, 0.18, 0.024], [0.41, 0, 0.16, 0.004]], '#e0a04a', 6), ...both(s => move(ball(0.011, DARK, 5, 4), 0.32, s * 0.056, 0.2)), ...row(5, i => turn(move(scale(loft([ring(0.02, 0, 6), ring(0.045, 0.14, 6), ring(0.02, 0.24, 6)], i % 2 ? G : W), 0.35, 1, 1), 0, 0, 0), 'x', (i - 2) * 16).map(f => ({ ...f, p: f.p.map(p => [-0.25 - p[2], p[1], -0.03 + p[0] * 0.5]) }))), ...both(s => move(wing(s), 0.05, s * 0.07, 0.07)), ...hose([[0.4, 0.0, 0.165, 0.008], [0.44, 0.08, 0.13, 0.007], [0.47, 0.17, 0.08, 0.005]], '#6f8a52', 5), ...row(6, i => move(turn(turn(scale(ball(0.045, i % 2 ? '#8fae6a' : '#7f9a5c', 6, 4), 1, 0.4, 0.25), 'z', i % 2 ? 20 : 120), 'y', 20), 0.42 + Math.floor(i / 2) * 0.02 + (i % 2 ? 0.035 : -0.02), 0.04 + Math.floor(i / 2) * 0.055, 0.14 - Math.floor(i / 2) * 0.03))], 'y', -14), -0.04, 0, 0.52)];
    },
    // 인공위성과 로켓
    sputnik: () => [
      ...move([...move(tube(0.15, 0.13, 0.03, '#77828e', 12), 0, 0, 0), ...four(beam([0.13, 0, 0.02], [0.07, 0, 0.16], 0.02, '#77828e')), ...loft([[0.05, 0.1], [0.085, 0.14], [0.085, 0.58], [0.07, 0.68], [0.045, 0.8], [0.001, 0.9]].map(([r, z]) => ring(r, z, 14)), '#f4f2ec'), ...[0.2, 0.5].flatMap(z => move(tube(0.088, 0.088, 0.03, '#b43d35', 14), 0, 0, z)), ...four(move(turn(slab([[0, 0], [0.09, -0.06], [0.09, 0.04], [0, 0.16]], 0.016, '#b43d35'), 'z', 0), 0.075, 0, 0.14)), ...move(turn(tube(0.03, 0.03, 0.01, '#5f8fb0', 10), 'x', -90), 0, 0.078, 0.62), ...move(tube(0.06, 0.04, 0.05, DARK, 10), 0, 0, 0.06)], -0.27, -0.06),
      ...beam([0.24, 0.06, 0], [0.24, 0.06, 0.45], 0.016, '#77828e'), ...move(tube(0.1, 0.08, 0.025, STONE, 10), 0.24, 0.06, 0), ...move(turn([...ball(0.135, '#d3d9de', 16, 10), ...tube(0.137, 0.137, 0.008, '#8b95a1', 16), ...both(s => both(t => hose([[0.02, s * 0.09, t * 0.07, 0.01], [-0.06, s * 0.14, t * 0.11, 0.009], [-0.46, s * 0.26, t * 0.18, 0.004]], '#aeb5bb', 5))), ...both(s => both(t => move(ball(0.02, '#8b95a1', 6, 4), 0.01, s * 0.1, t * 0.08)))], 'y', 62), 0.24, 0.06, 0.52),
    ],
    // 베를린 장벽
    berlin: () => WALL(false),
    // 낙타
    camel() {
      const C = '#cda46c', D = '#a9814c', leg = (x, y, f) => [...hose([[x, y, 0.42, 0.055, 0.05], [x + f, y, 0.25, 0.03], [x + f * 0.4, y, 0.05, 0.022]], C, 7), ...move(tube(0.038, 0.03, 0.04, D, 8), x + f * 0.5, y, 0)];
      return [...hose([[-0.33, 0, 0.5, 0.05], [-0.29, 0, 0.5, 0.11, 0.12], [-0.12, 0, 0.5, 0.135, 0.14], [0.08, 0, 0.5, 0.13, 0.135], [0.21, 0, 0.53, 0.09, 0.11], [0.26, 0, 0.55, 0.04]], C, 10), ...move(loft([ring(0.15, 0, 10), ring(0.11, 0.1, 10), ring(0.05, 0.17, 10), ring(0.01, 0.185, 10)], C), -0.05, 0, 0.58), ...hose([[0.2, 0, 0.53, 0.07, 0.09], [0.32, 0, 0.5, 0.055, 0.07], [0.41, 0, 0.6, 0.045, 0.055], [0.43, 0, 0.78, 0.038, 0.045], [0.44, 0, 0.86, 0.04, 0.045]], C, 8), ...hose([[0.4, 0, 0.88, 0.04, 0.045], [0.47, 0, 0.88, 0.046, 0.052], [0.56, 0, 0.83, 0.034, 0.036], [0.595, 0, 0.815, 0.03, 0.028]], C, 8), ...both(s => move(ball(0.018, C, 5, 4), 0.41, s * 0.045, 0.93)), ...both(s => move(ball(0.01, '#22242a', 5, 4), 0.49, s * 0.042, 0.895)), ...hose([[-0.32, 0, 0.55, 0.014], [-0.38, 0, 0.42, 0.012], [-0.38, 0, 0.3, 0.02]], D, 5),
        ...leg(0.15, 0.075, 0.015), ...leg(0.15, -0.075, 0.03), ...leg(-0.24, 0.08, -0.02), ...leg(-0.24, -0.08, 0.01), ...loft([-0.17, 0.08].map(x => Array.from({ length: 9 }, (_, k) => { const a = (k / 8 * 200 - 10) * RAD; return [x, Math.cos(a) * 0.155, 0.52 + Math.sin(a) * 0.175]; })), '#a5403c', true), ...both(s => [...move(turn(scale(ball(0.11, s > 0 ? '#d9c08f' : '#c9ae80', 9, 6), 1.2, 0.7, 0.9), 'x', s * -8), -0.05, s * 0.2, 0.5), ...beam([-0.1, s * 0.12, 0.66], [-0.1, s * 0.25, 0.44], 0.012, '#7a5233'), ...beam([0.01, s * 0.12, 0.66], [0.01, s * 0.25, 0.44], 0.012, '#7a5233')]), ...move(scale(ball(0.07, '#8d4a43', 9, 6), 1.5, 1, 0.7), -0.05, 0, 0.79), ...beam([0.56, 0.03, 0.83], [0.1, 0.12, 0.66], 0.008, '#7a5233')];
    },
    // 증기선
    steamer() {
      const at = [-0.56, -0.45, -0.1, 0.25, 0.46, 0.58], half = [0.06, 0.12, 0.14, 0.12, 0.06, 0.004], top = [0.26, 0.23, 0.21, 0.23, 0.27, 0.3], hull = at.map((x, i) => [[x * 0.93, -half[i] * 0.5, 0.02], [x * 0.93, half[i] * 0.5, 0.02], [x, half[i], top[i]], [x, -half[i], top[i]]]);
      return [...loft(hull, '#2f333d'), ...at.slice(1).flatMap((x, i) => both(s => beam([at[i], s * half[i], top[i]], [x, s * half[i + 1], top[i + 1]], 0.018, '#e6dcc2'))), ...move(box(0.74, 0.2, 0.015, '#b98d5f'), -0.04, 0, 0.215), ...both(s => [...move(wheel(0.15, 0.06, '#b43d35', '#d9665a', '#e6dcc2', 12), -0.03, s * 0.19, 0.19), ...row(12, i => { const a = i * 30 * RAD; return move(box(0.05, 0.062, 0.014, '#8e2f2c'), -0.03 + Math.cos(a) * 0.14, s * 0.19, 0.183 + Math.sin(a) * 0.14); }), ...row(8, i => { const q = k => { const a = k / 8 * Math.PI; return [-0.03 + Math.cos(a) * 0.175, s * 0.19, 0.19 + Math.sin(a) * 0.175]; }; return beam(q(i), q(i + 1), 0.09, '#f1ead8', 0.014); })]), ...move(box(0.34, 0.16, 0.09, '#f1ead8'), -0.04, 0, 0.22), ...row(5, i => both(s => move(box(0.03, 0.006, 0.035, '#5f7f95'), -0.18 + i * 0.07, s * 0.081, 0.25))), ...move(box(0.1, 0.12, 0.07, '#f1ead8'), 0.06, 0, 0.31), ...move(tube(0.05, 0.045, 0.3, '#2b2d33', 12), -0.07, 0, 0.3), ...move(tube(0.056, 0.056, 0.03, '#b43d35', 12), -0.07, 0, 0.53), ...both(s => beam([s * 0.34, 0, 0.2], [s * 0.34 - 0.01, 0, 0.78], 0.018, '#8b623f')), ...both(s => beam([s * 0.34, -0.1, 0.62], [s * 0.34, 0.1, 0.62], 0.012, '#8b623f')), ...beam([0.33, 0, 0.76], [0.56, 0, 0.3], 0.006, '#7a5233'), ...beam([-0.35, 0, 0.76], [-0.54, 0, 0.27], 0.006, '#7a5233'), ...puff(-0.1, 0, 0.66, 0.05), ...puff(-0.18, 0.01, 0.74, 0.065, '#cfcfcd'), ...puff(-0.28, 0, 0.83, 0.08, '#e3e2e0')];
    },
    // 일본 성
    jcastle() {
      const roof = (w, d, h, z, k) => move(tiles(w, d, h, '#6a737d', k, '#8f979f'), 0, 0, z), body = (w, d, h, z) => [...move(box(w, d, h, '#f4f1ea'), 0, 0, z), ...row(4, (i, t) => both(s => move(box(0.035, 0.008, h * 0.45, '#5b6470'), (t - 0.5) * w * 0.72, s * d / 2, z + h * 0.4))), ...both(s => both(t => move(box(0.008, 0.035, h * 0.45, '#5b6470'), s * w / 2, t * d * 0.2, z + h * 0.4)))];
      return [...loft([[0.47, 0.4, 0], [0.4, 0.33, 0.13], [0.35, 0.28, 0.25]].map(([w, d, z]) => [[-w, -d, z], [w, -d, z], [w, d, z], [-w, d, z]]), '#a39b8e'), ...[0.06, 0.13, 0.19].flatMap((z, i) => both(s => beam([-0.43 + i * 0.03, s * (0.368 - i * 0.032), z], [0.43 - i * 0.03, s * (0.368 - i * 0.032), z], 0.008, '#8b8377'))), ...body(0.6, 0.46, 0.13, 0.25), ...roof(0.78, 0.64, 0.12, 0.4, 0.72), ...body(0.44, 0.34, 0.12, 0.46), ...roof(0.6, 0.49, 0.11, 0.6, 0.68), ...both(s => move(turn(slab([[-0.11, 0], [0.11, 0], [0, 0.1]], 0.05, '#f4f1ea'), 'z', 0), 0, s * 0.19, 0.6)), ...body(0.3, 0.23, 0.11, 0.66), ...roof(0.46, 0.38, 0.17, 0.79, 0.5), ...both(s => hose([[s * 0.1, 0, 0.965, 0.014], [s * 0.125, 0, 0.995, 0.012], [s * 0.115, 0, 1.04, 0.003]], GOLD, 5))];
    },
    // 둥근 불탑
    stupa: () => [
      ...move(box(0.9, 0.9, 0.05, '#cfc8ba'), 0, 0, 0), ...move(tube(0.42, 0.42, 0.09, '#e6e1d6', 20), 0, 0, 0.05), ...row(12, i => turn(beam([0.425, 0, 0.14], [0.425, 0, 0.22], 0.03, '#d8d2c5'), 'z', i * 30 + 15)), ...[0.19].flatMap(z => loft([ring(0.435, z, 20), ring(0.435, z + 0.035, 20)].map(l => [...l, l[0]]), '#d8d2c5', true)), ...move(loft([[0.33, 0], [0.345, 0.06], [0.32, 0.18], [0.24, 0.29], [0.12, 0.355], [0.02, 0.365]].map(([r, z]) => ring(r, z, 18)), '#f4f1e8'), 0, 0, 0.14),
      ...move(box(0.17, 0.17, 0.09, '#e6e1d6'), 0, 0, 0.49), ...move(box(0.2, 0.2, 0.02, '#cfc8ba'), 0, 0, 0.58), ...beam([0, 0, 0.58], [0, 0, 0.9], 0.022, GOLD), ...[[0.65, 0.13], [0.73, 0.1], [0.81, 0.07]].flatMap(([z, r]) => move(tube(r, r * 0.72, 0.034, GOLD, 12), 0, 0, z)), ...move(ball(0.018, GOLD, 7, 4), 0, 0, 0.91),
      ...four([...both(s => beam([s * 0.07, 0.45, 0.05], [s * 0.07, 0.45, 0.4], 0.03, '#e6e1d6')), ...[0.29, 0.39].flatMap((z, i) => [...beam([-0.15, 0.45, z], [0.15, 0.45, z], 0.036, '#f4f1e8'), ...both(s => move(ball(0.026, '#d8d2c5', 6, 4), s * 0.155, 0.45, z))])]), ...move(steps(0.13, 0.12, 0.09, 3, '#e6e1d6', '#cfc8ba'), 0, 0.5, 0.05),
    ],
    // 물레
    spinning: () => [
      ...move(box(0.84, 0.3, 0.05, '#9a6c43'), 0, 0, 0.1), ...both(s => both(t => beam([s * 0.36, t * 0.1, 0], [s * 0.34, t * 0.09, 0.11], 0.045, '#7a5233'))), ...both(s => beam([-0.18, s * 0.075, 0.14], [-0.18, s * 0.06, 0.5], 0.04, '#7a5233')), ...move(wheel(0.33, 0.045, '#a77b52', '#8d6743', '#7a5233', 12), -0.18, 0, 0.48), ...beam([-0.18, 0.05, 0.48], [-0.18, 0.15, 0.48], 0.022, '#5f4229'), ...beam([-0.18, 0.14, 0.48], [-0.1, 0.14, 0.4], 0.022, '#5f4229'), ...move(ball(0.026, '#c9a77c', 7, 4), -0.1, 0.16, 0.4),
      ...both(s => beam([0.3, s * 0.07, 0.14], [0.3, s * 0.07, 0.36], 0.035, '#7a5233')), ...hose([[0.3, -0.16, 0.34, 0.01], [0.3, 0.2, 0.34, 0.01]], IRON, 6), ...hose([[0.3, -0.05, 0.34, 0.012], [0.3, -0.02, 0.34, 0.04], [0.3, 0.02, 0.34, 0.04], [0.3, 0.05, 0.34, 0.012]], '#f6f1e6', 10), ...both(s => beam([-0.16, s * 0.012, 0.48 + s * 0.32], [0.3, s * 0.012, 0.34 + s * 0.035], 0.007, '#f6f1e6')), ...beam([0.3, 0.19, 0.34], [0.12, 0.32, 0.14], 0.007, '#f6f1e6'),
      ...move(ball(0.085, '#f6f1e6', 9, 6), 0.1, 0.34, 0.085), ...row(3, i => hose(row(9, k => { const a = k * 40 * RAD, b = i * 1.05; return [[0.1 + Math.cos(a) * Math.cos(b) * 0.087, 0.34 + Math.cos(a) * Math.sin(b) * 0.087, 0.085 + Math.sin(a) * 0.087, 0.006]]; }), '#dcd3c0', 4)), ...move(ball(0.065, '#e9dcc4', 8, 5), -0.12, 0.36, 0.065), ...move(ball(0.055, '#f6f1e6', 8, 5), 0.28, 0.36, 0.055),
    ],
    // 포장마차와 사금
    wagon() {
      const big = (x, y, r) => move(wheel(r, 0.04, '#7a5233', '#a77b52', '#5f4229', 8), x, y, r), hoop = x => Array.from({ length: 9 }, (_, k) => { const a = k / 8 * Math.PI; return [x + (x - 0.02) * 0.16 * Math.sin(a), Math.cos(a) * 0.2, 0.34 + Math.sin(a) * 0.34]; });
      return scale([...both(s => [...big(-0.26, s * 0.2, 0.17), ...big(0.27, s * 0.2, 0.14)]), ...beam([-0.26, -0.2, 0.17], [-0.26, 0.2, 0.17], 0.03, '#5f4229'), ...beam([0.27, -0.2, 0.14], [0.27, 0.2, 0.14], 0.03, '#5f4229'), ...loft([[-0.4, 0.15, 0.2, 0.36], [0, 0.15, 0.17, 0.33], [0.4, 0.15, 0.2, 0.36]].map(([x, y, a, b]) => [[x, -y * 0.85, a], [x, y * 0.85, a], [x * 1.05, y, b], [x * 1.05, -y, b]]), '#5c9ac4'), ...loft([-0.38, -0.2, 0, 0.2, 0.38].map(hoop), '#f4f0e6', true), ...[-0.38, 0, 0.38].flatMap(x => { const h = hoop(x); return h.slice(1).flatMap((p, i) => beam(h[i], p, 0.03, '#d9c39a')); }), ...move(box(0.1, 0.26, 0.02, '#7a5233'), 0.43, 0, 0.37), ...beam([0.4, 0, 0.18], [0.62, 0, 0.06], 0.026, '#7a5233')], 0.9, 1, 1).map(f => ({ ...f, p: f.p.map(p => [p[0] - 0.04, p[1] - 0.14, p[2]]) })).concat(
        move(turn([...loft([ring(0.08, 0, 16), ring(0.16, 0.05, 16), ring(0.165, 0.055, 16)], '#8d97b5'), ...move(tube(0.14, 0.14, 0.004, '#6fa5c0', 16), 0, 0, 0.042), ...row(7, i => move(ball(0.026 + (i % 3) * 0.006, i % 2 ? '#e3b851' : '#d49c32', 5, 3), Math.cos(i * 2.4) * 0.018 * i * 0.7, Math.sin(i * 2.4) * 0.018 * i * 0.7, 0.05))], 'x', -12), 0.16, 0.33, 0.01), ...row(4, i => move(ball(0.03 + (i % 2) * 0.008, '#dcae45', 5, 3), -0.16 + i * 0.05, 0.36 + (i % 2) * 0.04, 0.015)));
    },
    // 옛 전화기
    phone: () => [
      ...move(box(0.66, 0.46, 0.2, '#b9693a'), 0, 0, 0.03), ...move(box(0.74, 0.54, 0.05, '#8a4a2c'), 0, 0, 0), ...move(box(0.7, 0.5, 0.04, '#8a4a2c'), 0, 0, 0.22), ...beam([0.33, 0.02, 0.13], [0.43, 0.02, 0.13], 0.024, GOLD), ...beam([0.43, 0.02, 0.13], [0.43, 0.02, 0.24], 0.024, GOLD), ...move(ball(0.035, '#35365a', 8, 5), 0.43, 0.02, 0.25), ...move(box(0.16, 0.02, 0.08, GOLD), 0, 0.235, 0.09),
      ...move(tube(0.16, 0.13, 0.04, '#35365a', 16), 0, 0, 0.26), ...move(loft([ring(0.06, 0, 12), ring(0.04, 0.06, 12), ring(0.04, 0.42, 12), ring(0.055, 0.46, 12)], '#45476e'), 0, 0, 0.3), ...[0.34, 0.6].flatMap(z => move(tube(0.052, 0.052, 0.03, GOLD, 12), 0, 0, z)), ...move(ball(0.07, '#45476e', 10, 6), 0, 0, 0.78), ...move(turn(loft([ring(0.05, 0, 16), ring(0.06, 0.08, 16), ring(0.14, 0.19, 16), ring(0.155, 0.21, 16)], '#35365a'), 'x', -78), 0, 0.03, 0.79), ...move(turn(tube(0.115, 0.115, 0.012, GOLD, 16), 'x', -78), 0, 0.235, 0.835),
      ...beam([0, 0, 0.66], [-0.22, 0, 0.7], 0.028, GOLD), ...move(loft([ring(0.085, 0, 12), ring(0.08, 0.04, 12), ring(0.045, 0.09, 12), ring(0.042, 0.24, 12), ring(0.06, 0.28, 12), ring(0.05, 0.31, 12)], '#35365a'), -0.24, 0, 0.46), ...hose([[-0.24, 0, 0.78, 0.014], [-0.36, 0.02, 0.72, 0.014], [-0.42, 0.04, 0.5, 0.014], [-0.38, 0.05, 0.3, 0.014], [-0.3, 0.05, 0.24, 0.014]], '#c8453f', 5),
    ],
    // 첨성대
    cheomseong() {
      const P = [[0.25, 0.1], [0.245, 0.2], [0.232, 0.32], [0.212, 0.44], [0.19, 0.56], [0.172, 0.68], [0.166, 0.76], [0.168, 0.84]], S = ['#cfc9bd', '#c4beb2'];
      return [...move(box(0.66, 0.66, 0.05, '#b5ada0'), 0, 0, 0), ...move(box(0.58, 0.58, 0.05, '#c4beb2'), 0, 0, 0.05), ...row(22, i => { const z = 0.1 + i * 0.034, r = h => { const k = Math.max(1, P.findIndex(p => p[1] >= h - 1e-9)), [a, b] = [P[k - 1], P[k] || P[7]]; return a[0] + (b[0] - a[0]) * Math.min(1, (h - a[1]) / (b[1] - a[1] || 1)); }; return loft([ring(r(z), z + 0.002, 18, i % 2 * 0.17), ring(r(z + 0.032), z + 0.032, 18, i % 2 * 0.17)], S[i % 2]); }), ...move(box(0.1, 0.02, 0.1, DARK), 0, 0.195, 0.46), ...both(s => beam([s * 0.055, 0.2, 0.455], [s * 0.055, 0.195, 0.565], 0.016, '#b5ada0')), ...[0.455, 0.565].flatMap(z => beam([-0.062, 0.2, z], [0.062, 0.2, z], 0.016, '#b5ada0')), ...[0.85, 0.9].flatMap((z, i) => [...both(s => i ? beam([-0.19, s * 0.15, z], [0.19, s * 0.15, z], 0.05, '#c4beb2') : beam([s * 0.15, -0.19, z], [s * 0.15, 0.19, z], 0.05, '#cfc9bd')), ...both(s => i ? beam([s * 0.15, -0.125, z], [s * 0.15, 0.125, z], 0.05, '#c4beb2') : beam([-0.125, s * 0.15, z], [0.125, s * 0.15, z], 0.05, '#cfc9bd'))]), ...row(5, i => turn(beam([0.36, 0, 0], [0.38, 0, 0.07], 0.02, '#7d9a6b'), 'z', i * 72 + 30))];
    },
    // 고려청자
    celadon() {
      const C = '#8fb5a0', P = [[0.13, 0.06], [0.125, 0.1], [0.115, 0.2], [0.13, 0.34], [0.17, 0.48], [0.225, 0.61], [0.25, 0.71], [0.235, 0.79], [0.17, 0.85], [0.08, 0.88], [0.055, 0.9], [0.058, 0.935], [0.078, 0.95], [0.05, 0.952]], at = z => { const k = Math.max(1, P.findIndex(p => p[1] >= z)), [a, b] = [P[k - 1], P[k]]; return a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]); };
      const ringAt = (z, c, t = 0.008) => loft([ring(at(z) + 0.003, z, 20), ring(at(z + t) + 0.003, z + t, 20)].map(l => [...l, l[0]]), c, true), put = (f, a, z) => turn(move(f, 0, at(z) + 0.004, z), 'z', a), dot = (r, c) => turn(tube(r, r, 0.004, c, 12), 'x', -90);
      const crane = [...beam([-0.03, 0.006, 0], [0.03, 0.006, 0.012], 0.008, '#f6f3ea', 0.016), ...beam([0.0, 0.006, 0.006], [-0.02, 0.006, 0.04], 0.008, '#f6f3ea', 0.014), ...beam([0.03, 0.006, 0.012], [0.048, 0.006, 0.03], 0.006, '#f6f3ea', 0.007)];
      return [...move(box(0.44, 0.44, 0.03, '#7a5233'), 0, 0, 0), ...move(box(0.38, 0.38, 0.03, '#8d6743'), 0, 0, 0.03), ...loft(P.map(([r, z]) => ring(r, z, 20)), C), ...move(tube(0.045, 0.045, 0.002, DARK, 12), 0, 0, 0.952), ...[0.12, 0.15, 0.82].flatMap(z => ringAt(z, '#6f9a85')), ...row(10, i => put(slab([[-0.022, -0.03], [0.022, -0.03], [0, 0.035]], 0.006, '#6f9a85'), i * 36, 0.2)), ...[0.42, 0.62].flatMap((z, j) => row(j ? 6 : 4, i => { const a = i * (j ? 60 : 90) + j * 30; return [...put(dot(0.062, '#f1efe4'), a, z), ...put(move(dot(0.05, '#7da892'), 0, 0.004, 0), a, z), ...put(move(crane, 0, 0.004, -0.014), a, z)]; }))];
    },
    // 대장경판
    blocks: () => [
      ...move(box(0.98, 0.62, 0.05, '#8a5232'), 0, 0, 0), ...both(s => both(t => beam([s * 0.44, -0.12 + t * 0.14, 0.04], [s * 0.44, -0.12 + t * 0.14, 0.86], 0.055, '#b9773f'))), ...[0.1, 0.84].flatMap(z => both(t => beam([-0.47, -0.12 + t * 0.14, z], [0.47, -0.12 + t * 0.14, z], 0.05, '#b9773f'))), ...both(s => beam([s * 0.44, -0.26, 0.84], [s * 0.44, 0.02, 0.84], 0.05, '#b9773f')),
      ...row(6, i => { const x = -0.34 + i * 0.136, o = i === 3 ? 0.1 : 0; return [...move(box(0.07, 0.34, 0.46, '#5a4a52'), x, -0.1 + o, 0.2), ...[0.13, 0.64].flatMap(z => move(box(0.105, 0.38, 0.085, '#8a6a4a'), x, -0.1 + o, z))]; }),
      ...move(turn([...move(box(0.52, 0.045, 0.2, '#5a4a52'), 0, 0, 0), ...both(s => move(box(0.07, 0.085, 0.25, '#c99a5c'), s * 0.28, 0, -0.025)), ...row(7, i => row(3, j => move(box(0.032, 0.012, 0.03, '#d9c9b0', 0.001), -0.2 + i * 0.066, 0.026, 0.03 + j * 0.055)))], 'x', 24), 0.04, 0.24, 0.07),
    ],
    // 손도장 글씨
    handprint() {
      const ink = (x, z, w, h) => move(scale(turn(tube(1, 1, 0.006, '#2b2d33', 10), 'x', -90), w, 1, h), x, 0.008, z), finger = (x, z, a, l) => move(turn(ink(0, l / 2, 0.019, l / 2), 'y', a), x, 0, z);
      const sheet = [...move(box(0.46, 0.012, 0.74, '#fbf8ef'), 0, 0, 0.08), ...both(s => move(box(0.03, 0.014, 0.74, '#c9b88f'), s * 0.235, 0, 0.08)), ...[0.07, 0.82].flatMap(z => [...move(turn(tube(0.032, 0.032, 0.54, '#8d6743', 10), 'y', 90), -0.27, 0, z), ...both(s => move(ball(0.038, '#5f4229', 8, 5), s * 0.28, 0, z))]), ...row(2, j => row(4, i => beam([0.14 + j * 0.05, 0.01, 0.72 - i * 0.07], [0.14 + j * 0.05, 0.01, 0.68 - i * 0.07], 0.006, '#4d4a46', 0.024))),
        ...ink(-0.05, 0.3, 0.085, 0.09), ...finger(-0.1, 0.36, -12, 0.15), ...finger(-0.065, 0.375, -3, 0.18), ...finger(-0.025, 0.375, 5, 0.16), ...finger(0.01, 0.35, 16, 0.085), ...finger(0.02, 0.26, 52, 0.12)]; // 넷째 손가락(약손가락)이 짧다
      return [...move(turn(sheet, 'x', 12), 0, 0.06, 0.04), ...both(s => [...beam([s * 0.2, 0.1, 0.02], [s * 0.2, -0.13, 0.94], 0.03, '#7a5233'), ...beam([s * 0.2, -0.34, 0.01], [s * 0.2, -0.13, 0.9], 0.03, '#7a5233')]), ...beam([-0.24, 0.12, 0.05], [0.24, 0.12, 0.05], 0.04, '#7a5233'), ...beam([-0.24, -0.14, 0.92], [0.24, -0.14, 0.92], 0.03, '#7a5233')];
    },
    // 회중시계
    watch: () => [
      ...move(box(0.84, 0.34, 0.05, '#8d8296'), 0.02, -0.02, 0), ...move(slab([[-0.09, 0], [0.09, 0], [0.05, 0.12], [-0.05, 0.12]], 0.16, '#a79db0'), -0.14, -0.02, 0.05), ...move(slab([[-0.07, 0], [0.07, 0], [0.04, 0.12], [-0.04, 0.12]], 0.14, '#a79db0'), 0.3, 0.02, 0.05),
      ...move(turn([...move(turn(tube(0.27, 0.27, 0.09, '#c3cad8', 24), 'x', -90), 0, -0.045, 0), ...move(turn(tube(0.22, 0.22, 0.012, '#fffdf6', 24), 'x', -90), 0, 0.045, 0), ...row(12, i => { const a = i * 30 * RAD, l = i % 3 ? 0.02 : 0.045; return beam([Math.cos(a) * (0.198 - l), 0.062, Math.sin(a) * (0.198 - l)], [Math.cos(a) * 0.198, 0.062, Math.sin(a) * 0.198], 0.018, '#35365a', 0.01); }), ...beam([0, 0.07, 0], [-0.085, 0.07, 0.065], 0.03, '#35365a', 0.01), ...beam([0, 0.07, 0], [0.08, 0.07, 0.125], 0.022, '#35365a', 0.01), ...move(ball(0.026, '#35365a', 8, 5), 0, 0.068, 0), ...move(tube(0.045, 0.045, 0.07, '#a3acc0', 10), 0, 0, 0.26), ...row(10, i => { const p = k => [Math.cos(k * 36 * RAD) * 0.065, 0, 0.385 + Math.sin(k * 36 * RAD) * 0.065]; return beam(p(i), p(i + 1), 0.024, '#c3cad8'); })], 'x', 6), -0.14, 0, 0.42),
      ...move(turn([...turn(tube(0.24, 0.24, 0.03, '#c3cad8', 24), 'x', -90), ...move(turn(tube(0.195, 0.195, 0.01, '#e6ebf4', 24), 'x', -90), 0, 0.028, 0)], 'z', -32), 0.32, 0.06, 0.4), ...beam([0.13, 0.0, 0.34], [0.13, 0.0, 0.48], 0.04, '#a3acc0'),
      ...[[-0.14, -0.02, 0.86], [-0.3, -0.06, 0.8], [-0.42, -0.06, 0.62], [-0.46, -0.02, 0.4], [-0.47, 0.06, 0.18], [-0.44, 0.17, 0.03], [-0.34, 0.28, 0.03], [-0.2, 0.34, 0.03], [-0.06, 0.35, 0.03], [0.06, 0.3, 0.03]].flatMap((p, i, l) => i ? beam(l[i - 1], p, i % 2 ? 0.05 : 0.024, '#a3acc0', i % 2 ? 0.024 : 0.05) : []),
    ],
    // 휴전선 철조망
    dmz: () => [
      ...move(tube(0.55, 0.53, 0.03, '#a9c98f', 22), 0, 0, 0), ...[-0.44, 0, 0.44].flatMap(x => [...beam([x, -0.14, 0.02], [x, -0.14, 0.62], 0.05, '#7f8aa8'), ...beam([x, -0.14, 0.6], [x, -0.02, 0.74], 0.04, '#7f8aa8')]), ...[0.16, 0.32, 0.48].flatMap(z => [...beam([-0.46, -0.14, z], [0.46, -0.14, z], 0.018, '#6d7390'), ...[-0.33, -0.22, -0.11, 0.11, 0.22, 0.33].flatMap(x => both(s => beam([x - 0.025, -0.14, z - s * 0.025], [x + 0.025, -0.14, z + s * 0.025], 0.008, '#6d7390')))]),
      ...hose(Array.from({ length: 64 }, (_, i) => { const a = i / 63 * 2 * Math.PI * 7; return [-0.46 + 0.92 * i / 63, -0.06 + Math.cos(a) * 0.1, 0.76 + Math.sin(a) * 0.1, 0.014]; }), '#6d7390', 4),
      ...beam([0.24, 0.2, 0.02], [0.24, 0.2, 0.36], 0.05, '#a77b52'), ...move(slab([[-0.17, 0], [0.13, 0], [0.2, 0.08], [0.13, 0.16], [-0.17, 0.16]], 0.04, '#c99a68'), 0.24, 0.225, 0.26), ...[[-0.34, 0.16, '#f6d98a'], [-0.14, 0.32, '#ffffff'], [-0.06, 0.1, '#f2a7b5'], [0.05, 0.42, '#f6d98a']].flatMap(([x, y, c]) => [...beam([x, y, 0.03], [x, y, 0.12], 0.014, '#6f9a5c'), ...move(ball(0.045, c, 7, 4), x, y, 0.13)]),
    ],
    // 축구공
    soccer() {
      const V = []; const g = (1 + Math.sqrt(5)) / 2; for (const a of [-1, 1]) for (const b of [-g, g]) V.push([0, a, b], [a, b, 0], [b, 0, a]);
      const R = 0.25, unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, N = V.map(unit);
      const patch = n => { const s = unit(Math.abs(n[2]) < 0.9 ? [-n[1], n[0], 0] : [1, 0, 0]), t = cross(n, s), near = N.filter(m => dot3(m, n) > 0.3 && dot3(m, n) < 0.99).map(m => Math.atan2(dot3(m, t), dot3(m, s))).sort((a, b) => a - b), at = (a, k, r) => unit([0, 1, 2].map(i => n[i] + (s[i] * Math.cos(a) + t[i] * Math.sin(a)) * k)).map(x => x * r); return loft([near.map(a => at(a, 0.36, R * 0.97)), near.map(a => at(a, 0.36, R * 1.012)), near.map(a => at(a, 0.15, R * 1.03))], '#35365a'); };
      return [...move(tube(0.56, 0.54, 0.03, '#8ccf6a', 24), 0, 0, 0), ...move([...ball(R, '#ffffff', 18, 12), ...N.flatMap(patch)], 0.08, 0.16, R + 0.03), ...both(s => beam([s * 0.42, -0.24, 0.03], [s * 0.42, -0.24, 0.62], 0.045, '#ffffff')), ...beam([-0.44, -0.24, 0.62], [0.44, -0.24, 0.62], 0.045, '#ffffff'), ...both(s => beam([s * 0.42, -0.25, 0.6], [s * 0.38, -0.44, 0.04], 0.026, '#ffffff')), ...row(6, i => beam([-0.35 + i * 0.14, -0.25, 0.6], [-0.33 + i * 0.13, -0.43, 0.05], 0.01, '#c9d6ea')), ...row(3, i => beam([-0.41, -0.3 - i * 0.05, 0.47 - i * 0.14], [0.41, -0.3 - i * 0.05, 0.47 - i * 0.14], 0.01, '#c9d6ea'))];
    },
    // 종이학
    cranes() {
      const bird = (c, d) => { const t = (k, ...p) => ({ c: k, p }), wing = s => [t(c, [-0.09, 0, 0.03], [0.09, 0, 0.03], [0.05, s * 0.27, 0.19]), t(d, [-0.09, 0, 0.03], [0.05, s * 0.27, 0.19], [-0.07, s * 0.15, 0.1])]; return [...loft([[[-0.1, 0, 0], [0, -0.05, 0.02], [0.1, 0, 0], [0, 0.05, 0.02]], [[-0.1, 0, 0.03], [0, -0.055, 0.045], [0.1, 0, 0.03], [0, 0.055, 0.045]], [[-0.01, 0, 0.14], [0, -0.005, 0.14], [0.01, 0, 0.14], [0, 0.005, 0.14]]], d), ...wing(1), ...wing(-1), ...loft([[[0.05, -0.02, 0.02], [0.05, 0.02, 0.02], [0.1, 0, 0.0]], [[0.21, -0.008, 0.22], [0.21, 0.008, 0.22], [0.235, 0, 0.21]]], c), ...loft([[[0.205, -0.01, 0.21], [0.205, 0.01, 0.21], [0.215, 0, 0.235]], [[0.3, -0.002, 0.165], [0.3, 0.002, 0.165], [0.3, 0, 0.17]]], d), ...loft([[[-0.05, -0.02, 0.02], [-0.05, 0.02, 0.02], [-0.1, 0, 0.0]], [[-0.27, -0.003, 0.25], [-0.27, 0.003, 0.25], [-0.28, 0, 0.245]]], c)]; };
      return [...move(tube(0.34, 0.3, 0.06, '#cdbfa8', 14), 0, 0, 0), ...move(tube(0.24, 0.2, 0.06, '#e3d6c0', 14), 0, 0, 0.06), ...beam([-0.02, 0, 0.11], [-0.02, 0, 0.42], 0.03, '#a77b52'), ...move(turn(scale(bird('#fffaf3', '#f2b3bd'), 1.75), 'y', -6), -0.02, 0, 0.4), ...move(turn(scale(bird('#bfe0f2', '#8fc0df'), 0.72), 'z', 35), 0.27, 0.3, 0.06), ...move(turn(scale(bird('#fbe6a6', '#ecc878'), 0.72), 'z', 150), -0.3, 0.3, 0.06)];
    },
    // 콜로세움
    colosseum() {
      const A = 18, R = 0.47, E = 0.84, H = [0.05, 0.25, 0.45, 0.62], C = ['#f3d9a4', '#e8c98d'], at = (k, r, z) => { const a = k / A * 2 * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r * E, z]; }, low = k => { const a = ((k + 0.5) / A * 360 + 330) % 360; return a < 110 ? 2 : 3; };
      return [...scale(tube(0.54, 0.54, 0.05, '#dcc08a', 28), 1, E + 0.03, 1), ...row(A, k => row(low(k), f => { const r = R - f * 0.012, z0 = H[f], z1 = H[f + 1], out = loft([[at(k, r - 0.07, z0), at(k, r, z0), at(k + 1, r, z0), at(k + 1, r - 0.07, z0)], [at(k, r - 0.07, z1), at(k, r, z1), at(k + 1, r, z1), at(k + 1, r - 0.07, z1)]], C[0]); const a = (k + 0.5) / A * 2 * Math.PI, hole = turn(slab([[-0.045, 0.015], [0.045, 0.015], [0.045, 0.1], [0, 0.145], [-0.045, 0.1]], 0.012, '#8a5f3c'), 'z', -90); const face = f2 => f2.map(g => ({ ...g, p: g.p.map(([x, y, z]) => { const rr = r + 0.004 + x * 1, X = Math.cos(a) * rr - Math.sin(a) * y, Y = (Math.sin(a) * rr + Math.cos(a) * y) * E; return [X, Y, z + z0]; }) })); return [...out, ...face(hole)]; })),
        ...[1, 2].flatMap(f => row(A, k => low(k) > f - 1 ? beam(at(k, R + 0.006 - f * 0.012, H[f]), at(k + 1, R + 0.006 - f * 0.012, H[f]), 0.03, C[1], 0.03) : [])), ...row(A, k => low(k) === 3 ? beam(at(k, R - 0.02, H[3]), at(k + 1, R - 0.02, H[3]), 0.05, C[1], 0.035) : []), ...row(3, i => loft([0, 1].map(s => Array.from({ length: 18 }, (_, k) => at(k, 0.4 - i * 0.055 - s * 0.055, 0.33 - i * 0.07))).concat([Array.from({ length: 18 }, (_, k) => at(k, 0.4 - i * 0.055 - 0.055, 0.33 - (i + 1) * 0.07))]).map(l => [...l, l[0]]), i % 2 ? '#e8c98d' : '#f7e3b8', true)), ...move(scale(tube(0.185, 0.185, 0.01, '#f2c879', 24), 1, E, 1), 0, 0, 0.05)];
    },
    // 화산
    volcano: () => [
      ...move(tube(0.56, 0.54, 0.03, '#9ccf78', 24), 0, 0, 0), ...move(loft([[0.42, 0], [0.34, 0.1], [0.24, 0.26], [0.16, 0.42], [0.12, 0.5], [0.085, 0.5], [0.07, 0.45], [0.01, 0.45]].map(([r, z], j) => ring(1, 0, 11, 0.2).map(([x, y], i) => [x * r * (1 + (j < 4 && i % 2 ? 0.1 : 0)), y * r * (1 + (j < 4 && i % 2 ? 0.1 : 0)), z + (j === 4 || j === 5 ? (i % 3) * 0.012 : 0)])), '#a5694a'), -0.06, -0.1, 0.03), ...move(tube(0.085, 0.085, 0.01, '#f0764a', 11), -0.06, -0.1, 0.485), ...[[20, 1], [75, 0.8], [130, 0.9]].flatMap(([a, k]) => move(turn(hose([[0.1, 0, 0.5, 0.03, 0.02], [0.17, 0.01, 0.4 - 0.0, 0.032, 0.02], [0.17 + 0.09 * k, 0, 0.24, 0.034, 0.02], [0.17 + 0.15 * k, 0.02, 0.15, 0.02, 0.014]], '#f0764a', 7), 'z', a), -0.06, -0.1, 0.03)),
      ...[[-0.06, -0.1, 0.62, 0.11], [0.02, -0.12, 0.76, 0.14], [-0.12, -0.1, 0.84, 0.13], [0.0, -0.08, 0.97, 0.15], [0.15, -0.1, 0.93, 0.1]].flatMap(([x, y, z, r], i) => puff(x, y, z, r, i % 2 ? '#b9b3c4' : '#d3cfdb')), ...[[0.26, 0.3, 10], [-0.3, 0.32, -20], [0.02, 0.4, 0], [0.42, 0.06, 40]].flatMap(([x, y, a]) => move(turn([...box(0.13, 0.11, 0.08, '#fff3d8'), ...move(slab([[-0.085, 0], [0.085, 0], [0, 0.065]], 0.14, '#e0664a'), 0, 0, 0.08), ...move(box(0.035, 0.012, 0.05, '#a5623a'), 0, 0.055, 0)], 'z', a), x, y, 0.03)), ...[[-0.14, 0.4], [0.16, 0.42], [-0.42, 0.16], [0.4, 0.22]].flatMap(([x, y]) => [...move(tube(0.014, 0.012, 0.05, '#8a5f3c', 5), x, y, 0.03), ...move(loft([ring(0.045, 0, 7), ring(0.05, 0.03, 7), ring(0.004, 0.13, 7)], '#5fae5a'), x, y, 0.07)]),
    ],
    // 망원경
    telescope: () => [
      ...row(3, i => turn([...hose([[0.03, 0, 0.5, 0.032], [0.36, 0, 0.02, 0.028]], '#b9773f', 7), ...move(ball(0.04, '#8a5232', 7, 5), 0.36, 0, 0.035)], 'z', i * 120 + 30)), ...move(tube(0.08, 0.07, 0.07, GOLD, 12), 0, 0, 0.47), ...row(3, i => beam([Math.cos((i * 120 + 30) * RAD) * 0.2, Math.sin((i * 120 + 30) * RAD) * 0.2, 0.25], [Math.cos((i * 120 + 150) * RAD) * 0.2, Math.sin((i * 120 + 150) * RAD) * 0.2, 0.25], 0.016, '#8a5232')), ...move(ball(0.06, '#f6cf6a', 10, 6), 0, 0, 0.58),
      ...move(turn(turn([...loft([ring(0.06, -0.38, 16), ring(0.065, -0.1, 16), ring(0.08, 0.1, 16), ring(0.085, 0.36, 16)], '#c8643c'), ...[[0.082, -0.1], [0.096, 0.1], [0.108, 0.34]].flatMap(([r, z]) => move(tube(r, r, 0.07, GOLD, 16), 0, 0, z)), ...move(tube(0.085, 0.085, 0.012, '#a9dcf2', 16), 0, 0, 0.405), ...move(tube(0.075, 0.075, 0.06, GOLD, 14), 0, 0, -0.42), ...move(tube(0.045, 0.06, 0.06, '#3a3f5c', 12), 0, 0, -0.47)], 'y', 62), 'z', 0), 0, 0, 0.68), ...move(ball(0.05, '#fff3b0', 5, 3), 0.44, -0.12, 1.06),
    ],
    // 땅거북
    tortoise() {
      const S = '#7fa84f', D = '#5d7f3a', K = '#b5c46a', dome = (r, h, c, z0) => loft([[1, 0], [1.02, 0.15], [0.94, 0.45], [0.72, 0.75], [0.4, 0.94], [0.02, 1]].map(([k, t]) => ring(1, 0, 18).map(([x, y]) => [x * r * k * 1.18, y * r * k, z0 + h * t])), c);
      const plate = (x, y, n = 6, s = 0.1) => { const k = Math.hypot(x / 0.4, y / 0.34), z = 0.2 + 0.4 * Math.sqrt(Math.max(0, 1 - k * k * 0.86)); return move(turn(turn(loft([ring(s, 0, n), ring(s * 0.72, 0.03, n)], '#c9a255'), 'y', x / 0.4 * 58), 'x', -y / 0.34 * 58), x, y, z - 0.012); };
      return [...dome(0.37, 0.07, '#e3cf8a', 0.15), ...dome(0.35, 0.42, S, 0.19), ...[[0, 0, 0.12], [0.22, 0, 0.105], [-0.22, 0, 0.105], [0.11, 0.2, 0.095], [-0.11, 0.2, 0.095], [0.11, -0.2, 0.095], [-0.11, -0.2, 0.095]].flatMap(([x, y, s]) => plate(x, y, 6, s)), ...[[0.27, 0.26, 25], [0.27, -0.26, -25], [-0.27, 0.26, 155], [-0.27, -0.26, -155]].flatMap(([x, y, a]) => [...move(loft([ring(0.1, 0, 10), ring(0.105, 0.05, 10), ring(0.085, 0.16, 10), ring(0.06, 0.22, 10)], K), x, y, 0), ...row(3, i => move(ball(0.022, '#fff3d8', 5, 3), x + Math.cos((a + (i - 1) * 30) * RAD) * 0.1, y + Math.sin((a + (i - 1) * 30) * RAD) * 0.1, 0.02))]),
        ...hose([[0.3, 0, 0.23, 0.1], [0.42, 0, 0.3, 0.08], [0.49, 0, 0.4, 0.075]], K, 12), ...move(scale(ball(0.115, K, 12, 8), 1.15, 0.95, 0.85), 0.52, 0, 0.46), ...both(s => move(ball(0.022, '#2c2a44', 7, 5), 0.58, s * 0.085, 0.49)), ...both(s => move(ball(0.01, D, 5, 3), 0.645, s * 0.03, 0.47)), ...hose([[-0.38, 0, 0.19, 0.05], [-0.48, 0, 0.13, 0.01]], K, 8), ...row(7, i => turn(beam([0.5, 0, 0], [0.52, 0.01, 0.08], 0.022, '#7fbf5f'), 'z', i * 51 + 40))];
    },
    // 바위의 돔
    domerock: () => [
      ...move(box(0.96, 0.96, 0.06, '#f3e3c0'), 0, 0, 0), ...move(tube(0.45, 0.45, 0.14, '#fffaf0', 8, Math.PI / 8), 0, 0, 0.06), ...move(tube(0.45, 0.45, 0.17, '#3f86c9', 8, Math.PI / 8), 0, 0, 0.19), ...move(tube(0.47, 0.47, 0.045, '#fff3d8', 8, Math.PI / 8), 0, 0, 0.345), ...row(8, i => turn(both(s => move(slab([[-0.05, 0], [0.05, 0], [0.05, 0.13], [0.03, 0.17], [0, 0.185], [-0.03, 0.17], [-0.05, 0.13]], 0.03, '#2c4f8a'), s * 0.08, 0.412, 0.13)), 'z', i * 45)), ...move(arch(0.13, 0.22, 0.07, '#b9773f', '#fffaf0'), 0, 0.42, 0.06),
      ...move(tube(0.25, 0.25, 0.13, '#3f86c9', 18), 0, 0, 0.38), ...row(9, i => turn(move(box(0.07, 0.02, 0.07, '#fff3d8'), 0, 0.247, 0.41), 'z', i * 40)), ...move(tube(0.27, 0.27, 0.035, '#f6cf6a', 18), 0, 0, 0.5), ...move(loft([[0.25, 0], [0.285, 0.06], [0.285, 0.13], [0.24, 0.23], [0.15, 0.31], [0.06, 0.355], [0.015, 0.38]].map(([r, z]) => ring(r, z, 18)), '#f5b92f'), 0, 0, 0.53), ...beam([0, 0, 0.89], [0, 0, 0.98], 0.022, GOLD), ...move(moon(0.06, 0.036, 0.03, GOLD), 0, 0, 1.04),
    ],
    // 탁구채와 공
    pingpong() {
      const bat = (c, c2) => [...move(turn(tube(0.235, 0.235, 0.035, '#f0cf9a', 22), 'x', -90), 0, 0, 0.42).map(f => ({ ...f, p: f.p.map(p => [p[0], p[1], p[2]]) })), ...move(turn(tube(0.225, 0.225, 0.018, c, 22), 'x', -90), 0, 0.03, 0.42), ...move(turn(tube(0.225, 0.225, 0.018, c2, 22), 'x', 90), 0, 0.004, 0.42), ...move(slab([[-0.11, 0.2], [0.11, 0.2], [0.05, 0.12], [-0.05, 0.12]], 0.05, '#f0cf9a'), 0, 0.017, 0), ...hose([[0, 0.017, 0.16, 0.036], [0, 0.017, 0.0, 0.05]], '#c98a4a', 9)];
      return [...move(box(1.0, 0.62, 0.05, '#2f86a8'), 0, 0, 0), ...both(s => beam([-0.47, s * 0.28, 0.053], [0.47, s * 0.28, 0.053], 0.02, '#ffffff', 0.006)), ...both(s => beam([s * 0.47, -0.28, 0.053], [s * 0.47, 0.28, 0.053], 0.02, '#ffffff', 0.006)), ...both(s => beam([0, s * 0.33, 0.04], [0, s * 0.33, 0.25], 0.03, '#35365a')), ...beam([0, -0.33, 0.25], [0, 0.33, 0.25], 0.02, '#ffffff', 0.035), ...row(9, i => beam([0, -0.28 + i * 0.07, 0.06], [0, -0.28 + i * 0.07, 0.24], 0.006, '#d5e6f0')), ...[0.11, 0.17].flatMap(z => beam([0, -0.32, z], [0, 0.32, z], 0.006, '#d5e6f0')), ...move(turn(bat('#e0574b', '#35365a'), 'y', -24), -0.24, 0.06, 0.07), ...move(turn(bat('#e0574b', '#35365a'), 'y', 24), 0.24, 0.1, 0.07), ...move(ball(0.065, '#ffffff', 12, 8), 0.0, 0.22, 0.44)];
    },
    // 벽돌 목욕장
    bath: () => [
      ...both(s => [...move(box(0.96, 0.15, 0.24, '#cf7a4f'), 0, s * 0.31, 0), ...move(box(0.15, 0.56, 0.24, '#cf7a4f'), s * 0.405, 0, 0), ...move(box(1.0, 0.18, 0.045, '#eab07c'), 0, s * 0.31, 0.225), ...move(box(0.18, 0.5, 0.045, '#eab07c'), s * 0.41, 0, 0.225)]), ...move(box(0.68, 0.5, 0.11, '#4fb6d9'), 0, 0, 0), ...row(3, i => move(box(0.085, 0.34, 0.215 - i * 0.05, i % 2 ? '#eab07c' : '#d98a5c'), 0.29 - i * 0.08, 0, 0.02)), ...row(3, i => beam([-0.24 + i * 0.07, -0.14 + i * 0.13, 0.114], [-0.06 + i * 0.03, -0.14 + i * 0.13, 0.114], 0.026, '#d5f2fb', 0.004)), ...row(5, i => both(t => move(box(0.13, 0.014, 0.055, t > 0 ? '#b9623d' : '#e08f63'), -0.36 + i * 0.17 + (t > 0 ? 0 : 0.05), 0.386, 0.11 + t * 0.05))), ...both(s => [...move(box(0.13, 0.13, 0.34, '#cf7a4f'), s * 0.4, -0.3, 0.25), ...move(box(0.18, 0.18, 0.05, '#eab07c'), s * 0.4, -0.3, 0.58)]), ...move(loft([ring(0.06, 0, 12), ring(0.11, 0.09, 12), ring(0.09, 0.18, 12), ring(0.05, 0.22, 12), ring(0.065, 0.25, 12)], '#e0664a'), -0.38, 0.28, 0.265),
    ],
    // 타지마할
    taj() {
      const W = '#fffdf8', tower = (x, y) => move([...loft([ring(0.06, 0, 8), ring(0.05, 0.3, 8), ring(0.045, 0.52, 8)], W), ...[0.28].flatMap(z => move(tube(0.068, 0.068, 0.03, '#ffe9c4', 8), 0, 0, z)), ...move(tube(0.07, 0.07, 0.025, '#ffe9c4', 8), 0, 0, 0.51), ...move(loft([ring(0.055, 0, 8), ring(0.06, 0.03, 8), ring(0.03, 0.08, 8), ring(0.004, 0.11, 8)], W), 0, 0, 0.53)], x, y, 0.1), bulb = (r, h, n = 10) => loft([[0.82, 0], [1, 0.16], [1.03, 0.32], [0.88, 0.55], [0.5, 0.78], [0.14, 0.92], [0.04, 1]].map(([k, t]) => ring(r * k, h * t, n)), W);
      return [...move(box(1.0, 0.94, 0.03, '#a8d98a'), 0, 0, 0), ...move(box(0.9, 0.62, 0.08, '#ffe9c4'), 0, -0.12, 0.03), ...move(loft([ring(0.34, 0, 8, Math.PI / 8), ring(0.34, 0.32, 8, Math.PI / 8)].map(l => l.map(p => [p[0], p[1] * 0.78, p[2]])), W), 0, -0.13, 0.1), ...move(box(0.28, 0.5, 0.37, W), 0, -0.13, 0.1), ...move(arch(0.18, 0.28, 0.53, '#b9a9d6', '#ffe9c4'), 0, -0.13, 0.1), ...both(s => move(arch(0.085, 0.14, 0.47, '#b9a9d6', '#ffe9c4'), s * 0.205, -0.15, 0.12)), ...move(tube(0.17, 0.17, 0.08, W, 12), 0, -0.13, 0.46), ...move(bulb(0.2, 0.42, 14), 0, -0.13, 0.53), ...beam([0, -0.13, 0.93], [0, -0.13, 1.03], 0.018, GOLD), ...move(ball(0.022, GOLD, 7, 5), 0, -0.13, 1.03), ...both(s => move([...tube(0.06, 0.06, 0.05, W, 10), ...move(bulb(0.075, 0.13), 0, 0, 0.05)], s * 0.21, -0.05, 0.42)),
        ...both(s => both(t => tower(s * 0.41, t * 0.27 - 0.12))), ...move(box(0.14, 0.3, 0.012, '#4fb6d9'), 0, 0.32, 0.028), ...both(s => beam([s * 0.085, 0.18, 0.035], [s * 0.085, 0.47, 0.035], 0.02, '#ffe9c4')), ...both(s => row(2, i => move(loft([ring(0.04, 0, 7), ring(0.046, 0.05, 7), ring(0.006, 0.18, 7)], '#4f9a5a'), s * 0.17, 0.26 + i * 0.14, 0.03)))];
    },
    // 찻상자
    teachest: () => [
      ...move(loft([[[-0.3, -0.24, 0], [0.3, -0.24, 0], [0.3, 0.2, 0], [-0.3, 0.2, 0]], [[-0.3, -0.24, 0.38], [0.3, -0.24, 0.38], [0.3, 0.2, 0.38], [-0.3, 0.2, 0.38]]], '#cf9a5c'), 0, 0, 0.02), ...[0.03, 0.34].flatMap(z => both(s => [...beam([-0.31, s < 0 ? -0.245 : 0.205, z + 0.03], [0.31, s < 0 ? -0.245 : 0.205, z + 0.03], 0.03, '#8a5232', 0.05), ...beam([s * 0.305, -0.24, z + 0.03], [s * 0.305, 0.2, z + 0.03], 0.03, '#8a5232', 0.05)])), ...both(s => beam([s * 0.3, 0.205, 0.04], [s * 0.3, 0.205, 0.38], 0.045, '#8a5232')), ...move(turn(box(0.64, 0.46, 0.04, '#dcae70'), 'x', -62), 0, -0.34, 0.5).map(f => f), ...move(scale(loft([ring(0.27, 0, 14), ring(0.24, 0.05, 14), ring(0.14, 0.1, 14), ring(0.02, 0.13, 14)], '#5f9a4a'), 1, 0.75, 1), 0, -0.02, 0.38),
      ...move(scale(loft([ring(0.2, 0, 12), ring(0.13, 0.05, 12), ring(0.02, 0.09, 12)], '#5f9a4a'), 1.3, 0.75, 1), 0.06, 0.36, 0.01), ...hose([[0.02, 0.16, 0.4, 0.1, 0.05], [0.04, 0.25, 0.3, 0.11, 0.05], [0.06, 0.32, 0.1, 0.13, 0.06]], '#5f9a4a', 9), ...row(14, i => move(turn(turn(scale(ball(0.045, i % 3 ? '#7fbf5f' : '#4a8040', 6, 4), 1, 0.5, 0.25), 'z', i * 47), 'y', i * 13 % 30), -0.24 + (i * 0.27) % 0.66, 0.34 + (i % 4) * 0.05 - (i % 3) * 0.04, 0.04 + (i % 2) * 0.03)), ...move(turn(slab([[-0.06, 0], [0, -0.05], [0.06, 0], [0, 0.07]], 0.012, '#7fbf5f'), 'x', 0), 0, 0.212, 0.2), ...beam([0, 0.222, 0.16], [0, 0.222, 0.255], 0.008, '#4a8040'),
    ],
    // 자유의 종
    bell: () => [
      ...move(box(0.9, 0.5, 0.06, '#8a5232'), 0, 0, 0), ...both(s => [...beam([s * 0.38, -0.16, 0.05], [s * 0.35, 0, 0.86], 0.06, '#b9773f'), ...beam([s * 0.38, 0.16, 0.05], [s * 0.35, 0, 0.86], 0.06, '#b9773f')]), ...move(box(0.86, 0.13, 0.13, '#8a5232'), 0, 0, 0.84), ...both(s => move(tube(0.02, 0.02, 0.14, IRON, 8), s * 0.06, 0, 0.72)), ...move(loft([[0.05, 0.6], [0.13, 0.59], [0.17, 0.52], [0.185, 0.36], [0.22, 0.2], [0.29, 0.07], [0.3, 0.02], [0.27, 0], [0.23, 0.04]].map(([r, z]) => ring(r, z, 24)), '#c98a4a'), 0, 0, 0.16), ...[[0.305, 0.06], [0.245, 0.17], [0.178, 0.5]].flatMap(([r, z]) => loft([ring(r, z + 0.16, 24), ring(r * 0.985, z + 0.185, 24)].map(l => [...l, l[0]]), '#e6b06a', true)), ...move(ball(0.055, IRON, 9, 6), 0, 0, 0.15), ...beam([0, 0, 0.2], [0, 0, 0.5], 0.025, IRON),
      ...[[0.0, 0.03], [0.03, 0.11], [-0.005, 0.19], [0.025, 0.27], [0.0, 0.36]].slice(0, 4).flatMap(([x, z], i, l) => { const q = [[0.0, 0.03], [0.03, 0.11], [-0.005, 0.19], [0.025, 0.27], [0.0, 0.36]][i + 1], R = h => h < 0.07 ? 0.297 : h < 0.2 ? 0.29 - (h - 0.07) * 0.54 : h < 0.36 ? 0.22 - (h - 0.2) * 0.22 : 0.185, at = ([x, z]) => [x + 0.06, Math.sqrt(R(z) ** 2 - (x + 0.06) ** 2) + 0.006, z + 0.16]; return beam(at([x, z]), at(q), 0.022, '#4a2f2a', 0.016); }),
    ],
    // 전구
    bulb: () => [
      ...move(tube(0.3, 0.26, 0.07, '#8a5232', 18), 0, 0, 0), ...move(tube(0.2, 0.18, 0.05, '#b9773f', 18), 0, 0, 0.07), ...move(tube(0.13, 0.12, 0.2, '#c9ced8', 16), 0, 0, 0.11), ...[0.15, 0.2, 0.25].flatMap(z => move(tube(0.142, 0.142, 0.026, '#8d97ab', 16), 0, 0, z)), ...move(loft([[0.12, 0], [0.14, 0.06], [0.22, 0.2], [0.27, 0.35], [0.26, 0.48], [0.19, 0.6], [0.08, 0.66], [0.01, 0.67]].map(([r, z]) => ring(r, z, 20)), '#ffe98f'), 0, 0, 0.3), ...both(s => hose([[s * 0.05, 0.205, 0.44, 0.012], [s * 0.1, 0.25, 0.62, 0.012], [s * 0.085, 0.262, 0.72, 0.012]], '#e0762f', 5)), ...hose([[-0.085, 0.262, 0.72, 0.012], [-0.05, 0.272, 0.66, 0.012], [-0.017, 0.27, 0.74, 0.012], [0.017, 0.27, 0.66, 0.012], [0.05, 0.266, 0.74, 0.012], [0.085, 0.262, 0.72, 0.012]], '#e0762f', 5), ...move(scale(ball(0.05, '#ffffff', 8, 5), 0.6, 0.3, 1.3), -0.17, 0.17, 0.82), ...row(8, i => { const a = (i * 45 + 22) * RAD; return i === 5 || i === 6 ? [] : beam([Math.cos(a) * 0.36, 0, 0.7 + Math.sin(a) * 0.36], [Math.cos(a) * 0.46, 0, 0.7 + Math.sin(a) * 0.46], 0.032, '#f6b62f'); }),
    ],
    // 자유의 여신상
    liberty: () => [
      ...move(box(0.66, 0.6, 0.06, '#dccdb0'), 0, 0, 0), ...move(loft([[0.25, 0], [0.2, 0.04], [0.18, 0.17], [0.21, 0.2]].map(([r, z]) => [[-r, -r, z], [r, -r, z], [r, r, z], [-r, r, z]]), '#f3dfb8'), 0, 0, 0.06), ...move(arch(0.1, 0.13, 0.03, '#b59a72'), 0, 0.195, 0.06),
      ...move([...loft([[0.17, 0], [0.18, 0.03], [0.145, 0.18], [0.125, 0.33], [0.14, 0.4], [0.08, 0.46]].map(([r, z], j) => ring(1, 0, 16).map(([x, y], i) => [x * r * (j < 3 && i % 2 ? 0.9 : 1), y * r * 0.9 * (j < 3 && i % 2 ? 0.9 : 1), z])), '#5fbfa8'), ...hose([[0.13, 0.02, 0.37, 0.05], [0.0, 0.12, 0.28, 0.045], [-0.12, 0.1, 0.13, 0.035]], '#48a892', 8), ...hose([[0.1, 0, 0.38, 0.055], [0.19, 0.0, 0.48, 0.048], [0.23, 0, 0.64, 0.04]], '#5fbfa8', 9), ...move(ball(0.045, '#5fbfa8', 9, 6), 0.23, 0, 0.66), ...move(loft([ring(0.025, 0, 10), ring(0.035, 0.06, 10), ring(0.07, 0.09, 10), ring(0.065, 0.115, 10)], GOLD), 0.23, 0, 0.64), ...move(flame(0.17, 0.055), 0.23, 0, 0.745), ...hose([[-0.11, 0.0, 0.38, 0.055], [-0.18, 0.06, 0.28, 0.046], [-0.12, 0.14, 0.22, 0.038]], '#5fbfa8', 9), ...move(turn(box(0.13, 0.04, 0.19, '#9fe6d3'), 'y', 14), -0.13, 0.17, 0.17), ...move(tube(0.05, 0.05, 0.07, '#5fbfa8', 9), 0, 0, 0.43), ...move(ball(0.1, '#5fbfa8', 12, 8), 0, 0, 0.56), ...move(turn(tube(0.108, 0.1, 0.035, '#48a892', 14), 'x', 12), 0, 0, 0.585), ...row(7, i => { const a = (90 + (i - 3) * 25) * RAD; return loft([ring(0.02, 0, 5).map(([x, y]) => [Math.cos(a) * 0.09 - Math.sin(a) * x, 0.045 + y, 0.59 + Math.sin(a) * 0.09 + Math.cos(a) * x]), ring(0.004, 0, 5).map(([x, y]) => [Math.cos(a) * 0.2 - Math.sin(a) * x, 0.055 + y, 0.59 + Math.sin(a) * 0.2 + Math.cos(a) * x])], '#48a892'); })], 0, 0, 0.25),
    ],
    // 옛 컴퓨터
    computer() {
      const reel = (x, z) => [...move(turn(tube(0.1, 0.1, 0.03, '#35365a', 18), 'x', -90), x, 0.17, z), ...move(turn(tube(0.07, 0.07, 0.012, '#f0b43c', 18), 'x', -90), x, 0.2, z), ...move(turn(tube(0.03, 0.03, 0.02, '#ffffff', 10), 'x', -90), x, 0.205, z), ...row(3, i => { const a = i * 120 * RAD; return move(turn(tube(0.016, 0.016, 0.008, '#35365a', 7), 'x', -90), x + Math.cos(a) * 0.05, 0.21, z + Math.sin(a) * 0.05); })];
      return [...move(box(0.44, 0.34, 0.88, '#dfe6f0'), -0.24, 0, 0.03), ...move(box(0.38, 0.03, 0.46, '#5c8fc4'), -0.24, 0.165, 0.4), ...reel(-0.33, 0.74), ...reel(-0.15, 0.74), ...beam([-0.33, 0.19, 0.64], [-0.24, 0.19, 0.5], 0.014, '#35365a'), ...beam([-0.15, 0.19, 0.64], [-0.24, 0.19, 0.5], 0.014, '#35365a'), ...move(box(0.09, 0.04, 0.06, '#ffffff'), -0.24, 0.18, 0.46), ...row(3, i => beam([-0.4, 0.172, 0.12 + i * 0.07], [-0.08, 0.172, 0.12 + i * 0.07], 0.01, '#8fa3c4', 0.022)), ...move(box(0.46, 0.34, 0.5, '#dfe6f0'), 0.24, 0, 0.03), ...move(loft([[[-0.23, -0.17, 0], [0.23, -0.17, 0], [0.23, 0.17, 0], [-0.23, 0.17, 0]], [[-0.23, -0.17, 0.26], [0.23, -0.17, 0.26], [0.23, 0.0, 0.26], [-0.23, 0.0, 0.26]]], '#c3cfe0'), 0.24, 0, 0.52), ...row(4, i => row(3, j => move(ball(0.022, ['#e0574b', '#f0b43c', '#6fc46a', '#ffffff'][(i * 2 + j) % 4], 7, 5), 0.1 + i * 0.09, 0.145 - j * 0.055, 0.57 + j * 0.075))), ...row(2, j => row(5, i => move(box(0.05, 0.02, 0.045, (i + j) % 3 ? '#8fa3c4' : '#f0b43c'), 0.08 + i * 0.08, 0.17, 0.34 + j * 0.075))), ...move(box(0.38, 0.1, 0.03, '#8fa3c4'), 0.24, 0.2, 0.24), ...row(6, i => move(box(0.04, 0.04, 0.016, '#ffffff'), 0.09 + i * 0.06, 0.21, 0.268)), ...move(box(1.0, 0.46, 0.035, '#9fb0cc'), 0, 0, 0)];
    },
    // 나라 깃발(그리스)
    flagGreece: () => flag(0.84, 0.56, '#2f5f9e', ({ sheet, W, H }) => [...sheet(0, W, H * 0.4, H * 0.6, '#fbfaf6', 0.005), ...sheet(W * 0.43, W * 0.57, 0, H, '#fbfaf6', 0.005)]),
    // 나라 깃발(멕시코)
    flagMexico: () => flag(0.84, 0.56, '#fbfaf6', ({ sheet, disc, W, H }) => [...sheet(0, W / 3, 0, H, '#2f6b4a', 0.004), ...sheet(W * 2 / 3, W, 0, H, '#b8383f', 0.004), ...disc(W / 2, H / 2, H * 0.11, '#8b623f', 0.005)]),
    // 나라 깃발(브라질)
    flagBrazil: () => flag(0.84, 0.56, '#2f7a4d', ({ shape, disc, W, H }) => [...shape([[W * 0.07, H / 2], [W / 2, H * 0.08], [W * 0.93, H / 2], [W / 2, H * 0.92]], '#edc643', 0.005), ...disc(W / 2, H / 2, H * 0.14, '#2f7a4d', 0.009)]),
    // 나라 깃발(이탈리아)
    flagItaly: () => flag(0.84, 0.56, '#fbfaf6', ({ sheet, W, H }) => [...sheet(0, W / 3, 0, H, '#2f7a4d', 0.004), ...sheet(W * 2 / 3, W, 0, H, '#b8383f', 0.004), ...sheet(W * 0.41, W * 0.59, H * 0.34, H * 0.66, '#2f5f9e', 0.005), ...sheet(W * 0.43, W * 0.57, H * 0.37, H * 0.63, '#b8383f', 0.008), ...sheet(W * 0.48, W * 0.52, H * 0.37, H * 0.63, '#fbfaf6', 0.011), ...sheet(W * 0.43, W * 0.57, H * 0.465, H * 0.535, '#fbfaf6', 0.011)]),
    // 나라 깃발(튀르키예)
    flagTurkey: () => flag(0.84, 0.56, '#c5393f', ({ disc, shape, H }) => [...disc(H * 0.5, H / 2, H * 0.25, '#fbfaf6', 0.005), ...disc(H * 0.56, H / 2, H * 0.2, '#c5393f', 0.009), ...shape(row(10, i => { const a = (i * 36 + 180) * RAD, r = H * (i % 2 ? 0.05 : 0.125); return [[H * 0.81 + Math.cos(a) * r, H / 2 + Math.sin(a) * r]]; }), '#fbfaf6', 0.005)]),
    // 나라 깃발(독일)
    flagGermany: () => flag(0.84, 0.56, '#c5393f', ({ sheet, W, H }) => [...sheet(0, W, H * 2 / 3, H, '#2b2d33', 0.004), ...sheet(0, W, 0, H / 3, '#edc643', 0.004)]),
    // 나라 깃발(홍콩)
    flagHongkong: () => flag(0.84, 0.56, '#c5393f', ({ shape, W, H }) => row(5, i => { const a = (i * 72 + 90) * RAD, at = (r, t) => [W / 2 + Math.cos(a + t) * r * H, H / 2 + Math.sin(a + t) * r * H]; return shape([at(0.03, 0), at(0.13, 0.5), at(0.24, 0.42), at(0.3, 0.1), at(0.26, -0.24), at(0.14, -0.4)], '#fbfaf6', 0.005); })),
    // 기와 궁궐(중국: 금빛 지붕)
    palaceGold: () => palace('#f0b43c', '#c98a2c'),
    // 돌 성(유럽)
    castle: () => castle(8, '#cfc0a8', '#b5a58d'),
    // 큰 나무(올리브)
    olive: () => tree(['#93a583', '#a5b596', '#84967a'], 0.26, '#3f4a3a'),
    // 베를린 장벽(뚫린 모양)
    berlinOpen: () => WALL(true),
    // 범선(콜럼버스: 붉은 십자가 돛)
    shipCross: () => galleon(true),
  };
  // 표의 '모형' 이름 → 모형
  const NAME = {
    '고인돌': 'dolmen',
    '금속 활자': 'type',
    '훈민정음 책': 'book',
    '거북선': 'turtle',
    '피라미드': 'pyramid',
    '파르테논 신전': 'temple',
    '만리장성': 'wall',
    '범선': 'ship',
    '증기 기관차': 'train',
    '에펠탑': 'tower',
    '라이트 형제 비행기': 'plane',
    '달 착륙선': 'lander',
    '꽃 놓인 철모': 'helmet',
    '횃불': 'torch',
    '회담 탁자와 문서': 'table',
    '나라 깃발': 'flagPlain',
    '기와 궁궐': 'palace',
    '기와 성문': 'gate',
    '촛불': 'candles',
    '두루마리와 도장': 'scroll',
    '추모비': 'memorial',
    '강철 군함': 'warship',
    '금괴와 동전': 'gold',
    '돌 성': 'castleEast',
    '태극기': 'taegukgi',
    '초승달 사원': 'mosque',
    '글자 새긴 돌': 'stele',
    '맞잡은 손': 'hands',
    '투표함': 'ballot',
    '왕관': 'crown',
    '유리 건물과 깃대': 'glass',
    '올림픽 성화대': 'cauldron',
    '빈 투구와 방패': 'armor',
    '계단 신전': 'stepped',
    '네모 돛 나무배': 'junk',
    '군마': 'horse',
    '옛 책과 붓': 'books',
    '펼친 지도': 'map',
    '마이크와 연단': 'podium',
    '의사당': 'parliament',
    '끊어진 쇠사슬': 'chain',
    '교회': 'church',
    '공장과 증기 기관': 'factory',
    '군악대 북': 'drum',
    '운하와 배': 'canal',
    '석유 시추탑': 'derrick',
    '옛 금관': 'goldcrown',
    '방패와 깃발': 'shields',
    '학생 모자와 책': 'cap',
    '금 간 투표함': 'cracked',
    '무너진 기둥': 'ruins',
    '약절구와 약병': 'medicine',
    '옛 자동차': 'car',
    '떨어지는 그래프': 'graph',
    '큰 나무': 'tree',
    '게르': 'ger',
    '사무라이 투구': 'kabuto',
    '석탑': 'pagoda',
    '접어 놓은 깃발': 'foldedflag',
    '오두막과 울타리': 'huts',
    '향신료와 저울': 'spices',
    '체스판': 'chess',
    '프로펠러 비행기': 'airplane',
    '비둘기': 'dove',
    '인공위성과 로켓': 'sputnik',
    '베를린 장벽': 'berlin',
    '낙타': 'camel',
    '증기선': 'steamer',
    '일본 성': 'jcastle',
    '둥근 불탑': 'stupa',
    '물레': 'spinning',
    '포장마차와 사금': 'wagon',
    '옛 전화기': 'phone',
    '첨성대': 'cheomseong',
    '고려청자': 'celadon',
    '대장경판': 'blocks',
    '손도장 글씨': 'handprint',
    '회중시계': 'watch',
    '휴전선 철조망': 'dmz',
    '축구공': 'soccer',
    '종이학': 'cranes',
    '콜로세움': 'colosseum',
    '화산': 'volcano',
    '망원경': 'telescope',
    '땅거북': 'tortoise',
    '바위의 돔': 'domerock',
    '탁구채와 공': 'pingpong',
    '벽돌 목욕장': 'bath',
    '타지마할': 'taj',
    '찻상자': 'teachest',
    '자유의 종': 'bell',
    '전구': 'bulb',
    '자유의 여신상': 'liberty',
    '옛 컴퓨터': 'computer',
  };
  // 같은 이름이라도 사건에 따라 다르게 생긴 것
  const ONLY = { 'E1821-01': 'flagGreece', 'N1821-01': 'flagMexico', 'N1822-01': 'flagBrazil', 'E1861-01': 'flagItaly', 'M1923-01': 'flagTurkey', 'E1990-01': 'flagGermany', 'A1997-01': 'flagHongkong', 'A1368-01': 'palaceGold', 'A1644-01': 'palaceGold', 'A1949-01': 'palaceGold', 'W1789-01': 'castle', 'M1948-01': 'olive', 'M1987-01': 'olive', 'W1492-01': 'shipCross', 'W1989-01': 'berlinOpen' };
  const of = e => ONLY[e.id] || NAME[e.model] || null;
  const YAW = { ship: 52, shipCross: 52, junk: 30, warship: 10, turtle: 24, train: 24, wall: 0, tower: -20, plane: 28, taegukgi: -12 }; // 잘 알아보이는 쪽으로 돌려 세우는 각도. 없으면 -24도

  // 슬프고 무거운 사건에 쓰는 모형은 차분한 색과 반듯한 모양으로 둔다
  const CALM = new Set(['helmet', 'candles', 'memorial', 'foldedflag', 'handprint', 'watch', 'dmz', 'cranes', 'berlin', 'cracked']);
  // 배를 부풀리지 않는 모형: 깃발의 비율은 정확해야 하고, 판에 얇게 얹은 그림은 판에서 어긋나면 안 된다
  const FLAT = new Set(['map', 'book', 'scroll', 'graph', 'berlin', 'berlinOpen', 'handprint', 'stele', 'blocks', 'watch', 'ballot', 'cracked', 'phone', 'computer', 'pingpong', 'taegukgi', ...Object.keys(SHAPES).filter(n => n.startsWith('flag'))]);
  // 맑은 색: 색이 있는 것은 더 진하게, 잿빛은 따뜻하게
  function vivid(hex, calm) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 2, d = hi - lo;
    let h = d ? (hi === r ? (g - b) / d + 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6 : 0.9, s = d ? Math.min(1, d / (1 - Math.abs(2 * l - 1))) : 0;
    const k = calm ? 0.35 : 1, S = Math.min(0.9, s + (l < 0.33 ? 0 : (0.5 * s * (1 - s) ** 1.5 + 0.05) * k)), L = Math.min(0.97, l + (l > 0.25 ? 0.06 * (1 - s * 0.7) : 0.02) * k * (1 - l) * 2), C = (1 - Math.abs(2 * L - 1)) * S, x = C * (1 - Math.abs(h % 2 - 1)), m = L - C / 2;
    return [[C, x, 0], [x, C, 0], [0, C, x], [0, x, C], [x, 0, C], [C, 0, x]][Math.floor(h) % 6].map(v => v + m);
  }
  // 면을 세모로 나눠 [자리 3, 수직 방향 3, 색 3]씩 늘어놓는다. 완만하게 이어진 면은 수직 방향을 섞어 둥글게 보이게 한다
  function mesh(name) {
    const calm = CALM.has(name), faces = SHAPES[name](), out = [], tints = new Map(), at = new Map(), key = p => p.map(v => Math.round(v * 2000)).join();
    const high = Math.max(...faces.flatMap(f => f.p.map(p => p[2]))), fat = FLAT.has(name) ? 0 : calm ? 0.02 : 0.1, swell = p => { const k = 1 + fat * Math.sin(Math.PI * Math.min(1, Math.max(0, p[2] / high)) ** 0.8); return [p[0] * k, p[1] * k, p[2]]; };
    const list = faces.map(({ p, c, soft }) => { const q = p.map(swell); let n = [0, 0, 0]; for (let i = 2; i < q.length; i++) { const u = cross(q[i - 1].map((x, k) => x - q[0][k]), q[i].map((x, k) => x - q[0][k])); n = n.map((x, k) => x + u[k]); } const l = Math.hypot(...n); return { q, c, l, soft, n: l > 1e-12 ? n.map(x => x / l) : null }; }).filter(f => f.n);
    for (const f of list) for (const p of f.q) { const k = key(p); at.has(k) ? at.get(k).push(f) : at.set(k, [f]); }
    for (const { q, c, n, soft: weak } of list) {
      if (!tints.has(c)) tints.set(c, vivid(c, calm));
      const soft = q.map(p => { let s = [0, 0, 0]; for (const g of at.get(key(p))) { const d = dot3(g.n, n); if (d > 0.62) s = s.map((x, k) => x + g.n[k] * g.l); } const l = Math.hypot(...s); return l > 1e-12 ? s.map(x => x / l) : n; }), t = tints.get(c);
      for (let i = 2; i < q.length; i++) for (const k of [0, i - 1, i]) out.push(...q[k], ...(weak ? soft[k].map(x => x / 2) : soft[k]), ...t); // 길이가 절반인 수직 방향은 깃발처럼 그늘이 옅은 면
    }
    return new Float32Array(out);
  }
  // 모형마다의 높이. 깎기 전에도 자리를 잡을 수 있게 적어 둔다(시험이 모양과 견준다)
  const HIGH = { dolmen: 0.611, type: 0.688, book: 0.707, turtle: 0.981, pyramid: 0.5, temple: 0.76, wall: 0.601, ship: 1.121, train: 1.111, tower: 1.13, plane: 0.658, lander: 0.996, helmet: 0.673, torch: 1.121, table: 0.63, flagPlain: 1.142, palace: 1.086, gate: 0.911, candles: 0.686, scroll: 0.79, memorial: 0.95, warship: 0.741, gold: 0.42, castleEast: 0.625, taegukgi: 1.142, mosque: 1.012, stele: 0.931, hands: 0.655, ballot: 0.713, crown: 0.541, glass: 1.01, cauldron: 1.081, armor: 0.703, stepped: 0.736, junk: 1.05, horse: 1.04, books: 0.461, map: 0.741, podium: 1.046, parliament: 0.89, chain: 0.986, church: 0.991, factory: 1.05, drum: 0.596, canal: 0.661, derrick: 1.101, goldcrown: 0.82, shields: 1.121, cap: 0.566, cracked: 0.62, ruins: 0.94, medicine: 0.71, car: 0.611, graph: 0.89, tree: 1.047, ger: 0.955, kabuto: 0.964, pagoda: 1.13, foldedflag: 1.14, huts: 0.602, spices: 0.671, chess: 0.491, airplane: 0.74, dove: 0.933, sputnik: 1.013, berlin: 0.666, camel: 0.949, steamer: 0.911, jcastle: 1.041, stupa: 0.928, spinning: 0.811, wagon: 0.7, phone: 0.986, cheomseong: 0.933, celadon: 0.954, blocks: 0.873, handprint: 0.945, watch: 0.883, dmz: 0.869, soccer: 0.65, cranes: 0.849, colosseum: 0.644, volcano: 1.121, telescope: 1.111, tortoise: 0.618, domerock: 1.079, pingpong: 0.689, bath: 0.63, taj: 1.053, teachest: 0.722, bell: 0.971, bulb: 1.135, liberty: 1.165, computer: 0.911, flagGreece: 1.142, flagMexico: 1.142, flagBrazil: 1.142, flagItaly: 1.142, flagTurkey: 1.142, flagGermany: 1.142, flagHongkong: 1.142, palaceGold: 1.086, castle: 0.645, olive: 1.017, berlinOpen: 0.611, shipCross: 1.121 };
  const api = { SHAPES, NAME, ONLY, YAW, CALM, HIGH, of, mesh };
  if (typeof module !== 'undefined') module.exports = api; else root.Shapes = api;
})(this);
