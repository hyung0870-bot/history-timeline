'use strict';
// 표(글자로 된 칸들)를 나라, 사건, 시대, 바로 가기로 바꾼다. 틀린 줄은 까닭과 함께 errors에 담고 뺀다.
// 표의 모양: [열 이름 줄, 2번째 줄, 3번째 줄, …]. 빈 줄은 빈 배열이다.
(function (root) {
  const node = typeof module !== 'undefined';
  const C = node ? require('./config.js') : HT;
  const L = node ? require('./layout.js') : Layout;
  const POINTS = ['넓이', '깊이', '길이', '이어짐', '오늘'];
  const [FIRST, LAST] = [C.KNOTS[0][0], C.KNOTS[C.KNOTS.length - 1][0]];

  function walk(sheet, table, needed, make) {
    const head = (table[0] || []).map(h => h.trim());
    const missing = needed.filter(k => !head.includes(k));
    // 없는 장을 부르면 구글은 오류 대신 첫 장을 준다. 열 이름으로 알아챈다.
    if (missing.length) throw new Error(`'${sheet}' 장에 이런 열이 없어요: ${missing.join(', ')}`);
    const items = [], errors = [];
    table.slice(1).forEach((cells, i) => {
      if (!cells.some(c => c.trim())) return;
      const get = k => (cells[head.indexOf(k)] || '').trim();
      try { items.push(make(get)); } catch (e) {
        errors.push({ sheet, row: i + 2, name: get('제목') || get('이름') || get('번호') || [get('앞 사건'), get('뒤 사건')].filter(Boolean).join(' → '), why: e.message });
      }
    });
    return { items, errors };
  }

  const fail = why => { throw new Error(why); };
  const needText = (get, k) => get(k) || fail(`${k} 칸이 비었어요`);
  const oneOf = (get, k, list) => list.includes(get(k)) ? get(k) : fail(`${k} 칸은 ${list.join(', ')} 중 하나여야 해요 (지금: ${get(k) || '빈칸'})`);
  function whole(get, k, low, high) {
    const s = get(k).replace('−', '-');
    if (!/^[+-]?\d+$/.test(s)) fail(`${k} 칸은 숫자여야 해요 (지금: ${s || '빈칸'})`);
    return +s >= low && +s <= high ? +s : fail(`${k} 칸은 ${low}~${high} 사이여야 해요 (지금: ${s})`);
  }
  function years(get) {
    const start = whole(get, '시작 연도', FIRST, LAST), end = get('끝 연도') ? whole(get, '끝 연도', FIRST, LAST) : null;
    if (start === 0 || end === 0) fail('0년은 없어요. 기원전 1년은 -1, 기원후 1년은 1이에요');
    if (end !== null && end < start) fail('끝 연도가 시작 연도보다 빨라요');
    return { start, end };
  }
  function monthDay(s) {
    if (!s) return null;
    const m = /^(?:\d{4}\s*[-./년]\s*)?(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*[일.]?$/.exec(s);
    const ok = m && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= new Date(2024, +m[1], 0).getDate();
    return ok ? [+m[1], +m[2]] : fail(`월일 칸은 03-01처럼 적어야 해요 (지금: ${s})`);
  }

  const STATES = ['초안', '확인함', '숨김'];
  const color = s => /^#[0-9a-f]{6}$/i.test(s) ? s : fail(`색 칸은 #DCE6F5처럼 적어야 해요 (지금: ${s || '빈칸'})`);

  function lands(table) {
    const seen = new Set();
    return walk('나라', table, ['순서', '지역', '나라', '담는 옛 나라', '색', '상태'], get => {
      const region = needText(get, '지역'), name = needText(get, '나라');
      if (!/^\d+(\.\d+)?$/.test(get('순서'))) fail(`순서 칸은 숫자여야 해요 (지금: ${get('순서') || '빈칸'})`);
      if (seen.has(region + '/' + name)) fail(`${region}의 ${name} 줄이 위에 또 있어요`);
      const land = {
        order: +get('순서'), region, name, state: oneOf(get, '상태', STATES), color: color(get('색') || '#5b6673'),
        old: get('담는 옛 나라').split(/[,、/·]/).map(s => s.trim()).filter(Boolean),
      };
      seen.add(region + '/' + name);
      return land;
    });
  }

  // 지역과 나라 칸으로 줄을 찾는다. 옛 나라 이름으로 적어도 그 나라를 담는 줄에 놓는다.
  function where(get, lands) {
    const region = needText(get, '지역'), name = needText(get, '나라'), near = lands.filter(l => l.region === region);
    if (!near.length) fail(`'나라' 장에 없는 지역이에요 (지금: ${region})`);
    if (name === C.MANY) return { region, land: null };
    const land = near.find(l => l.name === name) || near.find(l => l.old.includes(name));
    return land ? { region, land: land.name } : fail(`'나라' 장의 ${region}에 없는 나라예요 (지금: ${name})`);
  }

  // 지구본에 표시할 자리. 비었거나 숫자가 틀리면 표시하지 않을 뿐, 사건은 그대로 둔다.
  function spot(get) {
    const [lat, lon] = ['위도', '경도'].map(k => get(k) ? Number(get(k)) : NaN);
    return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { name: get('장소'), at: [lat, lon], codes: get('나라 코드').toUpperCase().split(/[,\s]+/).filter(Boolean) } : null;
  }

  function events(table, lands) {
    const ids = new Set();
    return walk('사건', table, ['번호', '지역', '나라', '제목', '시작 연도', '끝 연도', '월일', '연도 확실함', '분야', '한 줄 설명', ...POINTS, '보정', '상태'], get => {
      const id = needText(get, '번호');
      if (ids.has(id)) fail(`번호 ${id}가 위에 또 있어요`);
      const { start, end } = years(get), md = monthDay(get('월일'));
      const score = POINTS.reduce((sum, k) => sum + whole(get, k, 0, 3), 0) + (get('보정') ? whole(get, '보정', -15, 15) : 0);
      const event = {
        id, ...where(get, lands), start, end, md, score, world: Math.max(0, score) * C.BREADTH[whole(get, '넓이', 0, 3)], model: get('모형'), stars: L.starsOf(score), t: L.time(start, md),
        title: needText(get, '제목'), sure: oneOf(get, '연도 확실함', ['확실', '약', '전해짐']),
        field: needText(get, '분야'), line: get('한 줄 설명'), state: oneOf(get, '상태', STATES),
        // 설명 창에만 쓰는 칸. 비어 있거나 열이 없어도 된다.
        why: get('왜'), how: get('무슨 일'), so: get('그래서'), sources: [...new Set([get('출처'), get('설명 출처')])].filter(Boolean),
        picture: { file: get('그림'), text: get('그림 설명'), from: get('그림 출처'), use: get('그림 이용 조건') }, spot: spot(get),
      };
      ids.add(id);
      return event;
    });
  }

  const eras = (table, lands) => walk('시대', table, ['번호', '지역', '나라', '이름', '시작 연도', '끝 연도', '색', '상태'], get => {
    const { start, end } = years(get);
    return {
      id: get('번호'), ...where(get, lands), name: needText(get, '이름'), start, end: end ?? LAST, open: end === null, sure: '확실',
      from: L.time(start), to: L.time(end ?? LAST), state: oneOf(get, '상태', STATES), color: color(get('색')),
    };
  });

  // '시기 고르기' 목록. 번호로 사건이나 시대(items)를 찾는다. 앞뒤 연도는 빈칸이어도 된다.
  const shortcuts = (table, items) => walk('바로 가기', table, ['순서', '묶음', '이름', '번호', '앞 연도', '뒤 연도', '상태'], get => {
    const id = needText(get, '번호'), item = items.find(x => x.id === id);
    if (!/^\d+(\.\d+)?$/.test(get('순서'))) fail(`순서 칸은 숫자여야 해요 (지금: ${get('순서') || '빈칸'})`);
    if (!item) fail(`번호 ${id}가 '사건'이나 '시대' 장에 없거나 그 줄이 틀렸어요`);
    const [before, after] = ['앞 연도', '뒤 연도'].map(k => get(k) ? whole(get, k, FIRST, LAST) || fail('0년은 없어요') : null);
    if (before !== null && before > item.start) fail(`앞 연도는 ${item.start}보다 늦을 수 없어요. 몇 년 전인지가 아니라 연도를 적어요`);
    if (after !== null && after < (item.end ?? item.start)) fail(`뒤 연도는 ${item.end ?? item.start}보다 빠를 수 없어요. 몇 년 뒤인지가 아니라 연도를 적어요`);
    return { order: +get('순서'), group: get('묶음') || '바로 가기', name: needText(get, '이름'), before, after, item, state: oneOf(get, '상태', STATES) };
  });

  // 사건과 사건의 관계. 앞 사건이 뒤 사건의 원인이거나 영향을 주었거나, 견주어 볼 만하다.
  const links = (table, events) => walk('연결', table, ['앞 번호', '뒤 번호', '종류', '까닭 한 줄', '굵기', '상태'], get => {
    const [from, to] = ['앞 번호', '뒤 번호'].map(k => events.find(e => e.id === needText(get, k)) || fail(`${k} ${get(k)}가 '사건' 장에 없거나 그 줄이 틀렸어요`));
    if (from === to) fail('앞 번호와 뒤 번호가 같아요');
    return { from, to, kind: oneOf(get, '종류', ['원인', '영향', '견주기']), why: get('까닭 한 줄'), width: get('굵기') ? whole(get, '굵기', 1, 3) : 1, state: oneOf(get, '상태', STATES) };
  });

  // 테마: 번호가 같은 줄끼리 순서대로 이은 길. 장이 없거나 비어 있으면 테마가 없을 뿐이다.
  function themes(table, events) {
    if (!table?.length || !['번호', '이름', '순서', '사건 번호', '한마디', '상태'].every(k => table[0].includes(k))) return { items: [], errors: [] };
    const { items, errors } = walk('이야기 길', table, [], get => {
      if (!/^\d+(\.\d+)?$/.test(get('순서'))) fail(`순서 칸은 숫자여야 해요 (지금: ${get('순서') || '빈칸'})`);
      const event = events.find(e => e.id === needText(get, '사건 번호')) || fail(`사건 번호 ${get('사건 번호')}가 '사건' 장에 없거나 그 줄이 틀렸어요`);
      return { id: needText(get, '번호'), name: needText(get, '이름'), order: +get('순서'), event, text: get('한마디'), state: oneOf(get, '상태', STATES) };
    });
    const all = new Map();
    for (const s of items) all.set(s.id, { id: s.id, name: s.name, stops: [...(all.get(s.id)?.stops || []), s].sort((a, b) => a.order - b.order) });
    return { items: [...all.values()], errors };
  }

  // 장을 모두 한꺼번에. tables: { 장 이름: 표 }
  function all(tables) {
    const l = lands(tables.나라), a = events(tables.사건, l.items), b = eras(tables.시대, l.items);
    const s = shortcuts(tables['바로 가기'], [...a.items, ...b.items]);
    const c = links(tables.연결, a.items), d = themes(tables['이야기 길'], a.items);
    return { lands: l.items, events: a.items, eras: b.items, shortcuts: s.items, links: c.items, themes: d.items, errors: [l, a, b, s, c, d].flatMap(x => x.errors) };
  }

  // "약", "전해짐"은 앞에. full이면 월일까지.
  function when(e, full) {
    const y = n => n < 0 ? `기원전 ${-n}` : `${n}`;
    let s = y(e.start);
    if (!e.open && e.end !== null && e.end !== e.start) s += '~' + (e.end < 0 ? -e.end : e.start < 0 ? `기원후 ${e.end}` : e.end);
    s += '년';
    if (full && e.md) s = e.end !== null && e.end !== e.start ? `${s} (${e.md[0]}월 ${e.md[1]}일 시작)` : `${s} ${e.md[0]}월 ${e.md[1]}일`;
    if (e.open) s += '부터';
    return (e.sure === '확실' ? '' : e.sure + ' ') + s;
  }

  const api = { lands, events, eras, shortcuts, links, themes, all, when };
  if (node) module.exports = api; else root.Table = api;
})(this);
