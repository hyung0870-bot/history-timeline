'use strict';
// 표(글자로 된 칸들)를 사건과 시대로 바꾼다. 틀린 줄은 까닭과 함께 errors에 담고 뺀다.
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
        errors.push({ sheet, row: i + 2, name: get('제목') || get('이름') || get('번호'), why: e.message });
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

  function events(table) {
    const ids = new Set();
    return walk('사건', table, ['번호', '줄', '제목', '시작 연도', '끝 연도', '월일', '연도 확실함', '분야', '한 줄 설명', ...POINTS, '보정', '상태'], get => {
      const id = needText(get, '번호');
      if (ids.has(id)) fail(`번호 ${id}가 위에 또 있어요`);
      const lane = C.LANES.indexOf(oneOf(get, '줄', C.LANES)), { start, end } = years(get), md = monthDay(get('월일'));
      const score = POINTS.reduce((sum, k) => sum + whole(get, k, 0, 3), 0) + (get('보정') ? whole(get, '보정', -15, 15) : 0);
      const event = {
        id, lane, start, end, md, score, stars: L.starsOf(score), t: L.time(start, md),
        title: needText(get, '제목'), sure: oneOf(get, '연도 확실함', ['확실', '약', '전해짐']),
        field: needText(get, '분야'), line: get('한 줄 설명'), state: oneOf(get, '상태', ['초안', '확인함', '숨김']),
      };
      ids.add(id);
      return event;
    });
  }

  const eras = table => walk('시대', table, ['줄', '이름', '시작 연도', '끝 연도', '색', '상태'], get => {
    const { start, end } = years(get);
    return {
      lane: C.LANES.indexOf(oneOf(get, '줄', C.LANES)), name: needText(get, '이름'),
      from: L.time(start), to: L.time(end ?? LAST), state: oneOf(get, '상태', ['초안', '확인함', '숨김']),
      color: /^#[0-9a-f]{6}$/i.test(get('색')) ? get('색') : fail(`색 칸은 #DCE6F5처럼 적어야 해요 (지금: ${get('색') || '빈칸'})`),
    };
  });

  // "약", "전해짐"은 앞에. full이면 월일까지.
  function when(e, full) {
    const y = n => n < 0 ? `기원전 ${-n}` : `${n}`;
    let s = y(e.start);
    if (e.end !== null && e.end !== e.start) s += '~' + (e.end < 0 ? -e.end : e.start < 0 ? `기원후 ${e.end}` : e.end);
    s += '년';
    if (full && e.md) s = e.end !== null && e.end !== e.start ? `${s} (${e.md[0]}월 ${e.md[1]}일 시작)` : `${s} ${e.md[0]}월 ${e.md[1]}일`;
    return (e.sure === '확실' ? '' : e.sure + ' ') + s;
  }

  const api = { events, eras, when };
  if (node) module.exports = api; else root.Table = api;
})(this);
