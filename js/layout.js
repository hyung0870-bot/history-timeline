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
  for (let d = 2; d <= C.NUDGE; d += 2) SHIFTS.push(-d, d);

  /* 한 줄의 사건들이 어느 단계에 어느 층에서 나오는지 정한다.
     결과: Map(사건 id → { level, row, dx }), 끝까지 자리가 없으면 빠진다.
     pins에 든 사건은 별과 점수에 상관없이 앞에서부터 먼저 앉는다(고른 사건은 늘 카드로 보이게).
     배율이 커지면 두 카드 사이는 넓어지기만 하므로, 한번 잡은 자리는 다음 단계에서도 겹치지 않는다. */
  function seat(events, width, rows, real, pins = []) {
    const seats = new Map(), pin = e => (pins.indexOf(e.id) + 1) || pins.length + 1;
    const order = [...events].sort((a, b) => pin(a) - pin(b) || b.score - a.score || a.t - b.t);
    C.SCALES.forEach((scale, i) => {
      const level = i + 1, total = width * scale;
      const taken = Array.from({ length: rows }, () => []);
      for (const e of events) {
        const s = seats.get(e.id);
        if (s) taken[s.row].push(cardX(e, s.dx, total, real));
      }
      for (const e of order) {
        if (seats.has(e.id) || (6 - e.stars > level + 1 && !pins.includes(e.id))) continue; // 빈자리가 있으면 한 단계만 먼저
        for (const dx of SHIFTS) {
          const x = cardX(e, dx, total, real);
          const row = taken.findIndex(xs => xs.every(o => Math.abs(o - x) >= C.SLOT));
          if (row < 0) continue;
          taken[row].push(x);
          seats.set(e.id, { level, row, dx });
          break;
        }
      }
    });
    return seats;
  }

  /* 나올 때가 됐는데 자리가 없는 사건을 같은 줄에서 가장 가까운 카드에 묶는다. 결과: Map(카드의 사건 id → [사건]) */
  function bundle(events, seats, zoom, width, real) {
    const level = levelOf(zoom), total = width * zoom, out = new Map();
    const shown = events.filter(e => seats.get(e.id)?.level <= level).map(e => [e.id, cardX(e, seats.get(e.id).dx, total, real)]);
    for (const e of [...events].sort((a, b) => a.t - b.t)) {
      if (6 - e.stars > level || seats.get(e.id)?.level <= level) continue;
      const x = place(e.t, real) * total;
      const [id] = shown.reduce((a, b) => Math.abs(b[1] - x) < Math.abs(a[1] - x) ? b : a);
      out.set(id, [...(out.get(id) || []), e]);
    }
    return out;
  }

  /* 줄마다 몇 층을 쓸지 정하고 자리를 잡는다. lines: [{ events, base, rowH }], space: 남은 높이.
     높이가 남으면 제때 못 나오는 사건이 많은 줄부터 한 층씩 더한다. 결과: [{ rows, seats }] */
  function share(lines, width, space, real, pins) {
    const sit = (l, rows) => ({ rows, seats: seat(l.events, width, rows, real, pins) });
    const late = (l, o) => l.events.filter(e => !(o.seats.get(e.id)?.level <= 6 - e.stars)).length;
    const out = lines.map(l => sit(l, l.base)), need = lines.map((l, i) => late(l, out[i]));
    for (;;) {
      const i = need.reduce((best, n, i) => n && lines[i].rowH <= space && (best < 0 || n > need[best]) ? i : best, -1);
      if (i < 0) return out;
      space -= lines[i].rowH;
      out[i] = sit(lines[i], out[i].rows + 1);
      need[i] = late(lines[i], out[i]);
    }
  }

  /* '나라' 장의 차례대로 줄을 만든다. 첫 지역(한국사)은 늘 위에 고정한다.
     kind: home(고정) | closed(접은 지역 한 줄) | open(편 지역의 맨 위 줄) | land(나라 줄)
     only(지역, 나라)가 있으면 고른 나라의 줄만 남긴다. 그때는 접지 않는다. */
  function lanesOf(lands, closed, only) {
    const regions = [];
    for (const l of [...lands].sort((a, b) => a.order - b.order)) {
      let r = regions.find(r => r.name === l.region);
      if (!r) regions.push(r = { name: l.region, color: l.color, lands: [] });
      if (l.name !== C.MANY) r.lands.push(l);
    }
    return regions.flatMap((r, i) => {
      const line = (kind, l) => ({ kind, region: r.name, land: l ? l.name : null, name: l ? l.name : r.name, color: (l || r).color });
      if (only) return [
        ...(i && only(r.name, C.MANY) ? [{ ...line('open'), name: `${r.name} ${C.MANY}` }] : []),
        ...r.lands.filter(l => only(r.name, l.name)).map(l => line(i ? 'land' : 'home', l)),
      ];
      if (i === 0) return r.lands.map(l => line('home', l));
      return closed(r.name) ? [line('closed')] : [line('open'), ...r.lands.map(l => line('land', l))];
    });
  }

  // 사건이나 시대가 놓일 줄의 번호. 지금 보일 줄이 없으면 -1.
  function laneFor(lanes, item) {
    const top = lanes.findIndex(l => l.region === item.region);
    if (top < 0) return -1;
    if (lanes[top].kind === 'closed') return (item.stars ? item.stars >= C.MAIN : !item.land) ? top : -1;
    return lanes.findIndex(l => l.region === item.region && (item.land ? l.land === item.land : !l.land || l.kind === 'home'));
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

  const api = { eraAt, time, place, yearAt, strong, starsOf, inside, cardX, levelOf, seat, bundle, share, lanesOf, laneFor };
  if (typeof module !== 'undefined') module.exports = api; else root.Layout = api;
})(this);
