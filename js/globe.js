'use strict';
// 오른쪽 위의 작은 지구본. 사건의 자리로 돌아가 그곳의 나라(지금 모양)를 칠하고 점을 찍는다. 언제 보일지는 app.js가 정한다.
(function (root) {
  const RAD = Math.PI / 180, node = typeof module !== 'undefined';
  const unit = (lat, lon) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];

  // 나라 모양(globe-data.js)을 공 위의 점들로 푼다.
  const unpack = countries => Object.entries(countries).flatMap(([code, rings]) => rings.map(r => {
    const points = [];
    for (let i = 0, x = 0, y = 0; i < r.length; i += 2) points.push(unit((y += r[i + 1]) / 10, (x += r[i]) / 10));
    return { code, points };
  }));

  // (lat, lon)을 가운데에 두고 보는 공. 점 → [오른쪽, 위, 앞], 반지름 1. 앞이 0보다 작으면 뒤편이다.
  function look(lat, lon) {
    const [cl, sl, ct, st] = [Math.cos(lon * RAD), Math.sin(lon * RAD), Math.cos(lat * RAD), Math.sin(lat * RAD)];
    return ([x, y, z]) => { const f = x * cl + y * sl; return [y * cl - x * sl, z * ct - f * st, f * ct + z * st]; };
  }

  // 땅 조각을 앞쪽 반에 맞게 자른다. 뒤로 넘어간 점은 둥근 가장자리를 따라 놓는다. 다 뒤에 있으면 null.
  function front(points, see) {
    const p = points.map(see);
    if (!p.some(q => q[2] > 0)) return null;
    return p.flatMap((a, i) => {
      const b = p[(i + 1) % p.length], out = [a[2] > 0 ? [a[0], a[1]] : edge(a)];
      if (a[2] > 0 !== b[2] > 0) { const t = a[2] / (a[2] - b[2]); out.push(edge([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])); }
      return out;
    });
  }
  const edge = ([x, y]) => { const r = Math.hypot(x, y) || 1; return [x / r, y / r]; };

  // 두 자리 사이를 공 위의 가장 짧은 길로 t(0~1)만큼 간 곳 [위도, 경도]
  function between(a, b, t) {
    const [p, q] = [unit(...a), unit(...b)], w = Math.acos(Math.min(1, Math.max(-1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])));
    if (w < 1e-6 || t >= 1) return b;
    const s = Math.sin(w), [x, y, z] = s < 1e-3 ? unit(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) : p.map((v, i) => (v * Math.sin((1 - t) * w) + q[i] * Math.sin(t * w)) / s);
    return [Math.asin(Math.min(1, Math.max(-1, z))) / RAD, Math.atan2(y, x) / RAD];
  }

  // 칠할 나라가 작으면 얼마나 다가가서 볼지(1~5배). 나라가 공의 가운데 부분을 채울 만큼.
  function closer(lands, place) {
    const o = unit(...place.at), far = Math.max(0.004, ...lands.filter(l => place.codes.includes(l.code)).flatMap(l => l.points.map(p => 1 - (p[0] * o[0] + p[1] * o[1] + p[2] * o[2]))));
    return Math.min(5, Math.max(1, 0.45 / Math.sqrt(far * 2)));
  }

  if (node) { module.exports = { unpack, look, front, between, unit, closer }; return; }

  /* ---------- 그리기 ---------- */
  const $ = id => document.getElementById(id), box = $('globe'), canvas = box.querySelector('canvas'), g = canvas.getContext('2d');
  const lines = [-60, -30, 0, 30, 60].map(lat => Array.from({ length: 73 }, (_, i) => unit(lat, i * 5))).concat(Array.from({ length: 12 }, (_, k) => Array.from({ length: 33 }, (_, i) => unit(i * 5 - 80, k * 30))));
  const HOME = [37, 127];
  let lands = null, center = HOME, near = 1, spot = null, frame = 0; // near: 다가간 배율

  function draw() {
    const size = canvas.clientWidth || 168, dpr = Math.min(2, devicePixelRatio || 1), edge = size / 2 - 2, r = edge * near, see = look(...center);
    if (canvas.width !== Math.round(size * dpr)) canvas.width = canvas.height = Math.round(size * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size, size);
    g.translate(size / 2, size / 2);
    const sea = g.createRadialGradient(-edge * 0.35, -edge * 0.4, edge * 0.1, 0, 0, edge);
    sea.addColorStop(0, '#d9efff');
    sea.addColorStop(1, '#8fc1e6');
    const disc = () => { g.beginPath(); g.arc(0, 0, edge, 0, 7); };
    g.save();
    disc();
    g.fillStyle = sea;
    g.fill();
    g.clip();
    g.lineWidth = 0.6;
    g.strokeStyle = '#ffffff88';
    g.beginPath();
    for (const l of lines) { let on = false; for (const q of l) { const [x, y, z] = see(q); if (z > 0) g[on ? 'lineTo' : 'moveTo'](x * r, -y * r); on = z > 0; } }
    g.stroke();
    const marked = new Set(spot?.codes);
    for (const yes of [false, true]) { // 칠할 나라를 나중에 그려 이웃 나라의 선에 덮이지 않게
      g.beginPath();
      for (const { code, points } of lands) if (marked.has(code) === yes) front(points, see)?.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * r, -y * r));
      g.fillStyle = yes ? '#ff9a1f' : '#f4f1e4';
      g.strokeStyle = yes ? '#c65f00' : '#a9b59a';
      g.lineWidth = yes ? 0.8 : 0.6; // 작은 나라도 테두리에 묻히지 않게
      g.fill();
      g.stroke();
    }
    g.restore();
    disc();
    g.strokeStyle = '#5d87a8';
    g.lineWidth = 1.5;
    g.stroke();
    const at = spot && see(unit(...spot.at));
    if (!at || at[2] <= 0) return;
    g.beginPath();
    g.arc(at[0] * r, -at[1] * r, 3, 0, 7);
    g.fillStyle = '#c2162b';
    g.strokeStyle = '#fff';
    g.lineWidth = 1;
    g.fill();
    g.stroke();
  }

  // place: { name, at: [위도, 경도], codes }. null이면 한국을 가운데에 둔 지구본만.
  function show(place) {
    const first = box.hidden, same = JSON.stringify(place) === JSON.stringify(spot);
    lands ||= unpack(COUNTRIES);
    box.hidden = false;
    if (same && !first) return;
    spot = place;
    $('spot').textContent = place ? place.name || '이곳에서 일어났어요' : '사건을 누르면 그곳을 보여 줘요';
    canvas.setAttribute('aria-label', place ? `지구본: ${place.name}` : '지구본');
    cancelAnimationFrame(frame);
    const from = center, to = place?.at || center, k0 = near, k1 = place ? closer(lands, place) : 1, begin = performance.now(), quick = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let odd = false;
    const step = now => {
      const t = quick ? 1 : Math.min(1, Math.max(0, now - begin) / 900);
      center = between(from, to, t * t * (3 - 2 * t));
      near = 1 + (k0 - 1) * (1 - t) ** 2 + (k1 - 1) * t * t; // 물러났다가 다시 다가간다
      if ((odd = !odd) || t === 1) draw(); // 연표도 함께 움직이므로 두 장면에 한 번만 그린다
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }
  setTimeout(() => { lands ||= unpack(COUNTRIES); if (box.hidden) for (let i = 0; i < 3; i++) draw(); }, 1200); // 한가할 때 미리 그려 두어 처음 펼 때 멈칫하지 않게
  addEventListener('resize', () => box.hidden || draw()); // 공의 크기가 달라져도 또렷하게
  root.Globe = { show, hide() { box.hidden = true; cancelAnimationFrame(frame); }, center: () => center };
})(this);
