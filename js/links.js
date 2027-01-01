'use strict';
// 카드 위에 겹치는 그림: 관계선과 까닭, 3D의 기둥. 자리 계산은 app.js와 space.js가 한다.
const Links = (() => {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d'), notes = new Map();
  canvas.className = 'lines';
  let dpr = 1, w = 0, h = 0;

  function size(width, height) {
    [w, h, dpr] = [width, height, Math.min(2, devicePixelRatio || 1)];
    canvas.width = w * dpr;
    canvas.height = h * dpr;
  }

  function posts(list) {
    for (const { foot, head, color, faint, from } of list) { // from: 모형이 서 있으면 기둥은 그 꼭대기에서
      g.globalAlpha = faint ? 0.35 : 0.75;
      g.strokeStyle = g.fillStyle = color;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(...from || foot);
      g.lineTo(...head);
      g.stroke();
      if (from) continue;
      g.beginPath();
      g.ellipse(foot[0], foot[1], 3.5, 2.2, 0, 0, 7);
      g.fill();
      if (faint) { g.beginPath(); g.arc(head[0], head[1], 3, 0, 7); g.fill(); }
    }
    g.globalAlpha = 1;
  }

  function line({ points, color, width, dash, strong, arrow, path }) {
    const draw = () => { g.beginPath(); points.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); };
    g.globalAlpha = strong ? 1 : path ? 0.45 : 0.22;
    g.lineCap = g.lineJoin = 'round';
    g.setLineDash(dash ? [5, 6] : []);
    if (strong) { g.strokeStyle = '#ffffffd9'; g.lineWidth = width + 3; draw(); } // 카드 위를 지나도 보이게 흰 테두리
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = width;
    draw();
    g.setLineDash([]);
    if (arrow) {
      const [x, y] = points[points.length - 1], [a, b] = points[points.length - 4], t = Math.atan2(y - b, x - a), s = 4 + width * 1.5;
      g.beginPath();
      g.moveTo(x, y);
      for (const d of [0.45, -0.45]) g.lineTo(x - s * Math.cos(t + d), y - s * Math.sin(t + d));
      g.fill();
    }
    g.globalAlpha = 1;
  }

  /* 고른 사건의 선에 까닭을 적는다. 화면 안에서 카드와 다른 글을 가리지 않는 곳을 찾고, 없으면 가장 덜 가리는 곳에.
     keep: 가리면 안 되는 것(고른 사건의 카드, 돌리는 단추). 굵은 관계부터 몇 개만 적고, 나머지는 가리켰을 때(hot) 적는다(설명 창에는 모두 있다). */
  const FEW = () => Math.min(w, h) < 420 ? 2 : 3;
  function label(ties, boxes, area, keep, quiet) {
    const used = [], want = new Set();
    const told = ties.filter(t => t.strong && t.text && !quiet) // quiet: 좁은 화면의 3D에서는 적지 않는다
      .sort((a, b) => b.weight - a.weight), first = told.slice(0, FEW());
    for (const t of told.filter(t => t.hot || first.includes(t)).sort((a, b) => b.hot - a.hot)) {
      want.add(t.id);
      if (!notes.has(t.id)) {
        const el = Bubble.add(canvas.parentNode, 'p', 'why', t.text);
        notes.set(t.id, { el, w: el.offsetWidth, h: el.offsetHeight });
      }
      const n = notes.get(t.id);
      const cover = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
      const seen = t.points.filter(p => p[0] > area[0] && p[0] < area[2] && p[1] > area[1] && p[1] < area[3]);
      let best = null;
      for (const at of seen.length ? [0.5, 0.35, 0.65, 0.2, 0.8, 0.05, 0.95] : []) for (const dy of [0, -30, 30, -60, 60, -95, 95]) for (const dx of [0, -0.6, 0.6]) {
        const p = seen[Math.round(at * (seen.length - 1))];
        const x = Math.min(Math.max(p[0] + (dx - 0.5) * n.w, area[0] + 2), area[2] - n.w - 2), y = Math.min(Math.max(p[1] + dy - n.h / 2, area[1] + 2), area[3] - n.h - 2), box = [x, y, x + n.w, y + n.h];
        if (used.some(u => cover(box, u)) || keep.some(u => cover(box, u))) continue;
        const over = boxes.reduce((s, b) => s + cover(box, b), 0);
        if (used.length && over > n.w * n.h * 0.3) continue;
        const cost = over + Math.abs(at - 0.5) * 60 + Math.abs(dy) + Math.abs(dx) * 40; // 선에서 멀수록 나쁘다
        if (!best || cost < best.cost) best = { box, cost };
      }
      n.el.hidden = !best;
      if (!best) continue;
      used.push(best.box);
      n.el.style.transform = `translate(${best.box[0]}px, ${best.box[1]}px)`;
      n.el.style.setProperty('--c', t.color);
      n.el.classList.toggle('hot', !!t.hot);
    }
    for (const [id, n] of notes) if (!want.has(id)) { n.el.remove(); notes.delete(id); }
  }

  // area: 선이 보일 곳 [왼쪽, 위, 오른쪽, 아래], boxes: 보이는 카드들
  function draw({ grid, poles, ties, boxes, area, keep, pivot, quiet }) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.save();
    g.beginPath();
    g.rect(area[0], area[1], area[2] - area[0], area[3] - area[1]);
    g.clip();
    g.strokeStyle = '#1f243012'; // 연도를 따라 올려다보는 옅은 줄
    g.lineWidth = 1;
    g.beginPath();
    for (const [a, b] of grid) { g.moveTo(...a); g.lineTo(b[0], b[1]); }
    g.stroke();
    posts(poles);
    [...ties].sort((a, b) => a.strong - b.strong).forEach(line); // 고른 사건의 선이 맨 위에
    if (pivot) { // 돌리는 축
      g.strokeStyle = '#2f55a4';
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(...pivot, 14, 9, 0, 0, 7);
      g.stroke();
    }
    g.restore();
    label(ties, boxes, area, keep, quiet);
  }
  return { canvas, size, draw };
})();
