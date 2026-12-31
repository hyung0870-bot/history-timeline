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

  const starsOf = score => score >= 13 ? 5 : score >= 10 ? 4 : score >= 7 ? 3 : score >= 4 ? 2 : 1;

  // 양 끝 카드가 잘리지 않게 가운데 자리를 안쪽으로 민다.
  const inside = (x, size, total) => Math.min(Math.max(x, size / 2), total - size / 2);

  const levelOf = zoom => C.SCALES.reduce((n, s, i) => zoom >= s * 0.9999 ? i + 1 : n, 1);

  // 카드 가운데의 자리. dx는 비켜 앉은 만큼.
  const cardX = (e, dx, total, real) => inside(place(e.t, real) * total + dx, C.SLOT, total);

  const SHIFTS = [0];
  for (let d = 2; d <= C.NUDGE; d += 2) SHIFTS.push(-d, d);

  /* 어느 단계에 어느 층에서 나오는지 정한다. 결과: Map(사건 id → { level, row, dx }), 끝까지 자리가 없으면 빠진다.
     배율이 커지면 두 카드 사이는 넓어지기만 하므로, 한번 잡은 자리는 다음 단계에서도 겹치지 않는다. */
  function seat(events, width, rows, real) {
    const seats = new Map();
    const order = [...events].sort((a, b) => b.score - a.score || a.t - b.t);
    C.SCALES.forEach((scale, i) => {
      const level = i + 1, total = width * scale;
      const taken = C.LANES.map((_, lane) => Array.from({ length: rows[lane] }, () => []));
      for (const e of events) {
        const s = seats.get(e.id);
        if (s) taken[e.lane][s.row].push(cardX(e, s.dx, total, real));
      }
      for (const e of order) {
        if (seats.has(e.id) || 6 - e.stars > level + 1) continue; // 빈자리가 있으면 한 단계만 먼저
        for (const dx of SHIFTS) {
          const x = cardX(e, dx, total, real);
          const row = taken[e.lane].findIndex(xs => xs.every(o => Math.abs(o - x) >= C.SLOT));
          if (row < 0) continue;
          taken[e.lane][row].push(x);
          seats.set(e.id, { level, row, dx });
          break;
        }
      }
    });
    return seats;
  }

  /* 나올 때가 됐는데 자리가 없는 사건을 줄마다 가까운 것끼리 묶는다. 결과: [{ lane, x, events }] */
  function bundle(events, seats, zoom, width, real) {
    const level = levelOf(zoom), total = width * zoom, out = [];
    C.LANES.forEach((_, lane) => {
      const wait = events.filter(e => e.lane === lane && 6 - e.stars <= level && !(seats.get(e.id)?.level <= level));
      let groups = wait.sort((a, b) => a.t - b.t).map(e => ({ lane, x: inside(place(e.t, real) * total, C.CHIP, total), events: [e] }));
      for (let i = 1; i < groups.length;) {
        const [a, b] = [groups[i - 1], groups[i]];
        if (b.x - a.x >= C.CHIP) { i++; continue; }
        const n = a.events.length, m = b.events.length;
        groups.splice(i - 1, 2, { lane, x: (a.x * n + b.x * m) / (n + m), events: [...a.events, ...b.events] });
        i = Math.max(1, i - 1); // 합치며 왼쪽으로 옮겨져 앞 묶음과 닿을 수 있다
      }
      out.push(...groups);
    });
    return out;
  }

  const api = { time, place, starsOf, inside, cardX, levelOf, seat, bundle };
  if (typeof module !== 'undefined') module.exports = api; else root.Layout = api;
})(this);
