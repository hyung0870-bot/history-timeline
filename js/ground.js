'use strict';
// 바닥에 그리는 것: 나라 사이의 선, 시대가 바뀌는 금, 연도를 따라가는 줄, 시대 이름. 글은 판에 찍힌 것처럼 판과 함께 돌고 눕는다.
const Ground = (() => {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d'), sizes = new Map(), prints = new Map();
  canvas.className = 'ground';
  canvas.setAttribute('aria-hidden', 'true');
  let w = 0, h = 0, dpr = 1, face = '';

  function size(x, y) {
    [w, h, dpr] = [x, y, devicePixelRatio || 1];
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const now = getComputedStyle(document.body).fontFamily;
    if (now !== face) { face = now; sizes.clear(); }
    prints.clear();
  }
  // 글자 크기가 1일 때의 너비
  function wide(text) {
    if (!sizes.has(text)) { g.font = `100px ${face}`; sizes.set(text, g.measureText(text).width / 100); }
    return sizes.get(text);
  }
  // 글을 한 번 그려 둔 그림. 움직일 때마다 글자를 새로 그리면 느린 폰에서 끊긴다. 크기는 두 배씩만 늘려 몇 장만 둔다
  function print(land, text, px) {
    const size = 2 ** Math.ceil(Math.log2(Math.max(px, 16))), key = `${size}|${land}|${text}`;
    let c = prints.get(key);
    if (!c) {
      if (prints.size > 400) prints.clear();
      c = document.createElement('canvas');
      c.width = Math.ceil((wide(land) + wide(text)) * size) + 4;
      c.height = Math.ceil(size * 1.4);
      const p = c.getContext('2d');
      p.font = `${size}px ${face}`;
      p.textBaseline = 'middle';
      p.fillStyle = '#5d6472';
      p.fillText(land, 2, c.height / 2);
      p.fillStyle = '#3f4655';
      p.fillText(text, 2 + wide(land) * size, c.height / 2);
      c.one = size;
      prints.set(key, c);
    }
    return c;
  }
  function strokes(list, color, width) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    for (const [a, b] of list) { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }
    g.stroke();
  }

  /* grid: 연도 줄, cuts: 시대가 바뀌는 금, rows: 나라 사이의 선, regions: 지역 사이의 선(모두 화면의 두 점)
     ends, set: 시간 범위의 두 선과 범위를 정했는지
     words: [{ text, land: 앞에 옅게 쓸 나라, w: 글 전체의 너비, size, m: 글의 가운데를 판에 눕히는 변환, clear: 0~1 }] */
  // 기둥: 세계에 큰 영향을 준 일일수록 높다. 빛을 받는 왼쪽과 그늘진 오른쪽으로 나눠 둥글게 보인다. 모형이 없으면 위에 구슬
  function pillars(list) {
    for (const { foot: [x, y], head: [u, v], w: r, color, bead, faded } of list) {
      const dim = faded ? 0.35 : 1;
      g.fillStyle = '#1f2430';
      g.globalAlpha = 0.16 * dim;
      g.beginPath();
      g.ellipse(x + r * 0.5, y + r * 0.1, r * 1.9, r * 0.9, 0, 0, 7);
      g.fill();
      g.fillStyle = color;
      for (const [from, to, a] of [[-1, 0.2, 0.34], [0.2, 1, 0.6]]) {
        g.globalAlpha = a * dim;
        g.beginPath();
        for (const [px, py, k] of [[x, y, from], [x, y, to], [u, v, to], [u, v, from]]) g.lineTo(px + r * k, py);
        g.fill();
      }
      if (!bead) continue;
      g.globalAlpha = dim;
      g.beginPath();
      g.arc(u, v - r, r * 1.7, 0, 7);
      g.fill();
      g.fillStyle = '#ffffffa6';
      g.beginPath();
      g.arc(u - r * 0.55, v - r * 1.55, r * 0.5, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  function draw({ grid, cuts, rows, regions, ends, set, thin, words, left, posts }) {
    Object.assign(api, { words, posts });
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.save();
    g.beginPath();
    g.rect(left, 0, w - left, h);
    g.clip();
    strokes(grid, '#1f243014', 1);
    g.globalAlpha = thin;
    strokes(cuts, '#1f243052', 1.5);
    strokes(rows, '#b9b0a0', 1.5);
    g.globalAlpha = 1;
    strokes(regions, '#857c6c', 2.5);
    for (const [a, b] of ends) { // 시간 범위의 두 끝. 3D에서는 옅은 면이 서서 어디서 잘리는지 보인다
      if (set && a[1] && b[1]) { g.fillStyle = '#2f55a414'; g.beginPath(); for (const p of [a[0], b[0], b[1], a[1]]) g.lineTo(p[0], p[1]); g.fill(); }
      strokes([[a[0], b[0]]], set ? '#2f55a4' : '#8f97a8', set ? 2.5 : 1.5);
    }
    for (const { text, land, w: all, size, m, clear } of words) {
      const c = print(land || '', text, size * Math.hypot(m[0], m[1]) * dpr), k = size / c.one;
      g.setTransform(...m.map(v => v * dpr));
      g.globalAlpha = clear;
      g.drawImage(c, -all / 2 - 2 * k, -c.height * k / 2, c.width * k, c.height * k);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    pillars(posts);
    g.restore();
    g.globalAlpha = 1;
  }
  const api = { canvas, size, wide, draw, words: [], posts: [] }; // words, posts: 지금 그려진 시대 이름과 기둥(시험에서 본다)
  return api;
})();
