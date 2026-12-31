'use strict';
// 카드나 묶음을 누르면 뜨는 작은 말풍선. 밖을 누르거나 Esc를 누르면 브라우저가 닫는다.
const Bubble = (() => {
  const box = document.getElementById('bubble');
  const add = (parent, tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    parent.append(el);
    return el;
  };

  function open(near) {
    if (!box.matches(':popover-open')) box.showPopover();
    const w = box.offsetWidth, h = box.offsetHeight, gap = 8;
    const x = Math.min(Math.max(near.left + near.width / 2 - w / 2, gap), innerWidth - w - gap);
    const below = near.bottom + gap;
    const y = below + h + gap <= innerHeight ? below : Math.max(gap, near.top - gap - h);
    box.style.left = x + 'px';
    box.style.top = y + 'px';
  }

  function event(e, near) {
    box.replaceChildren();
    add(box, 'h2', '', e.title);
    add(box, 'p', 'when', Table.when(e, true));
    const stars = add(box, 'p', 'stars', '★'.repeat(e.stars) + '☆'.repeat(5 - e.stars));
    stars.setAttribute('role', 'img');
    stars.setAttribute('aria-label', `별 5개 중 ${e.stars}개`);
    if (e.line) add(box, 'p', '', e.line);
    const more = add(box, 'button', 'more', '이때 세계는');
    more.type = 'button';
    more.addEventListener('click', () => api.world(e));
    open(near);
  }

  function list(events, near) {
    box.replaceChildren();
    for (const e of events) {
      const b = add(box, 'button', 'item');
      b.type = 'button';
      add(b, 'span', 'icon', HT.ICONS[e.field] || '●').setAttribute('aria-hidden', 'true');
      add(b, 'b', '', e.title);
      add(b, 'span', 'when', Table.when(e));
      b.addEventListener('click', () => event(e, near));
    }
    open(near);
  }

  const api = { event, list, add, world() {}, close: () => box.matches(':popover-open') && box.hidePopover() }; // world는 app.js가 채운다
  return api;
})();
