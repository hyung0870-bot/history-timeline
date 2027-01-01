'use strict';
// 사건을 대표하는 작은 3D 모형. 모양은 모두 여기서 코드로 깎고, WebGL로 연표 판과 같은 카메라(space.js)로 그린다. 언제 어디에 세울지는 app.js가 정한다.
// 모형의 자리: x 오른쪽, y 보는 사람 쪽, z 위. 받침의 반지름이 0.5, 높이는 1쯤.
(function (root) {
  /* ---------- 깎는 도구: 모형은 볼록한 면 { p: 점들, c: 색 }의 목록이다 ---------- */
  const RAD = Math.PI / 180;
  const each = (faces, f) => faces.map(({ p, c }) => ({ p: p.map(f), c }));
  const move = (faces, x = 0, y = 0, z = 0) => each(faces, p => [p[0] + x, p[1] + y, p[2] + z]);
  const turn = (faces, axis, deg) => {
    const [c, s] = [Math.cos(deg * RAD), Math.sin(deg * RAD)], [i, j] = [[1, 2], [2, 0], [0, 1]]['xyz'.indexOf(axis)];
    return each(faces, p => { const q = [...p]; q[i] = p[i] * c - p[j] * s; q[j] = p[i] * s + p[j] * c; return q; });
  };
  // 같은 수의 점으로 된 단면들을 차례로 잇는다. 양 끝은 막는다
  function loft(rings, c, open) {
    const out = [], n = rings[0].length;
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < (open ? n - 1 : n); k++) { const m = (k + 1) % n; out.push({ c, p: [rings[i - 1][k], rings[i - 1][m], rings[i][m], rings[i][k]] }); }
    return open ? out : [...out, { c, p: rings[0] }, { c, p: rings[rings.length - 1] }];
  }
  const box = (w, d, h, c) => loft([0, h].map(z => [[-w / 2, -d / 2, z], [w / 2, -d / 2, z], [w / 2, d / 2, z], [-w / 2, d / 2, z]]), c);
  const ring = (r, z, n, from = 0) => Array.from({ length: n }, (_, i) => { const a = from + i / n * 2 * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r, z]; });
  const tube = (r0, r1, h, c, n = 12, from = 0) => loft([ring(r0, 0, n, from), ring(r1, h, n, from)], c);
  const ball = (r, c, n = 10, m = 6) => loft(Array.from({ length: m + 1 }, (_, i) => { const a = (i / m - 0.5) * Math.PI; return ring(Math.max(1e-4, Math.cos(a) * r), Math.sin(a) * r, n); }), c);
  // 두 점을 잇는 막대
  function beam(a, b, t, c, u = t) {
    const d = [0, 1, 2].map(i => b[i] - a[i]), l = Math.hypot(...d), flat = Math.hypot(d[0], d[1]), s = flat > 1e-6 ? [-d[1] / flat, d[0] / flat, 0] : [1, 0, 0];
    const up = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]].map(v => v / l);
    const at = p => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [0, 1, 2].map(k => p[k] + s[k] * i * t / 2 + up[k] * j * u / 2));
    return loft([at(a), at(b)], c);
  }
  const slab = (pts, d, c) => loft([-d / 2, d / 2].map(y => pts.map(([x, z]) => [x, y, z])), c); // 옆에서 본 볼록한 모양(x, z)을 두께 d로
  const row = (n, f) => Array.from({ length: n }, (_, i) => f(i, n > 1 ? i / (n - 1) : 0.5)).flat();

  /* ---------- 모형 ---------- */
  const STONE = '#b5ada0', DARK = '#3b3f4a', WOOD = '#a77b52', PALE = '#efe8d8', IRON = '#5b6470', GOLD = '#c9a04e', RED = '#b4493f', GREEN = '#8fa57e', SAIL = '#f4ecdb';

  const SHAPES = {
    // 고인돌: 굄돌 둘과 넓은 덮개돌
    dolmen: () => [
      ...move(turn(box(0.11, 0.5, 0.44, '#a39b8e'), 'y', 4), -0.21, 0, 0), ...move(turn(box(0.12, 0.46, 0.44, '#aaa295'), 'y', -3), 0.2, 0.01, 0),
      ...move(box(0.34, 0.08, 0.34, '#978f83'), 0, -0.17, 0),
      ...move(turn(loft([ring(1, 0, 9, 0.3).map(p => [p[0] * 0.47, p[1] * 0.35, 0]), ring(1, 0, 9, 0.35).map(p => [p[0] * 0.5, p[1] * 0.38, 0.07]), ring(1, 0, 9, 0.3).map(p => [p[0] * 0.41, p[1] * 0.3, 0.17])], '#bdb5a7'), 'y', -3), 0, 0, 0.42),
      ...move(ball(0.05, '#978f83', 6, 4), 0.34, 0.27, 0.02), ...move(ball(0.04, '#a39b8e', 6, 4), -0.36, 0.25, 0.02),
    ],
    // 금속 활자: 도드라진 글자가 위로 보이는 활자 셋
    type() {
      const block = (strokes, h) => [...box(0.34, 0.34, h, '#a8874f'), ...move(box(0.28, 0.28, 0.02, '#8f7040'), 0, 0, h), ...strokes.flatMap(([a, b, c, d]) => beam([a, b, h + 0.035], [c, d, h + 0.035], 0.036, '#e3c27e', 0.05))];
      const big = [[-0.1, -0.03, 0.1, -0.03], [0, -0.11, 0, -0.02], [0, -0.02, -0.1, 0.11], [0, -0.02, 0.1, 0.11]], sun = [[-0.08, -0.1, -0.08, 0.1], [0.08, -0.1, 0.08, 0.1], [-0.08, -0.1, 0.08, -0.1], [-0.08, 0, 0.08, 0], [-0.08, 0.1, 0.08, 0.1]], man = [[0, -0.11, -0.1, 0.11], [0, -0.03, 0.1, 0.11]];
      return [...move(turn(block(big, 0.5), 'z', 8), -0.15, 0.1), ...move(turn(block(sun, 0.36), 'z', -10), 0.22, 0.06), ...move(turn(block(man, 0.62), 'z', -4), 0.03, -0.24)];
    },
    // 훈민정음: 받침대에 펼친 책. ㄱ ㄴ ㅁ ㅏ
    book() {
      const ink = (x, y, list) => list.flatMap(([a, b, c, d]) => beam([x + a, y + b, 0.062], [x + c, y + d, 0.062], 0.032, DARK, 0.012)), k = 0.07;
      const g = [[-k, -k, k, -k], [k, -k, k, k]], n = [[-k, -k, -k, k], [-k, k, k, k]], m = [[-k, -k, k, -k], [k, -k, k, k], [k, k, -k, k], [-k, k, -k, -k]], a = [[0, -k * 1.2, 0, k * 1.2], [0, 0, k * 0.8, 0]];
      const page = (s, glyphs) => move(turn([...move(box(0.42, 0.62, 0.02, '#5b7394'), s * 0.215, 0, -0.02), ...move(box(0.38, 0.56, 0.055, PALE), s * 0.195, 0, 0), ...glyphs], 'y', -s * 9), 0, 0, 0.03);
      const open = [...page(-1, [...ink(-0.2, -0.13, g), ...ink(-0.2, 0.13, n)]), ...page(1, [...ink(0.2, -0.13, m), ...ink(0.18, 0.13, a)])];
      return [...move(turn(open, 'x', -38), 0, 0.02, 0.42), ...move(turn(box(0.5, 0.06, 0.5, WOOD), 'x', 0), 0, -0.1, 0), ...move(box(0.62, 0.34, 0.06, '#8d6743'), 0, -0.02, 0), ...move(box(0.66, 0.05, 0.1, '#8d6743'), 0, 0.27, 0.12), ...move(box(0.06, 0.34, 0.14, WOOD), -0.24, 0.1, 0.03), ...move(box(0.06, 0.34, 0.14, WOOD), 0.24, 0.1, 0.03)];
    },
    // 거북선: 철침을 박은 둥근 등, 용머리, 노, 돛 둘
    turtle() {
      const at = [-0.46, -0.36, -0.1, 0.2, 0.36, 0.44], half = [0.1, 0.16, 0.2, 0.19, 0.14, 0.08], hull = at.map((x, i) => [[x, -half[i] * 0.55, 0.06], [x, half[i] * 0.55, 0.06], [x, half[i], 0.26], [x, -half[i], 0.26]]);
      const shell = at.map((x, i) => Array.from({ length: 7 }, (_, k) => { const a = k / 6 * Math.PI; return [x * 0.97, Math.cos(a) * half[i] * 1.06, 0.26 + Math.sin(a) * (0.06 + half[i] * 0.55)]; }));
      const sail = (x, h) => [...beam([x, 0, 0.3], [x, 0, h], 0.022, WOOD), ...move(box(0.012, 0.3, 0.3, '#d9c08f'), x + 0.018, 0, h - 0.34), ...row(4, i => beam([x + 0.03, -0.15, h - 0.32 + i * 0.085], [x + 0.03, 0.15, h - 0.32 + i * 0.085], 0.01, '#b3935c'))];
      return [
        ...loft(hull, '#9a6c43'), ...loft(shell, '#5f7567'), ...row(5, (i, t) => [-50, -18, 18, 50].flatMap(a => { const x = -0.34 + t * 0.62, r = 0.16 - Math.abs(t - 0.45) * 0.08; return move(tube(0.012, 0.001, 0.05, '#d4d0c4', 4), x, Math.sin(a * RAD) * r, 0.25 + Math.cos(a * RAD) * (0.06 + r * 0.55)); })),
        ...beam([0.4, 0, 0.27], [0.5, 0, 0.43], 0.06, '#7d8f5f'), ...move(turn(box(0.14, 0.08, 0.07, '#8ea06b'), 'y', -6), 0.54, 0, 0.41), ...move(box(0.06, 0.06, 0.02, RED), 0.6, 0, 0.405), ...[-1, 1].flatMap(s => beam([0.5, s * 0.025, 0.48], [0.45, s * 0.05, 0.54], 0.016, PALE)),
        ...row(6, (i, t) => [-1, 1].flatMap(s => beam([-0.3 + t * 0.56, s * 0.17, 0.2], [-0.34 + t * 0.56, s * 0.36, 0.05], 0.016, '#c9a77c'))), ...sail(-0.16, 0.92), ...sail(0.14, 0.84),
      ];
    },
    // 피라미드: 큰 것과 작은 것
    pyramid() {
      const heap = (w, h, n) => row(n, i => move(box(w * (1 - i / n), w * (1 - i / n), h / n, i % 2 ? '#d8bf8c' : '#cfb47e'), 0, 0, i * h / n));
      return [...move(heap(0.66, 0.5, 11), -0.06, -0.08, 0), ...move(heap(0.24, 0.18, 6), 0.3, 0.22, 0), ...move(heap(0.18, 0.13, 5), 0.02, 0.34, 0)];
    },
    // 파르테논 신전
    temple() {
      const w = 0.84, d = 0.5, MARBLE = '#e9e2d3', col = (x, y) => [...move(tube(0.032, 0.025, 0.34, MARBLE, 8), x, y, 0.1), ...move(box(0.07, 0.07, 0.022, '#ded6c5'), x, y, 0.435)];
      return [
        ...row(3, i => move(box(w + 0.1 - i * 0.05, d + 0.1 - i * 0.05, 0.035, i % 2 ? '#ddd5c4' : '#d3cab8'), 0, 0, i * 0.034)), ...move(box(w * 0.66, d * 0.5, 0.34, '#d8cfbd'), 0, 0, 0.1),
        ...row(8, (i, t) => [-1, 1].flatMap(s => col((t - 0.5) * (w - 0.08), s * (d / 2 - 0.045)))), ...row(3, (i, t) => [-1, 1].flatMap(s => col(s * (w / 2 - 0.04), (i - 1) * 0.105))),
        ...move(box(w, d, 0.07, '#e1d9c8'), 0, 0, 0.455), ...turn(slab([[-d / 2 - 0.02, 0.525], [d / 2 + 0.02, 0.525], [0, 0.68]], w + 0.03, '#cdc3ae'), 'z', 90),
      ];
    },
    // 만리장성: 언덕을 넘는 성벽과 망루 둘
    wall() {
      const path = [[-0.46, 0.2, 0.06], [-0.3, 0.14, 0.14], [-0.12, 0.02, 0.24], [0.06, -0.04, 0.3], [0.22, -0.02, 0.25], [0.36, -0.14, 0.16], [0.45, -0.26, 0.08]], BRICK = '#bda98a';
      const part = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), s = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], up = (p, k, z) => [p[0] + s[0] * k, p[1] + s[1] * k, z]; return [
        ...loft([a, b].map(p => [up(p, -0.055, 0), up(p, 0.055, 0), up(p, 0.045, p[2] + 0.13), up(p, -0.045, p[2] + 0.13)]), BRICK),
        ...[0.15, 0.5, 0.85].flatMap(t => { const m = [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t); return [-0.04, 0.04].flatMap(k => move(turn(box(0.04, 0.02, 0.035, '#a8936f'), 'z', Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD), m[0] + s[0] * k, m[1] + s[1] * k, m[2] + 0.13)); })]; };
      const tower = ([x, y, z], h) => [...move(tube(0.13, 0.11, h + z, '#b39d7b', 4, Math.PI / 4), x, y, 0), ...move(box(0.2, 0.2, 0.025, '#9c8661'), x, y, z + h), ...[-1, 1].flatMap(i => [-1, 1].flatMap(j => move(box(0.045, 0.045, 0.045, '#b39d7b'), x + i * 0.075, y + j * 0.075, z + h + 0.025))), ...move(box(0.05, 0.005, 0.07, DARK), x, y + 0.088, z + h - 0.11)];
      const hill = loft([ring(0.49, 0, 14), ring(0.4, 0.07, 14), ring(0.22, 0.17, 14), ring(0.03, 0.22, 14)], GREEN);
      return [...hill, ...path.slice(1).flatMap((b, i) => part(path[i], b)), ...tower(path[1], 0.26), ...tower(path[4], 0.28)];
    },
    // 범선: 배 한 척, 돛대 셋, 붉은 십자 돛
    ship() {
      const at = [-0.44, -0.3, 0, 0.26, 0.42, 0.5], half = [0.11, 0.15, 0.16, 0.12, 0.06, 0.006], top = [0.34, 0.27, 0.22, 0.25, 0.3, 0.34];
      const hull = at.map((x, i) => [[x * 0.92, -half[i] * 0.3, 0.03], [x * 0.92, half[i] * 0.3, 0.03], [x, half[i], top[i] * 0.65], [x, half[i] * 0.92, top[i]], [x, -half[i] * 0.92, top[i]], [x, -half[i], top[i] * 0.65]]);
      const sail = (x, z, w, h, cross) => { const bow = k => 0.07 * Math.sin(k * Math.PI), at = (i, j) => [x + bow(j / 4) + 0.015, (i / 4 - 0.5) * w * (1 - 0.12 * j / 4), z + h * j / 4]; return [
        ...loft(Array.from({ length: 5 }, (_, j) => Array.from({ length: 5 }, (_, i) => at(i, j))), SAIL, true), ...beam([x, -w / 2, z + h], [x, w / 2, z + h], 0.016, WOOD),
        ...(cross ? [0, 1, 2, 3].flatMap(j => beam([at(2, j)[0] + 0.008, 0, at(2, j)[2]], [at(2, j + 1)[0] + 0.008, 0, at(2, j + 1)[2]], 0.035, RED, 0.008)).concat(beam([at(2, 2)[0] + 0.01, -w * 0.3, z + h / 2], [at(2, 2)[0] + 0.01, w * 0.3, z + h / 2], 0.008, RED, 0.035)) : [])]; };
      const mast = (x, h) => [...beam([x, 0, 0.2], [x, 0, h], 0.022, '#86623f'), ...move(box(0.1, 0.006, 0.04, RED), x - 0.055, 0, h - 0.04)];
      return [...loft(hull, '#96663d'), ...at.slice(1).flatMap((x, i) => [-1, 1].flatMap(s => beam([at[i], s * half[i], top[i] * 0.66], [x, s * half[i + 1], top[i + 1] * 0.66], 0.02, '#6f4a2c'))), ...move(box(0.18, 0.2, 0.09, '#a9774a'), -0.34, 0, 0.3), ...mast(-0.28, 0.72), ...mast(-0.02, 1), ...mast(0.24, 0.8), ...sail(-0.28, 0.42, 0.22, 0.24), ...sail(-0.02, 0.36, 0.38, 0.34, true), ...sail(-0.02, 0.74, 0.24, 0.17), ...sail(0.24, 0.38, 0.28, 0.3, true), ...beam([0.46, 0, 0.3], [0.64, 0, 0.42], 0.018, WOOD)];
    },
    // 증기 기관차와 탄수차
    train() {
      const wheel = (x, y, r) => move(turn([...tube(r, r, 0.025, '#6c3b33', 14), ...move(tube(r * 0.72, r * 0.72, 0.004, '#a9584c', 14), 0, 0, 0.025), ...move(tube(r * 0.22, r * 0.22, 0.012, GOLD, 8), 0, 0, 0.025)], 'x', -90), x, y, r + 0.05), lay = (f, x, z) => move(turn(f, 'y', 90), x, 0, z);
      return [
        ...row(8, (i, t) => move(box(0.05, 0.34, 0.02, '#8b6a4a'), (t - 0.5) * 0.9, 0, 0)), ...[-1, 1].flatMap(s => move(box(0.96, 0.02, 0.03, IRON), 0, s * 0.115, 0.02)),
        ...lay(tube(0.115, 0.115, 0.5, '#48525f', 14), -0.1, 0.33), ...[0, 0.16, 0.32, 0.49].flatMap(x => lay(tube(0.12, 0.12, 0.014, GOLD, 14), -0.1 + x, 0.33)), ...move(box(0.56, 0.16, 0.05, '#7a3f36'), 0.14, 0, 0.17),
        ...move(tube(0.045, 0.04, 0.34, DARK, 10), 0.33, 0, 0.42), ...move(tube(0.045, 0.07, 0.05, DARK, 10), 0.33, 0, 0.76), ...move(tube(0.035, 0.03, 0.1, GOLD, 8), 0.06, 0, 0.43), ...move(ball(0.032, GOLD, 8, 4), 0.06, 0, 0.53),
        ...[0.28, 0.02].flatMap(x => [wheel(x, 0.125, 0.115), turn(wheel(-x, 0.125, 0.115), 'z', 180)].flat()), ...beam([0.02, 0.16, 0.165], [0.28, 0.16, 0.165], 0.014, '#d7d2c6'),
        ...move(box(0.26, 0.24, 0.16, '#7a3f36'), -0.32, 0, 0.17), ...row(6, i => move(ball(0.055, '#2f323a', 6, 4), -0.4 + (i % 3) * 0.08, i < 3 ? -0.05 : 0.05, 0.34)), ...[-0.4, -0.24].flatMap(x => [wheel(x, 0.125, 0.07), turn(wheel(-x, 0.125, 0.07), 'z', 180)].flat()),
      ];
    },
    // 에펠탑
    tower() {
      const P = [[0, 0.33, 0.07], [0.12, 0.25, 0.06], [0.24, 0.185, 0.05], [0.42, 0.11, 0.038], [0.6, 0.068, 0.028], [0.8, 0.036, 0.02], [1.04, 0.012, 0.01]], C = '#8a6f5a', D = '#a1846b', four = f => [0, 90, 180, 270].flatMap(a => turn(f, 'z', a));
      return [
        ...four(P.slice(1).flatMap(([z, w, t], i) => beam([P[i][1], P[i][1], P[i][0]], [w, w, z], (t + P[i][2]) / 2, C))), ...four(P.slice(2).flatMap(([z, w], i) => { const [z0, w0] = P[i + 1]; return [...beam([-w0, w0, z0], [w, w, z], 0.014, D), ...beam([w0, w0, z0], [-w, w, z], 0.014, D)]; })),
        ...four(row(8, i => { const at = k => { const a = k / 8 * Math.PI; return [Math.cos(a) * 0.22, 0.28 - 0.06 * Math.sin(a), 0.03 + Math.sin(a) * 0.16]; }; return beam(at(i), at(i + 1), 0.016, D); })),
        ...move(box(0.44, 0.44, 0.026, D), 0, 0, 0.23), ...move(box(0.26, 0.26, 0.022, D), 0, 0, 0.415), ...move(box(0.08, 0.08, 0.03, D), 0, 0, 0.95), ...beam([0, 0, 1], [0, 0, 1.15], 0.01, C), ...four(move(box(0.13, 0.13, 0.03, STONE), 0.33, 0.33, 0)),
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
    // 달 착륙선과 깃발
    lander() {
      const leg = a => turn([...beam([0.2, 0, 0.3], [0.42, 0, 0.03], 0.024, GOLD), ...beam([0.19, 0.08, 0.2], [0.38, 0, 0.09], 0.014, '#d8d3c7'), ...beam([0.19, -0.08, 0.2], [0.38, 0, 0.09], 0.014, '#d8d3c7'), ...move(tube(0.06, 0.05, 0.02, '#d8d3c7', 10), 0.42, 0, 0.01)], 'z', a);
      return [
        ...[45, 135, 225, 315].flatMap(leg), ...move(tube(0.24, 0.24, 0.2, '#cfa44f', 8, Math.PI / 8), 0, 0, 0.16), ...move(tube(0.245, 0.245, 0.02, '#8d6f35', 8, Math.PI / 8), 0, 0, 0.25), ...move(tube(0.04, 0.09, 0.1, IRON, 10), 0, 0, 0.06),
        ...move(loft([ring(0.17, 0, 8, 0.4), ring(0.2, 0.09, 8, 0.4), ring(0.17, 0.22, 8, 0.4), ring(0.08, 0.28, 8, 0.4)], '#d3d3d0'), 0, 0, 0.37), ...move(turn(tube(0.085, 0.085, 0.06, '#b9bab8', 10), 'x', -90), 0, 0.15, 0.48), ...[-1, 1].flatMap(s => move(box(0.05, 0.012, 0.05, DARK), s * 0.075, 0.188, 0.55)),
        ...move(tube(0.02, 0.075, 0.035, PALE, 10), 0.1, -0.03, 0.68), ...beam([0.1, -0.03, 0.62], [0.1, -0.03, 0.69], 0.014, IRON), ...beam([-0.1, 0, 0.62], [-0.1, 0, 0.78], 0.01, IRON),
        ...beam([-0.36, 0.3, 0], [-0.36, 0.3, 0.38], 0.014, '#d8d3c7'), ...move(box(0.18, 0.008, 0.11, PALE), -0.27, 0.3, 0.26), ...row(3, i => move(box(0.18, 0.01, 0.018, RED), -0.27, 0.3, 0.27 + i * 0.037)), ...move(box(0.07, 0.012, 0.05, '#3f5f92'), -0.325, 0.3, 0.32),
      ];
    },
  };
  // 사건 번호 → 모형. 나머지 사건은 모형이 생길 때마다 여기에 더한다
  const OF = { 'KB2333-01': 'dolmen', 'K1377-01': 'type', 'K1443-01': 'book', 'K1592-02': 'turtle', 'WB2560-01': 'pyramid', 'EB0508-01': 'temple', 'AB0221-01': 'wall', 'W1492-01': 'ship', 'E1825-01': 'train', 'E1889-01': 'tower', 'N1903-01': 'plane', 'W1969-01': 'lander' };

  const YAW = { ship: 48, turtle: 24, train: 24, wall: 0, tower: -20, plane: 28 }; // 잘 알아보이는 쪽으로 돌려 세운다. 없으면 -24도

  // 면을 세모로 나눠 [자리 3, 수직 방향 3, 색 3]씩 늘어놓는다
  function mesh(name) {
    const out = [];
    for (const { p, c } of SHAPES[name]()) {
      const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
      for (let i = 2; i < p.length; i++) {
        const [u, v] = [p[i - 1], p[i]].map(q => q.map((x, k) => x - p[0][k])), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
        if (l > 1e-9) for (const q of [p[0], p[i - 1], p[i]]) out.push(...q, ...n.map(x => x / l), r, g, b);
      }
    }
    return new Float32Array(out);
  }
  if (typeof module !== 'undefined') { module.exports = { OF, SHAPES, mesh }; return; }

  /* ---------- 그리기 ---------- */
  // 판의 점을 화면으로 옮기는 식은 space.js의 camera.to와 같다
  const VERTEX = `attribute vec3 p, n, c; uniform vec4 uCam, uAng; uniform vec4 uAt; uniform vec2 uView, uYaw; uniform vec3 uBase; uniform mediump float uShade; uniform float uFloor; uniform float uFade; varying vec3 col;
    void main() {
      vec3 q = vec3(p.x * uYaw.x - p.y * uYaw.y, p.x * uYaw.y + p.y * uYaw.x, p.z) * uAt.w + uAt.xyz;
      vec3 m = vec3(n.x * uYaw.x - n.y * uYaw.y, n.x * uYaw.y + n.y * uYaw.x, n.z);
      float ct = uAng.x, st = uAng.y, cr = uAng.z, sr = uAng.w;
      vec3 right = vec3(cr, -sr, 0.), front = vec3(sr, cr, 0.);
      if (uShade > 0.) { q += (right * .55 - front * .3) * (q.z - uFloor); q.z = uFloor; }
      float far = dot(front, q), w = uCam.z - far * st - q.z * ct, k = uCam.w * uCam.z;
      vec2 s = uCam.xy * w + vec2(dot(right, q), far * ct - q.z * st) * k;
      float a = uCam.z * .03, b = uCam.z * 6.;
      gl_Position = vec4((s.x / uView.x * 2. - w), (w - s.y / uView.y * 2.), (b + a) / (b - a) * w - 2. * a * b / (b - a), w);
      vec3 eye = front * st + vec3(0., 0., ct);
      if (dot(m, eye) < 0.) m = -m;
      float sun = max(0., dot(m, normalize(-right * .55 + front * .45 + vec3(0., 0., .9)))), sky = .5 + .5 * m.z;
      vec3 base = c.r < 0. ? mix(uBase, vec3(1.), c.g) : c;
      col = mix(base * (.5 + .2 * sky + .42 * sun), vec3(.97, .965, .95), uFade);
    }`;
  const FRAGMENT = 'precision mediump float; varying vec3 col; uniform float uShade; void main() { gl_FragColor = uShade > 0. ? vec4(.06, .07, .1, 1.) * uShade : vec4(col, 1.); }';
  const canvas = document.createElement('canvas');
  canvas.className = 'models';
  canvas.setAttribute('aria-hidden', 'true');
  let gl = null, at = null, made = new Map(), ok = false, dpr = 1, used = false;

  function start() {
    gl = canvas.getContext('webgl', { antialias: true, stencil: true, alpha: true });
    if (!gl) return false;
    const program = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(program, s); }
    ['p', 'n', 'c'].forEach((n, i) => gl.bindAttribLocation(program, i, n));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    at = Object.fromEntries(['uCam', 'uAng', 'uAt', 'uView', 'uYaw', 'uBase', 'uShade', 'uFade', 'uFloor'].map(n => [n, gl.getUniformLocation(program, n)]));
    for (const i of [0, 1, 2]) gl.enableVertexAttribArray(i);
    gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.STENCIL_TEST);
    made = new Map();
    return true;
  }
  try { ok = start(); } catch { ok = false; } // 안 되는 기기에서는 모형 없이 지금 모습 그대로
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ok = false; });
  canvas.addEventListener('webglcontextrestored', () => { ok = start(); size(canvas.width / dpr, canvas.height / dpr); });

  function size(w, h) {
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const STAND = 0.045; // 받침의 높이. 색은 지역마다 달라 그릴 때 칠한다
  function part(name) {
    if (!made.has(name)) {
      const faces = mesh(name), stand = new Float32Array(tube(0.56, 0.54, STAND, '', 28).flatMap(({ p }) => { const out = []; for (let i = 2; i < p.length; i++) { const flat = p.length > 4, n = flat ? [0, 0, 1] : [(p[0][0] + p[1][0]) / 1.1, (p[0][1] + p[1][1]) / 1.1, 0]; for (const q of [p[0], p[i - 1], p[i]]) out.push(...q, ...n, -1, flat ? 0.45 : 0.12, 0); } return out; }));
      for (let i = 2; i < faces.length; i += 9) faces[i] += STAND;
      const all = new Float32Array(stand.length + faces.length), buffer = gl.createBuffer();
      all.set(stand);
      all.set(faces, stand.length);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, all, gl.STATIC_DRAW);
      let high = 0;
      for (let i = 2; i < faces.length; i += 9) high = Math.max(high, faces[i]);
      made.set(name, { buffer, high, stand: stand.length / 9, n: faces.length / 9 });
    }
    return made.get(name);
  }

  // list: [{ name, at: [판의 가로, 세로], size, color, faded, eye }]. eye: 그 모형을 보는 카메라의 값(space.js의 eye)
  function draw(list) {
    if (!ok || (!list.length && !used)) return;
    used = !!list.length;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.uniform2f(at.uView, canvas.width / dpr, canvas.height / dpr);
    const shade = on => { gl.uniform1f(at.uShade, on ? 0.15 : 0); gl[on ? 'enable' : 'disable'](gl.BLEND); gl.depthMask(!on); };
    // 그림자는 스텐실로 겹친 곳을 한 번만 칠한다: 바닥은 0인 곳에, 받침 위는 그 받침의 번호가 적힌 곳에만
    list.forEach((m, i) => {
      const { buffer, stand, n } = part(m.name), { eye: e } = m, yaw = (YAW[m.name] ?? -24) * RAD, top = STAND * m.size;
      m.set = () => {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        for (const k of [0, 1, 2]) gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 36, k * 12);
        gl.uniform4f(at.uCam, e.cx, e.cy, e.d, e.k);
        gl.uniform4f(at.uAng, e.ct, e.st, e.cr, e.sr);
        gl.uniform4f(at.uAt, m.at[0], m.at[1], 0, m.size);
        gl.uniform2f(at.uYaw, Math.cos(yaw), Math.sin(yaw));
        gl.uniform3f(at.uBase, ...m.color.match(/\d+/g).map(v => v / 255)); // rgb(…)
        gl.uniform1f(at.uFade, m.faded ? 0.5 : 0);
      };
      m.set();
      shade(true);
      gl.uniform1f(at.uFloor, 0);
      gl.stencilFunc(gl.EQUAL, 0, 255);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
      gl.drawArrays(gl.TRIANGLES, 0, stand + n);
      Object.assign(m, { stand, n, top, id: 2 + i * 2 % 250 });
    });
    for (const m of list) {
      m.set();
      shade(false);
      gl.stencilFunc(gl.ALWAYS, m.id, 255);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      gl.drawArrays(gl.TRIANGLES, 0, m.stand);
      shade(true);
      gl.uniform1f(at.uFloor, m.top * 1.02);
      gl.stencilFunc(gl.EQUAL, m.id, 255);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
      gl.drawArrays(gl.TRIANGLES, m.stand, m.n);
      shade(false);
      gl.stencilFunc(gl.ALWAYS, 0, 255);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      gl.drawArrays(gl.TRIANGLES, m.stand, m.n);
    }
  }
  // high: 크기가 1일 때의 높이
  root.Models = { canvas, size, draw, of: e => ok && OF[e.id] || null, high: name => part(name).high, WIDE: 0.56 };
})(this);
