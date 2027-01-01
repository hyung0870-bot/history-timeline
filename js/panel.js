'use strict';
// "시기 고르기" 목록과 "이때 세계는" 모음을 그린다. 계산은 world.js가, 연표를 움직이는 일은 app.js가 한다.
const Panel = (() => {
  const $ = id => document.getElementById(id), add = Bubble.add;
  const picker = $('picker'), box = $('find'), found = $('found'), world = $('world'), places = $('places');
  const on = { pick() {}, card() {}, close() {}, choose() {}, order() {} }; // app.js가 채운다
  let data = { lands: [], events: [], eras: [], shortcuts: [], entries: [], chosen: null, list: [], order: null }, shown = null, others = false; // others: 고르지 않은 나라까지 모음에 보이기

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
    shown = p;
    if (data.chosen) {
      const more = add(places, 'button', 'more', others ? '고른 나라만 보기' : '다른 나라까지 보기');
      more.type = 'button';
      more.addEventListener('click', () => { others = !others; show(shown); places.querySelector('.more').focus(); });
    }
    for (const l of World.world(p, data, others ? null : only())) {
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

  /* ---------- 나라 고르기와 순서 ---------- */
  // 아무것도 고르지 않은 것이 "모두 보기"다. 그래서 하나도 안 보이는 때는 없다.
  const only = () => data.chosen && ((region, land) => data.chosen.includes(`${region}/${land}`));
  const chooser = $('chooser');
  function check(parent, cls, text, on, half, press) {
    const label = add(parent, 'label', cls), input = add(label, 'input');
    input.type = 'checkbox';
    input.checked = on;
    input.indeterminate = half;
    label.append(text);
    input.addEventListener('change', () => press(text));
    return label;
  }
  function choices(focus) {
    const { entries, chosen } = data, at = chooser.scrollTop, set = new Set(chosen || []);
    const flip = keys => {
      const off = keys.every(k => set.has(k));
      keys.forEach(k => off ? set.delete(k) : set.add(k));
      on.choose(set.size && set.size < entries.length ? entries.map(e => e.key).filter(k => set.has(k)) : null);
    };
    chooser.replaceChildren();
    const head = add(chooser, 'header');
    add(head, 'p', '', chosen ? $('choose').textContent : '지금은 모두 보여요. 보고 싶은 나라를 누르면 그 나라만 남아요.');
    if (chosen) {
      const all = add(head, 'button', 'more', '모두 보기');
      all.type = 'button';
      all.addEventListener('click', () => on.choose(null));
    }
    const tip = add(chooser, 'p', 'tip', '오른쪽 손잡이를 끌면 순서가 바뀌어요.');
    if (data.order) {
      const reset = add(tip, 'button', 'more', '처음 순서로');
      reset.type = 'button';
      reset.addEventListener('click', () => { on.order(null); chooser.querySelector('.grab')?.focus({ preventScroll: true }); });
    }
    const box = add(chooser, 'div', 'order'), home = entries[0]?.region;
    const row = (cls, key, region) => {
      const el = add(box, 'div', cls);
      el.style.setProperty('--c', Layout.strong(entries.find(e => e.region === region).color));
      if (key) el.dataset.key = key;
      return el;
    };
    const whole = (el, region) => { // 지역 전체를 켜고 끄는 칸
      const keys = entries.filter(e => e.region === region).map(e => e.key), n = keys.filter(k => set.has(k)).length;
      check(el, 'check region', region, n === keys.length, n > 0 && n < keys.length, () => { flip(keys); choices(region); }).dataset.key = region;
      return keys;
    };
    const one = (el, e) => { check(el, 'check', e.name, set.has(e.key), false, () => { flip([e.key]); choices(e.key); }).dataset.key = e.key; };
    if (home && whole(row('row', null, home), home).length > 1) for (const e of entries.filter(e => e.region === home)) one(row('row own', null, home), e);
    data.list.forEach(({ key, region, land, own }, i) => {
      const el = row(land ? own ? 'row own' : 'row' : 'row group', key, region), name = land || region;
      if (land) one(el, entries.find(e => e.key === key)); else whole(el, region);
      if (i) tool(el, 'top', `${name}, 한국 바로 밑으로`).addEventListener('click', () => shift(key, 0));
      const grab = tool(el, 'grip', `${name} 순서 바꾸기. 위아래 화살표로도 옮겨요`);
      grab.classList.add('grab');
      grab.addEventListener('keydown', e => {
        const way = { ArrowUp: -1, ArrowDown: 1 }[e.key], { list } = data;
        if (!way) return;
        e.preventDefault();
        const size = land ? 1 : list.filter(t => t.region === region && (!t.land || t.own)).length;
        let to = way < 0 ? i - 1 : i + size + 1;
        while (to > 0 && to < list.length && !Layout.canDrop(list, key, to)) to += way;
        if (to >= 0 && to <= list.length) shift(key, to);
      });
      drag(grab, el, key);
      const many = !land && entries.filter(e => e.region === region).length > 1 && entries.find(e => e.key === `${region}/${HT.MANY}`);
      if (many) one(row('row own', null, region), many);
    });
    chooser.scrollTop = at;
    if (focus) [...chooser.querySelectorAll('label')].find(l => l.dataset.key === focus)?.firstChild.focus({ preventScroll: true });
  }
  function tool(parent, icon, name) {
    const el = add(parent, 'button', 'tool');
    el.type = 'button';
    el.title = el.ariaLabel = name;
    el.append(Icon(icon));
    return el;
  }
  // key를 차례의 to번째 앞으로 옮긴다
  function shift(key, to) {
    on.order(Layout.moveTo(data.list, key, to));
    const el = [...chooser.querySelectorAll('.row')].find(r => r.dataset.key === key);
    el?.querySelector('.grab').focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'nearest' });
  }
  // 손잡이를 끌면 놓일 자리를 선으로 보인다. 목록의 끝에 닿으면 목록이 넘어간다
  function drag(grab, el, key) {
    let to = null, y = 0, timer = 0, mark = null;
    const find = () => {
      const rows = [...chooser.querySelectorAll('.row[data-key]')], { list } = data, r0 = el.parentNode.getBoundingClientRect();
      let best = null;
      for (let i = 0; i <= rows.length; i++) {
        if (!Layout.canDrop(list, key, i)) continue;
        const line = i < rows.length ? rows[i].getBoundingClientRect().top : rows[rows.length - 1].getBoundingClientRect().bottom;
        if (!best || Math.abs(line - y) < Math.abs(best.line - y)) best = { i, line };
      }
      to = best.i;
      mark.style.top = best.line - r0.top + 'px';
    };
    const roll = () => {
      const r = chooser.getBoundingClientRect(), by = y < r.top + 90 ? -9 : y > r.bottom - 40 ? 9 : 0;
      if (by) { chooser.scrollTop += by; find(); }
      timer = requestAnimationFrame(roll);
    };
    grab.addEventListener('pointerdown', e => {
      if (e.button) return;
      e.preventDefault();
      grab.focus({ preventScroll: true });
      grab.setPointerCapture(e.pointerId);
      y = e.clientY;
      mark = add(el.parentNode, 'i', 'drop');
      for (const r of chooser.querySelectorAll('.row[data-key]')) { const t = data.list.find(t => t.key === r.dataset.key); r.classList.toggle('moving', t.key === key || (!key.includes('/') && t.region === key && t.own)); }
      find();
      timer = requestAnimationFrame(roll);
    });
    grab.addEventListener('pointermove', e => { if (mark) { y = e.clientY; find(); } });
    const end = done => () => {
      if (!mark) return;
      cancelAnimationFrame(timer);
      mark.remove();
      mark = null;
      if (done) shift(key, to); else choices();
    };
    grab.addEventListener('pointerup', end(true));
    grab.addEventListener('pointercancel', end(false));
  }
  chooser.addEventListener('beforetoggle', e => { if (e.newState === 'open') choices(); });

  return {
    on, show,
    use(next) {
      data = { ...data, ...next };
      if (!data.chosen) others = false;
      if (picker.matches(':popover-open')) fill();
      if (chooser.matches(':popover-open')) choices();
    },
    top() { places.scrollTop = 0; world.focus({ preventScroll: true }); },
    hide() { world.hidden = true; },
  };
})();
