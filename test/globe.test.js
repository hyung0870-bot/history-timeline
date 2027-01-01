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
// 작은 나라는 다가가고 큰 나라는 그대로
const close = (...codes) => G.closer(lands, { at: { ISR: [31.5, 35], RUS: [60, 90], GBR: [51.5, 0] }[codes[0]], codes }); assert(close('ISR') > 1.8 && close('RUS') === 1 && close('GBR') > 1.5, [close('ISR'), close('RUS'), close('GBR')].join());
// 시트: 나라 코드는 모두 아는 나라, 자리 칸이 비었거나 틀려도 사건은 남는다
const all = T.all(BASE); for (const e of all.events) for (const c of e.spot?.codes || []) assert(C[c], `${e.id} ${c}`);
const head = BASE.사건[0], row = BASE.사건[1], put = o => T.events([head, head.map((h, i) => o[h] ?? row[i])], all.lands).items[0].spot;
assert.deepEqual(put({ 장소: '서울', 위도: '37.57', 경도: '126.98', '나라 코드': 'KOR, prk' }), { name: '서울', at: [37.57, 126.98], codes: ['KOR', 'PRK'] });
for (const o of [{ 위도: '' }, { 경도: '동쪽' }, { 위도: '95' }]) assert.equal(put(o), null);
console.log('지구본 시험 통과: 나라', Object.keys(C).length, '자리가 적힌 사건', all.events.filter(e => e.spot).length, '/', all.events.length);
