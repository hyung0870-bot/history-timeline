'use strict';
(() => {
  const $ = id => document.getElementById(id), add = Bubble.add;
  const stage = $('stage'), slider = $('zoom');
  const AXIS = 22, WHOLE = 14, PINNED = 24, { POINT } = HT; // css/style.css의 높이와 같다
  const LEAN = 50, LOW = 0, HIGH = 88; // 3D: 처음 기울기, 기울기의 양 끝(도). 돌리기는 끝이 없다
  const MAX = HT.SCALES[HT.SCALES.length - 1];
  const SAVE = 'history-timeline.table', VIEW = 'history-timeline.view';

  let all = { lands: [], events: [], eras: [], shortcuts: [], links: [], themes: [] }, lands = [], events = [], eras = [], links = [], entries = [];
  // 연표는 큰 판 한 장이다. 전체를 볼 때의 크기가 W×H(눈금과 이름 칸을 뺀 화면)이고, 다가가면 가로는 W*zoom, 세로는 H*grow()로 커진다.
  let lanes = [], items = [], seats = new Map(), W = 0, H = 0, most = 1, small = false, names = 0, wide = 0, tall = 0;
  let homes = new Map(); // 이어진 사건 번호 → 줄
  let deep = false, tilt = LEAN, turn = 0, cam = null, fit = 1, step = 0, unit = 0, bars = [], room = 0, heading = null, pivot = null; // 카메라, 3D에서 판이 다 들어오는 배율, 별 하나의 높이, 연표 위에 놓인 단추와 지구본, 지구본이 차지한 오른쪽 너비, 돌리는 동안 보이는 축
  let ball = 'auto'; // 지구본: 켬(true), 끔(false), auto는 넓은 화면에서 사건을 골랐을 때만
  let hub = null; // 돌리는 중심: 마지막으로 확대하거나 축소한 판의 자리 [가로, 세로]. 없으면 화면 가운데
  let zoom = 1, mid = 0.5, low = 0.5, real = false, frame = 0, glide = 0; // mid, low: 화면 가운데에 온 판의 자리(가로와 세로, 0~1)
  let picked = null, seek = null; // 고른 시기(World.period), 설명 창을 연 사건. 둘은 묶이지 않고 늘 카드로 보인다.
  let trail = null; // 따라가는 테마 { theme, at: 몇 번째 사건 }. 그동안에는 그 테마의 사건만 보인다
  const halt = () => trail?.theme.stops[trail.at].event;
  const now = () => seek || halt(); // 시간선을 긋는 사건: 설명 창을 연 사건, 없으면 테마에서 멈춘 사건
  let hot = null;
  const pins = () => [seek?.id, picked?.item.id, halt()?.id, ...(trail?.theme.stops || []).map(s => s.event.id)].filter(Boolean);
  let chosen = null; // 고른 나라('지역/나라'). null이면 모두 보기.
  let order = null; // 사용자가 바꾼 줄의 차례(layout.js의 orderOf). null이면 시트의 차례
  const FULL = { from: HT.KNOTS[0][0], to: HT.KNOTS[HT.KNOTS.length - 1][0] };
  let range = null, cutting = null; // 보여 줄 시간 범위 { from, to: 해 }, 지금 선을 끌고 있는 범위. null이면 모두
  let again = null; // 지난번에 따라가던 테마 { id, at }
  let closed = {}; // 지역 이름 → 접었는지. 없으면 폰은 접고 PC와 태블릿은 편다.
  try {
    const v = JSON.parse(localStorage.getItem(VIEW));
    if (v) ({ zoom, mid, low = 0.5, real, closed, deep = false, tilt = LEAN, turn = 0 } = v);
    if (Array.isArray(v?.chosen)) chosen = v.chosen;
    if (typeof v?.ball === 'boolean') ball = v.ball;
    if (Array.isArray(v?.order)) order = v.order;
    if (Number.isInteger(v?.range?.from) && Number.isInteger(v.range.to) && v.range.from < v.range.to) range = { from: Math.max(FULL.from, v.range.from), to: Math.min(FULL.to, v.range.to) };
    again = v?.trail || null;
  } catch { /* 저장이 막힌 브라우저 */ }
  const isClosed = region => closed[region] ?? Math.min(innerWidth, innerHeight) < 600;

  /* ---------- 요소 만들기 ---------- */
  // 바닥부터: 줄과 시대 띠, 바닥의 선과 시대 이름, 모형, 관계선, 카드, 나라 이름, 한국 띠, 눈금. 시대 이름만 바닥에 눕고 나머지 글자는 화면에 똑바로 쓴다.
  const floor = add(stage, 'div', 'floor');
  stage.append(Ground.canvas, Models.canvas, Links.canvas);
  const air = add(stage, 'div', 'air'), tags = add(stage, 'div', 'names'), pinned = add(stage, 'div', 'pinned'), foot = add(stage, 'div', 'foot');
  const whole = add(add(foot, 'div', 'whole'), 'i'), axis = add(foot, 'div', 'axis'), span = add(axis, 'div', 'span');
  const turns = add(stage, 'div', 'turns'); // 3D에서 기울이고 돌리는 단추
  const note = add(stage, 'p', 'note');
  note.setAttribute('role', 'status');
  const cards = new Map(), ticks = new Map(), chips = new Map();

  // 나라 이름. '·'이 없는 긴 이름은 두 줄이 될 때 말의 사이에서 나뉘게
  const write = (el, name) => name.split(/(?<=사우디)(?=아라비아)/).forEach((s, i) => el.append(...(i ? [document.createElement('wbr')] : []), s));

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
    line();
    chosen = chosen?.filter(k => entries.some(e => e.key === k)) || null;
    if (!chosen?.length) chosen = null;
    Panel.use({ lands, events, eras, shortcuts, entries, chosen });
    const themes = all.themes.map(t => ({ ...t, stops: t.stops.filter(s => show(s) && events.includes(s.event)) })).filter(t => t.stops.length > 1);
    Theme.use(themes);
    if (!trail && again) { // 지난번에 보던 테마에서 이어 간다
      const theme = themes.find(t => t.id === again.id);
      if (theme) Theme.show(trail = { theme, at: Math.min(Math.max(0, again.at | 0), theme.stops.length - 1) });
      again = null;
    }
    if (trail) { // 표가 바뀌어도 보던 사건에서 이어 간다
      const { id } = halt(), theme = themes.find(t => t.id === trail.theme.id);
      trail = theme ? { theme, at: Math.max(0, theme.stops.findIndex(s => s.event.id === id)) } : null;
      Theme.show(trail);
    }
    cards.forEach(c => c.el.remove());
    cards.clear();
    for (const e of events) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `card star${e.stars}`;
      add(el, 'b', '', e.title);
      el.append(' ');
      add(el, 'span', 'when', Table.when(e).replace(/(기원전|기원후) /g, '$1\u00a0').replace(/약 (?=.{0,11}$)/, '약\u00a0')); // 연도와 떨어지지 않게. 길면 '약' 뒤에서 줄을 바꾼다
      el.append(' ');
      const meta = add(el, 'span', e.land?.length > 6 ? 'meta two' : 'meta');
      write(add(meta, 'span', 'place'), e.land || HT.MANY);
      meta.append(Icon(e.field));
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

  // 줄의 차례를 고를 수 있는 나라와 목록에도 맞춘다
  function line() {
    const list = Layout.orderOf(lands, order), first = Layout.orderOf(lands), at = e => list.findIndex(t => t.key === (e.name === HT.MANY ? e.region : e.key));
    if (list.every((t, i) => t.key === first[i].key)) order = null;
    entries.sort((a, b) => at(a) - at(b)); // 한국은 목록에 없어(-1) 맨 앞이다
    Panel.use({ order, list, entries });
  }

  // 줄을 다시 만든다. 지역을 접거나 폈을 때도 부른다.
  function fold() {
    for (const box of [floor, tags, pinned]) box.replaceChildren();
    const lim = !cutting && cut(); // 끄는 동안에는 모두 만들어 두고, 그릴 때 자른다
    const route = trail?.theme.stops.map(s => s.event); // 테마를 따라갈 때는 거기 나오는 나라와 한국의 줄만 남긴다
    const only = route ? [entries[0].key, ...route.map(e => `${e.region}/${e.land || HT.MANY}`)] : chosen;
    lanes = Layout.lanesOf(lands, isClosed, only && ((region, land) => only.includes(`${region}/${land}`)), order).map(l => {
      const el = add(floor, 'section', `lane ${l.kind}`), color = Layout.strong(l.color);
      el.setAttribute('aria-label', l.name);
      const name = add(tags, l.land || only ? 'h2' : 'button', `name ${l.kind}`); // 나라를 고른 동안에는 접지 않는다
      for (const x of [el, name]) x.style.setProperty('--c', color);
      write(add(name, 'span'), route && l.kind === 'open' ? l.region : l.name);
      if (name.type) {
        name.type = 'button';
        name.setAttribute('aria-expanded', l.kind === 'open');
        name.addEventListener('click', () => flip({ [l.region]: l.kind === 'open' }, l.region));
      }
      return { ...l, el, label: name, events: [], eras: [] };
    });
    for (const e of events) {
      const { el } = cards.get(e.id), l = (route && !route.includes(e)) || (lim && !inside(e)) ? null : lanes[Layout.laneFor(lanes, pins().includes(e.id) ? { ...e, stars: 5 } : e)];
      el.classList.toggle('now', e === (seek || halt()));
      if (route?.includes(e)) el.querySelector('.meta').dataset.stop = route.indexOf(e) + 1; else delete el.querySelector('.meta').dataset.stop;
      if (!l) { el.remove(); continue; }
      l.events.push(e);
      el.style.setProperty('--c', Layout.strong(l.color)); // 색이 없으면 테두리도 없어 높이가 틀린다
      if (el.parentNode !== air) air.append(el);
    }
    homes = new Map(links.flatMap(k => [k.from, k.to]).concat(route || []).map(e => [e.id, lanes.find(l => l.events.includes(e)) || lanes.find(l => l.region === e.region && l.kind === 'closed')])); // 접은 지역에서 빠진 사건은 그 지역 줄로
    const korea = lanes[0]?.kind === 'home' && lanes[0];
    if (korea) {
      pinned.style.setProperty('--c', Layout.strong(korea.color));
      add(pinned, 'b', '', korea.name);
    }
    for (const whole of eras) {
      const l = lanes[Layout.laneFor(lanes, whole)], era = lim ? { ...whole, from: Math.max(whole.from, Layout.time(lim.from)), to: Math.min(whole.to, Layout.time(lim.to) + 1) } : whole;
      if (!l || era.to <= era.from) continue;
      const el = add(l.el, 'button', 'band');
      el.type = 'button';
      el.tabIndex = -1;
      el.style.setProperty('--era', era.color);
      el.setAttribute('aria-label', `${era.name} ${Table.when(era)}, 이 시대로 확대`);
      const strip = l === korea && add(pinned, 'i', '', era.name);
      if (strip) strip.style.setProperty('--era', era.color);
      l.eras.push({ ...era, el, strip });
    }
    pinned.setAttribute('aria-hidden', 'true');
    for (const l of lanes) { l.span = add(l.el, 'div', 'span'); l.line = add(l.el, 'div', 'when-line'); }
    dim();
    glow();
    $('fold').textContent = lanes.some(l => l.kind === 'closed') ? '모두 펴기' : '모두 접기';
    const real = (chosen || []).filter(k => !k.endsWith('/' + HT.MANY)).length;
    $('choose').textContent = !chosen ? '나라 고르기' : real ? `나라 ${real}곳만 보는 중` : '여러 나라만 보는 중';
    $('choose').classList.toggle('on', !!chosen);
    $('fold').hidden = !!only;
    $('everyone').hidden = !chosen;
    arrange();
  }

  // 마우스가 가리키는 줄과 고른 사건의 줄을 조금 진하게
  let over = null; // 가리킨 줄의 이름
  const glow = () => lanes.forEach(l => { const on = l.label.textContent === over || (!!now() && l.events.includes(now())); for (const el of [l.el, l.label]) el.classList.toggle('on', on); });
  // 고른 사건의 그 무렵("이때 세계는"과 같은 앞뒤 범위)과 이어진 사건은 또렷하게, 나머지는 조금 흐리게. 테마의 사건은 모두 이어진 것이다
  function dim() {
    const p = seek && !trail && World.period(seek), near = new Set(links.filter(l => seek && (l.from === seek || l.to === seek)).flatMap(l => [l.from, l.to]));
    for (const e of events) cards.get(e.id).el.classList.toggle('dimmed', !!p && e !== seek && !near.has(e) && ((e.end ?? e.start) < p.before || e.start > p.after));
  }

  // 접고 편다. 누른 지역은 화면의 같은 높이에 남는다.
  function flip(change, region) {
    Bubble.close();
    const y = () => (lanes.find(l => l.region === region && l.kind !== 'land')?.y ?? 0) * grow(), before = y() - low * H * grow();
    closed = { ...closed, ...change };
    fold();
    go(zoom, mid, region ? (y() - before) / (H * grow()) : low);
  }

  /* ---------- 크기와 층 ---------- */
  const keep = (v, a, b) => Math.min(Math.max(v, a), b);
  const grow = () => Layout.grow(zoom, most);

  function arrange() {
    [wide, tall] = [stage.clientWidth, stage.clientHeight];
    if (!wide) return;
    stage.classList.toggle('deep', deep);
    names = parseFloat(getComputedStyle(stage).getPropertyValue('--names'));
    Ground.size(wide, tall);
    Links.size(wide, tall);
    Models.size(wide, tall);
    W = wide - names;
    H = tall - AXIS - WHOLE;
    if (small !== tall < 330) {
      small = !small;
      cards.forEach(c => { c.h = 0; });
    }
    stage.classList.toggle('small', small); // 눕힌 폰: 카드를 조금 낮게
    // 크기는 한꺼번에 잰다
    const fresh = lanes.flatMap(l => l.events.map(e => cards.get(e.id))).filter(c => !c.h);
    fresh.forEach(c => { c.el.hidden = false; });
    lanes.forEach(l => { l.label.hidden = false; l.label.classList.remove('bare'); l.label.style.height = ''; });
    fresh.forEach(c => { c.h = c.el.offsetHeight; });
    lanes.forEach(l => { l.size = [l.label.offsetWidth, l.label.offsetHeight]; l.eras.forEach(x => { x.w = Ground.wide(x.name) * 14; }); });

    const tops = lanes.map(l => Math.max(0, ...l.events.map(e => cards.get(e.id).h)) + POINT + 4);
    const stood = e => Models.of(e) ? unit * HT.MODEL / 2 / Models.WIDE * (Models.high(Models.of(e)) * FLAT.st + 2 * Models.WIDE * FLAT.ct) : 0; // 평면에서 모형이 차지하는 높이
    const under = tall => Math.max(0, ...tall.map(stood)), lay = first => { const r = Layout.rows(lanes, H, first, trail && lanes.map(l => l.events.length)); unit = Math.min(r.unit, Math.max(25, Math.min(W * 0.14, H * 0.075))); return r; }; // 지역을 접어 줄이 높아져도 모형과 기둥은 펼친 때만 하게
    lay(trail ? tops : tops[0]);
    const rows = lay(trail ? tops.map((t, i) => t + under(lanes[i].events)) : tops[0] + 12 + under(lanes[0]?.events || [])); // 맨 윗줄에는 카드와 그 밑의 모형이 함께 들어간다
    most = trail ? 1 : rows.most; // 테마를 따라갈 때는 모든 줄이 늘 보이고 연도만 넓어진다
    lanes.forEach((l, i) => Object.assign(l, rows.rows[i]));
    items = lanes.flatMap(l => l.events.map(e => ({ e, h: cards.get(e.id).h, y: l.y, rowH: l.h, model: Models.of(e), stand: stood(e), color: Layout.strong(l.color) })));
    seats = Layout.spread(items, W, most, real, pins());
    groups.key = '';
    step = keep(tall * 0.07, 12, 56);
    const ball = $('globe').offsetWidth && $('globe').offsetWidth < wide * 0.6 ? $('globe') : null; // 좁은 화면에서 크게 본 지구본은 연표를 덮고 뜬다
    room = ball ? wide - ball.offsetLeft : 0;
    bars = [turns, ball].filter(b => b?.offsetWidth).map(b => [b.offsetLeft - 4, 0, wide, b.offsetTop + b.offsetHeight + 4]);
    fit = 1;
    if (deep) { // 처음 기울기에서 연표 전체가 다 들어오는 배율. 그 뒤로는 기울이거나 돌려도 다시 맞추지 않는다.
      const c = camera(LEAN, 0), [a] = c.to(-W / 2, H / 2), [b, y] = c.to(W / 2, H / 2);
      fit = Math.min(1, W / (b - a), (H - EYE * tall) / (y - EYE * tall));
    }
    go(zoom, mid, low);
  }

  /* ---------- 보는 곳 ---------- */
  const CARD = HT.SLOT / 2 + 4, full = () => { const [a, b] = edges(); return cut() ? (1 - 2 * CARD / W) / (b - a) : 1; }; // full: 범위의 첫 카드와 끝 카드까지 다 보이는 배율
  // 배율 z로 범위를 볼 때, 중요한 사건이 많이 보이는 높이. 지금 높이에서도 웬만큼 보이면 그대로 둔다
  function busiest(z) {
    const half = 0.5 / Layout.grow(Math.max(1, z), most), list = items.filter(it => inside(it.e)).map(it => [(it.y + 0.5 * it.rowH) / H, it.e.stars ** 2]), fits = v => keep(v, Math.min(0.5, half), Math.max(0.5, 1 - half));
    const score = v => list.reduce((n, [w, s]) => n + (Math.abs(w - fits(v)) < half * 0.85 ? s : 0), 0), best = list.map(([w]) => w).reduce((a, b) => score(b) > score(a) ? b : a, 0.5);
    return fits(score(low) >= score(best) * 0.7 ? low : best);
  }
  const EYE = 0.57; // 3D에서 초점이 놓이는 높이. 먼 쪽 카드가 떠 있을 하늘을 남긴다.
  const ease = (v, a, b) => { const p = keep((v - a) / (b - a), 0, 1); return p * p * (3 - 2 * p); };
  const eye = t => EYE + 0.23 * ease(t, 72, HIGH); // 눕힐수록 초점을 내려 카드가 설 하늘을 넓힌다
  // 75도를 넘으면 눈을 멀리 물려 원근을 줄인다. 정면도처럼 먼 나라도 작아지지 않고, 같은 해가 같은 세로선에 선다
  const camera = (t, r) => Space.camera({ cx: names + W / 2, cy: deep ? eye(t) * tall : H / 2, d: 3.2 * Math.max(wide, tall) * (1 + 9 * ease(t, 72, HIGH)), k: fit, tilt: deep ? t : 0, turn: deep ? r : 0 });
  const least = () => deep ? 0.5 : 1; // 3D에서는 돌렸을 때도 다 보이게 더 멀리 물러난다
  const level3 = () => deep && Math.abs(cam.right[0] - 1) > 0.06; // 20도 넘게 돌렸는지
  const redraw = () => { cam = camera(tilt, turn); if (!frame) frame = requestAnimationFrame(draw); };
  // 판의 자리(0~1)와 화면의 점을 서로 바꾼다.
  const under = ([x, y]) => { const [a, b] = cam.from(x, y); return [mid + a / (W * zoom), low + b / (H * grow())]; };
  const spot = (u, w) => cam.to((u - mid) * W * zoom, (w - low) * H * grow());

  const within = (v, size, was = 0.5, more = 0) => keep(v, Math.min(0.5 / size, was), Math.max(1 - 0.5 / size + more, was)); // 판이 화면보다 클 때만 움직인다
  // 이미 끝을 넘어가 있으면 더 나가지만 않게 한다(soft). 3D에서 끌 때는 판의 끝까지 가운데로 가져올 수 있다.
  function go(z, m, l, soft) {
    zoom = keep(z, least(), MAX);
    const [a, b] = deep && soft ? [1e9, 1e9] : [zoom, grow()].map(v => Math.max(1, v));
    mid = within(m, a, soft ? mid : 0.5, room / (W * zoom));
    if (cut()) { // 정한 범위의 밖으로는 나가지 않는다
      const [e0, e1] = edges(), half = deep && soft ? 0 : Math.min(0.5 / zoom, (e1 - e0) / 2);
      mid = keep(mid, e0 + half - CARD / (W * zoom), e1 - half + Math.max(CARD, room) / (W * zoom)); // 끝의 카드도 다 보이게 카드 반 장만큼은 더 간다
    }
    low = within(l, b, soft ? low : 0.5);
    redraw();
  }
  /* 지도처럼: 화면의 점 at 아래에 있던 판의 자리를 붙잡은 채 배율과 각도를 바꾸고, 그 자리를 화면의 점 to로 옮긴다.
     끌기, 휠, 두 손가락, 돌리기가 모두 이 하나를 쓴다. */
  function hold(at, { z, t = tilt, r = turn } = {}, to = at) {
    const p = under(at), u = keep(p[0], ...edges()), w = keep(p[1], 0, 1), before = zoom, free = deep && (z || t !== tilt || r !== turn);
    if (u !== p[0] || w !== p[1]) { const [x, y] = spot(u, w); to = [to[0] + x - at[0], to[1] + y - at[1]]; } // 판 밖을 가리키면 가장 가까운 끝을 잡는다
    if (z) { hub = [u, w]; zoom = keep(z, least(), MAX); }
    [tilt, turn] = [keep(t, LOW, HIGH), r];
    cam = camera(tilt, turn);
    const [a, b] = cam.from(...to), m = u - a / (W * zoom), l = w - b / (H * grow());
    if (free) { [mid, low] = [m, l]; redraw(); } else go(zoom, m, l, deep || zoom >= before);
  }
  // 돌리는 중심이 화면에서 놓인 곳. 끌어서 화면 밖으로 보냈으면 화면 가운데를 쓴다.
  function axle() {
    const [x, y] = hub ? spot(...hub) : [-1, -1];
    return x > names && x < wide && y > 0 && y < H ? [x, y] : spot(mid, low);
  }
  const spin = (t, r) => { const [x, y] = axle(), down = (eye(keep(t, LOW, HIGH)) - eye(tilt)) * tall; hold([x, y], { t, r }, [x, down > 0 ? Math.min(y + down, Math.max(y, H * 0.84)) : y + down]); };

  const stop = () => { cancelAnimationFrame(glide); glide = 0; heading = null; };
  // step에 0~1을 차례로 준다. 손을 대면(stop) 멈춘다.
  function animate(ms, step) {
    stop();
    const begin = performance.now(), quick = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = at => {
      const p = quick ? 1 : Math.min(1, Math.max(0, at - begin) / ms);
      glide = p < 1 ? requestAnimationFrame(tick) : 0;
      step(p);
    };
    glide = requestAnimationFrame(tick);
  }
  // 화면 가운데로 다가간다.
  function glideTo(target) {
    const from = zoom;
    hub = [mid, low];
    animate(350, p => go(p === 1 ? target : from * (target / from) ** (1 - (1 - p) ** 3), mid, low, deep));
  }
  // 배율 z로 판의 자리(m, l)가 가운데 오게 날아간다. 멀면 가운데쯤에서 넓게 보여 주어 어디로 가는지 알게 한다.
  function fly(z, m, l, home, then) {
    z = keep(z, 1, MAX);
    hub = home ? null : [m, l];
    [m, l] = [within(m, z, 0.5, room / (W * z)), within(l, Layout.grow(z, most))];
    const [t0, r0] = [tilt, turn], [t, r] = home && deep ? [LEAN, Math.round(turn / 360) * 360] : [t0, r0]; // 전체 보기는 처음 각도로도 돌아간다
    const [z0, m0, l0] = [zoom, mid, low], [a, b] = [Math.log(z0), Math.log(z)];
    const dip = Math.max(0, (a + b) / 2 - Math.max(0, -Math.log(Math.abs(m - m0) || 1e-9)));
    animate(900, p => {
      const e = p * p * (3 - 2 * p), k = p === 1 ? z : Math.max(1, Math.exp(a + (b - a) * e - dip * Math.sin(Math.PI * e)));
      [tilt, turn] = [t0 + (t - t0) * e, r0 + (r - r0) * e];
      go(k, m0 + (m - m0) * e, l0 + (l - l0) * e, deep);
      if (p === 1) then?.();
    });
  }

  /* ---------- 전체 보기, 나라 고르기, 시대로 가기 ---------- */
  const tell = text => {
    note.textContent = text;
    note.classList.add('on');
    clearTimeout(tell.wait);
    tell.wait = setTimeout(() => note.classList.remove('on'), 2600);
  };
  $('back').addEventListener('click', () => { // 고른 나라는 그대로 둔다. 테마를 따라갈 때는 그 길이 다 보이게
    Bubble.close();
    const [a, b] = trail ? [trail.theme.stops[0], trail.theme.stops[trail.theme.stops.length - 1]].map(s => Layout.place(s.event.t, real)) : edges();
    fly(trail ? 0.8 / Math.max(0.01, b - a) : full(), (a + b) / 2, !trail && cut() ? busiest(full()) : 0.5, true);
  });

  function choose(next) {
    Bubble.close();
    chosen = next;
    trail = null;
    Theme.show(null);
    Panel.use({ chosen });
    pane();
    fold();
    crowd();
  }
  // 나라를 고른 뒤: 보던 때의 카드가 가장 많이 보이는 높이로. 그때에 카드가 없으면 가장 가까운 카드가 있는 때로 간다
  function crowd() {
    const on = items.filter(shown).map(it => [Layout.place(it.e.t, real), (it.y + seats.get(it.e.id).f * it.rowH - it.h / 2 / grow()) / H]), half = (0.5 - HT.SLOT / 2 / W) / zoom, high = 0.5 / grow(); // 반만 걸친 카드는 세지 않는다
    if (!on.length) return;
    let here = on.filter(([u]) => Math.abs(u - mid) < half);
    if (!here.length) {
      const [u] = on.reduce((a, b) => Math.abs(b[0] - mid) < Math.abs(a[0] - mid) ? b : a);
      here = on.filter(c => Math.abs(c[0] - u) < half);
      mid = here.reduce((n, c) => n + c[0], 0) / here.length;
    }
    const count = w => here.filter(c => Math.abs(c[1] - w) < high * 0.9).length, best = here.map(c => within(c[1], grow())).reduce((a, b) => count(b) > count(a) ? b : a);
    go(zoom, mid, best);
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
    fly(0.92 / (b - a), (a + b) / 2, rowAt(lanes.find(l => l.eras.includes(era))));
  }

  /* ---------- 시간 범위 ---------- */
  // 연표의 왼쪽과 오른쪽 선을 끌면 그 사이의 것만 남는다. 테마를 따라가는 동안에는 잠깐 푼다.
  const cut = () => trail ? null : cutting || range;
  const edges = () => { const c = cut(); return c ? [Layout.time(c.from), Layout.time(c.to) + 1].map(t => Layout.place(t, real)) : [0, 1]; };
  const inside = e => { const c = cut(); return !c || (e.t >= Layout.time(c.from) && e.t < Layout.time(c.to) + 1); };
  const yearWord = y => (y < 0 ? `기원전 ${-y}` : y) + '년', GAP = 0.004; // 두 선은 이만큼(연표 전체의 비율)보다 가까워지지 않는다
  const knobs = ['from', 'to'].map(side => { const el = add(stage, 'div', `knob ${side}`); el.setAttribute('aria-hidden', 'true'); add(el, 'i'); add(el, 'b'); return el; });
  const kept = add(whole.parentNode, 'b', 'kept'), grips = ['from', 'to'].map(side => {
    const el = add(whole.parentNode, 'div', `grip ${side}`);
    for (const [k, v] of [['role', 'slider'], ['tabindex', 0], ['aria-label', side === 'from' ? '보여 줄 시간의 시작' : '보여 줄 시간의 끝'], ['aria-valuemin', FULL.from], ['aria-valuemax', FULL.to]]) el.setAttribute(k, v);
    add(el, 'i');
    add(el, 'b');
    return el;
  });
  const uncut = add(stage, 'button', 'cut'), uncutText = add(uncut, 'span');
  uncut.type = 'button';
  uncut.append(Icon('close'));
  uncut.addEventListener('click', () => setRange(null));

  // 해를 범위 안으로 옮긴다. 다른 쪽 선을 넘지 않는다
  function slideEnd(c, side, year) {
    const at = y => Layout.place(Layout.time(y), real), other = side === 'from' ? c.to : c.from;
    year = keep(year, FULL.from, FULL.to) || 1;
    const far = side === 'from' ? at(other) - at(year) : at(year) - at(other);
    if (far < GAP || (side === 'from' ? year >= other : year <= other)) { year = Layout.yearAtPlace(at(other) + (side === 'from' ? -GAP : GAP), real); if (year === other) year += side === 'from' ? -1 : 1; }
    return { ...c, [side]: keep(year, FULL.from, FULL.to) || 1 };
  }
  function setRange(next, still) { // still: 화면을 옮기지 않는다(자판)
    Bubble.close();
    cutting = null;
    range = next && (next.from > FULL.from || next.to < FULL.to) ? { from: next.from, to: next.to } : null;
    if (seek && !inside(seek)) { seek = null; pane(); } // 설명을 보던 사건이 범위 밖이면 닫는다
    resize();
    remember();
    if (still) return;
    const [a, b] = edges();
    fly(full(), (a + b) / 2, range ? busiest(full()) : low);
  }
  // 숨은 사건이나 시대로 가려면 범위를 그곳까지 넓힌다
  function widen(item) {
    if (!range || (item.start >= range.from && (item.end ?? item.start) <= range.to) || (item.t && inside(item))) return;
    const on = y => Layout.place(Layout.time(y), real), a = Layout.yearAtPlace(on(item.start) - 0.01, real), b = Layout.yearAtPlace(on(item.end ?? item.start) + 0.01, real);
    range = { from: Math.min(range.from, a), to: Math.max(range.to, b) };
    if (range.from <= FULL.from && range.to >= FULL.to) range = null;
    tell(range ? `시간 범위를 ${yearWord(range.from)}부터 ${yearWord(range.to)}까지로 넓혔어요` : '시간 범위를 풀었어요');
  }
  function drawEnds(a, b) {
    const on = !trail, year = [cut()?.from ?? FULL.from, cut()?.to ?? FULL.to];
    knobs.forEach((el, i) => {
      const at = on && view.knobs[i];
      if (hide(el, !at)) return;
      el.style.transform = `translate(${Math.round(keep(at[0], names + 7, wide - 7))}px, ${Math.round(keep(at[1], 22, H))}px)`;
    });
    grips.forEach((el, i) => {
      if (hide(el, !on)) return;
      el.style.transform = `translateX(${(i ? b : a) * W}px)`;
      if (el.getAttribute('aria-valuenow') !== String(year[i])) { el.setAttribute('aria-valuenow', year[i]); el.setAttribute('aria-valuetext', yearWord(year[i])); }
    });
    for (const el of [...knobs, ...grips]) if (el.lastChild.textContent !== yearWord(year[el.classList.contains('to') ? 1 : 0])) el.lastChild.textContent = yearWord(year[el.classList.contains('to') ? 1 : 0]);
    if (!hide(kept, !cut())) { kept.style.transform = `translateX(${a * W}px)`; kept.style.width = (b - a) * W + 'px'; }
    if (!hide(uncut, !range || !!cutting || !on)) { const text = `${yearWord(range.from)}부터 ${yearWord(range.to)}까지`; if (uncutText.textContent !== text) { uncutText.textContent = text; uncut.setAttribute('aria-label', `${text}만 보는 중. 모두 보기`); } }
    stage.classList.toggle('ranged', !!cut());
  }
  // 끌기: 선의 손잡이, 아래 막대의 손잡이, 막대의 가운데(길이는 그대로 옮긴다)
  for (const el of [...knobs, ...grips, kept]) {
    const side = el === kept ? null : el.classList.contains('to') ? 'to' : 'from', board = knobs.includes(el);
    const along = e => board ? under(at(e))[0] : (at(e)[0] - names) / W;
    let begin = null, slid = false;
    el.addEventListener('pointerdown', e => {
      if (e.button) return;
      e.preventDefault();
      stop();
      Bubble.close();
      const c = range || FULL;
      begin = { u: along(e), c, a: Layout.place(Layout.time(c.from), real), b: Layout.place(Layout.time(c.to), real) };
      slid = false;
      el.setPointerCapture(e.pointerId);
      el.classList.add('held');
    });
    el.addEventListener('pointermove', e => {
      if (!begin) return;
      const u = along(e), by = u - begin.u;
      if (!slid && Math.abs(by) * W * (board ? zoom : 1) < 4) return;
      if (!slid) { slid = true; cutting = { ...begin.c }; fold(); } // 넓힐 때 밖의 것도 바로 보이게 모두 만들어 둔다
      if (side) cutting = slideEnd(cutting, side, Layout.yearAtPlace((side === 'from' ? begin.a : begin.b) + by, real));
      else { const d = keep(by, -begin.a, Layout.place(Layout.time(FULL.to), real) - begin.b); cutting = { from: Layout.yearAtPlace(begin.a + d, real), to: Layout.yearAtPlace(begin.b + d, real) }; }
      redraw();
    });
    const end = done => () => {
      if (!begin) return;
      begin = null;
      el.classList.remove('held');
      if (slid) setRange(done ? cutting : range);
    };
    el.addEventListener('pointerup', end(true));
    el.addEventListener('pointercancel', end(false));
    if (side) el.addEventListener('dblclick', () => range && setRange({ ...range, [side]: FULL[side] }));
    if (side && !board) el.addEventListener('keydown', e => {
      const way = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[e.key], c = range || FULL;
      if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); return setRange({ ...c, [side]: FULL[side] }, true); }
      if (!way) return;
      e.preventDefault();
      const u = Layout.place(Layout.time(c[side]), real), unit = Math.max(1, Math.abs(c[side] - Layout.yearAtPlace(u + (side === 'from' ? 0.004 : -0.004), real))); // 막대에서 눈에 띄게 움직이는 햇수
      setRange(slideEnd(c, side, c[side] + way * unit), true);
    });
  }

  /* ---------- 시기 고르기 ---------- */
  const rowAt = l => l ? (l.y + l.h / 2) / H : low; // 그 줄의 가운데

  // 고른 시기로 간다. 앞뒤 연도까지 함께 보이게.
  function aim() {
    const [a, b] = [Layout.time(picked.before), Layout.time(picked.after) + 1].map(t => Layout.place(t, real));
    const { item } = picked, l = lanes[Layout.laneFor(lanes, item)] || lanes.find(l => l.region === item.region);
    fly(1 / (b - a), (a + b) / 2, rowAt(l));
  }
  function pick(p) {
    Bubble.close();
    trail = null;
    Theme.show(null);
    reveal(p.item);
    widen(p.item);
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
    globe();
  }
  function globe() {
    const e = seek || halt() || picked?.item, place = e?.spot || null, on = ball === 'auto' ? !!place && Math.min(innerWidth, innerHeight) >= 600 : ball;
    if (on) Globe.show(place && { ...place, kin: [...new Set(links.filter(l => l.from === e || l.to === e).flatMap(l => (l.from === e ? l.to : l.from).spot?.codes || []))].filter(c => !place.codes.includes(c)) }); else Globe.hide(); // kin: 이어진 사건들의 나라
    $('ball').setAttribute('aria-pressed', on);
  }
  function fixGlobe(on) {
    ball = on;
    globe();
    arrange();
    if (on && (seek || halt())) bring(seek || halt());
    remember();
  }
  Globe.on.size = () => arrange();
  Models.changed = () => redraw();
  $('ball').addEventListener('click', () => fixGlobe($('globe').hidden));
  $('fold-globe').addEventListener('click', () => { fixGlobe(false); $('ball').focus(); });
  // 이어진 사건. 숨긴 나라의 것도 넣는다.
  function linked(e) {
    const pair = (name, other, same) => ({ name, items: links.filter(l => same(l) && other(l)).map(l => ({ event: other(l), why: l.why })) });
    const before = l => l.to === e && l.from, after = l => l.from === e && l.to, alike = l => l.kind === '견주기';
    return [pair('앞선 사건', before, l => !alike(l)), pair('뒤에 이어진 사건', after, l => !alike(l)), pair('견주어 볼 사건', l => before(l) || after(l), alike)].filter(g => g.items.length);
  }
  // away: 다른 목록에서 골랐다. 카드를 직접 눌렀으면 그 자리에 두고, 창에 가려질 때만 옮긴다.
  function explain(e, away) {
    Bubble.close();
    if (trail) { // 테마의 사건이면 그 차례로, 아니면 테마를 마친다
      const at = trail.theme.stops.findIndex(s => s.event === e);
      trail = at < 0 ? null : { ...trail, at };
      Theme.show(trail);
    }
    if (!trail) { reveal(e); widen(e); }
    seek = e;
    hot = null;
    pane();
    Story.focus();
    resize();
    bring(e, away);
  }
  // 카드를 지구본이 덮지 않은 왼쪽의 가운데에 두는 자리
  const beside = (u, z) => u + room / 2 / (W * keep(z, 1, MAX));
  // 고른 카드가 안 보이거나 단추, 지구본 밑에 있으면 그리로 간다
  function bring(e, away) {
    const u = Layout.place(e.t, real), it = items.find(i => i.e === e), w = it ? (it.y + (seats.get(e.id)?.f ?? 0.5) * it.rowH) / H : low, [x, y] = spot(u, w), high = it ? it.h + POINT + (deep ? 0 : Layout.stand(it, grow())) : 0; // high: 평면에서 카드와 그 밑의 모형을 더한 키
    if (away || x < names + HT.SLOT / 2 || x > wide - HT.SLOT / 2 || bars.some(b => x > b[0] - HT.SLOT / 2 && y - high < b[3]) || y > H || y < high + (away ? 0 : PINNED)) fly(zoom, beside(u, zoom), deep ? w : w - high / 2 / (H * grow()), false, () => upright(e, away));
    else upright(e);
  }
  // 3D에서 고른 사건의 기둥과 모형이 꼭대기까지 보이게, 키가 크면 발을 화면 아래쪽으로 내린다
  function upright(e, away) {
    const it = items.find(i => i.e === e), u = Layout.place(e.t, real);
    if (!deep || !it) return;
    const w = (it.y + (seats.get(e.id)?.f ?? 0.5) * it.rowH) / H, [x, y] = spot(u, w), size = (rise(e) + (Models.of(e) ? broad() * Models.high(Models.of(e)) : 0)) * cam.up + 12, to = Math.min(H * 0.9, size + it.h + POINT);
    if (y < (away ? to : Math.min(to, size))) animate(350, p => hold(spot(u, w), { z: zoom }, [x, y + (to - y) * (1 - (1 - p) ** 3)]));
  }
  function close() {
    const { el } = cards.get(seek.id);
    seek = null;
    pane();
    resize();
    el.focus({ preventScroll: true });
  }
  const visit = e => explain(e, true);

  /* ---------- 테마 따라가기 ---------- */
  // at번째 사건으로. 앞뒤 사건까지 함께 보이는 배율로 간다.
  function follow(theme, at) {
    Bubble.close();
    trail = { theme, at };
    picked = null;
    if (seek) seek = halt();
    Theme.show(trail);
    pane();
    resize();
    const u = s => Layout.place(s.event.t, real), near = [at - 1, at + 1].map(i => theme.stops[i]).filter(Boolean).map(s => Math.abs(u(s) - u(theme.stops[at])));
    const z = 0.36 / Math.max(0.006, ...near);
    fly(z, beside(u(theme.stops[at]), z), 0.5);
  }
  Object.assign(Theme.on, {
    start: theme => follow(theme, 0),
    step(way) { const at = trail.at + way; if (trail.theme.stops[at]) follow(trail.theme, at); },
    end() { trail = null; Theme.show(null); pane(); resize(); $('theme').focus({ preventScroll: true }); },
  });
  Object.assign(Panel.on, { pick, close: unpick, card: visit, choose, order(next) { order = next; line(); fold(); remember(); } });
  Object.assign(Story.on, { close, card: visit, world: e => pick(World.period(e)) });

  /* ---------- 3D: 기울이고 돌리기 ---------- */
  function leanTo(t, r, then) { // 단추와 자판
    const [a, b] = [tilt, turn], to = [keep(t, LOW, HIGH), r];
    animate(300, p => { const e = 1 - (1 - p) ** 3; spin(a + (to[0] - a) * e, b + (to[1] - b) * e); if (p === 1) { heading = null; then?.(); } });
    heading = to;
  }
  const leanBy = (t, r) => { const [a, b] = heading || [tilt, turn]; leanTo(a + t, b + r); }; // 움직이는 중이면 가려던 각도에 더한다
  for (const [icon, name, t, r] of [['turnLeft', '왼쪽으로 돌려 보기', 0, 15], ['turnRight', '오른쪽으로 돌려 보기', 0, -15], ['up', '더 눕혀서 보기', 10, 0], ['down', '더 위에서 보기', -10, 0]]) {
    const el = add(turns, 'button');
    el.append(Icon(icon));
    el.type = 'button';
    el.title = name;
    el.setAttribute('aria-label', name);
    el.addEventListener('click', () => leanBy(t, r));
  }
  turns.setAttribute('role', 'group');
  turns.setAttribute('aria-label', '3D 보는 쪽 바꾸기');
  function sayDeep() {
    $('deep').querySelector('span').textContent = deep ? '평면' : '3D';
    turns.hidden = !deep;
  }
  sayDeep();
  $('deep').addEventListener('click', () => {
    Bubble.close();
    deep = !deep;
    sayDeep();
    arrange();
    if (!deep) return;
    const [t, r] = heading || [tilt, turn];
    tilt = Math.min(t, 35);
    leanTo(t, r, () => seek && upright(seek, true));
    if (!sayDeep.told) tell('기둥이 높을수록 세계에 큰 영향을 준 일이에요.');
    if (!sayDeep.told) setTimeout(() => deep && tell(matchMedia('(any-pointer: fine)').matches && Math.min(innerWidth, innerHeight) >= 600 ? '오른쪽 단추로 끌면 확대한 곳을 중심으로 돌아요' : '두 손가락을 비틀면 돌아요'), 3200);
    sayDeep.told = true;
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

  const px = t => Layout.place(t, real) * W * zoom; // 때 → 판의 가로 자리(px)
  const shown = it => seats.get(it.e.id)?.zoom <= zoom * 1.0001; // 이 배율에서 카드로 나오는지
  let view = null; // 이번에 그리는 장면: { fx, fy: 초점, x0, x1, y0, y1: 화면에 보이는 판의 조각, v: 세로 배율, roof: 한국 띠의 높이 }

  function draw() {
    frame = 0;
    cam = camera(tilt, turn);
    const total = W * zoom, v = grow(), fx = mid * total, fy = low * H * v, level = Layout.levelOf(zoom), boxes = [], poles = [], [e0, e1] = edges(), sheet = [e0 * total - fx, -fy, e1 * total - fx, H * v - fy]; // 정한 시간 범위 밖은 판도 없다
    const seen = (x0, y0, x1, y1) => Space.cut([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(p => cam.from(...p)), sheet); // 화면의 네모 안에 보이는 판의 조각
    const ground = deep ? seen(0, 0, wide, tall) : seen(names, 0, wide, H), [x0, x1, y0, y1] = ground.length ? [...Space.range(ground, 0).map(a => a + fx), ...Space.range(ground, 1).map(b => b + fy)] : [0, 0, 0, 0];
    view = { fx, fy, v, x0, x1, y0, y1, ground, area: ground, tags: [], models: new Map(), posts: [] }; // area: 글자를 놓을 수 있는 조각
    floor.style.transform = deep ? cam.matrix(x0 - fx, y0 - fy) : `translate(${names + W / 2 + x0 - fx}px, ${H / 2 + y0 - fy}px)`;
    floor.style.width = x1 - x0 + 'px';
    for (const l of lanes) Object.assign(l, { top: l.y * v - fy, high: l.h * v });
    drawPinned();
    if (deep || view.roof) view.area = seen(names, view.roof, wide, H);
    const e = now(), line = e && { ...World.period(e), one: (e.end ?? e.start) === e.start };
    view.pick = picked && picked.item !== e && picked; // 고른 사건의 선이 있으면 같은 때의 띠는 겹쳐 그리지 않는다
    view.line = line && { ...line, from: e.t, to: line.one ? e.t : line.to, text: Table.when({ ...e, sure: '확실' }).replace('년', '') }; // 카드의 꼭지와 기둥이 닿는 때부터
    lanes.forEach(drawLane);
    drawNames();
    view.sides = [e0, e1].map(u => u * total - fx);
    const labels = marks(), grid = labels.map(m => Space.chord(ground, 0, m.a)?.map(b => cam.to(m.a, b))).filter(Boolean);
    if (level3() || (deep && tilt > 72)) view.tags.push(...labels.map(m => m.box));
    if (deep) view.tags.push(...view.knobs.filter(Boolean).map(([x, y]) => [x - 22, y - 44, x + 22, y])); // 카드는 범위의 손잡이를 비켜 앉는다
    (deep ? drawAir : drawCards)(level, boxes, poles);
    paint(grid, [...boxes, ...view.tags, ...bars]);
    Models.draw([...view.models.values()]);

    Links.draw({ poles, boxes, ties: ties(), pivot, keep: [seek && cards.get(seek.id).box, seek && view.models.get(seek.id)?.box, ...bars, view.roof && [0, 0, wide, PINNED]].filter(Boolean), area: deep ? [0, 0, wide, tall] : [names, 0, wide, H], quiet: deep && Math.min(innerWidth, innerHeight) < 600 });
    const key = m => (m.now ? '고른 ' : '') + m.text;
    reuse(ticks, new Map(labels.map(m => [key(m), { x: m.x - names, y: m.y - H, text: m.text, now: m.now }])), ({ text, now }) => {
      const el = add(axis, 'span', now ? 'tick now-year' : 'tick');
      add(el, 'span', '', text);
      return el;
    });
    for (const m of labels) ticks.get(key(m)).firstChild.style.marginLeft = m.mid - m.x + 'px';
    axis.classList.toggle('askew', level3());
    if (!hide(span, !view.pick || level3())) place(span, ...[picked.from, picked.to].map(t => onLine(px(t) - fx)[0] - names), 10, W - 10);
    drawEnds(e0, e1);
    whole.style.width = Math.max(8, W / zoom) + 'px';
    whole.style.transform = `translateX(${keep((mid - 0.5 / zoom) * W, 0, W - Math.max(8, W / zoom))}px)`;

    if (!glide && +slider.value !== level) slider.value = level; // 미끄러지는 동안에는 손이 놓은 자리를 지킨다
    slider.style.setProperty('--at', (slider.value - 1) / 4);
    if ($('level').value !== HT.LEVELS[level - 1]) {
      $('level').value = HT.LEVELS[level - 1];
      slider.setAttribute('aria-valuetext', HT.LEVELS[level - 1]);
    }
    clearTimeout(draw.wait);
    draw.wait = setTimeout(remember, 400);
  }

  // 가로로 a에서 b까지인 띠를 놓는다. 보이는 곳(from~to) 밖은 그리지 않는다.
  function place(el, a, b, from, to) {
    b = Math.max(a + 4, b);
    if (hide(el, b <= from || a >= to)) return;
    const x = Math.max(a, from - 10);
    el.style.transform = `translateX(${x}px)`;
    el.style.width = Math.min(b, to + 10) - x + 'px';
  }

  // 한국 줄이 화면 위로 넘어가면 그때의 한국 시대를 맨 위에 얇게 남긴다.
  function drawPinned() {
    const l = lanes[0];
    view.roof = l?.kind === 'home' && lanes.length > 1 && !level3() && cam.to(0, l.top + l.high)[1] < PINNED ? PINNED : 0;
    if (hide(pinned, !view.roof)) return;
    for (const era of l.eras) {
      const [a, b] = onRoof(era), x = Math.max(a, names);
      if (hide(era.strip, b <= names || a >= wide)) continue;
      era.strip.style.transform = `translateX(${x}px)`;
      era.strip.style.width = Math.min(b, wide) - x + 'px';
      era.strip.classList.toggle('bare', Math.min(b, wide) - x < era.w + 10);
    }
  }
  const onRoof = era => [era.from, era.to].map(t => { const a = px(t) - view.fx; return cam.to(a, cam.down(PINNED / 2, a))[0]; });

  function drawLane(l) {
    const { x0, x1, y0, y1, fx, fy } = view;
    if (hide(l.el, l.top + fy >= y1 || l.top + l.high + fy <= y0)) return;
    l.el.style.transform = `translateY(${l.top + fy - y0}px)`;
    l.el.style.height = l.high + 'px';
    if (!hide(l.span, !view.pick)) place(l.span, px(picked.from) - x0, px(picked.to) - x0, 0, x1 - x0);
    const { line } = view;
    if (!hide(l.line, !line)) {
      const [a, b] = [line.from, line.to].map(t => px(t) - x0);
      l.line.classList.toggle('one', line.one);
      if (!line.one) place(l.line, a, b, 0, x1 - x0);
      else if (!hide(l.line, a < 0 || a > x1 - x0)) { l.line.style.transform = `translateX(${a - 1}px)`; l.line.style.width = '2px'; }
    }
    for (const era of l.eras) place(era.el, px(era.from) - x0, px(era.to) - x0, 0, x1 - x0);
    // 자판으로는 줄마다 한 번만 멈추고, 그 안에서 화살표로 시대를 옮긴다.
    const tab = l.eras.find(era => era === l.tab && !era.el.hidden) || l.eras.find(era => !era.el.hidden);
    if (tab !== l.tab) {
      if (l.tab) l.tab.el.tabIndex = -1;
      if (tab) tab.el.tabIndex = 0;
      l.tab = tab;
    }
  }

  // 바닥에 그릴 것을 모은다: 나라 사이의 선, 시대가 바뀌는 금, 시대 이름
  function paint(grid, boxes) {
    const { ground, fx, x0, x1 } = view, rows = [], regions = [], cuts = [], words = [], line = (i, v, list, from = -1e9, to = 1e9) => {
      const c = Space.chord(ground, i, v), [p, q] = c ? [Math.max(c[0], from), Math.min(c[1], to)] : [1, 0];
      if (q > p) list.push([p, q].map(o => i ? cam.to(o, v) : cam.to(v, o)));
    };
    const faint = keep((84 - (deep ? tilt : 0)) / 8, 0, 1); // 거의 옆에서 보면 바닥 글은 읽을 수 없어 차츰 사라진다
    lanes.forEach((l, i) => {
      if (i) line(1, l.top, l.region === lanes[i - 1].region ? rows : regions);
      if (i === lanes.length - 1) line(1, l.top + l.high, rows);
      l.eras.forEach((era, n) => {
        const a = px(era.from) - fx, b = px(era.to) - fx, prev = l.eras[n - 1];
        if (a > -fx + 1) line(0, a, cuts, l.top, l.top + l.high);
        if (b < W * zoom - fx - 1 && !l.eras.some(x => Math.abs(px(x.from) - fx - b) < 1)) line(0, b, cuts, l.top, l.top + l.high);
        if (faint) print(l, era, a, b, words, boxes, faint);
      });
    });
    const thin = lanes.length > 1 && rows[0] && deep ? keep(Math.abs(cam.to(0, lanes[1].top)[1] - cam.to(0, lanes[lanes.length - 1].top)[1]) / lanes.length / 14 + (1 - Math.abs(cam.right[0])), 0.3, 1) : 1; // 옆에서 보아 줄이 촘촘하면 나라 사이의 선을 옅게
    const ends = trail ? [] : view.sides.map(a => Space.chord(ground, 0, keep(a, x0 - fx + 0.01, x1 - fx - 0.01))?.map(b => [cam.to(a, b), deep ? cam.to(a, b, step * 3) : null])).filter((c, i) => c && view.knobs[i]);
    Ground.draw({ grid, rows, regions, cuts, ends, set: !!cut(), thin, words, left: deep ? 0 : names, posts: view.posts });
  }
  /* 시대 이름을 제 칸의 바닥에 찍는다. 긴 칸에는 칸을 2, 4, 8…로 나눈 가운데마다 되풀이해서, 끌어도 글은 판에 붙어 있고 다가가면 사이에 새로 생긴다.
     보이는 것이 카드에 모두 가렸으면 칸 안의 빈자리를 찾아 하나를 쓴다. */
  function print(l, era, a, b, words, boxes, clear) {
    const own = Space.cut(view.area, [a, l.top, b, l.top + l.high]);
    if (own.length < 3) return;
    const [top, bottom] = Space.range(own, 1), whole = bottom - top > l.high - 1, middle = (top + bottom) / 2, c = Space.chord(own, 1, middle);
    if (!c || (!deep && bottom - top < 15)) return;
    const at = a => { const p = cam.to(a, row), dx = cam.to(a + 1, row), dy = cam.to(a, row + 1); return { p, s: p[2], x: [dx[0] - p[0], dx[1] - p[1]], y: [dy[0] - p[0], dy[1] - p[1]] }; };
    let row = middle;
    const s = cam.to((c[0] + c[1]) / 2, middle)[2], big = deep ? keep(l.high * 0.3, 14 / s, 28 / s) : keep(l.high * 0.13, 14, 17); // 글자 크기: 줄이 커지는 만큼, 화면에서 14~28px
    if (!deep) row = top + Math.min(10, (bottom - top) / 2);
    const full = deep && (era.land || l.name) !== era.name ? `${era.land || l.name} · ` : '';
    // 누워 보이는 만큼 깊이 쪽으로 늘인다(도로 위의 글씨처럼). 줄을 넘지는 않는다
    const { x, y } = at((c[0] + c[1]) / 2), [lx, ly] = [x, y].map(v => Math.hypot(...v) / s), flip = cam.right[0] < -0.05 ? -1 : 1, stretch = keep(0.75 / lx, 1, 3);
    let fits = null;
    for (const [land, F, sx] of deep ? [[full, big, stretch], [full, 14 / s, stretch], ['', 14 / s, stretch], ['', 14 / s, Math.min(stretch, 1.4)]] : [['', big, 1]]) { // 칸이 좁으면 글자를 줄이고, 나라 이름을 뗀다
      const size = Ground.wide(land) + Ground.wide(era.name), sy = Math.min(keep(0.75 / ly, 1, 3), (deep ? Math.min(l.high, bottom - top) * 0.86 : 99) / F), w = size * F * sx, tall = F * sy;
      if (tall * ly * s < 7) continue;
      const ends = [row - tall * 0.42, row + tall * 0.42].map(v => Space.chord(own, 1, keep(v, top + 0.01, bottom - 0.01)));
      if (!ends[0] || !ends[1]) continue;
      const [lo, hi] = [Math.max(ends[0][0], ends[1][0]) + 6 / s, Math.min(ends[0][1], ends[1][1]) - 6 / s];
      if (hi - lo >= w) { fits = { land, F, sx, sy, size, w, tall, lo, hi }; break; }
    }
    if (!fits) return;
    const { land, F, sx, sy, size, w, tall, lo, hi } = fits;
    const clash = mid => { let n = 0; for (const t of [-0.48, -0.25, 0, 0.25, 0.48]) { const [x, y] = cam.to(mid + w * t, row); if (boxes.some(b => x > b[0] - 3 && x < b[2] + 3 && y > b[1] - 7 && y < b[3] + 7)) n++; } return n; };
    const write = mid => {
      const { p, x, y } = at(mid), k = flip * sx, j = flip * sy;
      words.push({ id: era.id, text: era.name, seen: F * s, land, w: size * F, size: F, m: [x[0] * k, x[1] * k, y[0] * j, y[1] * j, p[0], p[1]], clear, box: [mid - w / 2, row - tall / 2, mid + w / 2, row + tall / 2], cell: [a, l.top, b, l.top + l.high] });
      return true;
    };
    const gap = Math.max(w + 40, (W / s - w) / 2), parts = 2 ** Math.max(0, Math.ceil(Math.log2((b - a) / gap / 2))), each = (b - a) / parts; // 칸 사이는 gap의 1~2배
    let done = false;
    for (let i = Math.max(0, Math.floor((lo - a) / each)); i < parts && a + i * each < hi; i++) {
      const mid = a + (i + 0.5) * each;
      if (mid - w / 2 >= lo && mid + w / 2 <= hi && !clash(mid)) done = write(mid);
    }
    for (const t of done ? [] : [0.5, 0.25, 0.75, 0, 1, 0.12, 0.38, 0.62, 0.88]) { const mid = lo + w / 2 + (hi - lo - w) * t; if (!clash(mid)) { write(mid); break; } }
  }

  // 나라 이름: 평면에서는 왼쪽 칸에, 3D에서는 줄의 왼쪽 끝에(옆으로 돌리면 아래쪽 끝에). 줄의 어느 부분을 보고 있어도 이름이 보인다.
  function drawNames() {
    const used = view.tags, { roof } = view, way = cam.right.map(v => v * (Math.abs(cam.right[1]) > 0.34 ? Math.sign(cam.right[1]) : -Math.sign(cam.right[0]))); // 줄의 두 끝 가운데 이름을 둘 쪽: 왼쪽, 비스듬히 돌렸으면 아래쪽(연도는 그 반대편에 온다)
    for (const l of [...lanes].sort((a, b) => (a.kind === 'land') - (b.kind === 'land'))) {
      const { label: name } = l, [w, h] = l.size;
      if (!deep) {
        const y = l.top + H / 2, from = Math.max(y, roof), high = l.high < 20 && l.kind !== 'land' ? 20 : Math.min(H, y + l.high) - from;
        if (hide(name, y >= H || y + l.high <= roof)) continue;
        name.style.transform = `translateY(${from}px)`;
        name.style.height = high + 'px';
        name.classList.toggle('bare', high < (h > 24 ? h : 15)); // 두 줄 이름은 두 줄이 들어갈 때만
        continue;
      }
      const own = Space.cut(view.area, [-1e9, l.top, 1e9, l.top + l.high]);
      if (hide(name, own.length < 3)) continue;
      const [from, to] = Space.range(own, 1), row = (from + to) / 2, ends = Space.chord(own, 1, row);
      const [x, y] = cam.to(ends[way[0] * cam.right[0] < 0 ? 0 : 1], row), left = keep(x + way[0] * (w / 2 + 4) - w / 2, 4, wide - w - 4), top = keep(y + (level3() ? way[1] * (h / 2 + 4) : 0), h / 2, H - h / 2 + 8) - h / 2, down = cam.below[1] < 0 ? -1 : 1;
      const box = (l.kind === 'land' ? [0] : [0, 0.35, 0.7, 1]).map(k => [left, top + k * h * down, left + w, top + h + k * h * down]).find(box => !used.some(u => Space.cross(u, box, -1)) && !bars.some(b => Space.cross(b, box))); // 지역 이름은 조금 비켜서라도 먼저 적는다
      if (hide(name, y < roof + 8 || !box)) continue;
      used.push(box);
      name.style.transform = `translate(${Math.round(left)}px, ${Math.round(box[1])}px)`;
    }
  }

  const chip = ({ more }) => {
    const el = add(air, 'button', 'chip');
    el.type = 'button';
    add(el, 'span', '', `+${more.length}`);
    el.setAttribute('aria-label', `자리가 없어 묶은 사건 ${more.length}개 펼치기`);
    el.addEventListener('click', () => Bubble.list(more, el.getBoundingClientRect(), explain));
    return el;
  };
  const groups = () => {
    if (groups.key !== zoom) { groups.now = Layout.bundle(items, seats, zoom, W, most, real, pins()); groups.key = zoom; } // 끄는 동안에는 그대로다
    return groups.now;
  };

  // 평면의 카드: 꼭지가 제 연도와 제 줄에 닿는다.
  function drawCards(level, boxes) {
    const { fx, fy, v } = view, held = groups(), wanted = new Map(), behind = [];
    for (const it of items) {
      const { e, h } = it, c = cards.get(e.id), s = seats.get(e.id);
      c.box = null;
      const [x, y] = shown(it) && (!cutting || inside(e)) ? cam.to(Layout.cardX(e, s.dx, W * zoom, real) - fx, (it.y + s.f * it.rowH) * v - fy).map(Math.round) : [-1e9, 0];
      if (hide(c.el, x < names - 70 || x > wide + 70 || y < -20 || y - h - POINT > H)) continue;
      if (bars.some(b => Space.cross(b, [x - 63, y - POINT - Layout.stand(it, v) - h, x + 63, y]))) { behind.push(e, ...held.get(e.id) || []); hide(c.el, true); continue; } // 지구본 밑에 놓일 카드는 지구본의 +n에 묶는다
      const room = Layout.stand(it, v), top = y - POINT - room - h, more = held.get(e.id);
      boxes.push(c.box = [x - 63, top, x + 63, top + h]);
      if (it.model) standFlat(it, names + W / 2 + Layout.inside(px(e.t), 2 * broad() * Models.WIDE, W * zoom) - fx, y, room, boxes);
      c.el.style.transform = `translate(${x - HT.SLOT / 2}px, ${top}px)`;
      c.el.lastChild.style.left = keep(names + W / 2 + px(e.t) - fx - x + HT.SLOT / 2, 10, HT.SLOT - 10) - 2 + 'px';
      c.el.classList.toggle('has', !!more);
      if (more) wanted.set(more.map(m => m.id).join(), { x: x + HT.SLOT / 2 - 45, y: top + h - 37, more });
    }
    reuse(chips, wanted, chip);
    tuck(behind);
  }
  // 사건의 모형. 평면에서는 카드 밑에 비스듬히 본 모습으로 세우고, 3D에서는 판의 제 해와 줄에 세워 판과 같은 눈으로 본다.
  const FLAT = { d: 3000, k: 1, ct: Math.cos(64 * Math.PI / 180), st: Math.sin(64 * Math.PI / 180), cr: 1, sr: 0 };
  function standFlat({ e, model, color }, x, y, room, boxes) {
    const size = broad(), half = size * Models.WIDE, cy = y - half * FLAT.ct, box = [x - half, y - room, x + half, y];
    boxes.push(box);
    if (2 * half < HT.TINY || !Models.ready(model)) { const w = Math.max(2, half * 0.5); view.posts.push({ e, up: 0, foot: [x, y - w], head: [x, y - w], w, color, bead: true, faded: dimmed(e), box }); return; }
    view.models.set(e.id, { e, name: model, at: [0, 0], size, color, box, faded: dimmed(e), eye: { ...FLAT, cx: x, cy } });
  }
  const broad = () => unit * HT.MODEL / 2 / Models.WIDE * grow(); // 모형의 크기(받침의 반지름이 WIDE일 때). 어느 모형이나 같고, 땅과 함께 커진다
  const dimmed = e => cards.get(e.id).el.classList.contains('dimmed');
  const rise = e => Layout.pillar(e) * unit * grow(); // 기둥의 높이(px). 모형처럼 땅과 함께 커져서, 기둥끼리의 비율은 늘 같다
  function standAir(list) {
    const size = broad(), half = size * Models.WIDE, put = [], order = [...list].sort((a, b) => Math.min(a.pin, 99) - Math.min(b.pin, 99) || b.e.stars - a.e.stars || b.e.score - a.e.score || a.e.t - b.e.t);
    for (const it of order) { // 중요한 사건부터 세운다. 이웃과 겹치면 제 줄 안에서 비켜 서고, 그래도 겹치면 다가갈 때까지 구슬로 둔다
      const { e, a, model } = it;
      let { b } = it;
      it.up = rise(e);
      it.radius = half * (model ? 0.17 : 0.13);
      const lo = it.top0 + half, hi = it.top0 + it.wide0 - half, within = y => lo < hi ? keep(y, lo, hi) : (lo + hi) / 2, free = b => !put.some(p => Math.hypot(p[0] - a, p[1] - b) < half * 1.85);
      b = it.b = within(b);
      const s = cam.to(a, b, it.up)[2];
      if (model && 2 * half * s >= HT.TINY) {
        const spot = [b, b - half, b + half, b - 2 * half, b + 2 * half].map(within).find(free);
        if (spot !== undefined && Models.ready(model)) { put.push([a, spot]); b = it.b = spot; it.size = size; }
      }
      it.foot = cam.to(a, b);
      it.radius = Math.max(it.radius, 1.6 / s);
      it.top = it.up + (it.size ? size * Models.high(model) : it.radius * 2.6);
      if (!it.size) continue;
      const [x, y, k] = cam.to(a, b, it.up), r = half * k, head = cam.to(a, b, it.top);
      view.models.set(e.id, { e, name: model, at: [a, b], up: it.up, size, top: it.top, color: it.color, faded: dimmed(e), eye: cam.eye, box: [x - r, Math.min(y - r * cam.eye.ct, head[1]), x + r, y + r * cam.eye.ct] });
    }
  }
  // 화면의 점에 있는 모형의 사건. 작은 모형도 44px만큼 눌린다
  function modelAt([x, y]) {
    const least = deep ? 22 : 0; // 평면에서는 모형 위에 늘 카드가 있으니, 모형 옆의 시대를 누를 수 있게 모형만
    let best = null;
    for (const { e, box: [l, t, r, b] } of view ? [...view.models.values(), ...view.posts.filter(p => p.bead)] : []) {
      const [cx, cy] = [(l + r) / 2, (t + b) / 2], far = Math.hypot(x - cx, y - cy);
      if (Math.abs(x - cx) <= Math.max(least, (r - l) / 2) && Math.abs(y - cy) <= Math.max(least, (b - t) / 2) && !(best?.far < far)) best = { e, far };
    }
    return best?.e || null;
  }

  // 지구본에 가린 사건을 여는 단추
  function tuck(list) {
    tuck.list = list.sort((a, b) => a.t - b.t);
    if (hide($('behind'), !list.length)) return;
    const text = `+${list.length}`;
    if ($('behind').textContent === text) return;
    $('behind').firstChild.textContent = text;
    $('behind').setAttribute('aria-label', `지구본 뒤에 있는 사건 ${list.length}개 펼치기`);
  }
  $('behind').addEventListener('click', () => Bubble.list(tuck.list, $('behind').getBoundingClientRect(), explain));

  // 3D의 카드: 판의 자기 연도와 줄에서 별 수만큼 높이 떠 있고, 늘 화면을 똑바로 본다.
  function drawAir(level, boxes, poles) {
    tuck([]);
    const lifts = [0, 0.35, -0.35, ...tilt > 72 ? [0.9, -0.9, 1.8, 2.7, 3.6, 4.5, 5.4, 6.3, -1.8, -2.7] : []]; // 옆에서 보면 앞뒤 나라의 카드가 한곳에 겹쳐서 위아래로 더 찾는다
    const { fx, fy, v, roof } = view, list = [], wanted = new Map(), first = pins(), near = new Set(links.filter(l => seek && !trail && (l.from === seek || l.to === seek)).flatMap(l => [l.from.id, l.to.id]));
    for (const it of items) {
      const { e, h } = it, c = cards.get(e.id), a = px(e.t) - fx, b = (it.y + (seats.get(e.id)?.f ?? 0.5) * it.rowH) * v - fy, pin = first.indexOf(e.id) + 1 || (near.has(e.id) ? 50 : 99); // 고른 사건, 시기, 이어진 사건 차례로 자리를 잡는다
      c.z = 0;
      c.box = null;
      const foot = cam.ahead(a, b) && (!cutting || inside(e)) ? cam.to(a, b) : [-1, -1], high = roof + h + POINT + 2; // 카드가 화면 위로 넘지 않는 가장 높은 자리
      if (foot[0] < names || foot[0] > wide || foot[1] < high + 8 || foot[1] > H || (6 - e.stars > level + 1 && pin === 99)) { hide(c.el, true); continue; } // 하늘에 빈자리가 있으면 한 단계만 먼저
      list.push({ id: e.id, e, c, h, lane: it.y, top0: it.y * v - fy, wide0: it.rowH * v, a, b, model: it.model, color: it.color, near: cam.near(a, b), pin, early: 6 - e.stars > level && pin === 99, foot, high });
    }
    standAir(list);
    for (const it of list) {
      const { e, h, a, b, foot, high } = it, tall0 = cam.to(a, b, it.top)[1] < high + 10; // 기둥이 높아 카드가 그 위에 못 앉는지
      if (tall0) { // 모형 바로 밑의 기둥 앞에, 자리가 없으면 모형의 옆이나 더 아래에 앉는다
        const [x0, , x1, y1] = view.models.get(e.id)?.box || [foot[0] - 8, 0, foot[0] + 8, cam.to(a, b, it.up)[1] + 8], x = (x0 + x1) / 2, under = Math.max(high, y1 + h + POINT);
        it.spots = [[x, under], [x1 + 67, Math.max(high, y1)], [x0 - 67, Math.max(high, y1)], [x1 + 67, under], [x0 - 67, under], [x, under + h / 2], [x, under + h]].map(([cx, y]) => { cx = keep(cx, 65, wide - 65); return { z: 1, x: keep(x, cx - 55, cx + 55), y, cx, box: [cx - 65, y - POINT - h, cx + 65, y] }; }).filter(s => s.y < H);
        if (it.spots.length) continue;
      }
      it.spots = lifts.flatMap(d => {
        let z = Math.max(step * (e.stars + d) + 6, it.top + step * (0.25 + Math.max(0, d))), [x, y] = cam.to(a, b, z); // 카드는 기둥과 모형보다 위에
        if (y < high) { z = Math.max(4, z - (high - y) / Math.max(0.1, cam.up)); [x, y] = [cam.to(a, b, z)[0], high]; }
        const seat = cx => ({ z, x: keep(x, cx - 55, cx + 55), y, cx, box: [cx - 65, y - POINT - h, cx + 65, y] });
        const cx = keep(x, 65, Math.min(wide, ...bars.filter(b => y - POINT - h < b[3]).map(b => b[0])) - 65); // 돌리는 단추와 지구본 밑으로 들어가지 않는다
        const aside = Math.max(...view.tags.filter(t => t[1] < y && t[3] > y - POINT - h && t[2] > cx - 65 && t[0] < cx + 65).map(t => t[2] + 68)); // 왼쪽 끝에서는 나라 이름을 비켜 간다
        return aside > cx && aside < foot[0] + 130 && aside < wide - 65 ? [seat(aside)] : [seat(cx)];
      });
    }
    const models = [...view.models.values()].map(m => m.box);
    list.sort((a, b) => a.pin - b.pin || b.e.stars - a.e.stars || b.e.score - a.e.score || a.e.t - b.e.t);
    if (tilt > 72) { const led = new Set(), lead = it => !led.has(it.lane) && !!led.add(it.lane); list.forEach(it => { it.lead = lead(it); }); list.sort((a, b) => Math.min(a.pin, 99) - Math.min(b.pin, 99) || b.lead - a.lead); } // 옆에서 볼 때는 줄마다 가장 중요한 카드부터 앉는다
    const { seats: sat, more } = Space.settle(list, [...bars, ...view.tags, ...models.map(([x0, y0, x1, y1]) => [x0 + 4, y0 + 4, x1 - 4, y1 - 4])], drawAir.was); // 카드는 모형을 비켜 앉는다
    boxes.push(...models);
    drawAir.was = new Set(sat.keys());
    for (const it of list.sort((a, b) => a.near - b.near)) { // 먼 기둥부터 그린다
      const s = sat.get(it.id), { h, c: { el }, color } = it, from = cam.to(it.a, it.b, it.top);
      if (s || !it.early || it.size) {
        const head = cam.to(it.a, it.b, it.up), w = it.radius * it.foot[2];
        view.posts.push({ e: it.e, up: it.up, foot: it.foot, head, w, color, bead: !it.size, faded: dimmed(it.e), box: [head[0] - w * 1.7, head[1] - w * 2.7, head[0] + w * 1.7, head[1] + w] });
      }
      if (hide(el, !s)) continue;
      it.c.z = s.z;
      const top = s.y - POINT - h, held = more.get(it.id);
      el.style.transform = `translate(${s.cx - 65}px, ${top}px)`;
      el.lastChild.style.left = keep(s.x - s.cx + 65, 10, HT.SLOT - 10) - 2 + 'px';
      poles.push({ id: it.id, foot: it.foot, from, head: [s.x, s.y], color });
      boxes.push(it.c.box = s.box);
      el.classList.toggle('has', !!held);
      if (held) wanted.set(held.join(), { x: s.cx + 65 - 45, y: top + h - 37, more: held.map(id => events.find(e => e.id === id)).sort((a, b) => a.t - b.t) });
    }
    reuse(chips, wanted, chip);
  }

  // 관계선. 고른 사건의 것은 진하게 까닭과 함께, 나머지는 두 카드가 다 화면에 있을 때만 옅게.
  function ties() {
    // 모형을 가로지르지 않게 그 안에 든 부분은 잘라 낸다
    const clip = (points, k) => {
      const [a, b] = [k.from, k.to].map(e => view.models.get(e.id)?.box), out = (p, r) => !r || Math.hypot((p[0] - (r[0] + r[2]) / 2) / (r[2] - r[0]), (p[1] - (r[1] + r[3]) / 2) / (r[3] - r[1])) > 0.5;
      const from = points.findIndex(p => out(p, a)), to = points.findLastIndex(p => out(p, b));
      return from >= 0 && to - from > 3 ? points.slice(from, to + 1) : points;
    };
    const out = [], { fx, fy, v, x0, x1, y0, y1 } = view;
    const end = e => {
      const l = homes.get(e.id), { box, z } = cards.get(e.id), model = view.models.get(e.id);
      if (!l) return null;
      if (model && deep) return { card: !!z, at: [...model.at, model.up + (model.top - model.up) * 0.8] }; // 모형이 있으면 선도 모형에서 잇는다
      if (model && box) { const [x0, y0, x1, y1] = model.box; return { card: true, x: (x0 + x1) / 2, y: (y0 + y1) / 2, half: (x1 - x0) / 2 + 2 }; }
      if (!deep && box) return { card: true, x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2, half: 65 };
      const f = l.events.includes(e) ? seats.get(e.id)?.f ?? 0.5 : 0.5, a = keep(px(e.t), x0 - 300, x1 + 300) - fx, b = keep((l.y + f * l.h) * v, y0 - 300, y1 + 300) - fy; // 화면 밖의 끝은 가까이 당겨 선의 방향만 보인다
      if (deep) return cam.ahead(a, b) ? { card: !!z, at: [a, b, rise(e) + 4] } : null;
      const [x, y] = cam.to(a, b);
      return { x, y, half: 4 };
    };
    const route = trail?.theme.stops.map((s, i) => ({ from: trail.theme.stops[i - 1]?.event, to: s.event, path: true, near: i === trail.at || i === trail.at + 1, kind: '' })).slice(1);
    for (const k of route || links) {
      const strong = route ? k.near : !!seek && (k.from === seek || k.to === seek), a = end(k.from), b = end(k.to);
      if (!a || !b || (!strong && !k.path && !(a.card && b.card)) || (cut() && !(inside(k.from) && inside(k.to)))) continue;
      let points;
      if (deep) points = Space.arc(a.at, b.at, Math.min(step * 1.6, 24 + Math.abs(a.at[0] - b.at[0]) * 0.12)).map(p => cam.to(...p)), points = clip(points, k);
      else {
        const far = Math.abs(a.x - b.x) > a.half + b.half + 20, o0 = !far || b.x > a.x ? 1 : -1, o1 = far ? -o0 : 1;
        points = Space.bend([a.x + a.half * o0, a.y], [b.x + b.half * o1, b.y], o0, o1);
      }
      out.push({ id: k.from.id + k.to.id, points, strong, path: k.path, color: k.path ? '#2f55a4' : Layout.strong(lands.find(l => l.region === k.from.region).color), width: k.path ? k.near ? 2.5 : 1.75 : 1.25 + k.width / 4, weight: k.width, hot: hot && [k.from.id, k.to.id, k.from.id + k.to.id].includes(hot), dash: k.kind === '견주기', arrow: k.kind !== '견주기', text: [k.kind, k.why].filter(Boolean).join(': ') });
    }
    lit = out.filter(t => t.strong && t.text);
    return out;
  }

  // 세로줄 a가 화면 아래의 눈금 자리와 만나는 곳. 판의 아래 끝이 보이면 그 끝에. 조금만 돌렸을 때 쓴다.
  const onLine = a => cam.to(a, Math.min(cam.down(H, a), H * view.v - view.fy));

  // 눈금 숫자. 구간마다 글자가 겹치지 않는 가장 촘촘한 간격을 고른다.
  const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];
  function marks() {
    const { fx, area, tags } = view, at = y => px(Layout.time(y)), out = [], total = W * zoom;
    view.knobs = [null, null];
    if (area.length < 3) return out;
    const sign = cam.below[1] > cam.below[0] / 2 ? 1 : -1, [dx, dy] = cam.below.map(v => v * sign); // 세로줄의 두 끝 가운데 숫자를 둘 쪽: 되도록 아래, 옆으로 돌리면 왼쪽
    const end = a => { const c = Space.chord(area, 0, a); return c && cam.to(a, c[sign > 0 ? 1 : 0]); };
    const [l, r] = Space.range(area, 0), [first, last] = [-fx, total - fx].map(end), flat = !level3(); // 양 끝에서는 글자가 안쪽으로 밀린다
    view.knobs = view.sides.map(a => a > l - 1 && a < r + 1 ? end(keep(a, l + 0.01, r - 0.01)) : null); // 범위의 선이 화면의 끝과 만나는 곳
    const knots = real ? [HT.KNOTS[0], [1], HT.KNOTS[HT.KNOTS.length - 1]] : HT.KNOTS, [p, q] = [l, r].map(a => end(keep(a, l + 0.01, r - 0.01)));
    const [ux, uy] = [Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])].map(d => d / (r - l)); // 판의 1px이 숫자 줄에서 차지하는 만큼
    const yearText = y => y < 0 ? `기원전 ${-y}` : `${y}`;
    const low = tags.filter(t => t[3] > H - 12 && t[2] - t[0] < wide / 2);
    let lift = level3() && low.length > 1 ? 30 : 0; // 비스듬히 돌려 아래쪽에 나라 이름이 늘어섰으면 연도는 그 윗줄에
    const put = (y, { a = at(y) - fx, text = yearText(y), now = false } = {}) => {
      const e = end(a), room = y < 0 ? text.includes('~') ? 150 : 100 : 32 + 8 * text.length, half = room / 2 - 7;
      if (!e) return;
      let mid = flat ? keep(e[0], first ? first[0] + half : -1e9, last ? last[0] - half : 1e9) : keep(e[0] + dx * (half + 4), half + 2, wide - half - 2), top = flat ? e[1] : keep(e[1] + dy * 11 - 11, 2, H) - (e[1] > H - 60 ? lift : 0), box = [mid - room / 2, top, mid + room / 2, top + 22];
      const tag = now && Math.abs(dx) > 0.5 && tags.find(t => Space.cross(t, box, -4)); // 옆으로 돌렸을 때 고른 연도의 자리에 나라 이름이 있으면 그 옆에 적는다
      if (tag) { mid = tag[2] + half + 10; box = [mid - room / 2, top, mid + room / 2, top + 22]; }
      if (flat && (Math.abs(e[1] - onLine(a)[1]) > 12 || mid - half < (deep ? 2 : names - half) || mid + half > wide)) return; // 아래가 아니라 옆으로 빠져나간 줄과, 글자가 잘리는 끝에는 적지 않는다
      if (out.some(m => Space.cross(m.box, box)) || (deep && [...bars, ...tags].some(t => Space.cross(t, box, -4)))) return;
      out.push({ a, x: e[0], y: top, mid, box, text, now });
    };
    let best = [];
    const told = list => list.length + (list.some(m => m.now) ? 99 : 0); // 고른 사건의 연도가 먼저
    for (; told(best) < 2 && lift < (flat ? 1 : 120); lift += 30) { // 비스듬히 돌려 아래쪽이 나라 이름으로 꽉 찼으면 그 위에 적는다
      out.length = 0;
      // 고른 사건의 연도를 먼저 놓는다. 기간이 좁아 처음과 끝을 따로 못 적으면 가운데에 함께
      const { line } = view;
      if (line) {
        const [p, q] = [line.from, line.to].map(t => px(t) - fx), [e0, e1] = [end(p), end(q)], far = e0 && e1 && Math.hypot(e0[0] - e1[0], (e0[1] - e1[1]) * 3) > 78;
        if (line.one || far || !e0 || !e1) { put(line.start, { a: p, now: true }); if (!line.one) put(line.end, { a: q, now: true }); }
        else put(line.start, { a: (p + q) / 2, text: line.text, now: true });
      }
      knots.forEach(([y]) => put(y));
      for (let i = 1; i < knots.length; i++) {
        const [a, b] = [knots[i - 1][0], knots[i][0]], wideOf = (at(b) - at(a)) / (b - a);
        const step = STEPS.find(s => s * wideOf * ux >= (a < 0 ? 100 : 64) || s * wideOf * uy >= 24);
        if (!step) continue;
        const yearAt = x => a + (x - at(a)) / wideOf, from = Math.max(a, yearAt(l + fx)), to = Math.min(b, yearAt(r + fx));
        for (let y = Math.ceil(from / step) * step; y <= to; y += step) if (y) put(y);
      }
      if (told(out) > told(best)) best = [...out];
    }
    return best;
  }

  // 까닭은 중요한 것 몇 개만 보이고, 나머지는 그 선이나 이어진 카드를 가리킬 때 보인다. hot: 가리킨 사건의 번호나 선의 이름
  let lit = [];
  const warm = id => { if (hot !== id) { hot = id; redraw(); } };
  const lineAt = ([x, y]) => lit.find(t => t.points.some((p, i) => { const q = t.points[i + 1]; if (!q) return false; const [dx, dy] = [q[0] - p[0], q[1] - p[1]], k = keep(((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(x - p[0] - k * dx, y - p[1] - k * dy) < 9; }))?.id || null;
  const cardOf = el => { const c = el.closest?.('.air .card'); return c && [...cards].find(([, v]) => v.el === c)?.[0]; };
  stage.addEventListener('pointermove', e => { if (seek && !trail && !touches.size && e.pointerType === 'mouse') warm(cardOf(e.target) || (e.target.closest('.turns, #globe, .chip') ? null : lineAt(at(e)))); });
  stage.addEventListener('pointermove', e => { // 모형을 가리키면 손 모양으로, 이어진 까닭도
    if (touches.size || e.pointerType !== 'mouse') return;
    const model = e.target.closest('.card, .chip, .name, .turns, #globe') ? null : modelAt(at(e));
    stage.classList.toggle('on-model', !!model);
    if (model && seek && !trail) warm(model.id);
  });
  stage.addEventListener('pointermove', e => { // 줄을 가리키면 그 줄을 조금 진하게
    if (touches.size || e.pointerType !== 'mouse' || !view) return;
    const name = e.target.closest('.name'), w = under(at(e))[1] * H, l = name ? lanes.find(l => l.label === name) : e.target.closest('.card, .chip, .turns, #globe') || at(e)[1] > H ? null : lanes.find(l => w >= l.y && w < l.y + l.h), next = l?.label.textContent || null;
    if (next !== over) { over = next; glow(); }
  });
  stage.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { warm(null); over = null; glow(); } });
  stage.addEventListener('focusin', e => { if (seek && !trail && e.target.matches(':focus-visible')) warm(cardOf(e.target) || null); });

  /* ---------- 손과 마우스 ---------- */
  const touches = new Map();
  let moved = false, shut = false; // 끌었는지, 떠 있던 창을 닫으려고 누른 것인지
  const at = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  // 확대할 때 붙잡을 점. 옆에서 보면 마우스가 하늘의 카드나 모형을 가리키니, 그 사건이 선 바닥을 잡는다. 아무것도 없으면 돌리는 중심
  function grip(e) {
    const [x, y] = at(e);
    if (!deep || tilt < 70) return [x, y];
    const id = cardOf(e.target), it = items.find(i => i.e === (id ? i.e.id === id && i.e : modelAt([x, y])));
    if (it) return spot(Layout.place(it.e.t, real), (it.y + (seats.get(it.e.id)?.f ?? 0.5) * it.rowH) / H);
    return under([x, y]).every(v => v >= 0 && v <= 1) ? [x, y] : axle();
  }
  stage.addEventListener('wheel', e => {
    e.preventDefault();
    if (e.target.closest('#globe')) return;
    stop();
    Bubble.close();
    const unit = e.deltaMode ? 33 : 1;
    if (!deep && at(e)[0] < names && !e.ctrlKey && !e.deltaX) return go(zoom, mid, low + e.deltaY * unit / (H * grow()), true); // 이름 칸에서는 세로로
    if (deep && e.altKey) return spin(tilt + e.deltaY * unit * 0.05, turn);
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return go(zoom, mid + (e.deltaX || e.deltaY) * unit / (W * zoom), low, true);
    hold(grip(e), { z: zoom * Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0025)) });
  }, { passive: false });

  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('.turns, #globe, .knob, .whole, .cut') || (e.button && !(deep && e.button === 2))) return;
    stop();
    if (!touches.size) { moved = false; shut = !!document.querySelector(':popover-open'); }
    const [x, y] = at(e);
    touches.set(e.pointerId, { x, y, x0: x, y0: y, spin: deep && (e.button === 2 || e.ctrlKey) });
  });
  addEventListener('pointermove', e => {
    const p = touches.get(e.pointerId);
    if (!p) return;
    const [x, y] = at(e), other = [...touches].find(([id]) => id !== e.pointerId)?.[1];
    if (!moved && !other && Math.hypot(x - p.x0, y - p.y0) < 6) return; // 살짝 떨린 것은 누르기다
    if (!moved) {
      moved = true;
      stage.classList.add('drag');
      Bubble.close();
    }
    const before = { ...p };
    [p.x, p.y] = [x, y];
    if (!other) {
      if (!p.spin) return hold([before.x, before.y], {}, [x, y]); // 잡은 곳이 손을 따라온다
      pivot = axle();
      spin(tilt + (before.y - y) * 0.25, turn + (before.x - x) * 0.3);
      pivot = axle();
      return;
    }
    const apart = a => Math.max(20, Math.hypot(a.x - other.x, a.y - other.y)), angle = a => Math.atan2(a.y - other.y, a.x - other.x), half = a => [(a.x + other.x) / 2, (a.y + other.y) / 2];
    const twist = Math.atan2(Math.sin(angle(p) - angle(before)), Math.cos(angle(p) - angle(before)));
    hold(half(before), { z: zoom * apart(p) / apart(before), r: deep ? turn + twist * 57.3 : turn }, half(p));
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => {
    touches.delete(e.pointerId);
    if (touches.size) return;
    stage.classList.remove('drag');
    if (pivot) { pivot = null; redraw(); }
  });
  stage.addEventListener('contextmenu', e => { if (deep) e.preventDefault(); });
  // 끌고 나서 손을 뗀 것은 누른 것이 아니다.
  stage.addEventListener('click', e => { if (moved && e.detail) { e.stopPropagation(); e.preventDefault(); } }, true);

  // 카드가 없는 곳을 누르면 그 시대로 간다.
  stage.addEventListener('click', e => {
    if (e.target.closest('.card, .chip, .name, .turns, #globe, .knob, .whole, .cut')) return;
    if (!e.detail) { // 자판
      const era = lanes.flatMap(l => l.eras).find(x => x.el === e.target);
      return era && toEra(era);
    }
    if (shut || !view) return;
    const model = modelAt(at(e));
    if (model) return explain(model);
    const line = seek && !trail && lineAt(at(e));
    if (line) return warm(line);
    const [x, y] = at(e), roof = y < view.roof, [u, w] = under([x, y]), l = roof ? lanes[0] : lanes.find(l => w * H >= l.y && w * H < l.y + l.h);
    if (!l || u < edges()[0] || u > edges()[1] || y > H || (roof && x < names)) return;
    const era = roof ? Layout.eraAt(l.eras, x, onRoof) : Layout.eraAt(l.eras, u * W * zoom, era => [px(era.from), px(era.to)]);
    if (era) toEra(era);
  });
  // 시대에 멈춰 있을 때 왼쪽, 오른쪽 화살표는 앞뒤 시대로
  function toNext(el, way) {
    const l = lanes.find(l => l.el === el.closest('.lane')), next = l.eras[l.eras.findIndex(x => x.el === el) + way];
    if (!next) return;
    const [a, b] = [next.from, next.to].map(px);
    if (b < view.x0 + 20 || a > view.x1 - 20) go(zoom, (a + b) / 2 / (W * zoom), low);
    l.tab.el.tabIndex = -1;
    l.tab = next;
    next.el.hidden = false;
    next.el.tabIndex = 0;
    next.el.focus({ preventScroll: true });
  }

  addEventListener('keydown', e => {
    if (e.key === 'Escape' && !document.querySelector(':popover-open')) return seek ? close() : trail ? Theme.on.end() : picked && unpick();
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!way || e.target === slider || e.target.closest('[popover], .side, #globe, .whole')) return;
    Bubble.close();
    if (deep && e.shiftKey) return leanBy(-way[1] * 10, -way[0] * 15);
    if (way[0] && e.target.matches('.band')) { e.preventDefault(); return toNext(e.target, way[0]); }
    stop();
    go(zoom, mid + way[0] / 4 / zoom, low + way[1] / 6 / grow(), true);
  });
  slider.addEventListener('input', () => { Bubble.close(); glideTo(HT.SCALES[slider.value - 1]); });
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
  // 보던 자리와 접은 상태를 기기에 기억한다.
  function remember() {
    try { localStorage.setItem(VIEW, JSON.stringify({ zoom, mid, low, real, closed, chosen, deep, tilt, turn: turn % 360, ball, order, range, trail: trail && { id: trail.theme.id, at: trail.at } })); } catch { /* 저장이 막힌 브라우저 */ }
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
    all = Table.all(Object.fromEntries(HT.SHEETS.map(n => [n, sheets[n]?.table])));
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
      const extra = '이야기 길'; // 이 장이 없거나 못 읽어도 연표는 그대로 쓴다
      next[extra] = await Sheet.read(extra, table?.[extra], t => Table.themes(t, items).errors.length).catch(() => table?.[extra]);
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
  // 좁은 화면에서는 위쪽에 셋만 두고 나머지는 "더 보기"에
  const narrow = matchMedia('(max-width: 640px)'), stow = () => { for (const id of ['fold', 'everyone', 'real', 'parent']) narrow.matches ? $('extra').append($(id)) : $('rest').before($(id)); };
  narrow.addEventListener('change', stow);
  stow();
  $('extra').addEventListener('click', e => { // 부모 메뉴는 브라우저가 연 뒤에 목록만 거둔다
    const b = e.target.closest('button');
    if (b) setTimeout(() => { $('extra').hidePopover(); if (b.id === 'parent') $('menu').showPopover(); });
  });
  $('drafts').addEventListener('change', build);
  $('again').addEventListener('click', refresh);
  addEventListener('focus', refresh); // 시트를 고치고 연표로 돌아오면 바로 다시 읽는다

  const base = Object.fromEntries(HT.SHEETS.map(n => [n, { table: BASE[n] }]));
  try { use(table || base); } catch { table = null; use(base); } // 저장해 둔 표가 망가졌으면 기본 표로
  refresh();
})();
