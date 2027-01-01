// 그림 시험: 파일, img/credits.json, js/pictures.js, 사건 번호가 서로 맞고 조건이 허락된 것인지. node test/pictures.test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const img = path.join(__dirname, '../img'), rows = JSON.parse(fs.readFileSync(path.join(img, 'credits.json'), 'utf8'));
const P = require('../js/pictures.js'), { events } = require('../js/table.js').all(require('../js/base-data.js')), ids = new Set(events.map(e => e.id));
const names = d => fs.readdirSync(d).filter(f => /\.jpg$/.test(f)).sort(), want = rows.map(r => r.파일).sort();
assert.deepEqual(names(img), want);
assert.deepEqual(names(path.join(img, 'small')), want);
assert.deepEqual(Object.keys(P).sort(), rows.map(r => r.번호).sort());
assert.equal(new Set(rows.map(r => r['파일 쪽 주소'])).size, rows.length, '같은 그림을 두 번 씀');
for (const r of rows) {
  assert(ids.has(r.번호), `${r.번호}: 없는 사건`);
  assert(['설명', '만든 이', '조건', '조건 주소', '파일 쪽 주소'].every(k => r[k]), `${r.번호}: 빈 칸`);
  assert.match(r.조건, /^(공유 저작물|CC0|CC BY(-SA)? [1-4]\.[05]( [a-z]+)?)$/, r.번호);
  assert(r['파일 쪽 주소'].startsWith('https://commons.wikimedia.org/wiki/File:') && r['조건 주소'].startsWith('https://'), r.번호);
  assert(fs.statSync(path.join(img, r.파일)).size < 180 * 1024, `${r.번호}: 너무 큼`);
}
console.log('그림 시험 통과', rows.length, '장, 그림 없는 사건', events.filter(e => !P[e.id]).map(e => e.id).join(' ') || '없음');
