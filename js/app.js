'use strict';
(() => {
  const $ = id => document.getElementById(id), add = Bubble.add;
  const stage = $('stage'), slider = $('zoom');
  const AXIS = 22, WHOLE = 4, STRIP = 20, POINT = 5; // css/style.css의 높이와 같다
  const LEAN = 50, LOW = 35, HIGH = 60, SIDE = 18; // 3D: 처음 기울기, 기울기의 양 끝, 돌리는 한도(도)
  const MAX = HT.SCALES[HT.SCALES.length - 1];
  const SAVE = 'history-timeline.table', VIEW = 'history-timeline.view';

  let all = { lands: [], events: [], eras: [], shortcuts: [], links: [] }, lands = [], events = [], eras = [], links = [], entries = [];
  let lanes = [], W = 0, H = 0, homeH = 0, restH = 0, longH = 0, small = false, names = 0, wide = 0, tall = 0;
  let homes = new Map(); // 이어진 사건 번호 → 줄
  let deep = false, tilt = LEAN, turn = 0, cam = null, depth = 0, step = 0, leaned = false, bars = null, heading = null; // 3D: 카메라, 바닥판의 세로 길이, 별 하나의 높이
  let zoom = 1, left = 0, mid = 0.5, top = 0, real = false, frame = 0, glide = 0;
  let picked = null, seek = null; // 고른 시기(World.period), 설명 창을 연 사건. 둘은 묶이지 않고 늘 카드로 보인다.
  const pins = () => [seek?.id, picked?.item.id].filter(Boolean);
  let chosen = null; // 고른 나라('지역/나라'). null이면 모두 보기.
  let closed = {}; // 지역 이름 → 접었는지. 없으면 폰은 접고 PC와 태블릿은 편다.
  try {
    const v = JSON.parse(localStorage.getItem(VIEW));
    if (v) ({ zoom, mid, top, real, closed, deep = false, tilt = LEAN, turn = 0 } = v);
    if (Array.isArray(v?.chosen)) chosen = v.chosen;
  } catch { /* 저장이 막힌 브라우저 */ }
  const isClosed = region => closed[region] ?? Math.min(innerWidth, innerHeight) < 600;

  /* ---------- 요소 만들기 ---------- */
  const floor = add(stage, 'div', 'floor'), home = add(floor, 'div', 'home'), rest = add(floor, 'div', 'rest'), long = add(rest, 'div', 'long');
  const whole = add(add(floor, 'div', 'whole'), 'i'), axis = add(floor, 'div', 'axis'), span = add(axis, 'div', 'span');
  stage.append(Links.canvas);
  const air = add(stage, 'div', 'air'), turns = add(stage, 'div', 'turns'); // 3D에서 카드가 떠 있는 곳, 기울이고 돌리는 단추
  const note = add(stage, 'p', 'note');
  note.setAttribute('role', 'status');
  const cards = new Map(), ticks = new Map(), airChips = new Map();

  // 표가 바뀌거나 "확인 전 사건도 보기"를 바꿨을 때
  function build() {
    const show = x => x.state === '확인함' || (x.state === '초안' && $('drafts').checked);
    lands = all.lands.filter(l => l.state !== '숨김');
    const placed = x => show(x) && lands.some(l => l.region === x.region && (!x.land || l.name === x.land));
    events = all.events.filter(placed).sort((a, b) => a.t - b.t);
    eras = all.eras.filter(placed);
    links = all.links.filter(l => show(l) && events.includes(l.from) && events.includes(l.to));
    const shortcuts = all.shortcuts.filter(s => show(s) && (events.includes(s.item) || eras.includes(s.item))).sort((a, b) => a.order - b.order);
    // 고를 수 있는 나라. '나라' 장에 없어도 "여러 나라"로 적힌 것이 있으면 그 지역 끝에 더한다.
    const loose = new Map([...events, ...eras].filter(x => !x.land && !lands.some(l => l.region === x.region && l.name === HT.MANY)).map(x => [x.region, lands.find(l => l.region === x.region)]));
    const inHome = lands.length ? [...lands].sort((a, b) => a.order - b.order)[0].region : '';
    entries = [...lands].sort((a, b) => a.order - b.order).concat([...loose.values()].filter(l => l.region !== inHome).map(l => ({ ...l, name: HT.MANY })))
      .map(({ region, name, color }) => ({ region, name, color, key: `${region}/${name}` }));
    chosen = chosen?.filter(k => entries.some(e => e.key === k)) || null;
    if (!chosen?.length) chosen = null;
    Panel.use({ lands, events, eras, shortcuts, entries, chosen });
    cards.forEach(c => c.el.remove());
    cards.clear();
    for (const e of events) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `card star${e.stars}`;
      const meta = add(el, 'span', 'meta');
      add(meta, 'span', 'place', e.land || HT.MANY);
      add(meta, 'span', 'icon', HT.ICONS[e.field] || '●').setAttribute('aria-hidden', 'true');
      if (e.state !== '확인함') {
        const mark = add(meta, 'span', 'draft', '✎');
        mark.setAttribute('role', 'img');
        mark.setAttribute('aria-label', '확인 전');
      }
      add(el, 'b', '', e.title);
      el.append(' ');
      add(el, 'span', 'when', Table.when(e).replace(/(약|기원전|기원후) /g, '$1\u00a0')); // 연도와 떨어지지 않게
      add(el, 'i', 'point');
      el.addEventListener('click', () => explain(e));
      cards.set(e.id, { el, h: 0 });
    }
    // 표가 바뀌면 열어 둔 설명과 모음도 새로 쓴다. 고른 것이 사라졌으면 닫는다.
    if (seek) seek = events.find(e => e.id === seek.id) || null;
    const item = picked?.item.id ? [...events, ...eras].find(x => x.id === picked.item.id) : picked?.item;
    picked = item ? World.period(item, picked.given) : null;
    pane();
    fold();
  }

  // 줄을 다시 만든다. 지역을 접거나 폈을 때도 부른다.
  function fold() {
    lanes.forEach(l => l.el.remove());
    lanes = Layout.lanesOf(lands, isClosed, chosen && ((region, land) => chosen.includes(`${region}/${land}`))).map(l => {
      const el = add(l.kind === 'home' ? home : long, 'section', `lane ${l.kind}`);
      el.setAttribute('aria-label', l.name);
      el.style.setProperty('--c', Layout.strong(l.color));
      const bands = add(el, 'div', 'bands'), items = add(el, 'div', 'items');
      const name = add(el, l.land || chosen ? 'h2' : 'button', 'name'); // 나라를 고른 동안에는 접지 않는다
      add(name, 'span', '', l.name);
      if (name.type) {
        name.type = 'button';
        name.setAttribute('aria-expanded', l.kind === 'open');
        name.addEventListener('click', () => flip({ [l.region]: l.kind === 'open' }, l.region));
      }
      return { ...l, el, bands, items, events: [], eras: [], chips: new Map() };
    });
    for (const e of events) {
      const { el } = cards.get(e.id), l = lanes[Layout.laneFor(lanes, pins().includes(e.id) ? { ...e, stars: 5 } : e)];
      el.classList.toggle('now', e.id === seek?.id);
      if (!l) { el.remove(); continue; }
      l.events.push(e);
      el.style.setProperty('--c', Layout.strong(l.color)); // 색이 없으면 테두리도 없어 높이가 틀린다
      (deep ? air : l.items).append(el);
    }
    homes = new Map(links.flatMap(k => [k.from, k.to]).map(e => [e.id, lanes.find(l => l.events.includes(e)) || lanes.find(l => l.region === e.region && l.kind === 'closed')])); // 접은 지역에서 빠진 사건은 그 지역 줄로
    for (const era of eras) {
      const l = lanes[Layout.laneFor(lanes, era)];
      if (!l) continue;
      const el = add(l.bands, 'button', 'band');
      el.type = 'button';
      el.tabIndex = -1;
      el.style.background = era.color;
      el.setAttribute('aria-label', `${era.name} ${Table.when(era)}, 이 시대로 확대`);
      l.eras.push({ ...era, el, label: add(el, 'span', '', era.name) });
    }
    for (const l of lanes) l.span = add(l.bands, 'div', 'span');
    $('fold').textContent = lanes.some(l => l.kind === 'closed') ? '모두 펴기' : '모두 접기';
    const real = (chosen || []).filter(k => !k.endsWith('/' + HT.MANY)).length;
    $('choose').textContent = !chosen ? '나라 고르기' : real ? `나라 ${real}곳만 보는 중` : '여러 나라만 보는 중';
    $('choose').classList.toggle('on', !!chosen);
    $('fold').hidden = !!chosen;
    $('everyone').hidden = !chosen;
    arrange();
  }

  // 접고 편다. 누른 지역은 화면의 같은 높이에 남는다.
  function flip(change, region) {
    Bubble.close();
    const y = () => lanes.find(l => l.region === region)?.y ?? 0, before = y() - top;
    closed = { ...closed, ...change };
    fold();
    go(zoom, left, region ? y() - before : 0);
  }

  /* ---------- 크기와 층 ---------- */
  function arrange() {
    [wide, tall] = [stage.clientWidth, stage.clientHeight];
    if (!wide) return;
    for (const v of ['--names', '--axis', '--type']) stage.style.removeProperty(v);
    stage.classList.toggle('deep', deep);
    names = parseFloat(getComputedStyle(stage).getPropertyValue('--names'));
    let axisH = AXIS, least = 0;
    depth = tall;
    if (deep) {
      // 바닥에 적은 글자는 멀수록 작아지므로, 가장 먼 곳에서도 14px이 되게 크게 적는다
      let type;
      const fit = d => {
        depth = Math.round(d);
        type = Math.ceil(14 / Space.camera({ W: wide, H: tall, w: wide, h: depth, tilt: HIGH, turn: 0 }).small);
        least = Math.ceil(type * 1.2 / Math.cos(LEAN * Math.PI / 180));
      };
      fit(tall * 1.02);
      const need = least * (lanes.length + 3) + WHOLE; // 줄이 많으면 바닥을 조금 더 길게. 그래도 모자라면 위아래로 넘긴다
      if (need > depth) fit(Math.min(need * 1.03, tall * 1.25));
      axisH = least + 8;
      names = Math.round(names * type / 13);
      for (const [k, v] of [['--names', names], ['--axis', axisH], ['--type', type]]) stage.style.setProperty(k, v + 'px');
    } else {
      floor.style.transform = '';
      reuse(airChips, new Map());
    }
    floor.style.height = depth + 'px';
    Links.size(wide, tall);
    W = wide - names;
    H = depth - axisH - WHOLE;
    if (small !== tall < 330) {
      small = !small;
      cards.forEach(c => { c.h = 0; });
    }
    stage.classList.toggle('small', small); // 눕힌 폰: 시대 이름 줄이 없고 한국사도 한 층
    lanes.forEach(l => { l.el.hidden = false; });
    const fresh = lanes.flatMap(l => l.events.map(e => cards.get(e.id))).filter(c => !c.h);
    fresh.forEach(c => { c.el.hidden = false; });
    fresh.forEach(c => { c.h = c.el.offsetHeight; });
    // 접은 지역에서 나라 이름이 길면 묶음 단추를 카드 아래쪽에 둔다.
    lanes.filter(l => deep || l.kind === 'closed').forEach(l => l.events.forEach(e => { const c = cards.get(e.id); c.long ??= c.el.querySelector('.place').scrollWidth > 76; }));

    const sum = list => list.reduce((n, l) => n + l.h, 0);
    if (deep) {
      const share = l => l.kind === 'land' ? 1 : 1.35, all = lanes.reduce((n, l) => n + share(l), 0);
      for (const l of lanes) Object.assign(l, { strip: STRIP, rows: 0, rowH: 0, seats: new Map(), groups: null, h: Math.max(least, H * share(l) / all) });
      // 가장 먼 줄에 뜬 별 다섯 카드도 화면 위로 넘치지 않는 높이
      const far = Space.camera({ W: wide, H: tall, w: wide, h: depth, tilt: LEAN, turn: 0 });
      step = Math.min(64, Math.max(12, (far.to(0, 0)[1] - (small ? 48 : 60) - 10) / far.up / 5.2));
      leaned = true;
      bars = [turns.offsetLeft - 4, 0, wide, turns.offsetTop + turns.offsetHeight + 4];
    } else for (const l of lanes) {
      l.strip = small || !l.eras.length ? 0 : STRIP;
      l.rowH = Math.max(0, ...l.events.map(e => cards.get(e.id).h + POINT));
      l.base = l.events.length ? (l.kind === 'home' && !small ? 2 : 1) : 0;
      l.h = Math.max(45, l.strip + l.base * l.rowH + 1);
    }
    if (!deep) Layout.share(lanes, W, H - sum(lanes), real, pins()).forEach((o, i) => {
      const l = lanes[i];
      l.h += (o.rows - l.base) * l.rowH;
      Object.assign(l, o, { groups: null });
    });
    const spare = Math.max(0, H - sum(lanes)) / lanes.length; // 그래도 남는 높이는 고루 나눈다
    let y = 0;
    for (const l of lanes) {
      l.h += spare;
      l.y = y;
      y += l.h;
    }
    homeH = sum(lanes.filter(l => l.kind === 'home'));
    longH = y - homeH;
    restH = Math.max(0, H - homeH);
    home.style.height = homeH + 'px';
    rest.style.top = homeH + 'px';
    rest.style.height = restH + 'px';
    for (const l of lanes) {
      if (l.kind !== 'home') l.y -= homeH;
      l.el.style.top = l.y + 'px';
      l.el.style.height = l.h + 'px';
    }
    go(zoom, mid * W * zoom - W / 2, top);
  }

  function go(z, x, y = top) {
    zoom = Math.min(Math.max(z, 1), MAX);
    left = Math.min(Math.max(x, 0), W * zoom - W);
    top = Math.min(Math.max(y, 0), Math.max(0, longH - restH));
    mid = (left + W / 2) / (W * zoom);
    if (!frame) frame = requestAnimationFrame(draw);
  }
  // at(화면의 x) 아래에 있는 때를 그대로 두고 배율만 바꾼다.
  const zoomAt = (z, at) => { z = Math.min(Math.max(z, 1), MAX); go(z, (left + at) * z / zoom - at); };

  const stop = () => { cancelAnimationFrame(glide); glide = 0; heading = null; };
  // step에 0~1을 차례로 준다. 손을 대면(stop) 멈추고, 끝까지 가면 그린 뒤에 done을 부른다.
  function animate(ms, step, done) {
    stop();
    const begin = performance.now(), quick = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = at => {
      const p = quick ? 1 : Math.min(1, Math.max(0, at - begin) / ms);
      glide = p < 1 ? requestAnimationFrame(tick) : 0;
      step(p);
      if (p === 1 && done) requestAnimationFrame(done);
    };
    glide = requestAnimationFrame(tick);
  }
  function glideTo(target, at) {
    const from = zoom;
    animate(350, p => zoomAt(p === 1 ? target : from * (target / from) ** (1 - (1 - p) ** 3), at));
  }
  // 배율 z로 m(0~1 자리)이 가운데 오게 날아간다. 멀면 가운데쯤에서 넓게 보여 주어 어디로 가는지 알게 한다.
  function fly(z, m, y, done) {
    z = Math.min(Math.max(z, 1), MAX);
    const [z0, m0, y0] = [zoom, mid, top], [a, b] = [Math.log(z0), Math.log(z)];
    const dip = Math.max(0, (a + b) / 2 - Math.max(0, -Math.log(Math.abs(m - m0) || 1e-9)));
    animate(900, p => {
      const e = p * p * (3 - 2 * p), k = p === 1 ? z : Math.max(1, Math.exp(a + (b - a) * e - dip * Math.sin(Math.PI * e)));
      go(k, (m0 + (m - m0) * e) * W * k - W / 2, y0 + (y - y0) * e);
    }, done);
  }

  /* ---------- 전체 보기, 나라 고르기, 시대로 가기 ---------- */
  const tell = text => {
    note.textContent = text;
    note.classList.add('on');
    clearTimeout(tell.wait);
    tell.wait = setTimeout(() => note.classList.remove('on'), 2600);
  };
  $('back').addEventListener('click', () => { Bubble.close(); fly(1, 0.5, 0); }); // 고른 나라는 그대로 둔다

  function choose(next) {
    Bubble.close();
    chosen = next;
    top = 0;
    Panel.use({ chosen });
    pane();
    fold();
  }
  $('everyone').addEventListener('click', () => { choose(null); $('choose').focus(); });
  // 숨긴 나라의 것으로 가려면 그 나라를 켠다.
  function reveal(item) {
    const e = entries.find(e => e.key === `${item.region}/${item.land || HT.MANY}`);
    if (!chosen || !e || chosen.includes(e.key)) return;
    const next = [...chosen, e.key];
    chosen = next.length < entries.length ? next : null;
    Panel.use({ chosen });
    tell(`${e.name === HT.MANY ? `${e.region} ${HT.MANY}` : e.name} 줄도 켰어요`);
  }

  const today = new Date(), NOW = Layout.time(today.getFullYear(), [today.getMonth() + 1, today.getDate()]);
  // 그 시대의 처음과 끝이 화면 너비를 채우게. 양 끝에 4%씩 여유를 둔다. 이어지는 시대는 오늘까지.
  function toEra(era) {
    const [a, b] = [era.from, era.open ? Math.min(NOW, era.to) : era.to].map(t => Layout.place(t, real));
    Bubble.close();
    lanes.forEach(l => l.eras.forEach(e => e.el.classList.toggle('lit', e === era)));
    clearTimeout(toEra.wait);
    toEra.wait = setTimeout(() => era.el.classList.remove('lit'), 2600);
    tell(`${era.name} ${(Table.when(era) + (era.open ? ' 오늘까지' : '')).replace(/ /g, '\u00a0')}`);
    fly(0.92 / (b - a), (a + b) / 2, top);
  }

  /* ---------- 시기 고르기 ---------- */
  // 그 줄이 다 보이게 하는 세로 자리. 이미 보이면 지금 그대로.
  const topOf = l => !l || l.kind === 'home' || (l.y >= top && l.y + l.h <= top + restH) ? top : l.y - Math.max(0, restH - l.h) / 2;

  // 고른 시기로 간다. 앞뒤 연도까지 함께 보이게.
  function aim() {
    const [a, b] = [Layout.time(picked.before), Layout.time(picked.after) + 1].map(t => Layout.place(t, real));
    const { item } = picked, l = lanes[Layout.laneFor(lanes, item)] || lanes.find(l => l.region === item.region);
    fly(1 / (b - a), (a + b) / 2, topOf(l));
  }
  function pick(p) {
    Bubble.close();
    reveal(p.item);
    picked = p;
    seek = null;
    pane();
    Panel.top();
    resize();
    aim();
  }
  function unpick() {
    picked = null;
    pane();
    resize();
  }

  /* ---------- 설명 창 ---------- */
  // 옆(세로 화면은 아래) 칸에는 하나만 보인다. 설명 창을 닫으면 열려 있던 "이때 세계는"으로 돌아간다.
  function pane() {
    if (seek) Story.show(seek, linked(seek)); else Story.hide();
    if (picked && !seek) Panel.show(picked); else Panel.hide();
  }
  // 이어진 사건. 숨긴 나라의 것도 넣는다.
  function linked(e) {
    const pair = (name, other, same) => ({ name, items: links.filter(l => same(l) && other(l)).map(l => ({ event: other(l), why: l.why })) });
    const before = l => l.to === e && l.from, after = l => l.from === e && l.to, alike = l => l.kind === '견주기';
    return [pair('앞선 사건', before, l => !alike(l)), pair('뒤에 이어진 사건', after, l => !alike(l)), pair('견주어 볼 사건', l => before(l) || after(l), alike)].filter(g => g.items.length);
  }
  // away: 다른 목록에서 골랐다. 카드를 직접 눌렀으면 그 자리에 두고, 창에 가려질 때만 옮긴다.
  function explain(e, away) {
    Bubble.close();
    reveal(e);
    seek = e;
    pane();
    Story.focus();
    resize();
    const at = Layout.place(e.t, real), x = at * W * zoom - left, y = topOf(lanes.find(l => l.events.includes(e)));
    if (away || x < HT.SLOT / 2 || x > W - HT.SLOT / 2 || y !== top) fly(zoom, at, y);
  }
  function close() {
    const { el } = cards.get(seek.id);
    seek = null;
    pane();
    resize();
    el.focus({ preventScroll: true });
  }
  const visit = e => explain(e, true);
  Object.assign(Panel.on, { pick, close: unpick, card: visit, choose });
  Object.assign(Story.on, { close, card: visit, world: e => pick(World.period(e)) });

  /* ---------- 3D: 기울이고 돌리기 ---------- */
  function lean(t, r) {
    tilt = keep(t, LOW, HIGH);
    turn = keep(r, -SIDE, SIDE);
    leaned = true;
    if (!frame) frame = requestAnimationFrame(draw);
  }
  const keep = (v, a, b) => Math.min(Math.max(v, a), b);
  function leanTo(t, r) {
    const [a, b] = [tilt, turn], to = [keep(t, LOW, HIGH), keep(r, -SIDE, SIDE)];
    animate(300, p => { const e = 1 - (1 - p) ** 3; lean(a + (to[0] - a) * e, b + (to[1] - b) * e); if (p === 1) heading = null; });
    heading = to;
  }
  const leanBy = (t, r) => { const [a, b] = heading || [tilt, turn]; leanTo(a + t, b + r); }; // 움직이는 중이면 가려던 각도에 더한다
  for (const [text, name, t, r] of [['↺', '왼쪽으로 돌려 보기', 0, 6], ['↻', '오른쪽으로 돌려 보기', 0, -6], ['▲', '더 눕혀서 보기', 5, 0], ['▼', '더 위에서 보기', -5, 0]]) {
    const el = add(turns, 'button', '', text);
    el.type = 'button';
    el.title = name;
    el.setAttribute('aria-label', name);
    el.addEventListener('click', () => leanBy(t, r));
  }
  turns.setAttribute('role', 'group');
  turns.setAttribute('aria-label', '3D 보는 쪽 바꾸기');
  function sayDeep() {
    $('deep').textContent = deep ? '평면 보기' : '3D 보기';
    turns.hidden = !deep;
  }
  sayDeep();
  $('deep').addEventListener('click', () => {
    Bubble.close();
    deep = !deep;
    cards.forEach(c => { c.h = 0; }); // 3D의 카드에는 나라 이름이 있어 높이가 다르다
    top = 0;
    sayDeep();
    fold();
    if (deep) { const [t, r] = heading || [tilt, turn]; tilt = LOW; leanTo(t, r); }
    if (seek) top = topOf(lanes.find(l => l.events.includes(seek)));
  });

  /* ---------- 그리기 ---------- */
  // 같은 값이라도 다시 쓰면 브라우저가 스타일을 새로 계산해서, 바뀔 때만 쓴다.
  const hide = (el, yes) => { if (el.hidden !== yes) el.hidden = yes; return yes; };

  // 쓰는 것만 남기고 나머지 요소는 지운다.
  function reuse(map, wanted, make) {
    for (const [k, el] of map) if (!wanted.has(k)) { el.remove(); map.delete(k); }
    for (const [k, v] of wanted) {
      if (!map.has(k)) map.set(k, make(v));
      map.get(k).style.transform = `translate(${v.x}px, ${v.y}px)`;
    }
  }

  // 고른 시기의 세로 띠. 줄마다 카드 뒤에 놓아서 이어진 띠로 보인다.
  function stripe(el, total, over = 10) { // over: 테두리가 안 보이게 화면 밖으로 넘기는 만큼
    if (!picked) return hide(el, true);
    const a = Layout.place(picked.from, real) * total - left, b = Math.max(a + 4, Layout.place(picked.to, real) * total - left);
    if (hide(el, b <= 0 || a >= W)) return;
    const from = Math.max(a, -over);
    el.style.transform = `translateX(${from}px)`;
    el.style.width = Math.min(b, W + over) - from + 'px';
  }

  function draw() {
    frame = 0;
    const total = W * zoom, level = Layout.levelOf(zoom), boxes = [], poles = [];
    if (deep && leaned) {
      cam = Space.camera({ W: wide, H: tall, w: wide, h: depth, tilt, turn });
      floor.style.transform = cam.matrix;
      stage.style.setProperty('--tall', Math.min(1 / cam.flat, 1 / Math.cos(LEAN * Math.PI / 180) + 0.1)); // 누운 글자를 세로로 늘려 제 모양으로 보이게
      leaned = false;
    }
    long.style.transform = `translateY(${-top}px)`;
    for (const l of lanes) {
      const y = l.y - (l.kind === 'home' ? 0 : top);
      if (!hide(l.el, l.kind !== 'home' && (y > restH + 60 || y + l.h < -60))) drawLane(l, total, level, boxes);
    }
    if (deep) drawAir(total, level, boxes, poles);
    Links.draw({ poles, boxes, ties: ties(total, level), keep: [seek && cards.get(seek.id).box, deep && bars].filter(Boolean), area: deep ? [0, 0, wide, tall] : [names, 0, wide, homeH + restH] });

    stripe(span, total, 0);
    const labels = marks(total);
    reuse(ticks, new Map(labels.map(m => [m.text, { ...m, x: m.x - left, y: 0 }])), m => {
      const el = add(axis, 'span', 'tick');
      add(el, 'span', '', m.text);
      return el;
    });
    for (const m of labels) ticks.get(m.text).firstChild.style.marginLeft = m.mid - m.x + 'px';
    whole.style.width = Math.max(8, W / zoom) + 'px';
    whole.style.transform = `translateX(${Math.min(left / zoom, W - Math.max(8, W / zoom))}px)`;

    if (!glide) slider.value = level; // 미끄러지는 동안에는 손이 놓은 자리를 지킨다
    if ($('level').value !== HT.LEVELS[level - 1]) {
      $('level').value = HT.LEVELS[level - 1];
      slider.setAttribute('aria-valuetext', HT.LEVELS[level - 1]);
    }
    clearTimeout(draw.wait);
    draw.wait = setTimeout(remember, 400);
  }

  // 줄 안에서 카드의 위쪽 자리
  function cardY(l, s, h) {
    const roomH = (l.h - 1 - l.strip) / (l.rows || 1);
    return l.strip + (s.row + 1) * roomH - POINT - h - (roomH - l.rowH) / 2;
  }
  const laneY = l => l.kind === 'home' ? l.y : homeH + l.y - top; // 연표 판에서 줄의 위쪽 자리

  const chip = parent => ({ more, low }) => {
    const el = add(parent, 'button', low ? 'chip low' : 'chip');
    el.type = 'button';
    add(el, 'span', '', `+${more.length}`);
    el.setAttribute('aria-label', `자리가 없어 묶은 사건 ${more.length}개 펼치기`);
    el.addEventListener('click', () => Bubble.list(more, el.getBoundingClientRect(), explain));
    return el;
  };

  function drawLane(l, total, level, boxes) {
    if (!deep && (!l.groups || l.zoom !== zoom)) Object.assign(l, { groups: Layout.bundle(l.events, l.seats, zoom, W, real), zoom }); // 끄는 동안에는 그대로다
    const { groups } = l, chips = new Map(), spots = [];
    if (!deep) for (const e of l.events) {
      const s = l.seats.get(e.id), { el, h, long } = cards.get(e.id), low = long && l.kind === 'closed';
      const x = s ? Layout.cardX(e, s.dx, total, real) - left : 0;
      if (hide(el, !(s && s.level <= level && x > -200 && x < W + 200))) continue;
      const y = cardY(l, s, h), more = groups.get(e.id), y0 = laneY(l) + y;
      boxes.push(cards.get(e.id).box = [names + x - 63, y0, names + x + 63, y0 + h]);
      el.style.transform = `translate(${x - HT.SLOT / 2}px, ${y}px)`;
      el.classList.toggle('has', !!more && !low);
      const point = Layout.place(e.t, real) * total - left - x + HT.SLOT / 2;
      el.lastChild.style.left = Math.min(Math.max(point, 10), HT.SLOT - 10) - 2 + 'px';
      spots.push(x);
      if (more) chips.set(more.map(m => m.id).join() + low, { x: x + HT.SLOT / 2 - 45, y: low ? y + h - 35 : y - 9, more, low });
    }
    stripe(l.span, total);
    reuse(l.chips, chips, chip(l.items));

    spots.sort((a, b) => a - b);
    for (const era of l.eras) {
      const a = Layout.place(era.from, real) * total - left, b = Layout.place(era.to, real) * total - left, { el, label } = era;
      if (hide(el, b <= 0 || a >= W)) continue;
      const w = era.w ||= label.offsetWidth; // 숨어 있을 때는 0으로 재진다
      const from = Math.max(a, -10), to = Math.min(b, W + 10); // 화면 밖은 그리지 않는다
      el.style.transform = `translateX(${from}px)`;
      el.style.width = to - from + 'px';
      // 이름은 보이는 부분의 왼쪽에. 이름 줄이 따로 없으면(눕힌 폰) 카드를 비켜 간다.
      let x = Math.max(a, 0) + 6;
      if (!l.strip) for (const s of spots) if (x < s + 66 && x + w > s - 66) x = s + 68;
      label.style.left = x - from + 'px';
      label.style.visibility = x + w + 4 <= Math.min(b, W) ? '' : 'hidden';
    }
    // 자판으로는 줄마다 한 번만 멈추고, 그 안에서 화살표로 시대를 옮긴다.
    const tab = l.eras.find(era => era === l.tab && !era.el.hidden) || l.eras.find(era => !era.el.hidden);
    if (tab !== l.tab) {
      if (l.tab) l.tab.el.tabIndex = -1;
      if (tab) tab.el.tabIndex = 0;
      l.tab = tab;
    }
  }

  // 3D의 카드: 바닥의 자기 연도와 줄에서 별 수만큼 높이 떠 있고, 늘 화면을 똑바로 본다.
  function drawAir(total, level, boxes, poles) {
    const list = [], chips = new Map(), first = pins(), near = new Set(links.filter(l => seek && (l.from === seek || l.to === seek)).flatMap(l => [l.from.id, l.to.id])); // bars: 돌리는 단추의 자리
    for (const l of lanes) {
      const y = laneY(l) + l.h / 2, out = l.kind !== 'home' && (y < homeH || y > H);
      for (const e of l.events) {
        const c = cards.get(e.id), x = Layout.place(e.t, real) * total - left, pin = first.indexOf(e.id) + 1 || (near.has(e.id) ? 5 : 9); // 고른 사건, 시기, 이어진 사건 차례로 자리를 잡는다
        c.z = 0;
        if (out || x < 0 || x > W || (6 - e.stars > level + 1 && pin === 9)) { hide(c.el, true); continue; } // 하늘에 빈자리가 있으면 한 단계만 먼저
        const spots = [0, 0.35, -0.35].map(d => {
          let z = step * (e.stars + d) + 6, [px, py, s] = cam.to(names + x, y, z);
          const over = 2 + POINT + c.h - py; // 화면 위로 넘치는 만큼 낮춘다
          if (over > 0) { z -= over / cam.up; [px, py, s] = cam.to(names + x, y, z); }
          const cx = Math.max(65, Math.min(px, (py - POINT - c.h < bars[3] ? bars[0] : wide) - 65)); // 돌리는 단추 밑으로 들어가지 않는다
          px = Math.min(Math.max(px, cx - 55), cx + 55);
          return { z, px, py, cx, box: [cx - 65, py - POINT - c.h, cx + 65, py] };
        });
        list.push({ id: e.id, e, l, lane: l, c, y, pin, early: 6 - e.stars > level && pin === 9, foot: cam.to(names + x, y), spots });
      }
    }
    list.sort((a, b) => a.pin - b.pin || b.e.stars - a.e.stars || (a.l.kind === 'home' ? 0 : 1) - (b.l.kind === 'home' ? 0 : 1) || b.e.score - a.e.score || a.e.t - b.e.t);
    const { seats, more } = Space.settle(list, [bars], drawAir.was);
    drawAir.was = new Set(seats.keys());
    for (const it of list.sort((a, b) => a.y - b.y)) { // 먼 줄의 기둥부터 그린다
      const s = seats.get(it.id), { el, h, long: low } = it.c, color = Layout.strong(it.l.color);
      if (hide(el, !s)) { if (!it.early) poles.push({ id: it.id, foot: it.foot, head: cam.to(cam.from(it.foot[0], it.foot[1])[0], it.y, step * 0.6), color, faint: true }); continue; }
      it.c.z = s.z;
      const top = s.py - POINT - h, held = more.get(it.id);
      el.style.transform = `translate(${s.cx - 65}px, ${top}px)`;
      el.classList.toggle('has', !!held && !low);
      el.lastChild.style.left = Math.min(Math.max(s.px - s.cx + 65, 10), HT.SLOT - 10) - 2 + 'px';
      poles.push({ id: it.id, foot: it.foot, head: [s.px, s.py], color });
      boxes.push(it.c.box = s.box);
      if (held) chips.set(held.join() + low, { x: s.cx + 65 - 45, y: low ? top + h - 35 : top - 9, more: held.map(id => events.find(e => e.id === id)).sort((a, b) => a.t - b.t), low });
    }
    reuse(airChips, chips, chip(air));
  }

  // 관계선. 고른 사건의 것은 진하게 까닭과 함께, 나머지는 두 카드가 다 화면에 있을 때만 옅게.
  function ties(total, level) {
    const out = [];
    const end = e => {
      const l = homes.get(e.id);
      if (!l) return null;
      const { h, z } = cards.get(e.id), x = Layout.place(e.t, real) * total - left, y = laneY(l);
      if (deep) return { card: !!z, at: [names + Math.min(Math.max(x, -W / 2), W * 1.5), Math.min(Math.max(y + l.h / 2, 0), H), z || step * 0.6] };
      const s = l.seats.get(e.id), card = !!s && s.level <= level, inRest = v => l.kind === 'home' ? v : Math.min(Math.max(v, homeH + 6), homeH + restH - 6);
      const at = y + (card ? cardY(l, s, h) + h / 2 : l.h / 2), inView = x > 0 && x < W && inRest(at) === at;
      return { card: card && inView, x: names + (card ? Layout.cardX(e, s.dx, total, real) - left : x), y: inRest(at), half: card ? 65 : 4 };
    };
    for (const k of links) {
      const strong = !!seek && (k.from === seek || k.to === seek), a = end(k.from), b = end(k.to);
      if (!a || !b || (!strong && !(a.card && b.card))) continue;
      let points;
      if (deep) points = Space.arc(a.at, b.at, Math.min(step * 1.6, 24 + Math.abs(a.at[0] - b.at[0]) * 0.12)).map(p => cam.to(...p));
      else {
        const far = Math.abs(a.x - b.x) > a.half + b.half + 20, o0 = !far || b.x > a.x ? 1 : -1, o1 = far ? -o0 : 1;
        points = Space.bend([a.x + a.half * o0, a.y], [b.x + b.half * o1, b.y], o0, o1);
      }
      out.push({ id: k.from.id + k.to.id, points, strong, color: Layout.strong(lands.find(l => l.region === k.from.region).color), width: 1 + k.width, dash: k.kind === '견주기', arrow: k.kind !== '견주기', text: [k.kind, k.why].filter(Boolean).join(': ') });
    }
    return out;
  }

  // 눈금 숫자. 구간마다 글자가 겹치지 않는 가장 촘촘한 간격을 고른다.
  const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];
  function marks(total) {
    const at = y => Layout.place(Layout.time(y), real) * total, out = [];
    const knots = real ? [HT.KNOTS[0], [1], HT.KNOTS[HT.KNOTS.length - 1]] : HT.KNOTS;
    const put = y => {
      const x = at(y), text = y < 0 ? `기원전 ${-y}` : `${y}`, room = y < 0 ? 100 : 32 + 8 * text.length;
      const mid = Layout.inside(x, room - 14, total); // 양 끝에서는 글자가 안쪽으로 밀린다
      if (x > left - 1 && x < left + W + 60 && out.every(m => Math.abs(m.mid - mid) >= (room + m.room) / 2)) {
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
  let moved = false, shut = false; // 끌었는지, 떠 있던 창을 닫으려고 누른 것인지
  // 화면의 점 아래에 있는 연표의 가로 자리(이름 칸 오른쪽부터). 3D에서 바닥 위쪽의 하늘은 먼 끝으로 본다.
  function atX(x, y) {
    const r = stage.getBoundingClientRect();
    return deep ? cam.from(x - r.left, Math.max(y - r.top, cam.to(wide / 2, 0)[1]))[0] - names : x - r.right + W;
  }

  stage.addEventListener('wheel', e => {
    e.preventDefault();
    stop();
    Bubble.close();
    const unit = e.deltaMode ? 33 : 1;
    if (e.target.closest('.name') && !e.ctrlKey) return go(zoom, left, top + e.deltaY * unit); // 이름 칸에서는 세로로
    if (deep && e.altKey) return lean(tilt + e.deltaY * unit * 0.05, turn);
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return go(zoom, left + (e.deltaX || e.deltaY) * unit);
    zoomAt(zoom * Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0025)), atX(e.clientX, e.clientY));
  }, { passive: false });

  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('.turns') || (e.button && !(deep && e.button === 2))) return;
    stop();
    if (!touches.size) { moved = false; shut = !!document.querySelector(':popover-open'); }
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, right: e.button === 2, lanes: !!e.target.closest('.name') });
  });
  addEventListener('pointermove', e => {
    const p = touches.get(e.pointerId);
    if (!p) return;
    const other = [...touches].find(([id]) => id !== e.pointerId)?.[1];
    if (!moved && !other && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 6) return; // 살짝 떨린 것은 누르기다
    if (!moved) {
      moved = true;
      stage.classList.add('drag');
      Bubble.close();
      p.up = Math.abs(e.clientY - p.y0) > Math.abs(e.clientX - p.x0) * 1.3; // 3D에서 위아래로 끌면 기울인다
    }
    const before = { ...p };
    p.x = e.clientX; p.y = e.clientY;
    const dx = before.x - p.x, dy = before.y - p.y, s = deep ? cam.to(wide / 2, depth / 2)[2] : 1;
    if (deep && p.right) return lean(tilt + dy * 0.15, turn + dx * 0.1);
    if (!other) {
      if (deep && p.up && !p.lanes) return lean(tilt + dy * 0.15, turn);
      return go(zoom, left + (p.lanes && deep ? 0 : dx / s), top + (!deep || p.lanes ? dy / s / (deep ? cam.flat : 1) : 0));
    }
    const apart = a => Math.max(20, Math.hypot(a.x - other.x, a.y - other.y)), angle = a => Math.atan2(a.y - other.y, a.x - other.x);
    if (deep) { // 두 손가락을 비틀면 돌아간다
      const twist = Math.atan2(Math.sin(angle(p) - angle(before)), Math.cos(angle(p) - angle(before)));
      lean(tilt, turn + twist * 57.3 * 0.6);
    }
    go(zoom, left + dx / s / 2, top + (deep ? 0 : dy / 2));
    zoomAt(zoom * apart(p) / apart(before), atX((p.x + other.x) / 2, (p.y + other.y) / 2));
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => {
    touches.delete(e.pointerId);
    if (!touches.size) stage.classList.remove('drag');
  });
  stage.addEventListener('contextmenu', e => { if (deep) e.preventDefault(); });
  // 끌고 나서 손을 뗀 것은 누른 것이 아니다.
  stage.addEventListener('click', e => { if (moved && e.detail) { e.stopPropagation(); e.preventDefault(); } }, true);

  // 카드가 없는 곳을 누르면 그 시대로 간다.
  stage.addEventListener('click', e => {
    if (e.target.closest('.card, .chip, .name, .turns')) return;
    const l = lanes.find(l => l.el === e.target.closest('.lane'));
    if (!l || (e.detail && shut)) return;
    const spanOf = era => [era.from, era.to].map(t => Layout.place(t, real) * W * zoom - left);
    const era = e.detail ? Layout.eraAt(l.eras, atX(e.clientX, e.clientY), spanOf) : l.eras.find(x => x.el === e.target);
    if (era) toEra(era);
  });
  // 시대에 멈춰 있을 때 왼쪽, 오른쪽 화살표는 앞뒤 시대로
  function toNext(el, way) {
    const l = lanes.find(l => l.el === el.closest('.lane')), next = l.eras[l.eras.findIndex(x => x.el === el) + way];
    if (!next) return;
    const [a, b] = [next.from, next.to].map(t => Layout.place(t, real) * W * zoom);
    if (b < left + 20 || a > left + W - 20) go(zoom, (a + b) / 2 - W / 2);
    l.tab.el.tabIndex = -1;
    l.tab = next;
    next.el.hidden = false;
    next.el.tabIndex = 0;
    next.el.focus({ preventScroll: true });
  }

  addEventListener('keydown', e => {
    if (e.key === 'Escape' && !document.querySelector(':popover-open')) return seek ? close() : picked && unpick();
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!way || e.target === slider || e.target.closest('[popover], .side')) return;
    if (way[0] && e.target.matches('.band')) { e.preventDefault(); return toNext(e.target, way[0]); }
    Bubble.close();
    if (deep && way[1]) return leanBy(-way[1] * 5, 0);
    stop();
    go(zoom, left + way[0] * W / 4, top + way[1] * 80);
  });
  slider.addEventListener('input', () => { Bubble.close(); glideTo(HT.SCALES[slider.value - 1], W / 2); });
  $('fold').addEventListener('click', () => {
    const shut = !lanes.some(l => l.kind === 'closed');
    flip(Object.fromEntries(lanes.filter(l => l.kind !== 'home').map(l => [l.region, shut])));
  });
  $('real').setAttribute('aria-pressed', real);
  $('real').addEventListener('click', () => {
    real = !real;
    $('real').setAttribute('aria-pressed', real);
    Bubble.close();
    arrange();
    if (picked) aim();
  });
  // 넘긴 자리와 접은 상태를 기기에 기억한다.
  function remember() {
    try { localStorage.setItem(VIEW, JSON.stringify({ zoom, mid, top, real, closed, chosen, deep, tilt, turn })); } catch { /* 저장이 막힌 브라우저 */ }
  }
  addEventListener('pagehide', remember);
  let seen = '';
  const size = () => `${stage.clientWidth}x${stage.clientHeight}`;
  function resize() { seen = size(); fold(); }
  // 연표 칸의 크기가 바뀌었으면 줄을 다시 만든다(돌리면 접는 기본값도 바뀔 수 있다). 처음 한 번은 그대로이니 넘긴다.
  new ResizeObserver(() => {
    if (seen && seen !== size()) { Bubble.close(); resize(); }
    seen = size();
  }).observe(stage);

  /* ---------- 표 ---------- */
  let table = null; // { at, 장 이름: { mark, table } }
  try { table = JSON.parse(localStorage.getItem(SAVE)); } catch { /* 저장이 막힌 브라우저에서는 기본 표로 시작한다 */ }

  function use(sheets) {
    all = Table.all(Object.fromEntries(HT.SHEETS.map(n => [n, sheets[n].table])));
    const { errors } = all, box = $('errors');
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
      const next = { 나라: await Sheet.read('나라', table?.나라, t => Table.lands(t).errors.length) };
      const lands = Table.lands(next.나라.table).items;
      const bad = { 사건: t => Table.events(t, lands).errors.length, 시대: t => Table.eras(t, lands).errors.length };
      await Promise.all(Object.keys(bad).map(async n => { next[n] = await Sheet.read(n, table?.[n], bad[n]); }));
      const items = [...Table.events(next.사건.table, lands).items, ...Table.eras(next.시대.table, lands).items];
      const last = { '바로 가기': t => Table.shortcuts(t, items).errors.length, 연결: t => Table.links(t, items).errors.length };
      await Promise.all(Object.keys(last).map(async n => { next[n] = await Sheet.read(n, table?.[n], last[n]); }));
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
