'use strict';
// 테마 따라가기: 테마 목록과, 따라가는 동안 연표 위에 놓이는 줄. 연표를 움직이는 일은 app.js가 한다.
const Theme = (() => {
  const $ = id => document.getElementById(id), add = Bubble.add;
  const list = $('themes'), bar = $('trail');
  const on = { start() {}, step() {}, end() {} }; // app.js가 채운다
  let themes = [], now = null;

  function fill() {
    list.replaceChildren();
    add(list, 'p', '', '고르면 그 테마의 사건만 차례대로 이어서 보여 줘요.');
    for (const t of themes) {
      const el = add(list, 'button', 'item'), [a, b] = [t.stops[0].event, t.stops[t.stops.length - 1].event];
      el.type = 'button';
      add(el, 'b', '', t.name);
      add(el, 'span', 'when', `${Table.when({ ...a, end: b.end ?? b.start, sure: '확실' })} · 사건 ${t.stops.length}개`);
      const line = add(add(el, 'i', 'extent'), 'i'), [from, to] = [Layout.place(a.t), Layout.place(Layout.time(b.end ?? b.start) + 1)]; // 연표 전체에서 차지하는 때
      line.style.left = from * 100 + '%';
      line.style.width = Math.max(2, (to - from) * 100) + '%';
      if (now === t.id) el.setAttribute('aria-current', 'true');
      el.addEventListener('click', () => { list.hidePopover(); on.start(t); });
    }
  }
  list.addEventListener('beforetoggle', e => { if (e.newState === 'open') fill(); });
  for (const [id, way] of [['prev', -1], ['next', 1]]) $(id).addEventListener('click', () => on.step(way));
  $('leave').addEventListener('click', () => on.end());

  // trail: { theme, at }. null이면 줄을 치운다.
  function show(trail) {
    now = trail?.theme.id;
    bar.hidden = !trail;
    if (!trail) return;
    const { theme: { name, stops }, at } = trail, { event, text } = stops[at];
    $('route').textContent = `${name} ${at + 1}/${stops.length}`;
    $('stop').textContent = `${event.title} ${Table.when(event)}`;
    $('word').textContent = text;
    // 끝에 닿은 단추는 막되, 자판으로 누르던 자리를 잃지 않게 disabled는 쓰지 않는다
    $('prev').setAttribute('aria-disabled', at === 0);
    $('next').setAttribute('aria-disabled', at === stops.length - 1);
  }

  return {
    on, show,
    use(next) { themes = next; $('theme').hidden = !themes.length; if (list.matches(':popover-open')) fill(); },
  };
})();
