# img/credits.json과 img의 그림으로 js/pictures.js와 파일 하나짜리에 넣을 작은 그림(img/small)을 만든다.
# 쓰는 법: python tools/make-pictures.py (Pillow가 있어야 한다). 그다음 node tools/make-html.js
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
IMG, SMALL = ROOT / 'img', ROOT / 'img' / 'small'
SMALL.mkdir(exist_ok=True)
rows = json.loads((IMG / 'credits.json').read_text(encoding='utf-8'))
for r in rows:
    im = Image.open(IMG / r['파일']).convert('RGB')
    im.thumbnail((480, 480), Image.LANCZOS)
    im.save(SMALL / r['파일'], quality=60, optimize=True, progressive=True)
names = {r['파일'] for r in rows}
extra = sorted(p.name for d in (IMG, SMALL) for p in d.glob('*.jpg') if p.name not in names)
if extra:
    print('credits.json에 없는 그림:', *extra)
keys = [('file', '파일'), ('text', '설명'), ('by', '만든 이'), ('use', '조건'), ('useAt', '조건 주소'), ('page', '파일 쪽 주소')]
lines = [f"  {json.dumps(r['번호'])}: {json.dumps({k: r[n] for k, n in keys}, ensure_ascii=False)}," for r in rows]
(ROOT / 'js' / 'pictures.js').write_text('\n'.join([
    "'use strict';",
    '// 그림의 설명, 만든 이, 이용 조건. img/credits.json과 같은 내용이다(더블클릭해 연 연표는 json을 읽지 못한다). tools/make-pictures.py가 만든다.',
    'const PICTURES = {', *lines, '};',
    'const SMALL = {}; // 파일 하나짜리에는 tools/make-html.js가 작은 그림을 넣는다',
    "if (typeof module !== 'undefined') module.exports = PICTURES;", '']), encoding='utf-8', newline='\n')
print('그림', len(rows), '작은 그림', sum(p.stat().st_size for p in SMALL.glob('*.jpg')) // 1024, 'KB')
