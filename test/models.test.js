'use strict';
// 모형이 받침 안에 서고, 면이 망가지지 않고, 표의 '모형' 이름마다 모형이 있는지
const assert = require('assert');
const { SHAPES, NAME, ONLY, HIGH, of, mesh } = require('../js/shapes.js'), [head, ...rows] = require('../js/base-data.js')['사건'], at = Object.fromEntries(head.map((k, i) => [k, i]));
for (const r of rows) assert(SHAPES[of({ id: r[at['번호']], model: r[at['모형']] })], `모형이 없는 사건 ${r[at['번호']]} ${r[at['모형']]}`);
for (const id of Object.keys(ONLY)) assert(rows.some(r => r[at['번호']] === id), `표에 없는 사건 ${id}`);
for (const name of Object.values(NAME)) assert(SHAPES[name], `없는 모형 ${name}`);
for (const name of Object.keys(SHAPES)) {
  const v = mesh(name);
  let high = 0;
  assert(v.length && v.length % 27 === 0 && v.every(Number.isFinite), name);
  for (let i = 0; i < v.length; i += 9) {
    assert(Math.hypot(v[i], v[i + 1]) < 0.72 && v[i + 2] > -0.05, `${name}: 받침 밖 ${v.slice(i, i + 3)}`);
    const l = Math.hypot(v[i + 3], v[i + 4], v[i + 5]);
    assert(Math.min(Math.abs(l - 1), Math.abs(l - 0.5)) < 1e-3, `${name}: 수직 방향 ${l}`);
    high = Math.max(high, v[i + 2]);
  }
  assert(Math.abs(high - HIGH[name]) < 2e-3, `${name}: HIGH에 적힌 높이 ${HIGH[name]}, 진짜 ${high}`);
  assert(high > 0.4 && high < 1.2, `${name}: 높이 ${high}`);
  assert(v.length / 27 < 2500, `${name}: 세모가 너무 많음 ${v.length / 27}`);
}
console.log('카툰 모형 시험 통과', Object.keys(SHAPES).length, '사건', rows.length);
