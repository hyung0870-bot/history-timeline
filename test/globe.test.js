// 지구본 시험: 나라 모양, 돌려 보기, 앞쪽만 자르기, 시트의 나라 코드. 쓰는 법: node test/globe.test.js
const assert = require('assert'), G = require('../js/globe.js'), C = require('../js/globe-data.js'), T = require('../js/table.js'), BASE = require('../js/base-data.js');
const near = (a, b, e = 1e-9) => assert(Math.abs(a - b) <= e, `${a} ≠ ${b}`), lands = G.unpack(C), deg = ([x, y, z]) => [Math.asin(z) * 57.29578, Math.atan2(y, x) * 57.29578];
for (const l of lands) { assert(l.points.length >= 3, l.code); for (const p of l.points) { near(Math.hypot(...p), 1); } }
// 그 나라 안에 있는 곳이 정말 그 나라 조각 안인지
const inside = (lat, lon) => lands.filter(l => { const r = l.points.map(deg); return r.reduce((c, [y1, x1], i) => { const [y2, x2] = r[(i + 1) % r.length]; return (y1 > lat) !== (y2 > lat) && Math.abs(x1 - x2) < 180 && lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1 ? !c : c; }, false); }).map(l => l.code);
for (const [code, lat, lon] of [['KOR', 37, 127.8], ['KOR', 33.4, 126.55], ['PRK', 39.5, 126.5], ['JPN', 36, 138], ['UKR', 49, 32], ['UKR', 45.2, 34.3], ['ISR', 31, 34.9], ['FRA', 47, 2], ['USA', 40, -100], ['BRA', -10, -55]]) assert(inside(lat, lon).includes(code), `${code} ${inside(lat, lon)}`);
// 가운데에 둔 곳은 한가운데 맨 앞, 북쪽은 위, 동쪽은 오른쪽, 반대편은 뒤
for (const [lat, lon] of [[37, 127], [-33, -70], [0, 179], [80, 10]]) {
  const see = G.look(lat, lon), c = see(G.unit(lat, lon)); near(c[0], 0); near(c[1], 0); near(c[2], 1); near(see(G.unit(-lat, lon + 180))[2], -1);
  assert(see(G.unit(lat + 5, lon))[1] > 0); assert(see(G.unit(lat, lon + 5))[0] > 0);
  for (const l of lands) { const f = G.front(l.points, see); if (f) assert(f.every(p => Math.hypot(...p) <= 1 + 1e-9), '공 밖으로 나감'); else assert(l.points.every(p => see(p)[2] <= 0)); }
}
// 가는 길은 처음과 끝이 맞고 가장 짧다(날짜 변경선을 넘어서)
assert.deepEqual(G.between([10, 170], [10, -170], 1), [10, -170]); const m = G.between([0, 170], [0, -170], 0.5); near(Math.abs(m[1]), 180, 1e-6);
assert(G.between([0, 0], [0, 180], 0.5).every(Number.isFinite)); near(G.between([20, 30], [20, 30], 0.3)[0], 20);
// 손으로 돌리기: 잡은 땅이 손을 따라온다. 북쪽은 늘 위
for (const c of [[37, 127], [-20, -60], [60, 175]]) for (const [x, y] of [[0, 0], [0.3, 0.2], [-0.4, 0.3]]) {
  const p = G.touch(c, [x, y]), at = G.look(...c)(p); near(at[0], x, 1e-9); near(at[1], y, 1e-9); near(Math.hypot(...p), 1);
  const to = G.grab(p, [x + 0.15, y - 0.1]), on = G.look(...to)(p); if (Math.abs(to[0]) < 79 && x + 0.15 < Math.hypot(p[0], p[1]) * 0.95) { near(on[0], x + 0.15, 1e-6); near(on[1], y - 0.1, 1e-6); } assert(Math.abs(to[0]) <= 80 && Math.abs(to[1]) <= 180);
}
assert(G.touch([0, 0], [3, 4]).every(Number.isFinite));
// 이름: 사건의 나라와 이웃이 먼저, 겹치지 않고, 공 안에, 뒤편은 없다. 돌리면 땅에 붙어 함께 돈다
const N = require('../js/globe-names.js'), busan = { at: [35.1, 129], codes: ['KOR', 'JPN'] }, say = (center, o = {}) => G.labels({ names: N, center, spot: busan, r: 200, edge: 200, size: 14, most: 40, wide: s => s.length * 13, ...o });
for (const c of [[35, 129], [10, 100], [60, -100], [-30, 20], [78, 0]]) { const list = say(c), see = G.look(...c); list.forEach((a, i) => { assert(see(G.unit(N[a.code][1], N[a.code][2]))[2] > 0.29, a.name); list.slice(i + 1).forEach(b => assert(!(a.box[0] < b.box[2] && b.box[0] < a.box[2] && a.box[1] < b.box[3] && b.box[1] < a.box[3]), `${a.name} ${b.name}`)); }); }
assert.deepEqual(say([35, 129], { r: 400, edge: 80, most: 2, size: 14 }).map(l => l.code).sort(), ['JPN', 'KOR']); assert(say([35, 129]).some(l => l.code === 'CHN'));
for (const r of [60, 90, 150, 250]) { const [k, p] = ['KOR', 'PRK'].map(c => say([35, 129], { r, edge: 60, most: 5, spot: { at: [35.1, 129], codes: ['KOR', 'PRK'] } }).find(l => l.code === c)); assert(k && (!p || p.m[5] < k.m[5]), `북한은 대한민국의 북쪽 ${r}`); }
 assert(say([35, 129], { most: 5 }).length === 5);
for (const [code, n] of Object.entries(N)) assert(C[code] && n.length === 4, code); for (const e of T.all(BASE).events) for (const c of e.spot?.codes || []) assert(N[c], `이름 없는 나라 ${c}`);
// 다가가서 가운데가 공 밖인 나라도, 보이는 땅에 이름이 적힌다. 이어진 사건의 나라가 먼저: 임진왜란에는 일본과 중국
{ const spot = { at: [35.1, 129], codes: ['KOR', 'PRK'], kin: ['JPN', 'CHN'] }, near = G.closer(lands, spot), list = say(spot.at, { spot, r: 130 * near, edge: 130, most: 5, lands }).map(l => l.code); for (const c of ['KOR', 'PRK', 'JPN', 'CHN']) assert(list.includes(c), list.join()); }
// 작은 나라는 다가가고 큰 나라는 그대로
const close = (...codes) => G.closer(lands, { at: { ISR: [31.5, 35], RUS: [60, 90], GBR: [51.5, 0] }[codes[0]], codes }); assert(close('ISR') > 1.8 && close('RUS') === 1 && close('GBR') > 1.5, [close('ISR'), close('RUS'), close('GBR')].join());
// 시트: 나라 코드는 모두 아는 나라, 자리 칸이 비었거나 틀려도 사건은 남는다
const all = T.all(BASE); for (const e of all.events) for (const c of e.spot?.codes || []) assert(C[c], `${e.id} ${c}`);
const head = BASE.사건[0], row = BASE.사건[1], put = o => T.events([head, head.map((h, i) => o[h] ?? row[i])], all.lands).items[0].spot;
assert.deepEqual(put({ 장소: '서울', 위도: '37.57', 경도: '126.98', '나라 코드': 'KOR, prk' }), { name: '서울', at: [37.57, 126.98], codes: ['KOR', 'PRK'] });
for (const o of [{ 위도: '' }, { 경도: '동쪽' }, { 위도: '95' }]) assert.equal(put(o), null);
console.log('지구본 시험 통과: 나라', Object.keys(C).length, '자리가 적힌 사건', all.events.filter(e => e.spot).length, '/', all.events.length);
