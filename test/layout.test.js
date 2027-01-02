// 배치 계산 시험. 쓰는 법: node test/layout.test.js
const assert = require('assert');
const C = require('../js/config.js'), L = require('../js/layout.js'), T = require('../js/table.js'), BASE = require('../js/base-data.js');
const lands = T.lands(BASE.나라), { items: events, errors } = T.events(BASE.사건, lands.items);
assert.deepEqual([...lands.errors, ...errors], []);

// 자리: 양 끝, 0년 없음, 늘 오른쪽으로
assert.equal(L.place(L.time(-3500)), 0);
assert.equal(L.place(L.time(2030)), 1);
assert.equal(L.time(1) - L.time(-1), 1);
for (const [y, p] of C.KNOTS) assert(Math.abs(L.place(L.time(y)) - p / 100) < 1e-9, `눈금 ${y}`);
for (const real of [false, true]) for (let y = -3500; y < 2030; y++) assert(L.place(y + 1, real) >= L.place(y, real));
assert(Math.abs(L.place(L.time(-735), true) - 0.5) < 0.001, '진짜 길이는 고르게');
assert.deepEqual([15, 13, 12, 10, 9, 7, 6, 4, 3, 0].map(L.starsOf), [5, 5, 4, 4, 3, 3, 2, 2, 1, 1]);

// 줄: 첫 지역은 늘 고정, 접으면 한 줄, 펴면 맨 위 줄과 나라마다 한 줄, 나라를 더하면 줄도 는다
const land = (order, region, name) => ({ order, region, name, color: '#000000' });
const few = [land(3, '유럽', '독일'), land(1, '한국', '한국'), land(2, '유럽', C.MANY), land(4, '중동', '이집트')];
const kinds = closed => L.lanesOf(few, r => closed.includes(r)).map(l => `${l.kind} ${l.name}`);
assert.deepEqual(kinds([]), ['home 한국', 'open 유럽', 'land 독일', 'open 중동', 'land 이집트']);
assert.deepEqual(kinds(['유럽', '한국']), ['home 한국', 'closed 유럽', 'open 중동', 'land 이집트']);
assert.equal(L.lanesOf([...few, land(3.5, '유럽', '영국')], () => false)[3].name, '영국');
const open = L.lanesOf(few, () => false), shut = L.lanesOf(few, () => true), at = (lanes, region, land, stars) => L.laneFor(lanes, { region, land, stars });
assert.deepEqual([at(open, '유럽', null, 1), at(open, '유럽', '독일', 1), at(open, '한국', null, 3), at(open, '유럽', '숨긴 나라', 5)], [1, 2, 0, -1]);
assert.deepEqual([at(shut, '유럽', '독일', 3), at(shut, '유럽', '독일', 2), at(shut, '유럽', null, undefined), at(shut, '유럽', '독일', undefined)], [1, -1, 1, -1]);

// 나라를 고르면 고른 줄만. 한국을 빼도 다른 지역이 맨 위에 고정되지 않는다
const some = (...keys) => L.lanesOf(few, () => true, (r, l) => keys.includes(`${r}/${l}`)).map(l => `${l.kind} ${l.name}`);
assert.deepEqual(some('유럽/독일', '중동/이집트'), ['land 독일', 'land 이집트']);
assert.deepEqual(some('한국/한국', '유럽/여러 나라'), ['home 한국', 'open 유럽 여러 나라']);
const part = L.lanesOf(few, () => true, (r, l) => l === '독일');
assert.deepEqual([at(part, '유럽', '독일', 1), at(part, '유럽', null, 5), at(part, '중동', '이집트', 5)], [0, -1, -1]);

// 차례 바꾸기: 나라를 지역 밖으로 빼면 따로 서고, 접어도 남고, 시트가 바뀌어도 깨지지 않는다
const more = [...few, land(3.5, '유럽', '영국'), land(5, '중동', '이란')], keysOf = s => L.orderOf(more, s).map(t => t.key), base = ['유럽', '유럽/독일', '유럽/영국', '중동', '중동/이집트', '중동/이란'];
assert.deepEqual(keysOf(), base);
const top = L.moveTo(L.orderOf(more), '중동/이란', 0); assert.deepEqual(top, ['중동/이란', ...base.slice(0, 5)]); assert.deepEqual(L.orderOf(more, top).map(t => t.own), [false, false, true, true, false, true]);
const shown = (s, shut) => L.lanesOf(more, () => shut, null, s).map(l => `${l.kind} ${l.name}`);
assert.deepEqual(shown(top, true), ['home 한국', 'land 이란', 'closed 유럽', 'closed 중동']);
assert.equal(L.laneFor(L.lanesOf(more, () => true, null, top), { region: '중동', land: '이란', stars: 1 }), 1); assert.equal(L.laneFor(L.lanesOf(more, () => true, null, top), { region: '중동', land: null, stars: 5 }), 3);
assert.deepEqual(L.lanesOf(more, () => true, (r, l) => ['이란', '독일'].includes(l), top).map(l => l.name), ['이란', '독일']);
// 다른 지역 사이에 놓아도 그 지역의 나머지 나라는 묶여 있다
const mid = L.moveTo(L.orderOf(more), '유럽/독일', 5); assert.deepEqual(mid, ['유럽', '유럽/영국', '중동', '중동/이집트', '유럽/독일', '중동/이란']); assert.deepEqual(shown(mid, true), ['home 한국', 'closed 유럽', 'closed 중동', 'land 독일']);
// 지역을 옮기면 제 나라를 데리고 가고, 다른 지역의 가운데에는 놓지 못한다
const swap = L.moveTo(L.orderOf(more), '중동', 0); assert.deepEqual(swap, ['중동', '중동/이집트', '중동/이란', '유럽', '유럽/독일', '유럽/영국']); assert.deepEqual([0, 1, 2, 3, 6].map(i => L.canDrop(L.orderOf(more), '중동', i)), [true, false, false, true, true]);
// 시트에 나라가 새로 생기거나 없어졌을 때
assert.deepEqual(keysOf(['중동/이란', '유럽', '유럽/영국', '없어진 곳/나라', '중동', '중동/이집트']), ['중동/이란', '유럽', '유럽/독일', '유럽/영국', '중동', '중동/이집트']);
assert.deepEqual(keysOf([]), base); assert.deepEqual(keysOf(['유럽/영국']), ['유럽', '유럽/독일', '유럽/영국', '중동', '중동/이집트', '중동/이란']);
// 범위의 선: 자리를 해로 바꾸면 그 해가 다시 그 자리에 온다
for (const real of [false, true]) for (const y of [-3500, -300, -1, 1, 500, 1592, 1910, 2029]) assert.equal(L.yearAtPlace(L.place(L.time(y), real), real), y, `${y} ${real}`);

// 시대 띠 누르기: 좁은 띠도 손가락 너비로, 겹치면 좁은 것 먼저
const spans = { 넓음: [0, 400], 좁음: [400, 406], 더좁음: [406, 410], 끝: [410, 900] }, hit = x => L.eraAt(Object.keys(spans), x, k => spans[k]);
assert.deepEqual([hit(200), hit(390), hit(403), hit(409), hit(425), hit(600), hit(-5)], ['넓음', '좁음', '좁음', '더좁음', '더좁음', '끝', undefined]);

// 줄의 높이: 연표 전체가 딱 들어오고, 맨 윗줄에는 카드가 들어가고, 다가가면 모두 같은 비율로 커진다
for (const H of [276, 342, 730, 786]) for (const closed of [false, true]) {
  const lanes = L.lanesOf(lands.items, () => closed), { rows, most } = L.rows(lanes, H, 70);
  assert(Math.abs(rows.at(-1).y + rows.at(-1).h - H) < 1e-6 && rows[0].h >= 70 && rows.every((r, i) => r.h > 0 && (!i || Math.abs(r.y - rows[i - 1].y - rows[i - 1].h) < 1e-6)));
  assert(most >= 2.5 && most <= 9); assert.deepEqual([1, 2, 90].map(z => L.grow(z, most)), [1, 2, most]);
}
assert.equal(L.rows([{ kind: 'land' }], 500, 70).rows[0].h, 500);
// 테마: 사건 수만큼 높고, 없는 줄은 얇고, 모두 더하면 화면 높이
for (const H of [212, 240, 440, 760]) for (const counts of [[0, 1, 18], [5, 0, 0, 2], [0, 1, 1, 1, 1, 1, 1, 9], [0, 2, 1, 1, 2, 1, 7, 1]]) {
  const r = L.rows(counts.map(() => ({ kind: 'land' })), H, counts.map(() => 70), counts).rows, sum = r.reduce((a, b) => a + b.h, 0);
  assert(Math.abs(sum - H) < 1e-6 && Math.abs(r.at(-1).y + r.at(-1).h - H) < 1e-6, `${H} ${sum}`);
  r.forEach((a, i) => r.forEach((b, j) => assert(!(counts[i] > counts[j] && i && j) || a.h >= b.h, `${counts} ${H}`))); assert(r.every((a, i) => a.h > 0 && (!i || counts[i] || a.h <= 30)));
  const k = counts.findIndex(n => n); assert(r[k].y + r[k].h > 69.9, `${counts} ${H}: 첫 사건 줄까지 카드가 들어갈 높이`);
}
assert(C.SCALES.every(s => C.STEPS.includes(s)));

const zooms = [];
for (let z = 1; z < 90; z *= 1.07) zooms.push(z);
zooms.push(...C.STEPS);
function check(name, items, W, H, most, real, seats, pins = []) {
  for (const s of seats.values()) assert(Math.abs(s.dx) <= C.NUDGE);
  for (const zoom of zooms) {
    const level = L.levelOf(zoom), total = W * zoom, v = L.grow(zoom, most);
    const out = items.filter(it => seats.get(it.e.id)?.zoom <= zoom).map(it => { const s = seats.get(it.e.id); return { it, x: L.cardX(it.e, s.dx, total, real), y: (it.y + s.f * it.rowH) * v }; });
    out.forEach((a, i) => {
      const { e, h, y, rowH } = a.it;
      assert(a.x >= C.SLOT / 2 - 1e-6 && a.x <= total - C.SLOT / 2 + 1e-6 && a.y - h - C.POINT >= -1e-6 && a.y <= H * v, `${name}: ${e.title} 잘림`);
      assert(a.y > y * v && a.y < (y + rowH) * v, `${name}: ${e.title} 꼭지가 제 줄 밖`);
      assert(level >= 6 - e.stars - 1 || pins.includes(e.id), `${name}: ${e.title} 먼저 나옴`);
      for (const b of out.slice(i + 1)) assert(Math.abs(a.x - b.x) >= C.SLOT - 1e-6 || (a.y < b.y ? b.y - b.it.h - C.POINT >= a.y : a.y - h - C.POINT >= b.y), `${name} 배율 ${zoom}: ${e.title}, ${b.it.e.title} 겹침`);
    });
    // 나올 때가 된 사건은 카드나 묶음 가운데 꼭 한 곳에 있고, 묶음은 보이는 카드에 붙는다
    const groups = L.bundle(items, seats, zoom, W, most, real), held = [...groups.values()].flat().map(e => e.id), shown = out.map(o => o.it.e.id);
    for (const id of groups.keys()) assert(shown.includes(id));
    assert.equal(new Set([...held, ...shown]).size, held.length + shown.length);
    assert(items.filter(it => 6 - it.e.stars <= level).every(it => held.includes(it.e.id) || shown.includes(it.e.id)));
  }
}
const sheet = (W, H, closed) => {
  const lanes = L.lanesOf(lands.items, () => closed), { rows, most } = L.rows(lanes, H, 70), items = events.flatMap(e => { const i = L.laneFor(lanes, e); return i < 0 ? [] : [{ e, h: e.title.length > 9 ? 58 : 44, y: rows[i].y, rowH: rows[i].h }]; });
  return { items, most };
};
for (const [W, H] of [[1512, 786], [1092, 706], [772, 276], [318, 730], [318, 342]]) for (const closed of [false, true]) for (const real of [false, true]) {
  const { items, most } = sheet(W, H, closed), t0 = performance.now(), seats = L.spread(items, W, most, real), ms = performance.now() - t0, name = `${W}x${H} ${closed ? '접음' : '폄'} ${real ? '진짜' : '비율'}`;
  if (!closed) assert.equal(items.length, events.length, '편 화면에는 모든 사건이 있다');
  check(name, items, W, H, most, real, seats);
  console.log(name, `세로 ${most.toFixed(1)}배까지, 배율마다 카드`, C.STEPS.map(z => [...seats.values()].filter(s => s.zoom <= z).length).join(' '), `/ ${items.length}, ${Math.round(ms)}ms`);
}
// 고른 사건은 별이 적어도 전체에서부터 카드로 나오고, 나머지는 그 자리를 비켜 앉는다
{
  const { items, most } = sheet(318, 342, true);
  for (const { e } of items) { const s = L.spread(items, 318, most, false, [e.id]); assert.deepEqual([s.get(e.id).zoom, s.get(e.id).dx], [1, 0], e.title); }
  const it = items.find(i => i.e.title === '정부 수립'); check('고름', items, 318, 342, most, false, L.spread(items, 318, most, false, [it.e.id]), [it.e.id]);
}
// 3D의 자리: 배율과 사건만으로 정해지고, 다가가도 이미 나온 모형과 카드는 그대로이며, 나온 것끼리는 바닥 위에서 떨어져 있다
for (const closed of [false, true]) {
  const { items, most } = sheet(1512, 786, closed), set = { W: 1512, most, real: false, unit: 40, fit: 0.9 }, all = items.map(it => ({ ...it, model: 'x' })), at = L.stands(all, set), name = closed ? '접음' : '폄';
  const r = z => 40 * C.MODEL / 2 * L.grow(z, most), spot = (it, z) => [L.place(it.e.t, false) * 1512 * z, (it.y + at.get(it.e.id).f * it.rowH) * L.grow(z, most)];
  for (const z of C.STEPS) for (const [key, far] of [['model', (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) >= r(z) * 1.85 - 1e-6], ['zoom', (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) >= (C.SLOT + 4) / 0.9 / 0.95 - 1e-6]]) {
    const on = all.filter(it => at.get(it.e.id)[key] <= z); assert(on.length, `${name} ${z}배 ${key} 하나는 있다`);
    on.forEach((a, i) => on.slice(i + 1).forEach(b => assert(far(spot(a, z), spot(b, z)), `${name} ${z}배 ${key} ${a.e.title}, ${b.e.title}`)));
  }
  const last = all.at(-1).e, own = L.stands(all, { ...set, first: [last.id] }); assert(own.get(last.id).zoom <= 1, '테마의 사건은 먼저 선다');
  const more = L.stands(all.map((it, i) => ({ ...it, extra: i === 3 })), set); assert.equal(more.get(all[3].e.id).zoom, Infinity, '고른 동안만 나온 사건은 남의 자리를 잡지 않는다');
}
// 기둥: 세계적인 중요성(합계 × 넓이의 배수)이 클수록 높고, 가장 낮은 것과 높은 것 사이에 있다
{ const all = require('../js/table.js').all(require('../js/base-data.js')).events, C = require('../js/config.js'), by = [...all].sort((a, b) => a.world - b.world), at = t => L.pillar(all.find(e => e.title === t));
  by.forEach((e, i) => assert(C.PILLAR.some(p => p[1] === L.pillar(e)) && (!i || L.pillar(e) >= L.pillar(by[i - 1])), e.title));
  assert(at('문자 발명') > at('임진왜란') && at('임진왜란') > at('행주 대첩'), '기둥의 차례');
  // 단계 사이는 가장 높은 모형과 받침(0.045)보다 크다
  const tall = C.MODEL / 2 / 0.56 * (Math.max(...Object.values(require('../js/shapes.js').HIGH)) + 0.045); C.PILLAR.forEach(([, h], i) => { if (i) assert(h - C.PILLAR[i - 1][1] > tall, `${i}단계의 차이가 모형 한 개의 높이 ${tall}보다 큼`); assert(all.some(e => L.pillar(e) === h), `${i}단계에 사건이 있다`); }); }
{ // 두 줄 이름(28px)이 든 줄은 이름만큼 높고, 모두 더하면 그대로다
  const lanes = ['home', ...Array(18).fill('land')].map((kind, i) => ({ kind, size: [70, i % 4 === 3 ? 28 : 14] })), { rows } = L.rows(lanes, 640, 90); rows.forEach((r, i) => assert(r.h >= lanes[i].size[1], `${i} ${r.h}`)); assert(Math.abs(rows.reduce((n, r) => n + r.h, 0) - 640) < 1e-6);
}
console.log('배치 시험 통과');
