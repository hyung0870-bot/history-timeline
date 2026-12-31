'use strict';
// 묶음을 누르면 뜨는 작은 목록. 밖을 누르거나 Esc를 누르면 브라우저가 닫는다.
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

  function list(events, near, press) {
    box.replaceChildren();
    for (const e of events) {
      const b = add(box, 'button', 'item');
      b.type = 'button';
      add(b, 'span', 'icon', HT.ICONS[e.field] || '●').setAttribute('aria-hidden', 'true');
      add(b, 'b', '', e.title);
      add(b, 'span', 'when', Table.when(e));
      b.addEventListener('click', () => press(e));
    }
    open(near);
  }

  return { list, add, close: () => box.matches(':popover-open') && box.hidePopover() };
})();
