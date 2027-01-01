// 3D 계산 시험. 쓰는 법: node test/space.test.js
const assert = require('assert'), S = require('../js/space.js');
const near = (a, b, e, m) => assert(Math.abs(a - b) <= e, `${m}: ${a}, 맞는 값 ${b}`);
for (const [cx, cy, d, k] of [[844, 471, 4838, 0.93], [231, 438, 2419, 0.88], [458, 175, 2700, 0.9], [844, 700, 51200, 0.93]]) for (const tilt of d > 9999 ? [80, 88] : [0, 35, 50, 72]) for (const turn of [-18, 0, 12, 90, 180, 270, 405]) {
  const cam = S.camera({ cx, cy, d, k, tilt, turn }), name = `${cx},${cy} ${tilt}도 ${turn}도`, W = cx * 2, H = cy * 1.7;
  assert.deepEqual(cam.to(0, 0).map(v => +v.toFixed(9)), [cx, cy, k], name + ' 초점은 제자리');
  for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H], [W * 0.3, H * 0.7]]) {
    const [a, b] = cam.from(x, y), [sx, sy] = cam.to(a, b);
    near(sx, x, 1e-6, name + ' 되짚기 x'); near(sy, y, 1e-6, name + ' 되짚기 y'); assert(cam.ahead(a, b), name + ' 화면 안은 눈앞');
    if (turn % 180 !== 90) near(cam.down(y, a), b, 1e-6, name + ' 세로줄이 만나는 곳'); if (y === H) near(cam.near(a, b), cam.near(...cam.from(cx, y)), 1e-6, name + ' 같은 높이는 같은 깊이');
    const [ox, oy] = [-700, -300], m = cam.matrix(ox, oy).slice(9, -1).split(',').map(Number), [u, v] = [a - ox, b - oy], p = m[3] * u + m[7] * v + m[15];
    near((m[0] * u + m[4] * v + m[12]) / p, x, 1e-6, name + ' 행렬 x'); near((m[1] * u + m[5] * v + m[13]) / p, y, 1e-6, name + ' 행렬 y');
    if (tilt) { const [ax, ay] = cam.to(a, b, 100); assert(ay < y - 12 && Math.abs(ax - x) < 25, name + ' 공중은 위로'); assert(cam.to(a, b, 200)[1] < ay, name + ' 높을수록 위로'); }
  }
  if (tilt) assert(cam.to(-300 * cam.right[1], -300 * cam.below[1])[2] < cam.to(300 * cam.right[1], 300 * cam.below[1])[2], name + ' 먼 쪽이 작다');
  else if (!turn) assert.deepEqual(cam.to(10, 20).map(v => +v.toFixed(6)), [cx + 10 * k, cy + 20 * k, k], name + ' 평면은 그대로');
}
// 자리 잡기: 앉은 것끼리 겹치지 않고, 못 앉은 것은 모두 어느 카드엔가 묶인다
const box = (x, y) => ({ box: [x, y, x + 130, y + 58] });
let seed = 7; const rnd = n => (seed = seed * 16807 % 2147483647) % n;
for (let round = 0; round < 200; round++) {
  const items = Array.from({ length: 60 }, (_, i) => { const x = rnd(1400), y = rnd(500); return { id: i, lane: i % 5, spots: [box(x, y), box(x, y - 20), box(x, y + 20)] }; });
  const blocks = [[1300, 0, 1500, 50]], was = new Set(Array.from({ length: 20 }, () => rnd(60))), { seats, more } = S.settle(items, blocks, was), list = [...seats.values()].map(s => s.box);
  list.forEach((a, i) => { assert(!i || !S.cross(a, blocks[0])); list.slice(i + 1).forEach(b => assert(!S.cross(a, b))); });
  const held = [...more.values()].flat();
  assert.deepEqual([...seats.keys(), ...held].sort((a, b) => a - b), items.map(i => i.id)); assert([...more.keys()].every(k => seats.has(k)));
  assert(seats.has(0), '맨 앞의 것은 앉는다');
}
// 새로 나오는 카드는 틈이 6px는 있어야 하고, 보이던 카드는 딱 붙어도 남는다
const pair = [{ id: 'a', lane: 0, spots: [box(0, 0)] }, { id: 'b', lane: 0, spots: [box(133, 0)] }];
assert(!S.settle(pair).seats.has('b')); assert(S.settle(pair, [], new Set(['b'])).seats.has('b'));
// 먼저 나와 본 카드는 자리가 없으면 묶지 않는다
assert.equal(S.settle([pair[0], { ...pair[1], early: true }]).more.size, 0);
// 선은 두 끝을 지나고 가운데가 솟는다
const a = S.arc([0, 0, 50], [100, 40, 80], 30); assert.deepEqual([a[0], a.at(-1)], [[0, 0, 50], [100, 40, 80]]); assert.equal(a[12][2], 95);
const b = S.bend([0, 100], [300, 100]); assert.deepEqual([b[0], b.at(-1)], [[0, 100], [300, 100]]); assert(b[12][1] < 85); assert(S.bend([300, 0], [0, 200], -1, 1).every(p => p.every(Number.isFinite)));
// 조각 자르기: 네모 안만 남고, 선이 지나는 길이가 맞다
const diamond = [[0, -10], [10, 0], [0, 10], [-10, 0]], part = S.cut(diamond, [-5, -100, 5, 3]);
assert.deepEqual(S.range(part, 0), [-5, 5]); assert.deepEqual(S.range(part, 1), [-10, 3]); assert.deepEqual(S.chord(part, 1, 0), [-5, 5]); assert.deepEqual(S.chord(part, 0, 5), [-5, 3]); assert.equal(S.chord(part, 1, 4), null);
assert.equal(S.cut(diamond, [20, 20, 30, 30]).length, 0);
console.log('3D 계산 시험 통과');
