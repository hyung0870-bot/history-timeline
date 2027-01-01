'use strict';
// 배치 계산. 화면을 건드리지 않는 순수 함수만 둔다. test/layout.test.js가 확인한다.
(function (root) {
  const C = typeof module !== 'undefined' ? require('./config.js') : HT;

  // 0년이 없으므로 기원전 1년(-1) 바로 다음이 1년(0)이 되게 옮긴다.
  const time = (year, md) => (year > 0 ? year - 1 : year) + (md ? (md[0] - 1) / 12 + (md[1] - 1) / 366 : 0);
  const KNOTS = C.KNOTS.map(([y, p]) => [time(y), p / 100]);

  // 시각을 0~1 자리로. real이면 진짜 길이(고르게).
  function place(t, real) {
    const [a, z] = [KNOTS[0], KNOTS[KNOTS.length - 1]];
    const x = Math.min(Math.max(t, a[0]), z[0]);
    if (real) return (x - a[0]) / (z[0] - a[0]);
    const i = Math.max(1, KNOTS.findIndex(k => x <= k[0]));
    const [[t0, p0], [t1, p1]] = [KNOTS[i - 1], KNOTS[i]];
    return p0 + (p1 - p0) * (x - t0) / (t1 - t0);
  }

  // 0~1 자리에 있는 연도(눈금 비율 기준)
  function yearAt(p) {
    const x = Math.min(Math.max(p, 0), 1), i = Math.max(1, KNOTS.findIndex(k => x <= k[1]));
    const [[t0, p0], [t1, p1]] = [KNOTS[i - 1], KNOTS[i]];
    const y = Math.floor(t0 + (t1 - t0) * (x - p0) / (p1 - p0) + 1e-6);
    return y < 0 ? y : y + 1;
  }

  // 0~1 자리에 있는 해. 시간 범위의 선을 끌 때 쓴다
  const yearAtPlace = (p, real) => { if (!real) return yearAt(p); const [a, z] = [KNOTS[0][0], KNOTS[KNOTS.length - 1][0]], y = Math.floor(a + (z - a) * Math.min(Math.max(p, 0), 1) + 1e-6); return y < 0 ? y : y + 1; };

  // 시트의 색이 옅어도 흰 글자가 읽히게 어둡게 한다.
  function strong(hex) {
    let c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const light = () => c.map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    while (1.05 / (light() + 0.05) < 5.5) c = c.map(v => v * 0.94);
    return `rgb(${c.map(Math.round)})`;
  }

  const starsOf = score => score >= 13 ? 5 : score >= 10 ? 4 : score >= 7 ? 3 : score >= 4 ? 2 : 1;

  // 양 끝 카드가 잘리지 않게 가운데 자리를 안쪽으로 민다.
  const inside = (x, size, total) => Math.min(Math.max(x, size / 2), total - size / 2);

  const levelOf = zoom => C.SCALES.reduce((n, s, i) => zoom >= s * 0.9999 ? i + 1 : n, 1);

  // 카드 가운데의 자리. dx는 비켜 앉은 만큼.
  const cardX = (e, dx, total, real) => inside(place(e.t, real) * total + dx, C.SLOT, total);

  const SHIFTS = [0];
  for (let d = 6; d <= C.NUDGE; d += 6) SHIFTS.push(-d, d);

  /* 연표 전체를 볼 때(1배)의 줄 높이. 모두 더하면 H이고, 맨 윗줄은 카드 한 장(first)이 들어가게 한다.
     counts(테마를 따라갈 때 줄마다의 사건 수)가 있으면 사건이 많은 줄이 높고, 없는 줄은 이름만 보이게 얇다. 그때 first는 줄마다의 가장 높은 카드다.
     unit은 나라 줄 하나의 높이(1배일 때)이고, 모형과 기둥의 크기를 이것으로 잰다.
     most는 세로로 커지는 한도: 그보다 더 다가가면 줄이 다섯 개쯤 보이는 높이에서 멈추고 연도만 넓어진다. */
  function rows(lanes, H, first, counts) {
    if (counts) {
      const all = counts.reduce((a, b) => a + b, 0), thin = Math.min(30, H / lanes.length), least = Math.min(72, H / lanes.length);
      const low = counts.map((n, i) => n ? i ? least : Math.min(first[0], H / 2) : thin), below = low.slice(1).reduce((a, b) => a + b, 0), rest = Math.max(0, H - low[0] - below), fit = Math.min(1, (H - low[0]) / (below || 1)); // 모자라면 맨 윗줄은 두고(카드 한 장이 들어가야 한다) 나머지를 줄인다
      const high = low.map((h, i) => h * (i ? fit : 1) + rest * counts[i] / (all || 1));
      const parts = high.map((h, i) => high.slice(1, i + 1).reduce((a, b) => a + b, 0) / (H - high[0] || 1)); // 맨 윗줄을 뺀 나머지에서 그 줄의 아래 끝이 놓이는 비율
      const head = Math.max(high[0], Math.min(H / 2, Math.max(...parts.map((p, i) => i && counts[i] && p < 1 ? (first[i] - p * H) / (1 - p) : 0)))), squeeze = (H - head) / (H - high[0] || 1); // 어느 줄의 카드도 화면 위로 잘리지 않게
      let y = 0;
      return { rows: high.map((h, i) => { h = i ? h * squeeze : head; y += h; return { y: y - h, h }; }), most: 1, unit: Math.min(45, Math.max(25, H * 0.06)) };
    }
    const share = l => l.kind === 'home' ? 2 : l.kind === 'closed' ? 1.5 : 1, sum = list => list.reduce((n, l) => n + share(l), 0);
    const top = lanes.length > 1 ? Math.min(H / 2, Math.max(first, H * share(lanes[0]) / sum(lanes))) : H, even = (H - top) / (sum(lanes.slice(1)) || 1);
    const long = lanes.slice(1).filter(l => l.size?.[1] >= even * share(l)), rest = (H - top - long.reduce((n, l) => n + l.size[1] + 1, 0)) / (sum(lanes.slice(1).filter(l => !long.includes(l))) || 1), fits = long.length && rest >= 20, unit = fits ? rest : even; // 두 줄 이름이 줄보다 조금 높으면 그 줄만 이름이 들어가게 높인다
    let y = 0;
    const out = lanes.map((l, i) => { const h = i ? fits && long.includes(l) ? l.size[1] + 1 : unit * share(l) : top, row = { y, h }; y += h; return row; });
    return { rows: out, most: Math.min(9, Math.max(2.5, H / 5 / (unit || H))), unit: unit || H / 8 };
  }
  const grow = (zoom, most) => Math.min(zoom, most);
  // 평면에서 모형이 서는 높이. 줄이 커지는 만큼만 커져서, 한번 잡은 자리가 겹치지 않는다
  const stand = (it, v) => (it.stand || 0) * v;

  /* 어느 배율에서 어느 카드가 나올지 한꺼번에 정한다. items: [{ e, h: 카드 높이, y, rowH: 1배일 때 줄의 자리와 높이 }]
     결과: Map(사건 id → { zoom: 나오는 배율, f: 줄 안의 세로 자리 0~1(꼭지), dx: 비켜 앉은 만큼 }). 끝까지 자리가 없으면 빠진다.
     pins에 든 사건은 별과 점수에 상관없이 앞에서부터 먼저 앉는다(고른 사건은 늘 카드로 보이게).
     다가갈수록 두 카드 사이는 넓어지기만 하므로, 한번 잡은 자리는 더 다가가도 겹치지 않는다. */
  function spread(items, W, most, real, pins = []) {
    const seats = new Map(), pin = e => (pins.indexOf(e.id) + 1) || pins.length + 1;
    const order = [...items].sort((a, b) => !!a.extra - !!b.extra || pin(a.e) - pin(b.e) || b.e.stars - a.e.stars || b.e.score - a.e.score || a.e.t - b.e.t);
    for (const zoom of C.STEPS) {
      const v = grow(zoom, most), total = W * zoom, level = levelOf(zoom);
      const box = (it, f, dx) => ({ x: cardX(it.e, dx, total, real), y: (it.y + f * it.rowH) * v, h: it.h + stand(it, v) + C.POINT + 2 });
      const taken = order.filter(it => seats.has(it.e.id)).map(it => { const s = seats.get(it.e.id); return box(it, s.f, s.dx); });
      for (const it of order) {
        if (seats.has(it.e.id) || (6 - it.e.stars > level + 1 && !pins.includes(it.e.id))) continue; // 빈자리가 있으면 한 단계만 먼저
        const room = it.rowH * v, need = it.h + stand(it, v) + C.POINT + 2, tips = [];
        for (let y = room - 3; y - need >= C.STRIP; y -= need / 2) tips.push(y / room); // 줄이 넉넉하면 시대 이름 아래에 층층이
        if (tips.length) tips.push((C.STRIP + need) / room); // 아랫줄의 카드가 올라와 있으면 그 위로
        else tips.push(...need <= room ? [need / room] : [], 0.8, 0.4, (room - 3) / room); // 좁으면 꼭지만 제 줄에 닿고 카드는 윗줄 위로 겹친다
        seek: for (const f of tips) for (const dx of SHIFTS) {
          const b = box(it, f, dx);
          if (b.y < b.h - 2 || taken.some(o => Math.abs(o.x - b.x) < C.SLOT && o.y - o.h < b.y && b.y - b.h < o.y)) continue;
          taken.push(b);
          seats.set(it.e.id, { zoom, f, dx });
          break seek;
        }
      }
    }
    return seats;
  }

  /* 3D에서 모형과 카드가 설 자리. 모형은 제 해와 줄에 서고, 이웃과 겹치면 줄 안에서 비켜 서거나 다가갈 때까지 구슬로 둔다. 카드는 모두 같은 높이에 떠서, 바닥 위의 거리로만 고른다.
     배율의 단계마다 중요한 사건부터 한 번만 정한다. 다가갈수록 사이가 넓어지기만 하므로, 한번 정한 것은 더 다가가도 바뀌지 않는다. 보는 곳, 각도, 고른 사건은 쓰지 않는다.
     unit: 나라 줄의 높이(1배), fit: 판을 보는 배율, first: 먼저 세울 사건 번호(테마).
     결과: Map(사건 id → { f: 줄 안의 자리 0~1, model: 구슬이 모형이 되는 배율, zoom: 카드가 나오는 배율 }) */
  const LOW = [0.5, 0.7]; // 3D는 1배보다 더 물러날 수 있다
  function stands(items, { W, most, real, unit, fit, first = [] }) {
    const turn = e => (first.indexOf(e.id) + 1) || first.length + 1, steps = [...LOW, ...C.STEPS], out = new Map(items.map(it => [it.e.id, { f: 0.5, model: Infinity, zoom: Infinity }]));
    const order = items.filter(it => !it.extra).sort((a, b) => turn(a.e) - turn(b.e) || b.e.stars - a.e.stars || b.e.score - a.e.score || a.e.t - b.e.t), early = (it, level) => 6 - it.e.stars <= level + 1 || first.includes(it.e.id);
    for (const key of ['model', 'zoom']) for (const zoom of steps) {
      const v = grow(zoom, most), level = levelOf(zoom), r = unit * C.MODEL / 2 * v, put = [], at = (it, f) => [place(it.e.t, real) * W * zoom, (it.y + f * it.rowH) * v], wide = (C.SLOT + 4) / fit / 0.95;
      if (key === 'model' && 2 * r * fit < C.TINY) continue;
      for (const it of order) if (out.get(it.e.id)[key] <= zoom) put.push(at(it, out.get(it.e.id).f));
      for (const it of order) {
        const s = out.get(it.e.id);
        if (s[key] <= zoom || !early(it, level) || (key === 'model' && !it.model)) continue;
        const half = r / (it.rowH * v), fs = key === 'zoom' ? [s.f] : [0, -1, 1, -2, 2].map(n => half < 0.5 ? Math.min(1 - half, Math.max(half, 0.5 + n * half)) : 0.5);
        const f = fs.find(f => { const [x, y] = at(it, f); return !put.some(p => key === 'model' ? Math.hypot(p[0] - x, p[1] - y) < r * 1.85 : Math.abs(p[0] - x) < wide && Math.abs(p[1] - y) < wide); });
        if (f === undefined) continue;
        put.push(at(it, f));
        Object.assign(s, { f, [key]: zoom });
      }
    }
    return out;
  }

  /* 나올 때가 됐는데 자리가 없는 사건을 가장 가까운 카드에 묶는다. 같은 줄의 카드를 먼저 본다. 결과: Map(카드의 사건 id → [사건]) */
  function bundle(items, seats, zoom, W, most, real, pins = []) {
    const level = levelOf(zoom), v = grow(zoom, most), out = new Map(), on = it => seats.get(it.e.id)?.zoom <= zoom * 1.0001;
    const at = it => [place(it.e.t, real) * W * zoom, (it.y + it.rowH / 2) * v], shown = items.filter(on).map(it => [it, at(it)]);
    for (const it of [...items].sort((a, b) => a.e.t - b.e.t)) {
      if ((6 - it.e.stars > level && !pins.includes(it.e.id)) || on(it) || !shown.length) continue;
      const [x, y] = at(it), far = ([o, [a, b]]) => Math.abs(a - x) + Math.abs(b - y) + (o.y === it.y ? 0 : 400);
      const [{ e: { id } }] = shown.reduce((a, b) => far(b) < far(a) ? b : a);
      out.set(id, [...(out.get(id) || []), it.e]);
    }
    return out;
  }

  /* 줄의 차례. 처음은 '나라' 장의 순서이고, 사용자가 바꾼 것(saved)이 있으면 그것을 따른다.
     열쇠는 '유럽'(지역 묶음)과 '유럽/영국'(나라). 제 지역 뒤, 다음 지역 앞에 있는 나라는 묶음에 들고(own), 다른 데로 옮긴 나라는 따로 선다.
     첫 지역(한국사)은 늘 맨 위라 여기에 없다. 시트에 새로 생긴 나라는 제 지역의 처음 자리에 들어가고, 없어진 나라는 빠진다. */
  function orderOf(lands, saved) {
    const sorted = [...lands].sort((a, b) => a.order - b.order), home = sorted[0]?.region, regions = [...new Set(sorted.map(l => l.region))].filter(r => r !== home);
    const first = regions.flatMap(r => [r, ...sorted.filter(l => l.region === r && l.name !== C.MANY).map(l => `${r}/${l.name}`)]);
    let keys = first;
    if (Array.isArray(saved)) {
      keys = [...new Set(saved)].filter(k => first.includes(k));
      for (const k of first) if (!keys.includes(k)) {
        const region = k.split('/')[0], i = first.indexOf(k);
        if (k === region) { const all = first.filter(x => x.startsWith(k + '/') && keys.includes(x)).map(x => keys.indexOf(x)); keys.splice(all.length ? Math.min(...all) : keys.length, 0, k); continue; }
        let at = keys.indexOf(region); // 시트에서 바로 앞인 형제 뒤에. 그 형제가 옮겨졌으면 더 앞의 형제나 묶음 뒤에
        for (let j = i - 1; first[j] !== region; j--) if (ownIn(keys, first[j])) { at = keys.indexOf(first[j]); break; }
        keys.splice(at + 1, 0, k);
      }
    }
    return keys.map(key => { const [region, land = null] = key.split('/'); return { key, region, land, own: !!land && ownIn(keys, key) }; });
  }
  const ownIn = (keys, key) => { const i = keys.indexOf(key); return i >= 0 && keys.slice(0, i).findLast(k => !k.includes('/')) === key.split('/')[0]; };
  // 어디 앞에 놓을 수 있는지. 지역 묶음은 다른 묶음의 한가운데에 놓지 못한다
  const canDrop = (list, key, i) => key.includes('/') || i >= list.length || !list[i].own;
  // key를 list의 i번째 앞으로 옮긴 새 차례(열쇠들). 지역은 제 묶음의 나라까지 함께 옮긴다
  function moveTo(list, key, i) {
    const moving = list.filter(x => x.key === key || (!key.includes('/') && x.region === key && x.own)).map(x => x.key), keep = k => !moving.includes(k);
    return [...list.slice(0, i).map(x => x.key).filter(keep), ...moving, ...list.slice(i).map(x => x.key).filter(keep)];
  }

  /* 차례대로 줄을 만든다. 첫 지역(한국사)은 늘 위에 고정한다.
     kind: home(고정) | closed(접은 지역 한 줄) | open(편 지역의 맨 위 줄) | land(나라 줄)
     only(지역, 나라)가 있으면 고른 나라의 줄만 남긴다. 그때는 접지 않는다. saved: 사용자가 바꾼 차례(orderOf) */
  function lanesOf(lands, closed, only, saved) {
    const sorted = [...lands].sort((a, b) => a.order - b.order), home = sorted[0]?.region;
    const line = (kind, region, l) => ({ kind, region, land: l ? l.name : null, name: l ? l.name : region, color: (l || sorted.find(x => x.region === region)).color });
    const top = sorted.filter(l => l.region === home && l.name !== C.MANY && (!only || only(home, l.name))).map(l => line('home', home, l));
    return [...top, ...orderOf(lands, saved).flatMap(({ region, land, own }) => {
      if (!land) return only ? only(region, C.MANY) ? [{ ...line('open', region), name: `${region} ${C.MANY}` }] : [] : [line(closed(region) ? 'closed' : 'open', region)];
      if (only ? !only(region, land) : own && closed(region)) return [];
      return [line('land', region, lands.find(l => l.region === region && l.name === land))];
    })];
  }

  // 3D의 기둥 높이(나라 줄의 높이가 1). 세계에 큰 영향을 준 일일수록 높다
  const pillar = ({ world }) => C.PILLAR.low + (C.PILLAR.high - C.PILLAR.low) * Math.min(1, world / C.PILLAR.top);

  // 사건이나 시대가 놓일 줄의 번호. 지금 보일 줄이 없으면 -1.
  function laneFor(lanes, item) {
    const mine = item.land ? lanes.findIndex(l => l.region === item.region && l.land === item.land) : -1;
    if (mine >= 0) return mine;
    const top = lanes.findIndex(l => l.region === item.region && (!l.land || l.kind === 'home'));
    if (top < 0) return -1;
    if (lanes[top].kind === 'closed') return (item.stars ? item.stars >= C.MAIN : !item.land) ? top : -1;
    return item.land ? -1 : top;
  }

  /* 한 줄의 시대(eras) 가운데 x(px)를 눌렀을 때의 것. spanOf(시대)는 [왼쪽, 오른쪽] px.
     손가락보다 좁은 띠도 눌러지게 44px로 넓혀 보고, 겹치면 좁은 띠를 먼저 고른다. */
  function eraAt(eras, x, spanOf) {
    const near = eras.map(era => {
      const [a, b] = spanOf(era), c = (a + b) / 2, w = Math.max(44, b - a);
      return { era, w, off: Math.abs(x - c) };
    }).filter(n => n.off <= n.w / 2);
    return near.sort((a, b) => a.w - b.w || a.off - b.off)[0]?.era;
  }

  const api = { eraAt, time, place, yearAt, yearAtPlace, strong, starsOf, inside, cardX, levelOf, rows, grow, stand, spread, stands, bundle, orderOf, canDrop, moveTo, lanesOf, laneFor, pillar };
  if (typeof module !== 'undefined') module.exports = api; else root.Layout = api;
})(this);
