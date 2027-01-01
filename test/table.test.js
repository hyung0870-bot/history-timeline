// 표 읽기 시험: 틀린 줄을 몇 번째인지 알리고 빼는지. 쓰는 법: node test/table.test.js
const assert = require('assert');
const T = require('../js/table.js'), BASE = require('../js/base-data.js');
const LANDS = T.lands(BASE.나라).items, EVENTS = t => T.events(t, LANDS);
const head = BASE.사건[0], good = Object.fromEntries(head.map((h, i) => [h, BASE.사건[1][i]]));
const row = change => head.map(h => ({ ...good, ...change })[h]);
const why = change => EVENTS([head, row(change)]).errors[0]?.why;

assert.equal(EVENTS(BASE.사건).items.length, BASE.사건.length - 1);
assert.equal(T.eras(BASE.시대, LANDS).items.length, BASE.시대.length - 1);
assert.equal(LANDS.length, BASE.나라.length - 1);

// 열 순서가 바뀌어도 이름으로 찾는다
const flip = t => t.map(r => [...r].reverse());
assert.deepEqual(EVENTS(flip(BASE.사건)).items, EVENTS(BASE.사건).items);

// 빈 줄을 건너도 줄 번호가 맞고, 틀린 줄만 빠진다
const r = EVENTS([head, row({ 번호: 'A' }), [], row({ 번호: 'B', 지역: '우주' }), row({ 번호: 'A' }), row({ 번호: 'C' })]);
assert.deepEqual(r.items.map(e => e.id), ['A', 'C']);
assert.deepEqual(r.errors.map(e => e.row), [4, 5]);

for (const [change, part] of [
  [{ 나라: '' }, '나라'], [{ 나라: '화성' }, '없는 나라'], [{ 제목: '' }, '제목'], [{ '시작 연도': '약 1400' }, '숫자'], [{ '시작 연도': '' }, '빈칸'], [{ '시작 연도': '0' }, '0년은 없어요'],
  [{ '시작 연도': '3000' }, '사이'], [{ '시작 연도': '100', '끝 연도': '50' }, '빨라요'], [{ 넓이: '4' }, '0~3'], [{ 오늘: '' }, '오늘'],
  [{ 보정: '조금' }, '보정'], [{ 월일: '02-30' }, '월일'], [{ 상태: '완료' }, '상태'], [{ '연도 확실함': '아마' }, '확실'],
]) assert(why(change)?.includes(part), JSON.stringify(change) + ' → ' + why(change));
for (const md of ['03-01', '3월 1일', '3/1', '2026-03-01']) assert.deepEqual(EVENTS([head, row({ 월일: md })]).items[0].md, [3, 1], md);
assert.equal(EVENTS([head, row({ 보정: '-4' })]).items[0].stars, 4);
assert.throws(() => EVENTS(BASE.시대), /이런 열이 없어요/); // 없는 장을 불러 다른 장이 온 때

// 나라 장: 옛 나라 이름으로 적어도 그 줄에, "여러 나라"는 지역의 맨 위 줄에(land가 null)
const N = BASE.나라[0], small = T.lands([N, ['2', '유럽', '이탈리아', '로마, 베네치아', '', '초안'], ['2', '유럽', '이탈리아', '', '', '초안'], ['둘', '유럽', '영국', '', '', '초안'], ['3', '유럽', '독일', '', '파랑', '초안']]);
assert.deepEqual(small.items.map(l => l.name), ['이탈리아']);
assert.deepEqual(small.errors.map(e => e.row), [3, 4, 5]);
const put = 나라 => T.events([head, row({ 지역: '유럽', 나라 })], small.items).items[0].land;
assert.deepEqual([put('이탈리아'), put('베네치아'), put('여러 나라')], ['이탈리아', '이탈리아', null]);

// 바로 가기 장: 번호로 사건과 시대를 찾고, 앞뒤 연도는 비어도 된다
const S = BASE['바로 가기'][0], pool = [...EVENTS(BASE.사건).items, ...T.eras(BASE.시대, LANDS).items];
const cut = change => { const base = { 순서: '1', 묶음: '한국', 이름: '임진왜란', 번호: 'K1592-01', '앞 연도': '', '뒤 연도': '', 상태: '초안' }; return T.shortcuts([S, S.map(h => ({ ...base, ...change })[h])], pool); };
assert.deepEqual([cut({}).items[0].item.title, cut({}).items[0].before, cut({ 번호: 'EK-07' }).items[0].item.name], ['임진왜란', null, '일제 강점기']);
assert.deepEqual([cut({ '앞 연도': '1550', '뒤 연도': '1650' }).items[0]].map(s => [s.before, s.after]), [[1550, 1650]]);
for (const [change, part] of [[{ 번호: 'X-1' }, '없거나'], [{ 번호: '' }, '번호'], [{ 순서: '첫째' }, '순서'], [{ 이름: '' }, '이름'], [{ '앞 연도': '1595' }, '늦을 수'], [{ '뒤 연도': '20' }, '연도를 적어요'], [{ '앞 연도': '봄' }, '숫자'], [{ 상태: '' }, '상태']]) assert(cut(change).errors[0]?.why.includes(part), JSON.stringify(change) + cut(change).errors[0]?.why);
assert.equal(T.when(pool.find(x => x.name === '대한민국')), '1945년부터');

// 연결 장
const K = BASE.연결[0], tie = change => { const base = { '앞 번호': 'K1910-01', '뒤 번호': 'K1919-01', 종류: '원인', '까닭 한 줄': '까닭', 굵기: '', 상태: '초안' }; return T.links([K, K.map(h => ({ ...base, ...change })[h] ?? '')], pool); };
assert.deepEqual(tie({}).items.map(l => [l.from.title, l.to.title, l.kind, l.why, l.width]), [['국권 피탈', '3·1 운동', '원인', '까닭', 1]]);
assert.equal(T.links(BASE.연결, pool).errors.length, 0);
for (const [change, part] of [[{ '앞 번호': 'X-1' }, '없거나'], [{ '뒤 번호': '' }, '뒤 번호'], [{ '뒤 번호': 'K1910-01' }, '같아요'], [{ 종류: '친구' }, '종류'], [{ 굵기: '4' }, '굵기']]) assert(tie(change).errors[0]?.why.includes(part), JSON.stringify(change) + tie(change).errors[0]?.why);

// 이야기 길 장(테마): 번호로 묶고 순서대로. 장이 없거나 비었거나 열 이름이 달라도 오류 없이 테마만 없다
const R = ['번호', '이름', '순서', '사건 번호', '한마디', '상태'], walkTo = (...rows) => T.themes([R, ...rows], pool);
const two = walkTo(['S1', '길', '2', 'K1919-01', '둘', '초안'], [], ['S1', '길', '1', 'K1910-01', '하나', '초안'], ['S2', '다른 길', '1', 'K1592-01', '', '숨김']);
assert.deepEqual(two.items.map(t => [t.name, t.stops.map(s => s.text + s.event.id)]), [['길', ['하나K1910-01', '둘K1919-01']], ['다른 길', ['K1592-01']]]); assert.equal(two.errors.length, 0);
for (const t of [undefined, [], [R], BASE.나라]) assert.deepEqual(T.themes(t, pool), { items: [], errors: [] });
for (const [r, part] of [[['S1', '길', '첫째', 'K1919-01', '', '초안'], '순서'], [['S1', '길', '1', 'X-1', '', '초안'], '없거나'], [['S1', '', '1', 'K1919-01', '', '초안'], '이름'], [['S1', '길', '1', 'K1919-01', '', ''], '상태']]) assert(walkTo(r).errors[0].why.includes(part), part);
assert.equal(T.themes(BASE['이야기 길'], pool).errors.length, 0);

const when = (change, full) => T.when(EVENTS([head, row(change)]).items[0], full);
assert.equal(when({}), '약 기원전 3100년');
assert.equal(when({ '연도 확실함': '전해짐', '시작 연도': '-2333' }), '전해짐 기원전 2333년');
assert.equal(when({ '연도 확실함': '확실', '시작 연도': '-27', '끝 연도': '14' }), '기원전 27~기원후 14년');
assert.equal(when({ '연도 확실함': '확실', '시작 연도': '1919', 월일: '03-01' }, true), '1919년 3월 1일');
assert.equal(when({ '연도 확실함': '확실', '시작 연도': '1950', '끝 연도': '1953', 월일: '06-25' }, true), '1950~1953년 (6월 25일 시작)');
console.log('표 시험 통과');
