// 지금 구글 시트를 읽어 프로그램에 든 기본 표(js/base-data.js)를 다시 만든다. 쓰는 법: node tools/make-base.js
// 그다음 node tools/make-html.js로 파일 하나짜리도 새로 만든다.
const fs = require('fs'), path = require('path');
const C = require('../js/config.js'), { toTable, lost } = require('../js/sheet.js'), T = require('../js/table.js');
const ask = async (name, headers) => {
  const r = await fetch(`https://docs.google.com/spreadsheets/d/${C.SHEET_ID}/gviz/tq?tqx=out:json&headers=${headers}&sheet=${encodeURIComponent(name)}`);
  const s = await r.text();
  return JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)).table;
};
(async () => {
  const base = {};
  for (const name of C.SHEETS) {
    const t = await ask(name, 1);
    if (lost(t, await ask(name, t.rows.length + 1))) throw new Error(`'${name}' 장에 구글이 빼고 준 칸이 있어요. 한 열에 숫자와 글이 섞였는지 보세요.`);
    base[name] = toTable(t);
  }
  const { errors, ...all } = T.all(base);
  if (errors.length) throw new Error(errors.map(e => `${e.sheet} ${e.row}번째 줄 ${e.name}: ${e.why}`).join('\n'));
  for (const k in all) console.log(k, all[k].length);
  const rows = Object.entries(base).map(([k, t]) => `  ${JSON.stringify(k)}: [\n${t.map(r => '    ' + JSON.stringify(r)).join(',\n')},\n  ]`).join(',\n');
  fs.writeFileSync(path.join(__dirname, '../js/base-data.js'),
    `'use strict';\n// 프로그램에 든 기본 표. 시트도 저장해 둔 표도 없을 때 쓴다. tools/make-base.js가 만든다.\nconst BASE = {\n${rows},\n};\nif (typeof module !== 'undefined') module.exports = BASE;\n`);
})().catch(e => { console.error(e.message); process.exit(1); });
