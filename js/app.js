'use strict';
(() => {
  const $ = id => document.getElementById(id), add = Bubble.add;
  const stage = $('stage'), slider = $('zoom');
  const AXIS = 24, CARD_ROOM = 80, STRIP = { small: 22, big: 44 }; // css/style.css의 높이와 같다
  const MAX = HT.SCALES[HT.SCALES.length - 1];
  const SAVE = 'history-timeline.table';

  let events = [], eras = [], seats = new Map(); // 지금 보이는 것만
  let all = { events: [], eras: [] };
  let W = 0, H = 0, size = 'big', rows, rowH, laneTop, laneH;
  let zoom = 1, left = 0, real = false, frame = 0, glide = 0;

  /* ---------- 요소 만들기 ---------- */
  const lanes = HT.LANES.map((name, i) => {
    const el = add(stage, 'section', `lane lane${i}`);
    el.setAttribute('aria-label', name);
    const bands = add(el, 'div', 'bands'), items = add(el, 'div', 'items');
    add(el, 'h2', '', name);
    return { el, bands, items };
  });
  const axis = add(stage, 'div', 'axis');
  const cards = new Map(), chips = new Map(), ticks = new Map();
  let bands = [];

  function build() {
    const show = x => x.state === '확인함' || (x.state === '초안' && $('drafts').checked);
    events = all.events.filter(show);
    eras = all.eras.filter(show);
    for (const m of [cards, chips]) { m.forEach(el => el.remove()); m.clear(); }
    for (const e of events) {
      const el = add(lanes[e.lane].items, 'button', `card star${e.stars}`);
      el.type = 'button';
      if (e.state !== '확인함') {
        const mark = add(el, 'span', 'draft', '✎');
        mark.setAttribute('role', 'img');
        mark.setAttribute('aria-label', '확인 전');
      }
      add(el, 'span', 'icon', HT.ICONS[e.field] || '●').setAttribute('aria-hidden', 'true');
      add(el, 'b', '', e.title);
      add(el, 'span', 'when', Table.when(e));
      add(el, 'i', 'point');
      el.addEventListener('click', () => Bubble.event(e, el.getBoundingClientRect()));
      cards.set(e.id, el);
    }
    bands.forEach(b => b.el.remove());
    bands = eras.map(era => {
      const el = add(lanes[era.lane].bands, 'div', 'band');
      el.style.background = era.color;
      return { era, el, label: add(el, 'span', '', era.name) };
    });
    arrange();
  }

  /* ---------- 크기와 층 ---------- */
  function arrange() {
    const mid = W ? (left + W / 2) / (W * zoom) : 0;
    W = lanes[0].items.clientWidth;
    H = stage.clientHeight - AXIS;
    size = (H - 3 * STRIP.big) / 5 >= CARD_ROOM ? 'big' : 'small';
    stage.className = size;
    rows = HT.ROWS[size];
    rowH = (H - 3 * STRIP[size]) / rows.reduce((a, b) => a + b);
    laneH = rows.map(n => n * rowH + STRIP[size]);
    laneTop = laneH.map((_, i) => laneH.slice(0, i).reduce((a, b) => a + b, 0));
    lanes.forEach(({ el }, i) => { el.style.top = laneTop[i] + 'px'; el.style.height = laneH[i] + 'px'; });
    seats = Layout.seat(events, W, rows, real);
    go(zoom, mid * W * zoom - W / 2);
  }

  function go(z, x) {
    zoom = Math.min(Math.max(z, 1), MAX);
    left = Math.min(Math.max(x, 0), W * zoom - W);
    if (!frame) frame = requestAnimationFrame(draw);
  }
  // at(화면의 x) 아래에 있는 때를 그대로 두고 배율만 바꾼다.
  const zoomAt = (z, at) => { z = Math.min(Math.max(z, 1), MAX); go(z, (left + at) * z / zoom - at); };

  const stop = () => { cancelAnimationFrame(glide); glide = 0; };
  function glideTo(target, at) {
    stop();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return zoomAt(target, at);
    const from = zoom, begin = performance.now();
    const step = now => {
      const p = Math.min(1, (now - begin) / 350), ease = 1 - (1 - p) ** 3;
      zoomAt(p === 1 ? target : from * (target / from) ** ease, at);
      glide = p < 1 ? requestAnimationFrame(step) : 0;
    };
    glide = requestAnimationFrame(step);
  }

  /* ---------- 그리기 ---------- */
  // 쓰는 것만 남기고 나머지 요소는 지운다.
  function reuse(map, wanted, make) {
    for (const [k, el] of map) if (!wanted.has(k)) { el.remove(); map.delete(k); }
    for (const [k, v] of wanted) {
      if (!map.has(k)) map.set(k, make(v));
      map.get(k).style.transform = `translateX(${v.x - left}px)`;
    }
  }

  function draw() {
    frame = 0;
    const total = W * zoom, level = Layout.levelOf(zoom), near = x => x > left - 200 && x < left + W + 200;
    for (const e of events) {
      const s = seats.get(e.id), el = cards.get(e.id);
      const x = s ? Layout.cardX(e, s.dx, total, real) : 0;
      el.hidden = !(s && s.level <= level && near(x));
      if (el.hidden) continue;
      el.style.transform = `translate(${x - left - HT.SLOT / 2}px, ${STRIP[size] + (s.row + 0.5) * rowH - 2}px) translateY(-50%)`;
      const point = Layout.place(e.t, real) * total - x + HT.SLOT / 2;
      el.lastChild.style.left = Math.min(Math.max(point, 10), HT.SLOT - 10) - 2 + 'px';
    }

    const groups = Layout.bundle(events, seats, zoom, W, real).filter(g => near(g.x));
    reuse(chips, new Map(groups.map(g => [g.events.map(e => e.id).join(), g])), g => {
      const el = add(lanes[g.lane].items, 'button', 'chip');
      el.type = 'button';
      add(el, 'span', '', `+${g.events.length}`);
      el.setAttribute('aria-label', `자리가 없어 묶은 사건 ${g.events.length}개 펼치기`);
      el.addEventListener('click', () => Bubble.list(g.events, el.getBoundingClientRect()));
      return el;
    });

    for (const band of bands) {
      const { era, el, label } = band;
      const a = Layout.place(era.from, real) * total - left, b = Layout.place(era.to, real) * total - left;
      el.hidden = b <= 0 || a >= W;
      if (el.hidden) continue;
      const w = band.w ||= label.offsetWidth; // 숨어 있을 때는 0으로 재진다
      const from = Math.max(a, -10), to = Math.min(b, W + 10); // 화면 밖은 그리지 않는다
      el.style.transform = `translateX(${from}px)`;
      el.style.width = to - from + 'px';
      // 이름은 보이는 부분의 왼쪽에, 묶음 단추와 닿으면 그 오른쪽으로 옮긴다.
      let x = Math.max(a, 0) + 6;
      for (const g of groups) if (g.lane === era.lane && x < g.x - left + 26 && x + w > g.x - left - 26) x = g.x - left + 28;
      label.style.left = x - from + 'px';
      label.style.visibility = x + w + 4 <= Math.min(b, W) ? '' : 'hidden';
    }

    const labels = marks(total);
    reuse(ticks, new Map(labels.map(m => [m.text, m])), m => {
      const el = add(axis, 'span', 'tick');
      add(el, 'span', '', m.text);
      return el;
    });
    for (const m of labels) ticks.get(m.text).firstChild.style.marginLeft = m.mid - m.x + 'px';

    if (!glide) slider.value = level; // 미끄러지는 동안에는 손이 놓은 자리를 지킨다
    slider.setAttribute('aria-valuetext', `${level}단계`);
    $('level').value = `${level}단계`;
  }

  // 눈금 숫자. 구간마다 글자가 겹치지 않는 가장 촘촘한 간격을 고른다.
  const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];
  function marks(total) {
    const at = y => Layout.place(Layout.time(y), real) * total, out = [];
    const knots = real ? [HT.KNOTS[0], [1], HT.KNOTS[HT.KNOTS.length - 1]] : HT.KNOTS;
    const put = y => {
      const x = at(y), text = y < 0 ? `기원전 ${-y}` : `${y}`, room = y < 0 ? 100 : 32 + 8 * text.length;
      const mid = Layout.inside(x, room - 14, total); // 양 끝에서는 글자가 안쪽으로 밀린다
      if (x > left - 60 && x < left + W + 60 && out.every(m => Math.abs(m.mid - mid) >= (room + m.room) / 2)) {
        out.push({ x, mid, room, text });
      }
    };
    knots.forEach(([y]) => put(y));
    for (let i = 1; i < knots.length; i++) {
      const [a, b] = [knots[i - 1][0], knots[i][0]], px = (at(b) - at(a)) / (b - a);
      const step = STEPS.find(s => s * px >= (a < 0 ? 100 : 64));
      if (!step) continue;
      const yearAt = x => a + (x - at(a)) / px;
      const from = Math.max(a, yearAt(left - 60)), to = Math.min(b, yearAt(left + W + 60));
      for (let y = Math.ceil(from / step) * step; y <= to; y += step) if (y) put(y);
    }
    return out;
  }

  /* ---------- 손과 마우스 ---------- */
  const touches = new Map();
  let moved = false;
  const atX = x => x - stageLeft();
  const stageLeft = () => lanes[0].items.getBoundingClientRect().left;

  stage.addEventListener('wheel', e => {
    e.preventDefault();
    stop();
    Bubble.close();
    const unit = e.deltaMode ? 33 : 1;
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return go(zoom, left + (e.deltaX || e.deltaY) * unit);
    zoomAt(zoom * Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0025)), atX(e.clientX));
  }, { passive: false });

  stage.addEventListener('pointerdown', e => {
    if (e.button) return;
    stop();
    if (!touches.size) moved = false;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
  });
  addEventListener('pointermove', e => {
    const p = touches.get(e.pointerId);
    if (!p) return;
    const other = [...touches].find(([id]) => id !== e.pointerId)?.[1];
    if (!moved && !other && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 6) return; // 살짝 떨린 것은 누르기다
    if (!moved) { moved = true; stage.classList.add('drag'); Bubble.close(); }
    const before = { ...p };
    p.x = e.clientX; p.y = e.clientY;
    if (!other) return go(zoom, left + before.x - p.x);
    const apart = a => Math.max(20, Math.hypot(a.x - other.x, a.y - other.y));
    go(zoom, left + (before.x - p.x) / 2);
    zoomAt(zoom * apart(p) / apart(before), atX((p.x + other.x) / 2));
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => {
    touches.delete(e.pointerId);
    if (!touches.size) stage.classList.remove('drag');
  });
  // 끌고 나서 손을 뗀 것은 누른 것이 아니다.
  stage.addEventListener('click', e => { if (moved && e.detail) { e.stopPropagation(); e.preventDefault(); } }, true);

  addEventListener('keydown', e => {
    const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!way || e.target === slider || e.target.closest('[popover]')) return;
    Bubble.close();
    go(zoom, left + way * W / 4);
  });
  slider.addEventListener('input', () => { Bubble.close(); glideTo(HT.SCALES[slider.value - 1], W / 2); });
  $('real').addEventListener('click', () => {
    real = !real;
    $('real').setAttribute('aria-pressed', real);
    Bubble.close();
    arrange();
  });
  new ResizeObserver(() => { Bubble.close(); arrange(); }).observe(stage);

  /* ---------- 표 ---------- */
  let table = null; // { at, 장 이름: { mark, table } }
  try { table = JSON.parse(localStorage.getItem(SAVE)); } catch { /* 저장이 막힌 브라우저에서는 기본 표로 시작한다 */ }

  function use(sheets) {
    const a = Table.events(sheets.사건.table), b = Table.eras(sheets.시대.table);
    all = { events: a.items, eras: b.items };
    const errors = [...a.errors, ...b.errors], box = $('errors');
    $('parent').textContent = errors.length ? `부모 메뉴 (틀린 줄 ${errors.length})` : '부모 메뉴';
    box.replaceChildren();
    if (errors.length) add(box, 'h3', '', `틀려서 뺀 줄 ${errors.length}개`);
    for (const e of errors) add(box, 'p', 'error', `${e.sheet} ${e.row}번째 줄${e.name ? ` "${e.name}"` : ''}: ${e.why}`);
    build();
  }

  const clock = ms => new Date(ms).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const from = () => table ? `${clock(table.at)}에 읽어 저장해 둔 표` : '프로그램에 든 표';

  let reading = false;
  async function refresh() {
    if (reading) return;
    reading = true;
    $('source').textContent = '구글 시트를 읽고 있어요…';
    try {
      const bad = { 사건: t => Table.events(t).errors.length, 시대: t => Table.eras(t).errors.length };
      const next = Object.fromEntries(await Promise.all(HT.SHEETS.map(async n => [n, await Sheet.read(n, table?.[n], bad[n])])));
      const same = table && HT.SHEETS.every(n => next[n] === table[n]);
      if (!same) use(next);
      table = { ...next, at: Date.now() };
      let kept = '';
      try { localStorage.setItem(SAVE, JSON.stringify(table)); } catch { kept = ' 이 브라우저에는 저장하지 못했어요.'; }
      $('source').textContent = `${clock(table.at)}에 구글 시트에서 읽었어요. 사건 ${all.events.length}개.${kept}`;
    } catch (e) {
      $('source').textContent = `${e.message}. 지금은 ${from()}로 보여 줘요.`;
    }
    reading = false;
  }
  $('drafts').addEventListener('change', build);
  $('again').addEventListener('click', refresh);
  addEventListener('focus', refresh); // 시트를 고치고 연표로 돌아오면 바로 다시 읽는다

  const base = Object.fromEntries(HT.SHEETS.map(n => [n, { table: BASE[n] }]));
  try { use(table || base); } catch { table = null; use(base); } // 저장해 둔 표가 망가졌으면 기본 표로
  refresh();
})();
