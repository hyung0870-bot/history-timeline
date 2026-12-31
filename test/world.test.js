// "시기 고르기"와 "이때 세계는"의 계산 시험. 쓰는 법: node test/world.test.js
const assert = require('assert');
const C = require('../js/config.js'), L = require('../js/layout.js'), T = require('../js/table.js'), W = require('../js/world.js'), BASE = require('../js/base-data.js');
const all = T.all(BASE), { events, eras, shortcuts } = all;
assert.deepEqual(all.errors, []);

// 자리와 연도는 서로 되돌릴 수 있다
for (let y = -3500; y <= 2029; y++) if (y) assert.equal(L.yearAt(L.place(L.time(y))), y);

// 표의 글자에서 바로, 이 프로그램의 계산과 따로 세어 본 답
const rows = (name, keys) => { const [head, ...body] = BASE[name]; return body.map(r => Object.fromEntries(keys.map(k => [k, r[head.indexOf(k)]]))); };
const rawEvents = rows('사건', ['지역', '나라', '제목', '시작 연도', '끝 연도']).map(r => ({ ...r, a: +r['시작 연도'], z: +(r['끝 연도'] || r['시작 연도']) }));
const step = y => (y < 0 ? y + 1 : y); // 0년이 없으므로
const pick = name => { const s = shortcuts.find(s => s.name === name); assert(s, `바로 가기에 ${name}이(가) 있다`); return W.period(s.item, s); };
const flat = (lanes, k) => lanes.flatMap(l => l[k].map(x => `${l.region}/${l.land || C.MANY}/${(x.event || x).title}${x.years ? ' ' + x.years : ''}`)).sort();
function check(p) {
  const lanes = W.world(p, all);
  assert.deepEqual(lanes.map(l => l.name), BASE.나라.slice(1).map(r => r[2] === C.MANY ? r[1] : r[2]).reduce((o, n, i) => { const region = BASE.나라[i + 1][1]; if (i && region !== BASE.나라[i][1] && n !== region) o.push(region); return [...o, n]; }, []), '한국 먼저, 지역과 나라 차례');
  const id = r => `${r.지역}/${r.나라}/${r.제목}`;
  assert.deepEqual(flat(lanes, 'during'), rawEvents.filter(r => r.a <= p.end && r.z >= p.start).map(id).sort(), `${p.name} 겹치는 사건`);
  assert.deepEqual(flat(lanes, 'near'), rawEvents.flatMap(r =>
    r.z < p.start && r.z >= p.before ? [`${id(r)} ${step(r.z) - step(p.start)}`] : r.a > p.end && r.a <= p.after ? [`${id(r)} ${step(r.a) - step(p.end)}`] : []).sort(), `${p.name} 앞뒤 사건`);
  assert((p.before < p.start || p.start === -3500) && (p.after > p.end || p.end === 2030), `${p.name} ${p.before}~${p.after}`);
  return lanes;
}
for (const s of shortcuts) check(W.period(s.item, s));
for (const x of [...events, ...eras]) check(W.period(x));

// 일곱 시기: 역사책으로 아는 답과 견준다. [그때의 시대], [겹치는 사건 가운데 꼭 있어야 할 것], [앞뒤 사건과 햇수]
const SEVEN = {
  임진왜란: [{ 한국: '조선', 유럽: '근세', 중국: '명', 일본: '전국 통일기', 인도: '무굴 제국', 튀르키예: '오스만 제국' }, ['임진왜란', '행주 대첩'], { 병자호란: 38, '에도 막부 시작': 5, '조총 전래': -49 }],
  '일제 강점기': [{ 한국: '일제 강점기', 중국: '청 → 현대 중국', 일본: '근대 일본', 러시아: '러시아 제국 → 소련', 미국: '미국' }, ['3·1 운동', '8·15 광복', '제1차 세계 대전', '제2차 세계 대전', '세계 대공황', '러시아 혁명'], { '러일 전쟁': -5, '정부 수립': 3 }],
  '프랑스 대혁명': [{ 한국: '조선', 프랑스: '혁명과 황제의 시대', 유럽: '근대', 중국: '청', 미국: '미국' }, ['프랑스 혁명', '산업 혁명', '수원 화성 완공'], { '미국 독립 선언': -13, '나폴레옹 황제 즉위': 5 }],
  '산업 혁명': [{ 한국: '조선', 영국: '영국', 미국: '영국 식민지 → 미국', 일본: '에도', 프랑스: '프랑스 왕국 → 혁명과 황제의 시대' }, ['산업 혁명', '미국 독립 선언', '프랑스 혁명', '아편 전쟁'], { '일본 개항': 14 }],
  '미국 남북 전쟁': [{ 한국: '조선', 미국: '미국', 독일: '여러 나라로 나뉨', 인도: '영국 지배' }, ['남북 전쟁', '노예 해방 선언', '이탈리아 통일'], { '메이지 유신': 3, '일본 개항': -7 }],
  '제1차 세계 대전': [{ 한국: '일제 강점기', 독일: '독일 제국', 러시아: '러시아 제국', 튀르키예: '오스만 제국', 유럽: '근대' }, ['제1차 세계 대전', '러시아 혁명', '민족 자결주의'], { '3·1 운동': 1, '국권 피탈': -4 }],
  '제2차 세계 대전': [{ 한국: '일제 강점기', 독일: '두 전쟁 사이와 나치', 러시아: '소련', 이집트: '이집트', 인도: '영국 지배' }, ['제2차 세계 대전', '진주만 공격', '노르망디 상륙', '8·15 광복', '원자 폭탄 투하'], { '히틀러 집권': -6, '인도 독립': 2, '6·25 전쟁': 5 }],
};
for (const [name, [when, during, near]] of Object.entries(SEVEN)) {
  const p = pick(name), lanes = check(p), titles = lanes.flatMap(l => l.during.map(e => e.title)), gaps = Object.fromEntries(lanes.flatMap(l => l.near.map(n => [n.event.title, n.years])));
  for (const [land, era] of Object.entries(when)) assert.equal(lanes.find(l => l.name === land).eras.map(e => e.name).join(' → '), era, `${name} 때 ${land}`);
  for (const t of during) assert(titles.includes(t), `${name}에 ${t}`);
  for (const [t, y] of Object.entries(near)) assert.equal(gaps[t], y, `${name}에서 ${t}까지`);
  console.log(`${name} ${p.start}~${p.end} (${p.before}~${p.after}): 겹침 ${titles.length}, 앞뒤 ${Object.keys(gaps).length}`);
}
// 한 해짜리 시기에는 그해에 바뀐 두 시대가 다 나온다. 앞뒤 연도를 적으면 그대로 쓴다.
assert.equal(W.world(pick('8·15 광복'), all).find(l => l.name === '한국').eras.map(e => e.name).join(' → '), '일제 강점기 → 대한민국');
assert.deepEqual([W.period(pick('임진왜란').item, { before: 1500, after: 1700 })].map(p => [p.before, p.after]), [[1500, 1700]]);

// 찾기: 이름(빈칸과 점은 무시), 연도, 기원전, 사건이 없는 해
const find = q => W.find(q, all).map(r => r.name);
assert.equal(find('3.1운동')[0], '3·1 운동');
assert.equal(find('임진')[0], '임진왜란');
assert(find('프랑스 혁명').includes('프랑스 혁명') && find('대혁명')[0] === '프랑스 대혁명');
assert.equal(find('1592')[0], '임진왜란'); assert(find('1592년').includes('조선') && find('1592').includes('1592년'));
assert.deepEqual([find('기원전 2333')[0], find('-2333')[0]], ['고조선 건국', '고조선 건국']);
assert(find('기원전 1000').includes('기원전 1000년'));
assert.deepEqual([find(''), find('  '), find('없는 이름'), find('99999')], [[], [], [], []]);
const ids = W.find('19', all).map(r => r.item); assert.equal(new Set(ids).size, ids.length, '같은 것이 두 번 나오지 않는다');
console.log('시기 시험 통과');
