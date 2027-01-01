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
     words: [{ text, land: 앞에 옅게 쓸 나라, w: 글 전체의 너비, size, m: 글의 가운데를 판에 눕히는 변환, clear: 0~1 }] */
  function draw({ grid, cuts, rows, regions, thin, words, left }) {
    api.words = words;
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
    for (const { text, land, w: all, size, m, clear } of words) {
      const c = print(land || '', text, size * Math.hypot(m[0], m[1]) * dpr), k = size / c.one;
      g.setTransform(...m.map(v => v * dpr));
      g.globalAlpha = clear;
      g.drawImage(c, -all / 2 - 2 * k, -c.height * k / 2, c.width * k, c.height * k);
    }
    g.restore();
    g.globalAlpha = 1;
  }
  const api = { canvas, size, wide, draw, words: [] }; // words: 지금 그려진 시대 이름(시험에서 본다)
  return api;
})();
