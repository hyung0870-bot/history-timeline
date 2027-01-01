/* 지구본의 나라 모양(js/globe-data.js)을 만든다. 쓰는 법: node tools/make-globe.js <ne_50m_admin_0_countries.geojson>
   자료: Natural Earth(공유 저작물, 누구나 고쳐 쓸 수 있음) https://github.com/nvkelso/natural-earth-vector/tree/master/geojson
   작은 지구본에 맞게 점을 줄인다. 크림반도는 국제 연합의 결의대로 우크라이나에 넣는다(원래 자료는 지금 차지한 쪽인 러시아). */
const fs = require('fs'), path = require('path');
const KEEP = 0.18, SMALL = 0.5; // 이만큼(도)보다 덜 벗어나는 점과, 이보다 작은 섬은 뺀다

function thin(ring) {
  const far = (p, a, b) => { const [dx, dy] = [b[0] - a[0], b[1] - a[1]], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  const keep = new Set([0, ring.length - 1]);
  (function cut(a, b) {
    let m = 0, at = 0;
    for (let i = a + 1; i < b; i++) { const d = far(ring[i], ring[a], ring[b]); if (d > m) [m, at] = [d, i]; }
    if (m > KEEP) { keep.add(at); cut(a, at); cut(at, b); }
  })(0, ring.length - 1);
  return ring.filter((_, i) => keep.has(i));
}
const size = ring => Math.max(...[0, 1].map(k => { const v = ring.map(p => p[k]); return Math.max(...v) - Math.min(...v); }));
const has = ([x, y], ring) => ring.reduce((c, [x1, y1], i) => { const [x2, y2] = ring[(i + 1) % ring.length]; return (y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1 ? !c : c; }, false);

const lands = new Map();
for (const { properties: p, geometry: g } of JSON.parse(fs.readFileSync(process.argv[2])).features) {
  const code = [p.ISO_A3_EH, p.ISO_A3, p.ADM0_A3].find(c => c && c !== '-99');
  for (const [ring] of g.type === 'Polygon' ? [g.coordinates] : g.coordinates) {
    const owner = code === 'RUS' && has([34.3, 45.2], ring) && size(ring) < 10 ? 'UKR' : code;
    lands.set(owner, [...(lands.get(owner) || []), ring]);
  }
}
let n = 0;
const out = [...lands].map(([code, rings]) => {
  const big = Math.max(...rings.map(size)), kept = rings.filter(r => size(r) >= SMALL || size(r) === big).map(r => {
    const s = size(r) < 1 ? r.filter((_, i) => i % Math.ceil(r.length / 8) === 0) : thin(r.slice(0, -1)); // 작은 섬은 여덟 점이면 된다
    let was = [0, 0];
    n += s.length;
    return s.flatMap(p => { const q = p.map(v => Math.round(v * 10)), d = [q[0] - was[0], q[1] - was[1]]; was = q; return d; });
  });
  return `  ${code}: ${JSON.stringify(kept)}`;
});
const OUT = path.join(__dirname, '../js/globe-data.js');
fs.writeFileSync(OUT, `'use strict';\n// 지금 나라들의 모양. tools/make-globe.js가 Natural Earth(공유 저작물)를 줄여 만든다.\n// 나라 코드(ISO 세 글자) → 땅 조각들. 조각은 [경도, 위도, …]이고 0.1도 단위로 앞 점과의 차이를 적는다.\nconst COUNTRIES = {\n${out.join(',\n')},\n};\nif (typeof module !== 'undefined') module.exports = COUNTRIES;\n`);
console.log('나라', lands.size, '점', n, Math.round(fs.statSync(OUT).size / 1024) + 'KB');
