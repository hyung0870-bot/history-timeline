// 지금 구글 시트를 읽어 프로그램에 든 기본 표(js/base-data.js)를 다시 만든다. 쓰는 법: node tools/make-base.js
const fs = require('fs'), path = require('path');
const C = require('../js/config.js'), { toTable } = require('../js/sheet.js'), T = require('../js/table.js');
(async () => {
  const base = {};
  let lands;
  for (const name of C.SHEETS) {
    const r = await fetch(`https://docs.google.com/spreadsheets/d/${C.SHEET_ID}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(name)}`);
    const s = await r.text();
    base[name] = toTable(JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)).table);
    const { items, errors } = { 나라: T.lands, 사건: T.events, 시대: T.eras }[name](base[name], lands);
    if (name === '나라') lands = items;
    if (errors.length) throw new Error(JSON.stringify(errors));
    console.log(name, items.length);
  }
  const rows = Object.entries(base).map(([k, t]) => `  ${JSON.stringify(k)}: [\n${t.map(r => '    ' + JSON.stringify(r)).join(',\n')},\n  ]`).join(',\n');
  fs.writeFileSync(path.join(__dirname, '../js/base-data.js'),
    `'use strict';\n// 프로그램에 든 기본 표. 시트도 저장해 둔 표도 없을 때 쓴다. tools/make-base.js가 만든다.\nconst BASE = {\n${rows},\n};\nif (typeof module !== 'undefined') module.exports = BASE;\n`);
})();
