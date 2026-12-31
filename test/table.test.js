// 표 읽기 시험: 틀린 줄을 몇 번째인지 알리고 빼는지. 쓰는 법: node test/table.test.js
const assert = require('assert');
const T = require('../js/table.js'), BASE = require('../js/base-data.js');
const head = BASE.사건[0], good = Object.fromEntries(head.map((h, i) => [h, BASE.사건[1][i]]));
const row = change => head.map(h => ({ ...good, ...change })[h]);
const why = change => T.events([head, row(change)]).errors[0]?.why;

assert.equal(T.events(BASE.사건).items.length, 50);
assert.equal(T.eras(BASE.시대).items.length, 23);

// 열 순서가 바뀌어도 이름으로 찾는다
const flip = t => t.map(r => [...r].reverse());
assert.deepEqual(T.events(flip(BASE.사건)).items, T.events(BASE.사건).items);

// 빈 줄을 건너도 줄 번호가 맞고, 틀린 줄만 빠진다
const r = T.events([head, row({ 번호: 'A' }), [], row({ 번호: 'B', 줄: '우주' }), row({ 번호: 'A' }), row({ 번호: 'C' })]);
assert.deepEqual(r.items.map(e => e.id), ['A', 'C']);
assert.deepEqual(r.errors.map(e => e.row), [4, 5]);

for (const [change, part] of [
  [{ 제목: '' }, '제목'], [{ '시작 연도': '약 1400' }, '숫자'], [{ '시작 연도': '' }, '빈칸'], [{ '시작 연도': '0' }, '0년은 없어요'],
  [{ '시작 연도': '3000' }, '사이'], [{ '시작 연도': '100', '끝 연도': '50' }, '빨라요'], [{ 넓이: '4' }, '0~3'], [{ 오늘: '' }, '오늘'],
  [{ 보정: '조금' }, '보정'], [{ 월일: '02-30' }, '월일'], [{ 상태: '완료' }, '상태'], [{ '연도 확실함': '아마' }, '확실'],
]) assert(why(change)?.includes(part), JSON.stringify(change) + ' → ' + why(change));
for (const md of ['03-01', '3월 1일', '3/1', '2026-03-01']) assert.deepEqual(T.events([head, row({ 월일: md })]).items[0].md, [3, 1], md);
assert.equal(T.events([head, row({ 보정: '-4' })]).items[0].stars, 4);
assert.throws(() => T.events(BASE.시대), /이런 열이 없어요/); // 없는 장을 불러 다른 장이 온 때

const when = (change, full) => T.when(T.events([head, row(change)]).items[0], full);
assert.equal(when({}), '약 기원전 3100년');
assert.equal(when({ '연도 확실함': '전해짐', '시작 연도': '-2333' }), '전해짐 기원전 2333년');
assert.equal(when({ '연도 확실함': '확실', '시작 연도': '-27', '끝 연도': '14' }), '기원전 27~기원후 14년');
assert.equal(when({ '연도 확실함': '확실', '시작 연도': '1919', 월일: '03-01' }, true), '1919년 3월 1일');
assert.equal(when({ '연도 확실함': '확실', '시작 연도': '1950', '끝 연도': '1953', 월일: '06-25' }, true), '1950~1953년 (6월 25일 시작)');
console.log('표 시험 통과');
