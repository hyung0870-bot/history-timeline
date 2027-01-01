'use strict';
// 모형이 받침 안에 서고, 면이 망가지지 않고, 적힌 사건이 표에 있는지
const assert = require('assert'), { OF, SHAPES, mesh } = require('../js/models.js'), ids = new Set(require('../js/table.js').all(require('../js/base-data.js')).events.map(e => e.id));
for (const [id, name] of Object.entries(OF)) { assert(ids.has(id), `표에 없는 사건 ${id}`); assert(SHAPES[name], `없는 모형 ${name}`); }
for (const name of Object.keys(SHAPES)) {
  const v = mesh(name);
  let high = 0;
  assert(v.length && v.length % 27 === 0 && v.every(Number.isFinite), name);
  for (let i = 0; i < v.length; i += 9) {
    assert(Math.hypot(v[i], v[i + 1]) < 0.72 && v[i + 2] > -0.05, `${name}: 받침 밖 ${v.slice(i, i + 3)}`);
    assert(Math.abs(Math.hypot(v[i + 3], v[i + 4], v[i + 5]) - 1) < 1e-3, `${name}: 수직 방향`);
    high = Math.max(high, v[i + 2]);
  }
  assert(high > 0.4 && high < 1.2, `${name}: 높이 ${high}`);
  assert(v.length / 27 < 2500, `${name}: 세모가 너무 많음`);
}
console.log('모형 시험 통과', Object.keys(SHAPES).length);
