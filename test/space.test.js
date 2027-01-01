// 3D 계산 시험. 쓰는 법: node test/space.test.js
const assert = require('assert'), S = require('../js/space.js');
const near = (a, b, e, m) => assert(Math.abs(a - b) <= e, `${m}: ${a}, 맞는 값 ${b}`);
for (const [W, H, w, h] of [[1512, 812, 1512, 830], [390, 756, 390, 770], [844, 302, 844, 310], [390, 368, 390, 376]]) for (const tilt of [35, 50, 60]) for (const turn of [-15, 0, 12]) {
  const cam = S.camera({ W, H, w, h, tilt, turn }), name = `${W}x${H} ${tilt}도 ${turn}도`, m = cam.matrix.slice(9, -1).split(',').map(Number);
  for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h], [w * 0.3, h * 0.7]]) {
    const [sx, sy] = cam.to(x, y), p = m[3] * x + m[7] * y + m[15];
    near((m[0] * x + m[4] * y + m[12]) / p, sx, 1e-6, name + ' 행렬 x'); near((m[1] * x + m[5] * y + m[13]) / p, sy, 1e-6, name + ' 행렬 y');
    const [fx, fy] = cam.from(sx, sy); near(fx, x, 1e-6, name + ' 되짚기 x'); near(fy, y, 1e-6, name + ' 되짚기 y');
    assert(sx >= 3.9 && sy <= H - 3.9 && sy >= 0.2 * H - 5, name + ' 바닥판이 화면 안에');
    if (!turn) assert(sx <= W - 3.9, name + ' 돌리지 않으면 오른쪽도 다 보임');
    const [ax, ay] = cam.to(x, y, 100); assert(ay < sy - 12 && Math.abs(ax - sx) < 25, name + ' 공중은 위로'); // 멀리서 보므로 기둥은 거의 곧게 선다
    assert(cam.to(x, y, 200)[1] < ay, name + ' 높을수록 위로');
  }
  assert(cam.to(0, 0)[2] < cam.to(0, h)[2], name + ' 먼 쪽이 작다');
  assert(cam.to(w, 0)[0] - cam.to(0, 0)[0] > 0);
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
console.log('3D 계산 시험 통과');
