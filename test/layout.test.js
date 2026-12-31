// 배치 계산 시험. 쓰는 법: node test/layout.test.js
const assert = require('assert');
const C = require('../js/config.js'), L = require('../js/layout.js'), T = require('../js/table.js'), BASE = require('../js/base-data.js');
const { items: events, errors } = T.events(BASE.사건);
assert.deepEqual(errors, []);

// 자리: 양 끝, 0년 없음, 늘 오른쪽으로
assert.equal(L.place(L.time(-3500)), 0);
assert.equal(L.place(L.time(2030)), 1);
assert.equal(L.time(1) - L.time(-1), 1);
for (const [y, p] of C.KNOTS) assert(Math.abs(L.place(L.time(y)) - p / 100) < 1e-9, `눈금 ${y}`);
for (const real of [false, true]) for (let y = -3500; y < 2030; y++) assert(L.place(y + 1, real) >= L.place(y, real));
assert(Math.abs(L.place(L.time(-735), true) - 0.5) < 0.001, '진짜 길이는 고르게');
assert.deepEqual([15, 13, 12, 10, 9, 7, 6, 4, 3, 0].map(L.starsOf), [5, 5, 4, 4, 3, 3, 2, 2, 1, 1]);

const zooms = [];
for (let z = 1; z < 90; z *= 1.07) zooms.push(z);
zooms.push(...C.SCALES);
for (const width of [1600, 1200, 800]) for (const size of ['big', 'small']) for (const real of [false, true]) {
  const name = `${width} ${size} ${real ? '진짜' : '비율'}`, rows = C.ROWS[size], seats = L.seat(events, width, rows, real);
  for (const s of seats.values()) assert(Math.abs(s.dx) <= C.NUDGE);
  for (const zoom of zooms) {
    const level = L.levelOf(zoom), total = width * zoom;
    const out = events.filter(e => seats.get(e.id)?.level <= level).map(e => ({ e, ...seats.get(e.id), x: L.cardX(e, seats.get(e.id).dx, total, real) }));
    for (const a of out) {
      assert(a.row < rows[a.e.lane]);
      assert(a.x >= C.SLOT / 2 - 1e-6 && a.x <= total - C.SLOT / 2 + 1e-6, `${name}: ${a.e.title} 잘림`);
      assert(a.level >= 6 - a.e.stars - 1, `${name}: ${a.e.title} 두 단계 먼저 나옴`);
      for (const b of out) if (a !== b && a.e.lane === b.e.lane && a.row === b.row) {
        assert(Math.abs(a.x - b.x) >= C.SLOT - 1e-6, `${name} 배율 ${zoom}: ${a.e.title}, ${b.e.title} 겹침`);
      }
    }
    // 나올 때가 된 사건은 카드나 묶음 가운데 꼭 한 곳에 있다
    const groups = L.bundle(events, seats, zoom, width, real), held = groups.flatMap(g => g.events.map(e => e.id));
    const due = events.filter(e => 6 - e.stars <= level).map(e => e.id), shown = out.map(o => o.e.id);
    assert.equal(new Set([...held, ...shown]).size, held.length + shown.length);
    assert(due.every(id => held.includes(id) || shown.includes(id)));
    for (const a of groups) {
      assert(a.x >= C.CHIP / 2 - 1e-6 && a.x <= total - C.CHIP / 2 + 1e-6);
      for (const b of groups) if (a !== b && a.lane === b.lane) assert(Math.abs(a.x - b.x) >= C.CHIP - 1e-6, `${name}: 묶음 겹침`);
    }
  }
  const n = C.SCALES.map((_, i) => [...seats.values()].filter(s => s.level <= i + 1).length);
  console.log(name, '단계마다 카드', n.join(' '));
}

const at = L.seat(events, 1200, C.ROWS.big, false), level = t => at.get(events.find(e => e.title === t).id)?.level;
assert([...at.values()].filter(s => s.level === 1).length >= 18 && [...at.values()].filter(s => s.level === 1).length <= 22);
assert.deepEqual(['3·1 운동', '임시정부 수립', '정부 수립', '직지 인쇄', '인천 상륙 작전'].map(level), [2, 3, 4, 4, 5]);
console.log('배치 시험 통과');
