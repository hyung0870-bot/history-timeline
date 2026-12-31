'use strict';
/* 구글 시트 읽기. index.html을 더블클릭해 열면(file://) fetch가 모두 막혀서 script 태그로 읽는다.
   이 방식에는 함정이 세 가지 있다(2026-12-31에 확인).
   1. 한 열에 숫자와 글이 섞이면 적은 쪽을 아무 말 없이 뺀다.
   2. 빈 줄을 빼고 돌려줘서 줄 번호가 밀린다.
   3. 없는 장을 부르면 첫 장을 준다(table.js가 열 이름으로 알아챈다).
   그래서 모든 줄을 머리글로 합쳐 한 번 더 읽어 견주고, 다르거나 틀린 줄이 있을 때만 한 줄씩 다시 읽는다. */
(function (root) {
  let count = 0;

  function ask(name, headers, range) {
    return new Promise((ok, no) => {
      const back = `htSheet${++count}`, el = document.createElement('script');
      const end = (f, v) => { clearTimeout(timer); root[back] = () => {}; el.remove(); f(v); };
      const timer = setTimeout(() => end(no, new Error('구글 시트가 답하지 않아요')), 15000);
      root[back] = d => d.table ? end(ok, d.table) : end(no, new Error(d.errors?.[0]?.detailed_message || '구글 시트를 읽지 못했어요'));
      el.onerror = () => end(no, new Error('인터넷이 없거나 시트의 링크 보기가 꺼져 있어요'));
      const q = new URLSearchParams({ tqx: `out:json;responseHandler:${back}`, headers, sheet: name, ...(range && { range }) });
      el.src = `https://docs.google.com/spreadsheets/d/${HT.SHEET_ID}/gviz/tq?${q}`;
      document.head.append(el);
    });
  }

  // 날짜로 바뀐 칸은 보이는 글자를 쓴다.
  const text = c => c == null || c.v == null ? '' : String(typeof c.v === 'string' && c.v.startsWith('Date(') ? c.f : c.v);
  const shown = c => c == null || c.v == null ? '' : String(c.f ?? c.v);
  const squeeze = s => s.replace(/\s+/g, ' ').trim();
  const toTable = t => [t.cols.map(c => c.label || ''), ...t.rows.map(r => r.c.map(text))];

  const letter = n => (n >= 26 ? letter(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + n % 26);

  // 한 줄씩 읽으면 섞일 일이 없다. 구글을 몰아치지 않게 열 줄씩 묻는다.
  async function exact(name, table) {
    const out = [table[0]], last = letter(table[0].length - 1);
    for (let found = 1, r = 2; found < table.length && r < table.length + 300; r += 10) {
      const rows = await Promise.all(Array.from({ length: 10 }, (_, i) => ask(name, 0, `A${r + i}:${last}${r + i}`)));
      for (const t of rows) { out.push(t.rows[0] ? t.rows[0].c.map(text) : []); if (t.rows[0]) found++; }
    }
    return out;
  }

  // 모든 줄을 머리글로 합쳐 읽은 것(all)과 견주어, 구글이 말없이 뺀 칸이 있는지
  const lost = (t, all) => t.cols.some((c, j) => squeeze([c.label, ...t.rows.map(r => shown(r.c[j]))].join(' ')) !== squeeze(all.cols[j]?.label || ''));

  /* 장 하나를 읽는다. mark가 지난번(before)과 같으면 바뀐 것이 없으니 지난 표를 그대로 준다.
     bad(표)는 틀린 줄이 있는지 알려 주는 함수. */
  async function read(name, before, bad) {
    const t = await ask(name, 1);
    if (!t.rows.length) throw new Error(`'${name}' 장이 비어 있어요`);
    const all = await ask(name, t.rows.length + 1);
    const mark = JSON.stringify([t.cols.map(c => c.label), t.rows.map(r => r.c.map(shown)), all.cols.map(c => c.label)]);
    if (before && before.mark === mark && (before.exact || !bad(before.table))) return before;
    const table = toTable(t);
    return lost(t, all) || bad(table) ? { mark, exact: true, table: await exact(name, table) } : { mark, table };
  }

  if (typeof module !== 'undefined') module.exports = { toTable, lost }; else root.Sheet = { read };
})(this);
