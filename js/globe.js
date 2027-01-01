'use strict';
// 오른쪽 위의 작은 지구본. 사건의 자리로 돌아가 그곳의 나라(지금 모양)를 칠하고 점을 찍는다. 끌면 돌고, 누르면 커진다. 언제 보일지는 app.js가 정한다.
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

  // 땅의 점 p가 공 위의 [x, y](반지름 1)에 오게 하는 가운데 [위도, 경도]. 북쪽은 늘 위이고 극 가까이에서 멈춘다.
  const POLE = 80, clip = (v, a, b) => Math.min(Math.max(v, a), b);
  function grab(p, [x, y]) {
    const flat = Math.hypot(p[0], p[1]) || 1e-9, side = Math.asin(clip(x / flat, -0.98, 0.98)), f = flat * Math.cos(side), R = Math.hypot(p[2], f) || 1e-9;
    const lat = (Math.atan2(p[2], f) - Math.asin(clip(y / R, -1, 1))) / RAD;
    return [clip(lat, -POLE, POLE), wrap((Math.atan2(p[1], p[0]) - side) / RAD)];
  }
  const wrap = lon => ((lon + 540) % 360 + 360) % 360 - 180;
  // 공 위의 [x, y] 아래에 있는 땅의 점. 공 밖이면 가장자리로 당긴다
  function touch([lat, lon], [x, y]) {
    const r = Math.hypot(x, y), k = r > 0.97 ? 0.97 / r : 1, [a, b] = [x * k, y * k], c = Math.sqrt(1 - a * a - b * b), [cl, sl, ct, st] = [Math.cos(lon * RAD), Math.sin(lon * RAD), Math.cos(lat * RAD), Math.sin(lat * RAD)], f = c * ct - b * st;
    return [f * cl - a * sl, f * sl + a * cl, b * ct + c * st];
  }

  /* 적을 나라 이름을 고른다: 사건의 나라, 이어진 사건의 나라(kin), 이웃 나라, 큰 나라 차례로, 서로 겹치지 않게 most개까지.
     이름은 땅에 찍힌 것처럼 그 자리의 동쪽과 북쪽을 따라 눕는다. 가장자리에서 납작해지면 흐려지다 사라진다.
     사건의 나라 이름은 점을 덮지 않게 위아래로 조금 비키되, 어느 나라가 북쪽인지는 뒤바뀌지 않는다.
     r: 공의 반지름(px), edge: 보이는 반지름, wide(글자) → 너비. 결과: [{ name, m: 변환, clear: 0~1, box }] */
  function labels({ names, center, spot, r, edge, size, most, wide, lands = [] }) {
    const see = look(...center), marked = new Set(spot?.codes), kin = new Set(spot?.kin), o = unit(...(spot?.at || center)), out = [], d = spot && see(o), dot = d && d[2] > 0 && [d[0] * r, -d[1] * r];
    const list = Object.entries(names).map(([code, [name, lat, lon, rank]]) => {
      const p = unit(lat, lon), away = Math.acos(clip(p[0] * o[0] + p[1] * o[1] + p[2] * o[2], -1, 1)) / RAD;
      return { code, name, p, lat, lon, rank, order: marked.has(code) ? 0 : kin.has(code) ? rank * 0.7 + away / 60 : spot && rank === 1 && away < 60 ? 1.5 + away / 40 : spot && away < 28 ? 1 + rank * 0.5 + away / 28 : 3 + rank * 2 };
    }).sort((a, b) => a.order - b.order);
    // 나라의 가운데가 공 밖이거나 다른 이름이 있으면, 가운데에서 보이는 쪽으로 오며 아직 그 나라 땅인 자리들
    const along = (code, lat, lon) => {
      const parts = lands.filter(l => l.code === code).map(l => front(l.points, see)).filter(Boolean), on = (x, y) => parts.some(q => q.reduce((c, [x1, y1], i) => { const [x2, y2] = q[(i + 1) % q.length]; return (y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1 ? !c : c; }, false));
      return [0.15, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8].map(t => between([lat, lon], center, t)).filter(q => { const [x, y, z] = see(unit(...q)); return z > 0.3 && Math.hypot(x, y) * r < edge && on(x, y); });
    };
    for (const { code, name, p: p0, lat: lat0, lon: lon0, rank } of list) {
      if (out.length >= most) break;
      const shows = p => { const [x, y, z] = see(p); return z >= 0.3 && Math.hypot(x, y) * r <= edge - size / 2; };
      for (const [lat, lon] of [[lat0, lon0], ...see(p0)[2] > -0.5 && (rank === 1 || kin.has(code) || marked.has(code)) ? along(code, lat0, lon0) : []]) {
        const p = unit(lat, lon), [x, y, z] = see(p), at = [x * r, -y * r];
        if (!shows(p) || out.some(o => o.code === code)) continue;
        const e = see([-Math.sin(lon * RAD), Math.cos(lon * RAD), 0]), n = see([-Math.sin(lat * RAD) * Math.cos(lon * RAD), -Math.sin(lat * RAD) * Math.sin(lon * RAD), Math.cos(lat * RAD)]);
        const w = wide(name) / 2 + 2, h = size / 2;
        for (const by of marked.has(code) || kin.has(code) ? [0, -14, 14, -28, 28] : [0]) {
          const m = [e[0], -e[1], -n[0], n[1], at[0] - n[0] * by, at[1] + n[1] * by], ends = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([a, b]) => [m[0] * a + m[2] * b + m[4], m[1] * a + m[3] * b + m[5]]);
          const box = [0, 1].map(i => Math.min(...ends.map(q => q[i]))).concat([0, 1].map(i => Math.max(...ends.map(q => q[i])))), over = ([l, t, r, b]) => l < box[2] && box[0] < r && t < box[3] && box[1] < b;
          if (ends.some(q => Math.hypot(...q) > edge) || out.some(o => over(o.box) || (o.at[1] - at[1]) * (o.m[5] - m[5]) < 0 && marked.has(o.code) && marked.has(code)) || (dot && over([dot[0] - 3, dot[1] - 3, dot[0] + 3, dot[1] + 3]))) continue;
          out.push({ code, name, m, clear: clip((z - 0.3) / 0.2, 0, 1), box, at });
          break;
        }
      }
    }
    return out;
  }

  if (node) { module.exports = { grab, touch, labels, unpack, look, front, between, unit, closer }; return; }

  /* ---------- 그리기 ---------- */
  const $ = id => document.getElementById(id), box = $('globe'), canvas = box.querySelector('canvas'), g = canvas.getContext('2d');
  const lines = [-60, -30, 0, 30, 60].map(lat => Array.from({ length: 73 }, (_, i) => unit(lat, i * 5))).concat(Array.from({ length: 12 }, (_, k) => Array.from({ length: 33 }, (_, i) => unit(i * 5 - 80, k * 30))));
  const HOME = [37, 127];
  let lands = null, center = HOME, near = 1, spot = null, frame = 0, big = false, strayed = false, turning = false, told = []; // near: 다가간 배율, big: 크게 보기, strayed: 손으로 돌려 사건 자리를 벗어남, turning: 사건 자리로 가는 중, told: 적힌 이름
  const on = { size() {} }; // app.js가 채운다: 지구본의 크기가 바뀌었다
  const MOST = 8;

  function draw() {
    const size = canvas.clientWidth || 168, dpr = Math.min(2, devicePixelRatio || 1), edge = size / 2 - 2, r = edge * near, see = look(...center);
    if (canvas.width !== Math.round(size * dpr)) canvas.width = canvas.height = Math.round(size * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size, size);
    g.translate(size / 2, size / 2);
    const sea = g.createRadialGradient(-edge * 0.35, -edge * 0.4, edge * 0.1, 0, 0, edge);
    sea.addColorStop(0, '#ebf1f5');
    sea.addColorStop(1, '#cfdce6');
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
      g.fillStyle = yes ? '#e0934a' : '#f6f2e9';
      g.strokeStyle = yes ? '#b8682a' : '#c4bda9';
      g.lineWidth = yes ? 0.8 : 0.6; // 작은 나라도 테두리에 묻히지 않게
      g.fill();
      g.stroke();
    }
    g.restore();
    disc();
    g.strokeStyle = '#b4c4d0';
    g.lineWidth = 1;
    g.stroke();
    const at = spot && see(unit(...spot.at)), base = g.getTransform();
    const px = 14, face = getComputedStyle(box).fontFamily;
    g.font = `500 ${px}px ${face}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    told = labels({ names: COUNTRY_NAMES, center, spot, r, edge, size: px, most: size < 260 ? 5 : 40, lands, wide: s => g.measureText(s).width });
    const dot = at && at[2] > 0 ? [at[0] * r, -at[1] * r] : null;
    for (const { name, m, clear } of told) {
      g.setTransform(base);
      g.transform(...m);
      g.globalAlpha = clear;
      g.strokeStyle = '#ffffffd9';
      g.lineWidth = 3;
      g.strokeText(name, 0, 0);
      g.fillStyle = '#3f4655';
      g.fillText(name, 0, 0);
    }
    g.setTransform(base);
    g.globalAlpha = 1;
    if (!dot) return;
    g.beginPath();
    g.arc(at[0] * r, -at[1] * r, 3, 0, 7);
    g.fillStyle = '#2f55a4';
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
    stray(false);
    $('spot').textContent = place ? place.name || '이곳에서 일어났어요' : '사건을 누르면 그곳을 보여 줘요';
    canvas.setAttribute('aria-label', `지구본${place ? `: ${place.name}` : ''}. 화살표로 돌리고 엔터로 크게 봐요`);
    turn();
  }
  // 사건의 자리로 돌아간다
  function turn() {
    const place = spot;
    turning = true;
    cancelAnimationFrame(frame);
    const from = center, to = place?.at || center, k0 = near, k1 = place ? closer(lands, place) : 1, begin = performance.now(), quick = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let odd = false;
    const step = now => {
      const t = quick ? 1 : Math.min(1, Math.max(0, now - begin) / 900);
      center = between(from, to, t * t * (3 - 2 * t));
      near = 1 + (k0 - 1) * (1 - t) ** 2 + (k1 - 1) * t * t; // 물러났다가 다시 다가간다
      if ((odd = !odd) || t === 1) draw(); // 연표도 함께 움직이므로 두 장면에 한 번만 그린다
      if (t < 1) frame = requestAnimationFrame(step); else turning = false;
    };
    frame = requestAnimationFrame(step);
  }
  setTimeout(() => { lands ||= unpack(COUNTRIES); if (box.hidden) for (let i = 0; i < 3; i++) draw(); }, 1200); // 한가할 때 미리 그려 두어 처음 펼 때 멈칫하지 않게

  /* ---------- 손으로 돌리기 ---------- */
  function stray(yes) { strayed = yes; $('home').hidden = !yes || !spot; box.classList.toggle('strayed', !$('home').hidden); } // 돌아가는 단추가 설명 글의 자리에 나온다
  function move(to, k = near) { turning = false; center = to; near = clip(k, 1, MOST); stray(true); cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); }
  function grow(yes) {
    if (big === yes) return;
    big = yes;
    box.classList.toggle('big', big);
    on.size();
    draw();
  }
  const touches = new Map(), where = e => { const r = canvas.getBoundingClientRect(), k = (r.width / 2 - 2) * near; return [(e.clientX - r.left - r.width / 2) / k, -(e.clientY - r.top - r.height / 2) / k]; };
  let held = null, slid = false, apart = 0, pace = [0, 0], last = 0;
  canvas.addEventListener('pointerdown', e => {
    if (e.button) return;
    e.preventDefault();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    cancelAnimationFrame(frame);
    if (!touches.size) { slid = false; pace = [0, 0]; }
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY, e });
    held = touch(center, where(e));
    apart = 0;
  });
  canvas.addEventListener('pointermove', e => {
    const p = touches.get(e.pointerId);
    if (!p) return;
    if (!slid && touches.size === 1 && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 5) return;
    slid = true;
    p.e = e;
    if (touches.size > 1) { // 두 손가락: 벌어진 만큼 다가간다
      const [a, b] = [...touches.values()].map(t => t.e), d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (apart) move(center, near * d / apart);
      apart = d;
      return;
    }
    const was = center, now = performance.now(), ms = Math.max(8, now - last);
    move(grab(held, where(e)));
    pace = [(center[0] - was[0]) / ms, wrap(center[1] - was[1]) / ms];
    last = now;
  });
  const drop = e => {
    if (!touches.delete(e.pointerId)) return;
    if (touches.size) { held = touch(center, where([...touches.values()][0].e)); apart = 0; return; }
    if (!slid) { if (turning) turn(); if (e.type === 'pointerup') grow(!big); return; } // 사건 자리로 가던 길이면 마저 간다
    if (performance.now() - last > 60 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let [a, b] = pace.map(v => clip(v, -0.25, 0.25)), t0 = performance.now(); // 놓으면 살짝 더 돌다 멈춘다
    const step = now => {
      const ms = Math.min(40, Math.max(0, now - t0)), slow = Math.exp(-ms / 220);
      t0 = now;
      center = [clip(center[0] + a * ms, -POLE, POLE), wrap(center[1] + b * ms)];
      [a, b] = [a * slow, b * slow];
      draw();
      if (Math.hypot(a, b) > 0.004) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, drop);
  canvas.addEventListener('wheel', e => { e.preventDefault(); move(center, near * Math.exp(-e.deltaY * (e.deltaMode ? 33 : 1) * (e.ctrlKey ? 0.01 : 0.0025))); }, { passive: false });
  canvas.addEventListener('keydown', e => {
    const way = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [1, 0], ArrowDown: [-1, 0] }[e.key], zoom = { '+': 1.3, '=': 1.3, '-': 1 / 1.3 }[e.key];
    if (e.key === 'Enter' || e.key === ' ') grow(!big);
    else if (way) move([clip(center[0] + way[0] * 12 / near, -POLE, POLE), wrap(center[1] + way[1] * 12 / near)]);
    else if (zoom) move(center, near * zoom);
    else return;
    e.preventDefault();
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && big && !box.hidden) { e.stopImmediatePropagation(); grow(false); } }, true);
  addEventListener('click', e => { if (big && !e.target.closest('#globe')) grow(false); }); // 바깥을 누르면 작아진다
  $('home').addEventListener('click', () => { stray(false); turn(); canvas.focus({ preventScroll: true }); });
  addEventListener('resize', () => box.hidden || draw()); // 공의 크기가 달라져도 또렷하게
  root.Globe = { show, on, hide() { if (box.hidden) return; big = false; box.classList.remove('big'); box.hidden = true; cancelAnimationFrame(frame); }, center: () => center, names: () => told, near: () => near };
})(this);
