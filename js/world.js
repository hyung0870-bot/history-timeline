'use strict';
// "시기 고르기"와 "이때 세계는"의 계산. 화면을 건드리지 않는 순수 함수만 둔다. test/world.test.js가 확인한다.
(function (root) {
  const node = typeof module !== 'undefined';
  const C = node ? require('./config.js') : HT;
  const L = node ? require('./layout.js') : Layout;
  const T = node ? require('./table.js') : Table;
  const [FIRST, LAST] = [C.KNOTS[0][0], C.KNOTS[C.KNOTS.length - 1][0]];
  const last = x => x.end ?? x.start;

  // 사건이나 시대나 연도 하나를 시기로. given은 '바로 가기'에 적힌 이름과 앞뒤 연도이고, 비었으면 알맞게 정한다.
  function period(item, given = {}) {
    const from = L.time(item.start), to = Math.min(L.time(last(item)) + 1, L.time(LAST)); // 끝 해가 다 들어가게
    return {
      item, given, from, to, start: item.start, end: last(item), name: given.name || item.title || item.name,
      before: given.before ?? L.yearAt(L.place(from) - C.AROUND), after: given.after ?? L.yearAt(L.place(to) + C.AROUND),
    };
  }

  /* 그 시기의 세계. 접은 줄이나 화면과 상관없이 편 연표의 줄마다 { eras: 그때의 시대, during: 겹치는 사건, near: 앞뒤 사건 }.
     only가 있으면 고른 나라만(layout.js의 lanesOf). near의 years는 몇 년 떨어졌는지(앞은 음수). */
  function world(p, { lands, events, eras, order }, only) {
    const lanes = L.lanesOf(lands, () => false, only, order).map(l => ({ ...l, eras: [], during: [], near: [] }));
    const put = (x, k, v) => lanes[L.laneFor(lanes, x)]?.[k].push(v);
    // 시대는 끝나는 해와 시작하는 해가 같아서, 여러 해일 때는 맞닿기만 한 시대를 뺀다. 한 해면 바뀐 두 시대를 다 넣는다.
    const touch = p.start === p.end ? 0 : 1;
    for (const e of [...eras].sort((a, b) => a.start - b.start)) {
      if (L.time(e.start) + touch <= L.time(p.end) && L.time(e.end) - touch >= L.time(p.start)) put(e, 'eras', e);
    }
    for (const e of [...events].sort((a, b) => a.t - b.t)) {
      if (e.start <= p.end && last(e) >= p.start) put(e, 'during', e);
      else if (last(e) < p.start && last(e) >= p.before) put(e, 'near', { event: e, years: L.time(last(e)) - L.time(p.start) });
      else if (e.start > p.end && e.start <= p.after) put(e, 'near', { event: e, years: L.time(e.start) - L.time(p.end) });
    }
    return lanes;
  }

  const plain = s => s.toLowerCase().replace(/[\s·.,~-]/g, '');
  const yearText = y => (y < 0 ? `기원전 ${-y}` : y) + '년';
  function yearIn(text) {
    const m = /^(기원전|bc|-|−)?(\d{1,4})년?$/i.exec(text.replace(/\s/g, ''));
    const y = m ? (m[1] ? -m[2] : +m[2]) : 0;
    return y && y >= FIRST && y <= LAST ? y : null;
  }

  // 이름이나 연도로 찾기. 결과: [{ name, item, given }]. 연도를 적으면 그해 자체도 고를 수 있다.
  function find(text, { shortcuts, events, eras }) {
    const q = plain(text), year = yearIn(text), out = [];
    if (!q) return out;
    for (const r of [...shortcuts.map(s => ({ name: s.name, item: s.item, given: s })), ...events.map(e => ({ name: e.title, item: e })), ...eras.map(e => ({ name: e.name, item: e }))]) {
      const rank = plain(r.name).includes(q) ? 0
        : year && r.item.start === year ? 1
        : year && r.item.start <= year && last(r.item) >= year ? 3
        : /\d/.test(q) && plain(T.when(r.item)).includes(q) ? 4 : -1;
      if (rank >= 0 && !out.some(o => o.item === r.item)) out.push({ ...r, rank });
    }
    if (year) out.push({ name: yearText(year), item: { name: yearText(year), start: year, end: year, sure: '확실' }, rank: 2 });
    return out.sort((a, b) => a.rank - b.rank);
  }

  const api = { period, world, find };
  if (node) module.exports = api; else root.World = api;
})(this);
