// CSS, JS, 기본 표, 작은 그림(img/small)을 모두 넣은 파일 하나(history-timeline.html)를 만든다. 쓰는 법: node tools/make-html.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), OUT = path.join(root, 'history-timeline.html');
const read = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
// 표에 태그 같은 글이 있어도 script가 중간에 끝나지 않게 한다.
const safe = js => js.replace(/<(\/script|!--)/gi, '<\\$1');
// 그림은 글자로 바꿔 js/pictures.js의 빈 목록에 넣는다. 인터넷이 없어도 보인다
const small = () => JSON.stringify(Object.fromEntries(Object.entries(require('../js/pictures.js')).map(([id, p]) => [id, 'data:image/jpeg;base64,' + fs.readFileSync(path.join(root, 'img/small', p.file), 'base64')])));
const build = () => read('index.html')
  .replace('<head>', () => '<!-- 저절로 만든 파일이에요. 고칠 때는 index.html, css, js를 고치고 node tools/make-html.js를 돌려요. -->\n<head>')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, p) => `<style>\n${read(p)}</style>`)
  .replace(/<script src="([^"]+)"><\/script>/g, (_, p) => `<script>\n${safe(read(p))}</script>`)
  .replace('const SMALL = {};', () => `const SMALL = ${small()};`);
module.exports = { build, OUT };
if (require.main === module) { fs.writeFileSync(OUT, build()); console.log(OUT, Math.round(fs.statSync(OUT).size / 1024) + 'KB'); }
