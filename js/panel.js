'use strict';
// "시기 고르기" 목록과 "이때 세계는" 모음을 그린다. 계산은 world.js가, 연표를 움직이는 일은 app.js가 한다.
const Panel = (() => {
  const $ = id => document.getElementById(id), add = Bubble.add;
  const picker = $('picker'), box = $('find'), found = $('found'), world = $('world'), places = $('places');
  const on = { pick() {}, card() {}, close() {} }; // app.js가 채운다
  let data = { lands: [], events: [], eras: [], shortcuts: [] };

  function item(parent, name, when, press) {
    const el = add(parent, 'button', 'item');
    el.type = 'button';
    add(el, 'b', '', name);
    add(el, 'span', 'when', when);
    el.addEventListener('click', press);
    return el;
  }

  // 찾기 칸이 비었으면 '바로 가기' 장의 묶음대로, 아니면 찾은 것을 보여 준다.
  function fill() {
    const text = box.value.trim(), rows = text ? World.find(text, data) : data.shortcuts.map(s => ({ ...s, given: s }));
    found.replaceChildren();
    let group;
    for (const r of rows) {
      if (r.group && r.group !== group) add(found, 'h3', '', group = r.group);
      const where = text && r.item.region ? `${r.item.land || r.item.region} · ` : '';
      item(found, r.name, where + Table.when(r.item), () => { picker.hidePopover(); on.pick(World.period(r.item, r.given)); });
    }
    if (!rows.length) add(found, 'p', '', '찾은 것이 없어요. 이름이나 연도로 찾아요. 예: 임진왜란, 1592, 기원전 500');
    picker.scrollTop = 0;
  }
  box.addEventListener('input', fill);
  box.addEventListener('keydown', e => { if (e.key === 'Enter') found.querySelector('button')?.click(); });
  picker.addEventListener('beforetoggle', e => { if (e.newState === 'open') { box.value = ''; fill(); } });
  picker.addEventListener('toggle', e => { if (e.newState === 'open' && matchMedia('(pointer: fine)').matches) box.focus(); }); // 폰에서는 자판이 목록을 가리지 않게

  function show(p) {
    $('picked').textContent = p.name + (p.item.region ? ` ${Table.when(p.item)}` : '');
    places.replaceChildren();
    for (const l of World.world(p, data)) {
      const part = add(places, 'section', l.kind === 'land' ? 'country' : 'region');
      part.style.setProperty('--c', Layout.strong(l.color));
      const head = add(part, l.kind === 'land' ? 'h4' : 'h3', '', l.name);
      const eras = l.eras.map(e => e.name).join(' → ');
      if (eras || l.kind !== 'open') add(head, 'span', 'era', eras || '적힌 시대가 없어요');
      for (const e of l.during) {
        const el = item(part, e.title, Table.when(e), () => on.card(e));
        el.classList.add('during');
        if (e.id === p.item.id) el.setAttribute('aria-current', 'true');
      }
      for (const { event: e, years } of l.near) item(part, e.title, `${Table.when(e)} · ${Math.abs(years)}년 ${years < 0 ? '전' : '뒤'}`, () => on.card(e));
    }
    world.hidden = false;
  }
  $('shut').addEventListener('click', () => on.close());

  return {
    on, show,
    use(next) { data = next; if (picker.matches(':popover-open')) fill(); },
    top() { places.scrollTop = 0; world.focus({ preventScroll: true }); },
    hide() { world.hidden = true; },
  };
})();
