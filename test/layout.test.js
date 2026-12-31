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

// 시대 띠 누르기: 좁은 띠도 손가락 너비로, 겹치면 좁은 것 먼저
const spans = { 넓음: [0, 400], 좁음: [400, 406], 더좁음: [406, 410], 끝: [410, 900] }, hit = x => L.eraAt(Object.keys(spans), x, k => spans[k]);
assert.deepEqual([hit(200), hit(390), hit(403), hit(409), hit(425), hit(600), hit(-5)], ['넓음', '좁음', '좁음', '더좁음', '더좁음', '끝', undefined]);

const zooms = [];
for (let z = 1; z < 90; z *= 1.07) zooms.push(z);
zooms.push(...C.SCALES);
function check(name, list, width, rows, real, seats) {
  for (const s of seats.values()) assert(Math.abs(s.dx) <= C.NUDGE);
  for (const zoom of zooms) {
    const level = L.levelOf(zoom), total = width * zoom;
    const out = list.filter(e => seats.get(e.id)?.level <= level).map(e => ({ e, ...seats.get(e.id), x: L.cardX(e, seats.get(e.id).dx, total, real) }));
    for (const a of out) {
      assert(a.row < rows);
      assert(a.x >= C.SLOT / 2 - 1e-6 && a.x <= total - C.SLOT / 2 + 1e-6, `${name}: ${a.e.title} 잘림`);
      assert(a.level >= 6 - a.e.stars - 1, `${name}: ${a.e.title} 두 단계 먼저 나옴`);
      for (const b of out) if (a !== b && a.row === b.row) assert(Math.abs(a.x - b.x) >= C.SLOT - 1e-6, `${name} 배율 ${zoom}: ${a.e.title}, ${b.e.title} 겹침`);
    }
    // 나올 때가 된 사건은 카드나 묶음 가운데 꼭 한 곳에 있고, 묶음은 보이는 카드에 붙는다
    const groups = L.bundle(list, seats, zoom, width, real), held = [...groups.values()].flat().map(e => e.id), shown = out.map(o => o.e.id);
    for (const id of groups.keys()) assert(shown.includes(id));
    assert.equal(new Set([...held, ...shown]).size, held.length + shown.length);
    assert(list.filter(e => 6 - e.stars <= level).every(e => held.includes(e.id) || shown.includes(e.id)));
  }
}
for (const width of [1512, 1092, 772, 318]) for (const closed of [false, true]) for (const real of [false, true]) {
  const lanes = L.lanesOf(lands.items, () => closed).map(l => ({ ...l, events: [], rowH: 60 }));
  for (const e of events) lanes[L.laneFor(lanes, e)]?.events.push(e);
  if (!closed) assert.equal(lanes.reduce((n, l) => n + l.events.length, 0), events.length, '편 화면에는 모든 사건이 있다');
  for (const l of lanes) l.base = l.events.length ? (l.kind === 'home' ? 2 : 1) : 0;
  const space = 200, out = L.share(lanes, width, space, real);
  assert(out.reduce((n, o, i) => n + (o.rows - lanes[i].base) * 60, 0) <= space && out.every((o, i) => o.rows >= lanes[i].base), '남는 높이 안에서만 층을 더한다');
  const name = `${width} ${closed ? '접음' : '폄'} ${real ? '진짜' : '비율'}`;
  out.forEach((o, i) => check(`${name} ${lanes[i].name}`, lanes[i].events, width, o.rows, real, o.seats));
  console.log(name, '단계마다 카드', C.SCALES.map((_, i) => out.reduce((n, o) => n + [...o.seats.values()].filter(s => s.level <= i + 1).length, 0)).join(' '));
}

// 1단계에서 정한 한국사 줄의 답(너비 1200, 2층)
const korea = events.filter(e => e.region === '한국'), seats = L.seat(korea, 1200, 2, false);
assert.deepEqual(['3·1 운동', '임시정부 수립', '정부 수립', '직지 인쇄', '인천 상륙 작전'].map(t => seats.get(korea.find(e => e.title === t).id)?.level), [2, 3, 4, 4, 5]);

// 고른 사건은 별이 적어도 1단계부터 카드로 나오고, 나머지는 그 자리를 비켜 앉는다
for (const width of [492, 318]) for (const e of korea) {
  const s = L.seat(korea, width, 1, false, [e.id]);
  assert.deepEqual([s.get(e.id).level, s.get(e.id).dx], [1, 0], e.title);
  for (const zoom of C.SCALES) {
    const xs = korea.filter(k => s.get(k.id)?.level <= L.levelOf(zoom)).map(k => L.cardX(k, s.get(k.id).dx, width * zoom, false)).sort((a, b) => a - b);
    assert(xs.every((x, i) => !i || x - xs[i - 1] >= C.SLOT - 1e-6), `${e.title}을(를) 고르면 겹침`);
  }
}
console.log('배치 시험 통과');
