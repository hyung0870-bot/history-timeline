// 화면 시험과 그림 찍기. 쓰는 법: node test/ui.mjs [playwright-core의 index.mjs 주소(file://…)] [closed|opened|hands|world|seek|story|lands|eras|deep|anchor|over|head|twice|file|speed …]
// 뒤에 이름을 적으면 그 부분만 한다. speed는 다른 시험과 함께 돌리지 말고 혼자 잰다.
// 구글 시트는 가짜 답으로 바꿔 시험한다. 그림은 docs/shots에 둔다.
import assert from 'assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';
import { createRequire } from 'module';
const { chromium } = await import(process.argv[2] || 'playwright-core');
const need = createRequire(import.meta.url), BASE = need('../js/base-data.js'), T = need('../js/table.js'), WORLD = need('../js/world.js'), L = need('../js/layout.js');
const ALL = T.all(BASE), EVENTS = ALL.events;
const page0 = new URL('../index.html', import.meta.url).href, shots = new URL('../docs/shots/', import.meta.url);
const browser = await chromium.launch({ channel: 'msedge' });
const problems = [];

// sheets가 없으면 인터넷이 끊긴 것처럼, 있으면 그 표로 구글처럼 답한다(섞인 열에서 적은 쪽을 빼는 것까지).
async function open(w, h, sheets, context, reducedMotion, own, url = page0) {
  const ctx = context || await (own || browser).newContext({ viewport: { width: w, height: h }, hasTouch: true, reducedMotion });
  if (!context) await ctx.route('https://docs.google.com/**', route => {
    if (!ctx.sheets) return route.abort();
    const q = new URL(route.request().url()).searchParams, back = /responseHandler:(\w+)/.exec(q.get('tqx'))[1];
    let rows = ctx.sheets[q.get('sheet')] || ctx.sheets.나라, n = +q.get('headers');
    ctx.asked = (ctx.asked || 0) + 1;
    const range = /^A(\d+):/.exec(q.get('range') || '');
    if (range) rows = [rows[range[1] - 1] || []];
    rows = rows.filter(r => r.some(c => c !== ''));
    const width = Math.max(1, ...rows.map(r => r.length)), body = rows.slice(n), isNum = c => /^-?\d+$/.test(c);
    const cols = Array.from({ length: width }, (_, j) => {
      const full = body.map(r => r[j] ?? '').filter(c => c !== '');
      return { label: rows.slice(0, n).map(r => r[j]).filter(Boolean).join(' '), number: full.filter(isNum).length > full.length / 2 };
    });
    const cell = (c, j) => c == null || c === '' || isNum(c) !== cols[j].number && cols[j].number ? null : isNum(c) && cols[j].number ? { v: +c, f: c } : { v: c };
    const table = { cols, rows: body.map(r => ({ c: Array.from({ length: width }, (_, j) => cell(r[j], j)) })) };
    route.fulfill({ contentType: 'text/javascript', body: `${back}(${JSON.stringify({ status: 'ok', table })})` });
  });
  ctx.sheets = sheets;
  const page = await ctx.newPage();
  page.on('pageerror', e => problems.push(`${w}: ${e.message}`));
  await page.goto(url);
  await page.waitForFunction(() => /읽었어요|보여 줘요/.test(document.getElementById('source').textContent) && document.querySelector('.whole i').style.width); // 첫 장면이 그려진 뒤에
  await page.waitForTimeout(100);
  return page;
}

// 좁은 화면에서는 "더 보기" 안에 있는 단추
const tap = async (page, id) => { if (await page.locator('#extra').locator(id).count()) { await page.click('#rest'); await page.locator('#extra').locator(id).click(); await page.waitForTimeout(30); } else await page.click(id); };

const png = name => decodeURI(new URL(name + '.png', shots).pathname).slice(1);

// 지금 화면에서 겹치거나 잘린 것을 찾는다.
const inspect = (page, letters) => page.evaluate(letters => {
  const out = [], box = el => el.getBoundingClientRect(), stage = box(document.getElementById('stage')), axis = box(document.querySelector('.axis'));
  const cardsSeen = [], chipsSeen = [], top = el => el.classList.contains('now') || el.style.zIndex === '3';
  const hit = (a, b) => a.left < b.right - 0.6 && b.left < a.right - 0.6 && a.top < b.bottom - 0.6 && b.top < a.bottom - 0.6;
  const pairs = list => list.forEach(([t, a], i) => list.slice(i + 1).forEach(([u, b]) => hit(a, b) && out.push(`${t}와 ${u} 겹침`)));
  const deep = document.getElementById('stage').classList.contains('deep'), seenOf = q => [...document.querySelectorAll(q)].filter(e => e.checkVisibility({ visibilityProperty: true }));
  const cards = seenOf('.air .card').map(c => [c.querySelector('b').textContent, box(c), c]), chips = seenOf('.air .chip span').map(c => ['묶음' + c.textContent, box(c), c]), words = deep ? [] : Ground.words.map(({ text, w, size, m }) => ['시대 ' + text, { left: stage.left + m[4] - w / 2, right: stage.left + m[4] + w / 2, top: stage.top + m[5] - size / 2, bottom: stage.top + m[5] + size / 2 }]);
  // 바닥에 찍은 시대 이름: 제 칸 안에 있고, 서로 겹치지 않고, 똑바로 볼 때는 14px보다 작지 않다(3D에서 돌리거나 눕히면 바닥의 글자답게 함께 돌고 작아진다)
  Ground.words.forEach((a, i) => {
    if (a.box[0] < a.cell[0] || a.box[2] > a.cell[2] || a.box[1] < a.cell[1] - 1 || a.box[3] > a.cell[3] + 1) out.push(`시대 ${a.text} 제 칸 밖`);
    if (Math.abs(a.m[1]) < 0.01 && a.m[0] > 0 && a.seen < 13.9) out.push(`시대 ${a.text} 글자 ${a.seen}`);
    Ground.words.slice(i + 1).forEach(b => { if (a.box[0] < b.box[2] && b.box[0] < a.box[2] && a.box[1] < b.box[3] && b.box[1] < a.box[3]) out.push(`시대 ${a.text}와 ${b.text} 겹침`); });
  });
  for (const [t, b, el] of cards) {
    if (el.scrollWidth > el.clientWidth + 1) out.push(`${t} 글이 옆으로 넘침`);
    if (b.width < 43.9 || b.height < 43.9) out.push(`${t} 누르는 곳 작음`);
    cardsSeen.push(t);
    const place = el.querySelector('.place'), metaBottom = box(el.querySelector('.meta')).bottom;
    if (place.scrollWidth > place.clientWidth + 1 || box(place).top > metaBottom - 2) out.push(`${t}의 나라 이름 ${place.textContent} 잘림`);
    // 묶음 단추는 제 카드의 빈자리에만 있어야 한다
    for (const [u, c] of chips) {
      if (deep || !hit(b, c) || top(el)) continue;
      if (Math.abs(b.right - c.right) > 6) out.push(`${t}와 다른 카드의 ${u} 겹침`);
      else chipsSeen.push([t, +u.slice(3)]);
      for (const x of el.querySelectorAll('.meta span')) if (box(x).top < metaBottom - 2 && hit(box(x), c)) out.push(`${t}의 ${x.textContent}와 ${u} 겹침`);
      for (const x of el.querySelectorAll('b, .when')) if ([...x.getClientRects()].some(r => r.left < c.right && r.right > c.left && r.top + 3 < c.bottom && r.bottom - 3 > c.top) /* 글꼴의 위아래 빈 여백 3px */) out.push(`${t}의 글과 ${u} 겹침`);
    }
  }
  const free = cards.filter(c => !top(c[2])); // 고른 카드는 남을 밀어내지 않고 맨 위에 겹친다
  if (!deep) { pairs(free); pairs(chips); } pairs(words); // 3D에서는 앞의 카드가 뒤의 카드를 가린다
  // 긴 칸은 어디를 보고 있어도 이름이 하나는 온전히 보인다
  if (!deep) for (const a of Ground.words) {
    const W = stage.width - document.querySelector('.names').offsetWidth, l = stage.right - W, x = v => v - a.box[0] + stage.left + a.m[4] - a.w / 2, seen = Math.min(stage.right, x(a.cell[2])) - Math.max(l, x(a.cell[0]));
    if (seen > W * 0.7 + a.w + 2 && !Ground.words.some(b => b.id === a.id && stage.left + b.m[4] - b.w / 2 >= l - 1 && stage.left + b.m[4] + b.w / 2 <= stage.right + 1)) out.push(`시대 ${a.text} 온전한 이름이 없음`);
  }
  // 나라 이름: 다 보이는 줄의 이름은 잘리지 않고, 지역 단추는 얇아도 44px만큼 눌린다
  for (const n of seenOf('.names .name')) {
    const b = box(n), t = n.textContent;
    if (!n.classList.contains('bare') && b.top > stage.top + 30 && b.bottom < axis.top - 8 && (n.scrollWidth > n.clientWidth + 1 || box(n.lastChild).height > b.height + 3)) out.push(`줄 이름 ${t} 잘림 ${box(n.lastChild).height}/${b.height}`);
    if (n.tagName === 'BUTTON' && !deep) for (const d of [-19, 0, 19]) {
      const y = (b.top + b.bottom) / 2 + d, e = document.elementFromPoint(b.left + 20, y);
      if (y > stage.top + 25 && y < axis.top - 6 && e !== n && !n.contains(e) && e?.closest('.name')?.tagName !== 'BUTTON') out.push(`줄 이름 ${t} 누르는 곳 작음 ${d}`);
    }
  }
  pairs([...document.querySelectorAll('.tick span')].map(s => ['눈금 ' + s.textContent, box(s)]));
  if (!document.querySelector('.tick')) out.push('눈금 없음');
  if (axis.bottom > stage.bottom + 0.5 || axis.top < stage.top) out.push('눈금이 화면 밖');
  const korea = document.querySelector('.names .home'), strip = document.querySelector('.pinned');
  if (korea && !deep && !(strip.checkVisibility() ? box(strip).top === stage.top && strip.firstChild.textContent === korea.textContent : Math.abs(box(korea).top - stage.top) < 0.6)) out.push('한국사가 맨 위에 없음');
  document.querySelectorAll('.bar > *').forEach(el => { const b = box(el); if (b.width && (b.left < 0 || b.right > innerWidth + 0.5 || el.clientWidth && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > 48 || el.matches('button, input') && b.height < 43.9))) out.push(`메뉴 ${el.id || el.textContent} 잘림`); });
  if (letters) document.querySelectorAll('body *').forEach(el => { if (el.checkVisibility() && el.childNodes.length && parseFloat(getComputedStyle(el).fontSize) < 14) out.push(`작은 글자 ${el.className}`); });
  const lanes = [...document.querySelectorAll('.lane')];
  return { out, cards: cardsSeen, chips: chipsSeen, fits: lanes.every(l => !l.hidden) && Math.abs(box(lanes[0]).top - stage.top) < 1 && Math.abs(box(lanes.at(-1)).bottom - axis.top + 4) < 5 };
}, letters);
const LEVELS = ['전체', '시대', '세기', '사건', '장면'];
const slide = async (page, n) => { await page.locator('#zoom').fill(String(n)); await page.waitForTimeout(400); await page.waitForFunction(t => document.getElementById('level').textContent === t, LEVELS[n - 1]); };
const wheel = (page, on, o) => page.evaluate(([on, o]) => { [...document.querySelectorAll(on)].find(e => e.checkVisibility()).dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, ...o })); return new Promise(r => requestAnimationFrame(r)); }, [on, o]); // 연표가 먼저 그린 뒤에 돌아온다
const pan = (page, dx) => wheel(page, '#stage', { deltaX: dx }), roll = (page, dy) => wheel(page, '.names .name', { deltaY: dy });
// 지금 보는 곳: 저장하는 값과 이름 칸을 뺀 화면의 크기
const where = page => page.evaluate(() => { dispatchEvent(new Event('pagehide')); const a = document.querySelector('.axis').getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect(); return { ...JSON.parse(localStorage.getItem('history-timeline.view')), W: document.querySelector('.axis').clientWidth, H: document.getElementById('stage').clientHeight - document.querySelector('.axis').offsetHeight - document.querySelector('.whole').offsetHeight, left: a.left, top: s.top }; });
const laneTop = (page, name) => page.evaluate(n => [...document.querySelectorAll('.lane')].find(l => l.getAttribute('aria-label') === n).getBoundingClientRect().top, name);
const cardAt = (page, title) => page.evaluate(t => { const c = [...document.querySelectorAll('.air .card')].find(c => !c.hidden && c.querySelector('b').textContent === t); return c && c.getBoundingClientRect().toJSON(); }, title);

// 다섯 단계를 끝에서 끝까지, 위에서 아래까지 훑는다. 나올 때가 된 사건은 카드나 묶음으로 꼭 보여야 한다.
async function levels(w, h, closed, real) {
  const name = `${w}x${h}-${closed ? 'closed' : 'open'}`, page = await open(w, h, null, null, 'reduce'); // 움직임이 끝나기를 기다리지 않게
  const phone = Math.min(w, h) < 600;
  assert.equal(await page.locator('#fold').textContent(), phone ? '모두 펴기' : '모두 접기', '폰은 접고 PC와 태블릿은 편 채로 시작');
  if (phone !== closed) await tap(page, '#fold');
  if (real) await tap(page, '#real');
  const W = await page.evaluate(() => document.querySelector('.axis').clientWidth);
  for (let n = 1; n <= 5; n++) {
    await slide(page, n);
    const found = new Set(), cards = new Set(), chips = new Map(), total = W * [1, 2.5, 7, 22, 90][n - 1];
    await roll(page, 1e9); const at = await where(page), span = [at.H, at.H * (at.low > 0.5 ? 0.5 / (1 - at.low) : 1)]; // 판 전체의 높이
    if (n === 1 ? span[1] !== span[0] : span[1] < span[0] * 2.4) found.add(`판의 높이 ${span}`);
    // 4, 5단계는 사건이 있는 곳만 들른다
    const stops = [];
    if (n < 4) for (let x = 0; x < total; x += W * 0.8) stops.push(x);
    else for (const x of EVENTS.map(e => L.place(e.t, real) * total).sort((a, b) => a - b)) if (!stops.length || x > stops.at(-1) + W - 100) stops.push(Math.max(0, x - 100));
    for (let y = 0; ; y += span[0] * 0.8) {
      await roll(page, -1e9); if (y) await roll(page, y);
      let was = 0; await pan(page, -1e9);
      // 가까이 볼 때는 지금 보이는 줄에 사건이 있는 곳만 들른다
      const rows = await page.evaluate(() => [...document.querySelectorAll('.lane:not([hidden])')].map(l => l.getAttribute('aria-label'))), here = closed ? [] : EVENTS.filter(e => rows.includes(e.land || e.region)).map(e => L.place(e.t, real) * total);
      for (const x of n < 3 || closed ? stops : stops.filter((x, i) => !i || here.some(a => a > x - 130 && a < x + W + 130))) {
        if (x) await pan(page, x - was); was = x;
        const r = await inspect(page, x === stops[0]);
        r.out.forEach(o => found.add(o)); r.cards.forEach(c => cards.add(c)); r.chips.forEach(([k, v]) => chips.set(k, v));
        if (n === 1 && !r.fits) found.add('전체 보기에 모든 줄이 안 들어옴');
      }
      if (y + span[0] >= span[1]) break;
    }
    const due = EVENTS.filter(e => 6 - e.stars <= n && (!closed || e.region === '한국' || e.stars >= 3));
    const seen = due.filter(e => cards.has(e.title)).length, held = [...chips.values()].reduce((a, b) => a + b, 0);
    if (seen + held !== due.length) found.add(`나와야 할 ${due.length}개 가운데 카드 ${seen}, 묶음 ${held}`);
    problems.push(...[...found].map(x => `${name}${real ? ' 진짜' : ''} ${n}단계: ${x}`));
    console.log(`${name} ${n}단계 세로 ${(span[1] / span[0]).toFixed(1)}배${real ? ' 진짜 길이' : ''}: 카드 ${cards.size}, 묶음 속 ${held}, 문제 ${found.size}`);
    if (!real && [1, 3].includes(n)) {
      await roll(page, -1e9);
      await pan(page, -1e9); await pan(page, L.place(L.time(1930)) * total - W / 2);
      await page.screenshot({ path: png(`${name}-${n}`) });
    }
  }
  if (real && !closed) { await slide(page, 1); await page.screenshot({ path: png(`${w}x${h}-real`) }); }
  await page.context().close();
}

async function hands() {
  const page = await open(844, 390), tick = () => page.evaluate(() => [...document.querySelectorAll('.tick')].map(t => `${t.textContent} ${Math.round(t.getBoundingClientRect().left)}`).sort().join()), wait = () => page.waitForTimeout(120);
  const level = () => page.locator('#level').textContent(), top = () => laneTop(page, '아시아');
  // 휠: 커서 아래의 때는 그대로 있고 단계가 오른다
  const at = await cardAt(page, '산업 혁명'), cx = at.left + 63;
  await page.mouse.move(cx, 130);
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -100);
  await wait();
  assert.equal(await level(), '시대'); assert.equal(await page.locator('#zoom').inputValue(), '2');
  assert(Math.abs((await cardAt(page, '산업 혁명')).left + 63 - cx) < 13, '휠이 커서 자리를 지킴');
  // 지금 보는 곳 띠: 확대한 만큼 짧아진다
  const band = await page.evaluate(() => { const i = document.querySelector('.whole i').getBoundingClientRect(), t = document.querySelector('.whole').getBoundingClientRect(); return [i.width / t.width, i.left >= t.left && i.right <= t.right + 0.5]; });
  assert(band[0] < 0.4 && band[0] > 0.3 && band[1], '지금 보는 곳 띠');
  // 끌기: 카드 위에서 끌어도 움직이고, 손을 떼도 말풍선이 뜨지 않는다
  const a = await cardAt(page, '산업 혁명');
  await page.mouse.move(a.x + 40, a.y + 30); await page.mouse.down(); await page.mouse.move(a.x - 60, a.y + 30, { steps: 5 }); await page.mouse.up(); await wait();
  assert(Math.abs((await cardAt(page, '산업 혁명')).left - a.left + 100) < 2, '끈 만큼 움직임');
  assert(await page.locator('#story').isHidden());
  // 누르기: 설명 창이 열리고 Esc로 닫힌다
  const b = await cardAt(page, '산업 혁명');
  await page.mouse.click(b.x + 40, b.y + 40);
  assert.equal(await page.locator('#title').textContent(), '산업 혁명');
  await page.keyboard.press('Escape'); assert(await page.locator('#story').isHidden()); await wait();
  // 묶음: 펼치고, 그 안의 사건을 누르면 설명 창
  await slide(page, 1);
  const chip = page.locator('.air .chip').first(), size = await chip.boundingBox();
  assert(size.width >= 44 && size.height >= 44);
  await chip.click();
  const names = await page.locator('#bubble .item b').allTextContents();
  assert.equal(`+${names.length}`, await chip.textContent());
  await page.screenshot({ path: png('844x390-bundle') });
  await page.locator('#bubble .item').first().click();
  assert.equal(await page.locator('#title').textContent(), names[0]); assert.equal(await page.locator('#bubble:popover-open').count(), 0);
  await page.keyboard.press('Escape'); await wait();
  // 두 손가락, 한 손가락(가로세로)
  const cdp = await page.context().newCDPSession(page), touch = (type, ps) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: ps.map(([x, y], id) => ({ x, y, id })) });
  await touch('touchStart', [[380, 200], [440, 200]]);
  for (let i = 1; i <= 10; i++) await touch('touchMove', [[380 - i * 15, 200], [440 + i * 15, 200]]);
  await touch('touchEnd', []); await wait();
  assert.equal(await level(), '시대', '벌리면 확대');
  // 지역 이름을 눌러 펴기: 그 지역만 펴지고 누른 이름은 제자리에
  const asia = page.locator('button.name', { hasText: '아시아' });
  await asia.click(); await wait();
  assert.equal(await asia.getAttribute('aria-expanded'), 'true');
  assert.equal(await page.locator('.lane.land').count(), BASE.나라.filter(r => r[1] === '아시아' && r[2] !== '여러 나라').length);
  assert.equal(await page.locator('.lane.closed').count(), new Set(BASE.나라.slice(1).map(r => r[1])).size - 2);
  const before = await tick(), y0 = await top();
  await touch('touchStart', [[500, 250]]); for (const d of [20, 50, 80]) await touch('touchMove', [[500 - d, 250 - d / 2]]); await touch('touchEnd', []); await wait();
  assert.notEqual(await tick(), before, '가로로 끌기'); assert(Math.abs(await top() - y0 + 40) < 2, `세로로 끌기 ${await top() - y0}`);
  // 이름 칸에서 휠은 세로로, 배율은 그대로
  const y1 = await top(), box = await page.locator('#stage').boundingBox();
  await page.mouse.move(box.x + 30, box.y + 20); await page.mouse.wheel(0, 30); await wait();
  assert(Math.abs(await top() - y1 + 30) < 2, '이름 칸 휠은 세로로'); assert.equal(await level(), '시대');
  assert.deepEqual((await inspect(page)).out, [], '한국사는 넘겨도 맨 위');
  await settle(page); const old = await tick();
  await page.locator('#real').focus(); await page.keyboard.press('ArrowRight'); await settle(page); await wait();
  assert.notEqual(await tick(), old, '화살표 키로 옮기기');
  // 넘긴 자리와 접은 상태를 기억한다
  await page.waitForTimeout(500);
  const state = [await tick(), await top(), await page.locator('.lane').count(), await level()];
  await page.reload(); await page.waitForTimeout(600);
  assert.deepEqual([await tick(), await top(), await page.locator('.lane').count(), await level()], state, '다시 열어도 그 자리');
  // 모두 접기, 확인 전 사건 끄기(지금은 모두 초안이라 하나도 없다)
  await tap(page, '#fold'); await tap(page, '#fold'); await wait();
  assert.equal(await page.locator('.lane.land, .lane.open').count(), 0);
  await tap(page, '#parent'); await page.screenshot({ path: png('844x390-parent') });
  await page.click('#drafts');
  assert.equal(await page.locator('.card').count(), EVENTS.filter(e => e.state === '확인함').length);
  await page.context().close();
  console.log('휠, 끌기, 누르기, 묶음, 두 손가락, 접고 펴기, 기억, 부모 메뉴 통과');
}

async function table() {
  const at = k => BASE.사건[0].indexOf(k), copy = () => BASE.사건.map(r => [...r]), N = BASE.사건.length - 1;
  // 섞인 값, 빈 줄, 태그가 든 제목, 확인함과 숨김, 없는 나라
  const t = copy(), old = N - t.slice(1).filter(r => r[at('상태')] === '초안').length;
  t[3][at('시작 연도')] = '약 2333'; t[12][at('월일')] = '봄'; t[13][at('끝 연도')] = '모름'; t[14][at('나라')] = '아틀란티스';
  t[1][at('제목')] = '<img src=x onerror=alert(1)>'; t[1][at('상태')] = '확인함'; t[2][at('상태')] = '숨김';
  t.splice(8, 0, []);
  // 나라를 하나 더하면 줄도 생긴다
  const lands = [...BASE.나라, ['50', '오세아니아', '오스트레일리아', '', '#1d7a7a', '초안']];
  const page = await open(1600, 900, { ...BASE, 나라: lands, 사건: t }), ctx = page.context(), done = () => page.waitForFunction(() => /읽었어요|보여 줘요/.test(document.getElementById('source').textContent));
  const errors = await page.locator('.error').allTextContents();
  console.log(errors.join('\n'), `\n물은 횟수 ${ctx.asked}`);
  // 틀려서 뺀 사건을 가리키던 바로 가기와 연결도 함께 알린다
  const gone = [3, 12, 13, 14].map(i => BASE.사건[i][at('번호')]), lost = BASE['바로 가기'].filter(r => gone.includes(r[3])).length + BASE.연결.filter(r => gone.includes(r[0]) || gone.includes(r[2])).length, wrongs = 4 + lost;
  assert.equal(errors.length, wrongs);
  assert(errors[0].startsWith('사건 4번째 줄 "고조선 건국"') && errors[1].startsWith('사건 14번째 줄') && errors[2].startsWith('사건 15번째 줄') && errors[3].includes('아틀란티스') && errors.slice(4).every(e => /^(바로 가기|연결)/.test(e)));
  assert.equal(await page.locator('.names .name').last().textContent(), '오스트레일리아');
  assert.equal(await page.locator('.card').count(), N - 4 - 1);
  assert.equal(await page.locator('.card img').count(), 0);
  assert.equal(await page.locator('.card b', { hasText: '<img' }).textContent(), '<img src=x onerror=alert(1)>');
  assert.equal(await page.locator('.card .draft').count(), 0); // 확인 전 표시는 설명 창에만
  assert.equal(await page.locator('#parent').textContent(), `부모 메뉴 (틀린 줄 ${wrongs})`);
  await tap(page, '#parent'); await page.screenshot({ path: png('1600x900-errors') });
  // 바뀐 것이 없으면 한 줄씩 다시 읽지 않는다
  ctx.asked = 0; await page.click('#again'); await done();
  assert.equal(ctx.asked, 12);
  // 고치면 바뀌고, 인터넷이 끊기면 마지막 표를 쓴다
  const u = copy(); u[1][at('제목')] = '글자의 시작'; ctx.sheets.사건 = u;
  await page.click('#again'); await page.waitForFunction(() => [...document.querySelectorAll('.card b')].some(b => b.textContent === '글자의 시작'));
  assert.equal(await page.locator('.error').count(), 0);
  await page.close();
  const off = await open(1600, 900, null, ctx);
  assert.equal(await off.locator('.card b', { hasText: '글자의 시작' }).count(), 1);
  assert.match(await off.locator('#source').textContent(), /저장해 둔 표/);
  // 장이 없어져 다른 장이 오거나 비면 마지막 표를 지킨다
  for (const wrong of [BASE.시대, [[...BASE.사건[0]]]]) {
    ctx.sheets = { ...BASE, 사건: wrong };
    await off.evaluate(() => { document.getElementById('source').textContent = ''; document.getElementById('again').click(); });
    await off.waitForFunction(() => /보여 줘요/.test(document.getElementById('source').textContent));
    assert.equal(await off.locator('.card').count(), N);
  }
  await ctx.close();
  console.log('틀린 줄, 섞인 값, 태그, 나라 더하기, 저장 통과');
}

// 시기 고르기와 "이때 세계는". 일곱 시기마다 모음, 띠, 확대, 카드로 가기를 본다.
const SEVEN = ['임진왜란', '일제 강점기', '프랑스 대혁명', '산업 혁명', '미국 남북 전쟁', '제1차 세계 대전', '제2차 세계 대전'];
const settle = page => page.evaluate(() => new Promise(r => { let was = '', same = 0; const f = () => { const now = [...document.querySelectorAll('.tick, .whole i, .floor, .name, .card.now')].map(e => e.style.transform + e.style.height).join(); same = now === was ? same + 1 : 0; was = now; same > 4 ? r() : requestAnimationFrame(f); }; f(); }));
const choose = async (page, name) => { await page.click('#when'); await page.locator('#found .item', { has: page.locator(`b:text-is("${name}")`) }).first().click(); await settle(page); };
// 모음에 적힌 글을 줄 차례대로
const told = page => page.evaluate(() => [...document.querySelectorAll('#places section')].map(s => [s.firstChild.firstChild.textContent, s.querySelector('.era')?.textContent ?? '', ...[...s.querySelectorAll('.item')].map(b => (b.classList.contains('during') ? '* ' : '') + b.querySelector('b').textContent + ' ' + b.querySelector('.when').textContent)]));
const expected = (p, only) => WORLD.world(p, ALL, only).map(l => [l.name, l.eras.map(e => e.name).join(' → ') || (l.kind === 'open' ? '' : '적힌 시대가 없어요'),
  ...l.during.map(e => `* ${e.title} ${T.when(e)}`), ...l.near.map(n => `${n.event.title} ${T.when(n.event)} · ${Math.abs(n.years)}년 ${n.years < 0 ? '전' : '뒤'}`)]);
const periodOf = name => { const c = ALL.shortcuts.find(s => s.name === name); return WORLD.period(c.item, c); };
// 옆 칸의 잘림, 누르는 곳, 띠의 자리
const look = (page, p, real) => page.evaluate(([lo, hi, a, b]) => {
  const out = [], box = e => e.getBoundingClientRect(), stage = box(document.getElementById('stage')), axis = box(document.querySelector('.axis')), w = document.getElementById('world'), W = box(w);
  dispatchEvent(new Event('pagehide')); // 지금 자리를 저장하게 한다
  const { zoom, mid } = JSON.parse(localStorage.getItem('history-timeline.view')), x = q => axis.left + axis.width / 2 + (q - mid) * axis.width * zoom;
  for (const s of document.querySelectorAll('.lane:not([hidden]) .span')) {
    const r = box(s); if (s.hidden) { out.push('띠가 없는 줄'); continue; }
    if (Math.abs(r.left - x(a)) > 3 || Math.abs(r.right - Math.max(x(b), x(a) + 4)) > 3) out.push(`띠 자리 ${Math.round(r.left)}~${Math.round(r.right)}, 맞는 자리 ${Math.round(x(a))}~${Math.round(x(b))}`);
    if (Math.abs(r.height - s.parentNode.clientHeight) > 1) out.push('띠가 줄 높이와 다름');
  }
  const end = W.width && W.left > stage.left + 1 ? W.left : axis.right; // 옆 칸은 연표 위에 덮여 뜬다. 앞뒤는 덮이지 않은 곳에 다 들어온다
  if (x(lo) < axis.left - 3 || x(hi) > end + 3) out.push(`앞뒤가 화면 밖 ${Math.round(x(lo) - axis.left)} ${Math.round(x(hi) - end)}`);
  if (stage.width * stage.height < innerWidth * innerHeight * 0.4) out.push('연표가 너무 좁음');
  if (W.right > innerWidth + 0.5 || W.bottom > document.querySelector('footer').getBoundingClientRect().top + 0.5) out.push('모음이 화면 밖');
  w.querySelectorAll('.item, #shut').forEach(e => { const r = box(e); if (r.height < 43.9 || r.width < 43.9) out.push(`${e.textContent} 누르는 곳 작음`); if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) out.push(`${e.textContent} 잘림`); });
  w.querySelectorAll('h2, h3, h4, p').forEach(e => { if (e.scrollWidth > e.clientWidth + 1) out.push(`${e.textContent} 잘림`); });
  return out;
}, [L.place(L.time(p.before), real), L.place(L.time(p.after), real), L.place(p.from, real), L.place(p.to, real)]);

async function world(w, h) {
  const page = await open(w, h, null, null, 'reduce'), name = `${w}x${h}`, note = x => problems.push(`${name} ${x}`);
  // 목록: 시트의 차례와 묶음 그대로
  await page.click('#when');
  assert.deepEqual(await page.locator('#found h3').allTextContents(), [...new Set(ALL.shortcuts.map(s => s.group))]);
  assert.deepEqual(await page.locator('#found .item b').allTextContents(), ALL.shortcuts.map(s => s.name));
  const small = await page.evaluate(() => [...document.querySelectorAll('#picker .item, #find')].filter(e => { const r = e.getBoundingClientRect(); return r.height < 43.9 || r.width < 44 || e.scrollWidth > e.clientWidth + 1; }).map(e => e.textContent));
  small.forEach(t => note(`목록 ${t} 잘림`));
  const p0 = await page.locator('#picker').boundingBox(); if (p0.x < 0 || p0.x + p0.width > w || p0.y + p0.height > h) note('목록이 화면 밖');
  await page.screenshot({ path: png(`${name}-picker`) });
  await page.keyboard.press('Escape');
  for (const title of SEVEN) {
    const p = periodOf(title);
    await choose(page, title);
    assert.deepEqual(await told(page), expected(p), `${name} ${title} 모음`);
    (await look(page, p, false)).forEach(x => note(`${title} ${x}`));
    (await inspect(page, true)).out.forEach(x => note(`${title} ${x}`));
    if (p.item.title && !await cardAt(page, p.item.title)) note(`${title} 고른 카드가 안 보임`);
    if (['임진왜란', '제2차 세계 대전'].includes(title)) await page.screenshot({ path: png(`${name}-world-${title === '임진왜란' ? 1 : 2}`) });
  }
  // 모음의 모든 사건(접힌 지역, 화면 밖 줄, 묶음 속까지)을 눌러 그 카드로 간다
  const items = await page.locator('#places .item').count(), titles = await page.locator('#places .item b').allTextContents();
  for (let i = 0; i < items; i++) {
    await page.locator('#places .item').nth(i).click();
    await page.waitForFunction(t => document.querySelector('#story:not([hidden]) h2')?.textContent === t, titles[i], { timeout: 5000 }); await settle(page);
    const ok = await page.evaluate(t => { const c = document.querySelector('.card.now'), r = c?.getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect(); return c && !c.hidden && !c.closest('[hidden]') && c.querySelector('b').textContent === t && r.left >= s.left && r.right <= s.right + 0.5 && r.top >= s.top - 0.5 && r.bottom <= s.bottom - 26; }, titles[i]);
    if (!ok) note(`${titles[i]} 카드로 못 감`);
    if (await page.evaluate(() => { const s = document.querySelector('.axis .span').getBoundingClientRect(), a = document.querySelector('.axis').getBoundingClientRect(); return s.width && (s.left < a.left - 0.5 || s.right > a.right + 0.5); })) note(`${titles[i]}로 간 뒤 눈금의 띠가 삐져나옴`);
    if (i % 9 === 0) (await inspect(page)).out.forEach(x => note(`${titles[i]}로 간 뒤 ${x}`));
    await page.keyboard.press('Escape'); assert(await page.locator('#world').isVisible(), '설명 창을 닫으면 모음으로');
  }
  // 닫으면 띠도 사라지고, 연표의 크기는 그대로다
  const wide = await page.evaluate(() => document.getElementById('stage').clientWidth * document.getElementById('stage').clientHeight);
  await page.click('#shut'); await settle(page);
  const after = await page.evaluate(() => [document.getElementById('stage').clientWidth * document.getElementById('stage').clientHeight, [...document.querySelectorAll('.span')].filter(s => s.checkVisibility()).length, document.querySelectorAll('.now').length, document.getElementById('world').hidden]);
  assert.equal(after[0], wide); assert.deepEqual(after.slice(1), [0, 0, true]);
  // 진짜 길이로 보다가 골라도, 고른 채로 바꿔도 맞다
  await choose(page, '제1차 세계 대전'); await tap(page, '#real'); await settle(page);
  (await look(page, periodOf('제1차 세계 대전'), true)).forEach(x => note(`진짜 길이 ${x}`));
  await page.keyboard.press('Escape'); assert(await page.locator('#world').isHidden(), 'Esc로 닫기');
  console.log(`${name} 일곱 시기, 모음 속 사건 ${items}개 모두 눌러 봄`);
  await page.context().close();
}

// 찾기, 사건 카드의 단추, 부드럽게 옮기기, 표가 바뀔 때
async function seek() {
  const page = await open(1180, 820, { ...BASE }), ctx = page.context(), search = async t => { await page.evaluate(() => document.getElementById('picker').hidePopover()); await page.click('#when'); await page.locator('#find').fill(t); return page.locator('#found .item b').allTextContents(); };
  assert.equal((await search('1592'))[0], '임진왜란'); await page.keyboard.press('Escape');
  assert((await search('세종')).length === 0 && /찾은 것이 없어요/.test(await page.locator('#found').textContent())); await page.keyboard.press('Escape');
  // 연도만 골라도 된다. Enter는 맨 앞의 것
  assert((await search('기원전 1000')).includes('기원전 1000년')); await page.locator('#found .item', { hasText: '기원전 1000년' }).click(); await settle(page);
  assert.equal(await page.locator('#picked').textContent(), '기원전 1000년');
  await search('훈민'); await page.keyboard.press('Enter'); await settle(page);
  assert.equal(await page.locator('#picked').textContent(), '훈민정음 창제 1443년');
  assert.equal(await page.evaluate(() => document.querySelector('#places [aria-current] b').textContent), '훈민정음 창제');
  // 부드럽게: 여러 장면에 걸쳐 옮겨 가고, 손을 대면 멈춘다
  await page.click('#when');
  const steps = await page.evaluate(() => new Promise(r => { const seen = new Set(), t0 = performance.now(); [...document.querySelectorAll('#found .item')].find(b => b.textContent.startsWith('제2차')).click(); const f = () => { seen.add(document.querySelector('.whole i').style.transform); performance.now() - t0 < 1100 ? requestAnimationFrame(f) : r(seen.size); }; f(); }));
  assert(steps > 8, `옮겨 가는 장면 ${steps}`);
  // 카드의 설명 창에서
  const near = await cardAt(page, '제2차 세계 대전'); await page.mouse.click(near.x + 60, near.y + 40);
  assert.equal(await page.locator('#tale > .more').textContent(), '이때 세계는'); assert(await page.locator('#world').isHidden());
  await page.keyboard.press('Escape'); assert(await page.locator('#world').isVisible(), '설명을 닫으면 모음으로');
  const other = await page.evaluate(() => { const c = [...document.querySelectorAll('.air .card:not([hidden])')].find(c => { const r = c.getBoundingClientRect(); return r.left > 100 && c.contains(document.elementFromPoint(r.left + 40, r.bottom - 8)) && !c.textContent.includes('제2차 세계 대전'); }); const r = c.getBoundingClientRect(); return { t: c.querySelector('b').textContent, x: r.left + 40, y: r.bottom - 8 }; });
  await page.mouse.click(other.x, other.y); await page.click('#tale > .more'); await settle(page);
  assert((await page.locator('#picked').textContent()).startsWith(other.t)); assert(await page.locator('#story').isHidden());
  // 표가 바뀌면 모음도 바뀌고, 표의 글은 글자로만 들어간다. 고른 사건이 사라지면 닫힌다
  const at = k => BASE.사건[0].indexOf(k), again = async rows => { ctx.sheets = { ...BASE, 사건: rows }; await page.evaluate(() => document.getElementById('again').click()); await page.waitForFunction(() => /읽었어요|보여 줘요/.test(document.getElementById('source').textContent)); };
  await choose(page, '임진왜란');
  const row = i => BASE.사건.findIndex(r => r[at('번호')] === i), rows = BASE.사건.map(r => [...r]), k = row('K1593-01');
  rows[k][at('제목')] = '<img src=x onerror=alert(1)>'; await again(rows);
  assert((await page.locator('#places b').allTextContents()).includes('<img src=x onerror=alert(1)>')); assert.equal(await page.locator('#places img').count(), 0);
  rows[row('K1592-01')][at('상태')] = '숨김'; await again(rows.map(r => [...r]));
  assert(await page.locator('#world').isHidden(), '고른 사건이 사라지면 닫힘'); await page.click('#when');
  assert(!(await page.locator('#found b').allTextContents()).includes('임진왜란'));
  await ctx.close();
  console.log(`찾기, 연도 고르기, 옮겨 가는 장면 ${steps}장, 설명 창의 단추, 표가 바뀔 때 통과`);
}

// 나라 고르기와 "전체 보기"
async function lands(w, h) {
  const page = await open(w, h, null, null, 'reduce'), name = `${w}x${h}`, note = x => problems.push(`${name} 나라 고르기: ${x}`);
  const names = () => page.evaluate(() => [...document.querySelectorAll('.names .name')].map(n => n.textContent));
  const press = async t => { await page.locator('#chooser label', { has: page.locator('input') }).filter({ hasText: new RegExp(`^${t}$`) }).first().click(); };
  const entries = BASE.나라.slice(1).map(r => ({ region: r[1], name: r[2] })).flatMap((e, i, all) => { // 나라가 안 적힌 사건이 있는데 '여러 나라' 줄이 없는 지역은 끝에 그 줄이 더해진다
    const mine = all.filter(x => x.region === e.region); return e === mine.at(-1) && i && !mine.some(x => x.name === '여러 나라') && EVENTS.some(x => x.region === e.region && !x.land) ? [e, { region: e.region, name: '여러 나라' }] : [e];
  }), state = () => page.locator('#choose').textContent();
  const spot = await page.evaluate(() => [document.getElementById('choose').getBoundingClientRect().toJSON(), document.querySelector('.name').getBoundingClientRect().toJSON()]);
  assert(spot[0].left === spot[1].left && Math.abs(spot[0].width - spot[1].width) < 1 && Math.abs(spot[0].bottom - spot[1].top) < 1 && spot[0].height >= 44, '나라 열 바로 위의 단추');
  await page.click('#choose');
  const regions = [...new Set(entries.map(e => e.region))];
  assert.deepEqual(await page.locator('#chooser label').allTextContents(), regions.flatMap(r => { const m = entries.filter(e => e.region === r).map(e => e.name), many = m.filter(n => n === '여러 나라'); return m.length > 1 ? [r, ...many, ...m.filter(n => n !== '여러 나라')] : [r]; }));
  assert.equal(await page.locator('#chooser input:checked').count(), 0);
  for (const b of await page.evaluate(() => [...document.querySelectorAll('#chooser label')].map(l => { const r = l.getBoundingClientRect(); return [l.textContent, r.width, r.height, r.left >= 0 && r.right <= innerWidth && l.scrollWidth <= l.clientWidth + 1]; }))) if (b[1] < 44 || b[2] < 43.9 || !b[3]) note(`${b} 작거나 잘림`);
  for (const t of ['영국', '프랑스', '이집트']) await press(t);
  assert.deepEqual(await names(), ['영국', '프랑스', '이집트']); assert.equal(await state(), '나라 3곳만 보는 중');
  await page.screenshot({ path: png(`${name}-chooser`) });
  assert.equal(await page.locator('.card').count(), EVENTS.filter(e => ['영국', '프랑스', '이집트'].includes(e.land)).length);
  // 지역을 한꺼번에 켜고 끄기. 마지막 하나를 끄면 모두 보기로 돌아간다
  await press('중동'); assert.deepEqual((await names()).slice(2), ['중동 여러 나라', ...ALL.lands.filter(l => l.region === '중동' && l.name !== '여러 나라').sort((a, b) => a.order - b.order).map(l => l.name)]); assert.equal(await state(), `나라 ${2 + ALL.lands.filter(l => l.region === '중동' && l.name !== '여러 나라').length}곳만 보는 중`);
  await press('중동'); assert.deepEqual(await names(), ['영국', '프랑스']);
  await press('영국'); await press('프랑스'); assert.equal(await state(), '나라 고르기'); assert(await page.locator('.name').count() > 4);
  for (const t of ['한국', '일본']) await press(t);
  await page.keyboard.press('Escape'); await settle(page);
  (await inspect(page, true)).out.forEach(note);
  // 다시 열어도 남고, 전체 보기는 확대만 되돌린다
  await slide(page, 4); await page.waitForTimeout(500); await page.reload(); await page.waitForTimeout(500);
  assert.deepEqual(await names(), ['한국', '일본']); assert.equal(await page.locator('#level').textContent(), '사건');
  const back = await page.locator('#back').boundingBox(); assert(back.x >= 0 && back.x + back.width <= w && back.y + back.height <= h && back.height >= 44, '전체 보기가 늘 보임');
  await page.click('#back'); await settle(page);
  assert.equal(await page.locator('#level').textContent(), '전체'); assert.equal(await page.evaluate(() => document.querySelector('.whole i').getBoundingClientRect().width === document.querySelector('.whole').getBoundingClientRect().width), true);
  assert.deepEqual(await names(), ['한국', '일본']);
  // "이때 세계는"은 고른 나라만. 숨긴 나라의 것을 고르면 그 나라가 켜진다
  await choose(page, '임진왜란'); const p = periodOf('임진왜란'), only = list => (r, l) => list.includes(`${r}/${l}`);
  assert.deepEqual(await told(page), expected(p, only(['한국/한국', '아시아/일본'])));
  await page.locator('#places > .more').click(); assert.deepEqual(await told(page), expected(p)); assert.deepEqual(await names(), ['한국', '일본']);
  (await look(page, p, false)).forEach(note);
  await page.locator('#places .item', { hasText: '낭트 칙령' }).click(); await page.waitForFunction(() => document.querySelector('#story:not([hidden]) h2')?.textContent === '낭트 칙령');
  assert.deepEqual(await names(), ['한국', '프랑스', '일본']); assert.equal(await page.locator('.note').textContent(), '프랑스 줄도 켰어요'); assert.equal(await state(), '나라 3곳만 보는 중');
  await page.keyboard.press('Escape'); await page.locator('#places > .more').click();
  assert.deepEqual(await told(page), expected(p, only(['한국/한국', '유럽/프랑스', '아시아/일본'])));
  await choose(page, '제2차 세계 대전'); assert((await names()).includes('유럽 여러 나라'));
  await page.click('#when'); await page.locator('#find').fill('무굴 제국'); await page.locator('#found .item', { hasText: /^무굴 제국인도/ }).click(); await settle(page); assert((await names()).includes('인도'), '숨긴 나라의 시대를 골라도 켜짐');
  (await inspect(page)).out.forEach(note);
  await page.click('#shut'); await tap(page, '#everyone'); assert.equal(await state(), '나라 고르기');
  await page.context().close();
  console.log(`${name} 나라 고르기, 전체 보기 통과`);
}

// 3D: 카드가 뜨고, 기둥이 자기 나라 줄에 닿고, 기울이고 돌려도 겹치지 않으며, 평면에서 되던 것이 그대로 된다
async function deep(w, h) {
  const page = await open(w, h, BASE, null, 'reduce'), name = `${w}x${h}`, note = x => problems.push(`${name} 3D: ${x}`), wait = () => page.waitForTimeout(150);
  await page.evaluate(() => { const d = Links.draw; Links.draw = a => { window.drawn = a; d(a); }; });
  const see = when => page.evaluate(([when, land]) => {
    const out = [], stage = document.getElementById('stage').getBoundingClientRect(), box = e => e.getBoundingClientRect(), list = [...document.querySelectorAll('.air .card:not([hidden])')], on = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3;
    const bars = box(document.querySelector('.turns')), title = c => c.querySelector('b').textContent;
    if (!list.length && when === '전체') out.push('카드가 없음');
    list.forEach((c, i) => {
      const r = box(c), x = r.left + r.width / 2, y = r.top + r.height * 0.7, over = list.filter(d => d !== c && on(r, box(d)));
      // 카드는 제 모형 위에 박혀 있어, 화면 밖으로 잘리고 단추 밑으로 들어가기도 한다. 똑바로 볼 때는 카드끼리 겹치지 않는다
      if (/전체|시대|세기|사건|장면|위에서/.test(when) && !c.classList.contains('now')) for (const d of over) if (!d.classList.contains('now') && Math.min(r.bottom, box(d).bottom) - Math.max(r.top, box(d).top) > 16) out.push(`겹침 ${title(c)} / ${title(d)}`);
      if (when === '전체' && (r.top < stage.top || r.bottom > stage.bottom)) out.push(`화면 밖 ${title(c)}`);
      const e = document.elementFromPoint(x, y); if (!over.length && x > stage.left && x < stage.right && y > stage.top && y < stage.bottom - 60 && !on(r, bars) && !c.contains(e) && !e?.closest('.why, .pinned, .knob, .side, #globe')) out.push(`눌리지 않음 ${title(c)} ${e?.className}`);
    });
    if (drawn.poles.length < list.length) out.push('선이 없는 카드');
    for (const { id, foot: [x, y] } of drawn.poles) {
      if (x < 1 || y < 1 || x > stage.width - 1 || y > stage.height - 1) continue;
      const lanes = document.elementsFromPoint(stage.left + x, stage.top + y).filter(e => e.matches('.lane')).map(e => e.getAttribute('aria-label'));
      if (!lanes.some(n => land[id].includes(n))) out.push(`기둥이 다른 줄에 ${id} ${lanes}`);
    }
    for (const c of document.querySelectorAll('.air .chip')) { const r = box(c); if (r.width < 43.9 || r.height < 43.9) out.push('묶음이 작음'); }
    return [list.length, out.map(s => `${when} ${s}`), drawn.ties.length];
  }, [when, Object.fromEntries(EVENTS.map(e => [e.id, [e.land, e.region, `${e.region} 여러 나라`, '여러 나라']]))]);
  const check = async when => { const [n, out] = await see(when); out.forEach(note); return n; };
  const press = async (n, times) => { for (let i = 0; i < times; i++) { await page.locator('.turns button').nth(n).click(); await wait(); } };
  await page.click('#deep'); await wait(); assert.equal(await page.locator('#deep').textContent(), '평면 보기'); assert(await page.locator('.turns').isVisible());
  for (const b of await page.locator('.turns button').all()) { const r = await b.boundingBox(); assert(r.width >= 44 && r.height >= 44 && await b.getAttribute('aria-label')); }
  (await inspect(page, true)).out.forEach(note); // 글자는 모두 똑바로, 14px 이상
  const counts = [];
  for (let n = 1; n <= 5; n++) { await slide(page, n); counts.push(await check(LEVELS[n - 1])); }
  await page.screenshot({ path: png(`${name}-3d`) });
  await slide(page, 2);
  for (const [n, times, what] of [[2, 3, '눕힘'], [0, 1, '왼쪽'], [3, 8, '위에서'], [1, 2, '오른쪽']]) { await press(n, times); await check(what); }
  // 한 바퀴: 네 방향 어디서나 글자가 똑바로이고 겹치지 않으며, 사건이 눌리고, 다 돌면 제자리다
  await page.click('#back'); await settle(page);
  const begin = await where(page);
  for (const a of [90, 180, 270, 360]) {
    await press(0, 6); await check(`${a}도`); (await inspect(page, true)).out.forEach(s => note(`${a}도 ${s}`));
    const t = await page.evaluate(() => [...document.querySelectorAll('.air .card')].filter(c => c.checkVisibility()).find(c => { const r = c.getBoundingClientRect(); return c.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }).querySelector('b').textContent), c = page.locator('.air .card', { has: page.getByText(t, { exact: true }) }); assert.equal(await page.evaluate(() => [...document.querySelectorAll('.air .card, .names .name, .tick span')].filter(e => e.checkVisibility() && /matrix\((?!1, 0, 0, 1)|matrix3d/.test(getComputedStyle(e).transform)).length), 0, '글자가 돌아가 있음');
    if (w === 1600) await page.screenshot({ path: png(`${name}-3d-${a}`) }); if (a < 360) { await c.click(); await wait(); assert.equal(await page.locator('#title').textContent(), t); await page.keyboard.press('Escape'); await page.click('#back'); await settle(page); await press(0, a / 15); }
  }
  const end = await where(page); assert(Math.abs(end.tilt - begin.tilt) < 1e-6 && Math.abs((end.turn - begin.turn) % 360) < 1e-6 && Math.abs(end.mid - begin.mid) < 1e-6 && Math.abs(end.low - begin.low) < 1e-6, '한 바퀴 돌면 제자리');
  if (w > 800) await page.screenshot({ path: png(`${name}-3d-turned`) });
  await page.click('#back'); await settle(page);
  // 끌기: 잡은 판이 손을 따라오고 각도는 그대로. 오른쪽 단추로 끌면 각도만 바뀐다. 설명 창은 열리지 않는다
  const state = () => where(page).then(v => [[v.tilt, v.turn].map(n => n.toFixed(6)).join(), [v.mid, v.low].map(n => n.toFixed(6)).join()]), st = await page.locator('#stage').boundingBox();
  const s0 = await state(), x = w * 0.5, y = st.y + st.height * 0.6;
  const drag = async (dx, dy, button) => { await page.mouse.move(x, y); await page.mouse.down({ button }); await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up({ button }); await wait(); };
  await drag(-60, 30); const s1 = await state(); assert.equal(s1[0], s0[0]); assert.notEqual(s1[1], s0[1]);
  await drag(40, -40, 'right'); const s2 = await state(); assert.notEqual(s2[0], s1[0]); assert(await page.locator('#story').isHidden());
  // 시대를 누르면 그 시대로, 전체 보기로 돌아온다
  await page.click('#back'); await settle(page); assert.equal(await page.locator('#level').textContent(), '전체');
  const era = await page.evaluate(() => { for (const b of document.querySelectorAll('.floor .band')) { const r = b.getBoundingClientRect(); for (const [i, j] of [[.5, .5], [.3, .5], [.7, .5], [.5, .25], [.5, .75], [.25, .25], [.75, .75], [.75, .25], [.25, .75]]) { const x = r.left + r.width * i, y = r.top + r.height * j, on = document.elementFromPoint(x, y); if (r.width > 30 && r.width < innerWidth / 2 && on === b && ![...Models.stood, ...Ground.posts].some(({ box: [l, t, r, d] }) => { const s = document.getElementById('stage').getBoundingClientRect(); return x - s.left > l - 24 && x - s.left < r + 24 && y - s.top > t - 24 && y - s.top < d + 24; })) return [x, y]; } } });
  await page.mouse.click(...era); await settle(page); assert((await where(page)).zoom > 1.2, '시대로 확대'); await check('시대로 감');
  // 사건을 고르면 설명 창이 열리고 카드가 보이며 이어진 선에 까닭이 적힌다
  await choose(page, '3·1 운동'); await page.locator('#places [aria-current]').click(); await settle(page); await wait();
  assert.equal(await page.locator('#title').textContent(), '3·1 운동'); assert(await page.evaluate(() => { const r = document.querySelector('.air .card.now').getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect(); return r.width && r.top >= s.top && r.bottom <= s.bottom; }), '고른 카드가 잘리지 않음'); await check('고름');
  const ties = await page.evaluate(() => drawn.ties.filter(t => t.strong).map(t => t.text)), notes = await page.locator('.why:visible').allTextContents(), want = BASE.연결.slice(1).filter(r => r[0] === 'K1919-01' || r[2] === 'K1919-01');
  assert.equal(ties.length, want.length); assert(Math.min(w, h) < 600 ? !notes.length : notes.length && notes.length <= 3 && notes.every(t => ties.includes(t)), '까닭은 몇 개만, 좁은 화면의 3D에서는 없이');
  const hide = await page.evaluate(() => { const b = e => e.getBoundingClientRect(), on = (a, c) => a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom, keep = [document.querySelector('.card.now'), document.querySelector('.turns')]; return [...document.querySelectorAll('.why')].filter(n => n.checkVisibility() && keep.some(k => on(b(n), b(k)))).length; });
  if (hide) note('까닭이 고른 카드나 단추를 가림');
  await page.screenshot({ path: png(`${name}-3d-story`) });
  // 나라를 고르면 그 줄만, 관계선도 보이는 사건끼리
  await page.keyboard.press('Escape'); await page.click('#choose'); await page.locator('#chooser label', { hasText: '일본' }).first().click(); await page.keyboard.press('Escape'); await wait();
  assert.equal(await page.locator('.lane').count(), 1 + 0 * (await check('일본만'))); await page.click('#choose'); await tap(page, '#everyone'); await page.keyboard.press('Escape'); await wait();
  // 자판, 기억, 평면으로
  const before = await state(); await page.locator('#stage').focus(); await page.keyboard.press('Shift+ArrowUp'); await settle(page); await wait(); assert.notEqual((await state())[0], before[0], '자판으로 기울임');
  await page.reload(); await wait(); assert.equal(await page.locator('#deep').textContent(), '평면 보기', '다시 열어도 3D');
  await page.click('#deep'); await page.waitForTimeout(700); await wait(); assert.equal(await page.locator('.turns:visible').count(), 0); (await inspect(page)).out.forEach(note);
  await page.context().close();
  console.log(`${name} 3D 통과, 단계마다 카드 ${counts.join(' ')}`);
}

// 설명 창: 칸을 차례대로, 빈 칸은 감추고, 이어진 사건으로 가고, 그림을 크게 본다
async function story(w, h) {
  const at = k => BASE.사건[0].indexOf(k), rows = BASE.사건.map(r => [...r]), row = id => rows.find(r => r[0] === id), put = (id, o) => Object.entries(o).forEach(([k, v]) => { row(id)[at(k)] = v; });
  put('K1919-01', { 왜: '첫째 문단\n\n  둘째 문단 <b>굵게</b>', '무슨 일': '', 그래서: '달라진 일', 출처: 'https://example.org/a, 어느 책', '설명 출처': 'https://example.org/b, https://example.org/a', 그림: 'K1919-01.jpg', '그림 설명': '시험 그림', '그림 출처': '어느 화가 https://example.org/그림', '그림 이용 조건': 'CC BY 4.0 https://creativecommons.org/licenses/by/4.0/' });
  put('K1945-01', { 왜: '', '무슨 일': '', 그래서: '', 그림: 'none.jpg' });
  const page = await open(w, h, { ...BASE, 사건: rows }, null, 'reduce'), ctx = page.context(), name = `${w}x${h}`, note = x => problems.push(`${name} 설명 창: ${x}`);
  await ctx.route('**/img/K1919-01.jpg', r => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="640"><rect width="960" height="640" fill="#58a"/></svg>' }));
  await ctx.route('**/img/none.jpg', r => r.abort());
  const title = () => page.locator('#title').textContent(), heads = () => page.locator('#tale h3').allTextContents();
  await choose(page, '3·1 운동'); await page.locator('#places [aria-current]').click(); await settle(page);
  assert.equal(await title(), '3·1 운동'); assert.equal(await page.locator('#facts > :first-child').textContent(), '한국 · 1919년 3월 1일');
  assert.deepEqual(await heads(), ['왜 일어났을까?', '그래서 무엇이 달라졌을까?', '이어진 사건', '출처', '그림'], '빈 칸은 감춘다');
  assert.deepEqual(await page.evaluate(() => { const out = []; for (let p = [...document.querySelectorAll('#tale h3')].find(e => e.textContent.startsWith('왜')).nextElementSibling; p.tagName === 'P'; p = p.nextElementSibling) out.push(p.textContent); return out; }), ['첫째 문단', '둘째 문단 <b>굵게</b>'], '줄바꿈은 문단으로, 태그는 글자로');
  assert.deepEqual(await page.locator('#tale .source').allTextContents(), ['example.org/a', '어느 책', 'example.org/b']);
  assert.deepEqual(await page.locator('#tale .source a').evaluateAll(a => a.map(e => [e.href, e.target, e.rel])), ['a', 'b'].map(x => [`https://example.org/${x}`, '_blank', 'noopener noreferrer']));
  const want = BASE.연결.slice(1).filter(r => r[0] === 'K1919-01' || r[2] === 'K1919-01'), item = r => { const e = EVENTS.find(e => e.id === (r[0] === 'K1919-01' ? r[2] : r[0])); return `${e.title}${e.land || e.region + ' 여러 나라'} · ${T.when(e)}${r[5]}`; };
  assert.deepEqual((await page.locator('#tale .item').allTextContents()).sort(), want.map(item).sort());
  assert.equal(await page.locator('figure').count(), 1); assert.deepEqual(await page.locator('.credit').first().locator('> *').allTextContents(), ['만든 이: 어느 화가', 'CC BY 4.0', '크기를 줄임', '그림이 있던 곳']);
  const bad = await page.evaluate(() => {
    const out = [], s = document.getElementById('story').getBoundingClientRect(), stage = document.getElementById('stage').getBoundingClientRect(), tale = document.getElementById('read');
    if (s.left < -0.5 || s.right > innerWidth + 0.5 || s.bottom > innerHeight) out.push('창이 화면 밖');
    if (tale.scrollWidth > tale.clientWidth) out.push('가로로 넘침');
    for (const e of document.querySelectorAll('#tale > p:not(.source, .credit), #tale .item')) if (parseFloat(getComputedStyle(e).fontSize) < 16) out.push('본문이 작음 ' + e.textContent);
    for (const e of document.querySelectorAll('#story *')) if (e.textContent && parseFloat(getComputedStyle(e).fontSize) < 14) out.push('작은 글자 ' + e.textContent);
    for (const e of document.querySelectorAll('#story button, #story a')) { const r = e.getBoundingClientRect(); if (r.height < 43.9 || r.width < 43.9) out.push(`누르는 곳 작음 ${e.textContent} ${r.width}x${r.height}`); }
    const c = document.querySelector('.card.now')?.getBoundingClientRect(); if (!c || c.left < stage.left || c.right > stage.right + 0.5) out.push('고른 카드가 안 보임'); else if (c.left < s.right - 1 && s.left < c.right - 1 && c.top < s.bottom - 1 && s.top < c.bottom - 1) out.push('고른 카드가 창에 가림');
    return out;
  });
  bad.forEach(note);
  await page.screenshot({ path: png(`${name}-story`) });
  // 그림을 누르면 크게, 다시 닫기
  await page.click('.photo'); const big = await page.locator('#big').boundingBox(); assert(big.x >= 0 && big.y >= 0 && big.x + big.width <= w && big.y + big.height <= h, '큰 그림이 화면 안에');
  assert((await page.locator('#big img').boundingBox()).width > Math.min(w * 0.5, 250)); await page.click('#big .more'); assert.equal(await page.locator('#big:popover-open').count(), 0); assert(await page.locator('#story').isVisible());
  // 숨긴 나라의 사건으로 이어 가면 그 나라가 켜진다
  await page.click('#choose'); await page.locator('#chooser label', { hasText: '한국' }).first().click(); await page.keyboard.press('Escape');
  assert.equal(await page.locator('.lane').count(), 1); assert.equal((await page.locator('#tale .item').allTextContents()).length, want.length, '숨긴 나라의 것도 적는다');
  await page.locator('#tale .item', { hasText: '민족 자결주의' }).click(); await settle(page);
  assert.equal(await title(), '민족 자결주의'); assert.deepEqual(await page.locator('.names .name').allTextContents(), ['한국', '미국']); assert.equal(await page.locator('#read').evaluate(e => e.scrollTop), 0);
  // 다 빈 사건은 제목과 한 줄 설명, 이어진 사건만. 없는 그림은 자리도 없다
  await choose(page, '8·15 광복'); await page.locator('#places [aria-current]').click(); await page.waitForFunction(() => !document.querySelector('figure'));
  assert.equal((await heads())[0], '이어진 사건');
  // 시트가 바뀌면 열어 둔 설명도 바뀌고, 그 사건이 사라지면 닫힌다
  const again = async () => { ctx.sheets = { ...BASE, 사건: rows.map(r => [...r]) }; await page.evaluate(() => { document.getElementById('source').textContent = ''; document.getElementById('again').click(); }); await page.waitForFunction(() => /읽었어요/.test(document.getElementById('source').textContent)); };
  put('K1945-01', { 왜: '새로 적은 까닭' }); await again(); assert.equal((await heads())[0], '왜 일어났을까?');
  put('K1945-01', { 상태: '숨김' }); await again(); assert(await page.locator('#story').isHidden());
  await ctx.close();
  console.log(`${name} 설명 창 통과`);
}

// 시대 띠를 누르면 그 시대가 화면을 채운다
async function eras(w, h) {
  const page = await open(w, h, null, null, 'reduce'), name = `${w}x${h}`, note = x => problems.push(`${name} 시대로 가기: ${x}`);
  if (await page.locator('#fold').textContent() === '모두 펴기') await tap(page, '#fold');
  const now = new Date(), NOW = L.time(now.getFullYear(), [now.getMonth() + 1, now.getDate()]);
  // 지금 보이는 만큼을 재서 견준다
  const shown = () => page.evaluate(() => ({ note: document.querySelector('.note.on')?.textContent, lit: document.querySelector('.band.lit')?.getAttribute('aria-label').replace(/ [^ ]* ?[^ ]*, 이 시대로 확대$/, '') })); // 곧 사라지므로 누르자마자 읽는다
  const fits = async (era, text, said) => {
    const [a, b] = [era.from, era.open ? NOW : era.to].map(t => L.place(t)), v = await page.evaluate(() => { dispatchEvent(new Event('pagehide')); const v = JSON.parse(localStorage.getItem('history-timeline.view')), W = document.querySelector('.axis').clientWidth, p = [...document.querySelectorAll('.side')].find(e => e.checkVisibility())?.getBoundingClientRect(); return { ...v, W, free: W - (p && p.width < innerWidth ? p.width : 0) }; }); // free: 옆 칸이 덮지 않은 너비
    Object.assign(v, said);
    const x = q => v.W / 2 + (q - v.mid) * v.W * v.zoom, [l, r] = [x(a), x(b)], full = Math.min(90, 0.92 * v.free / v.W / (b - a));
    if (Math.abs(v.zoom / full - 1) > 0.001) note(`${text} 배율 ${v.zoom}, 맞는 배율 ${full}`);
    if (l < -1 || r > v.free + 1 || (full < 90 && r - l < v.free * 0.9)) note(`${text} ${Math.round(l)}~${Math.round(r)} / ${v.free}`);
    if (!v.lit || !era.name.startsWith(v.lit.slice(0, 2)) || !v.note?.replace(/\u00a0/g, ' ').startsWith(`${era.name} ${T.when(era)}`)) note(`${text} 이름 표시 ${v.note} / ${v.lit}`);
    if (era.open && !v.note.endsWith('오늘까지')) note(`${text} 오늘까지`);
  };
  // 전체 보기에서 줄마다 모든 시대를: 띠의 가운데(카드가 없는 곳)를 누른다. 아주 좁은 띠도.
  let tried = 0, tiny = 0;
  for (const region of new Set(BASE.나라.slice(1).map(r => r[1]))) for (const land of BASE.나라.slice(1).filter(r => r[1] === region).map(r => r[2] === '여러 나라' ? null : r[2])) {
    for (const era of ALL.eras.filter(e => e.region === region && e.land === land)) {
      if (w < 1000 && tried++ % 3) continue; // 폰에서는 셋 가운데 하나만
      const spot = await page.evaluate(([lane, a, b]) => {
        const el = [...document.querySelectorAll('.lane')].find(l => l.getAttribute('aria-label') === lane), W = document.querySelector('.axis').clientWidth, left = document.querySelector('.axis').getBoundingClientRect().left;
        return { x0: left + a * W, x1: left + b * W };
      }, [land || region, L.place(era.from), L.place(era.to)]);
      const at = await page.evaluate(([lane, x0, x1]) => {
        const el = [...document.querySelectorAll('.lane')].find(l => l.getAttribute('aria-label') === lane), r = el.getBoundingClientRect(), x = (x0 + x1) / 2, s = document.getElementById('stage').getBoundingClientRect(), taken = (x, y) => [...Models.stood, ...Ground.posts].some(({ box: [l, t, r, b] }) => x - s.left >= l - 1 && x - s.left <= r + 1 && y - s.top >= t - 1 && y - s.top <= b + 1); // 모형을 누르면 그 사건이 열린다
        for (let dy = 2; dy < r.height; dy += 3) for (const dx of [0, 3, -3, (x1 - x0) / 4, (x0 - x1) / 4]) { const t = document.elementFromPoint(x + dx, r.top + dy); if (t && el.contains(t) && !taken(x + dx, r.top + dy)) return [x + dx, r.top + dy]; }
        return null;
      }, [land || region, spot.x0, spot.x1]);
      if (!at) continue; // 카드에 다 가려진 띠
      if (spot.x1 - spot.x0 < 44) tiny++;
      await page.mouse.click(...at); const said = await shown(); await settle(page);
      await fits(era, `${land || region} ${era.name}`, said);
      await page.click('#back'); await settle(page);
    }
  }
  // 카드는 카드, 끌기는 끌기
  const card = await page.locator('.air .card:visible').first().boundingBox(), level = () => page.locator('#level').textContent();
  await page.mouse.click(card.x + 40, card.y + 30); assert.equal(await level(), '전체'); assert(await page.locator('#story').isVisible()); await page.keyboard.press('Escape'); await settle(page);
  const more = await page.evaluate(() => [...document.querySelectorAll('.air .chip')].map(c => { const r = c.getBoundingClientRect(); return [c, r.left + r.width / 2, r.top + r.height / 2]; }).find(([c, x, y]) => c.contains(document.elementFromPoint(x, y)))?.slice(1));
  if (more) await page.mouse.click(...more); else await page.click('#when');
  assert.equal(await page.locator(':popover-open').count(), 1);
  // 떠 있는 창을 닫으려고 빈 곳을 누른 것은 시대로 가지 않는다
  const empty = await page.evaluate(() => { for (const l of document.querySelectorAll('.lane')) { const r = l.getBoundingClientRect(); for (let x = r.right - 5; x > 100; x -= 7) for (let y = r.top + 4; y < r.bottom; y += 6) if (document.elementFromPoint(x, y)?.matches('.band')) return [x, y]; } });
  await page.mouse.click(...empty); await settle(page); assert.equal(await page.locator(':popover-open').count(), 0); assert.equal(await level(), '전체', '창을 닫는 누르기');
  await page.mouse.move(...empty); await page.mouse.down(); await page.mouse.move(empty[0] - 30, empty[1], { steps: 3 }); await page.mouse.up(); await settle(page); assert.equal(await level(), '전체', '끌기');
  // 옆 칸이 열려 있으면 남은 너비에 맞춘다
  await choose(page, '3·1 운동'); const jo = ALL.eras.find(e => e.name === '일제 강점기');
  await page.locator('.home .band[aria-label^="일제 강점기"]').focus(); await page.keyboard.press('Enter'); let said = await shown(); await settle(page); await fits(jo, '옆 칸을 연 채 자판으로', said);
  // 화살표로 앞 시대
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Enter'); said = await shown(); await settle(page); await fits(ALL.eras.find(e => e.name === '대한 제국'), '화살표로 앞 시대', said);
  await page.screenshot({ path: png(`${name}-era`) });
  await page.context().close();
  console.log(`${name} 시대로 가기: 띠 가운데를 눌러 봄, 그중 손가락보다 좁은 띠 ${tiny}개`);
}

// 파일 하나짜리: 다른 폴더에 그 파일만 두고, 인터넷 없이. 그다음 인터넷이 되면 시트를 읽는지.
async function file() {
  const { build, OUT } = need('../tools/make-html.js');
  assert.equal(fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n'), build(), 'history-timeline.html이 옛것이다. node tools/make-html.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), '연표 시험 ')), copy = path.join(dir, 'history-timeline.html');
  fs.copyFileSync(OUT, copy);
  const url = pathToFileURL(copy).href, ctx = await browser.newContext({ viewport: { width: 1180, height: 820 } }), asked = [];
  await ctx.setOffline(true);
  ctx.on('request', r => asked.push(r.url())); ctx.on('requestfailed', () => {});
  const page = await ctx.newPage(); page.on('pageerror', e => problems.push('파일 하나: ' + e.message));
  await page.goto(url); await page.waitForFunction(() => /보여 줘요/.test(document.getElementById('source').textContent));
  assert.equal(await page.locator('.card').count(), EVENTS.length);
  assert(asked.every(u => u === url || u.startsWith('https://docs.google.com/')), '다른 파일을 찾음: ' + asked);
  await choose(page, '프랑스 대혁명'); assert.deepEqual(await told(page), expected(periodOf('프랑스 대혁명')));
  assert.match(await page.locator('#source').textContent(), /프로그램에 든 표/);
  assert(fs.statSync(OUT).size < 12 * 1024 * 1024, '12MB를 넘음');
  await page.evaluate(() => Bubble.close());
  const seen = await page.evaluate(async () => { // 그림을 하나씩 정말 풀어 본다
    let n = 0;
    for (const src of Object.values(SMALL)) { const i = new Image(); i.src = src; await i.decode(); if (Math.max(i.naturalWidth, i.naturalHeight) >= 300) n++; }
    return n;
  });
  assert(seen && seen === await page.evaluate(() => Object.keys(SMALL).length), '인터넷 없이 안 보이는 그림이 있음'); // 그림이 아직 없는 새 사건은 pictures.test.js가 알려 준다
  await page.evaluate(() => document.querySelector('.card:not([hidden])').click());
  await page.waitForFunction(() => document.querySelector('#photo img')?.naturalWidth > 300);
  await page.screenshot({ path: png('one-file-offline') });
  // 표에 인터넷 주소가 적힌 사건도 가진 그림이 있으면 그것을 보여 준다
  const away = await page.evaluate(async () => { const no = []; for (const c of document.querySelectorAll('.card')) { c.click(); await new Promise(r => setTimeout(r, 20)); const i = document.querySelector('#photo img'); if (!i || i.src.startsWith('http')) no.push(document.getElementById('title').textContent); } return no.sort(); });
  assert.deepEqual(away, EVENTS.filter(e => !need('../js/pictures.js')[e.id]).map(e => e.title).sort());
  await ctx.close();
  const rows = BASE.사건.map(r => [...r]); rows[1][BASE.사건[0].indexOf('제목')] = '시트에서 온 제목';
  const on = await open(390, 844, { ...BASE, 사건: rows }, null, null, null, url);
  assert.equal(await on.locator('.card b', { hasText: '시트에서 온 제목' }).count(), 1);
  await on.context().close(); fs.rmSync(dir, { recursive: true });
  console.log('파일 하나: 다른 폴더, 인터넷 없이, 인터넷이 될 때 통과');
}

// 끌기와 확대가 매끄러운지. 폰 흉내는 CPU를 4배 느리게 한다. 다른 시험이 끝난 뒤에 혼자 잰다.
// 평면에서 한국 줄까지 가는 관계선이 줄에 가려지지 않고, 까닭 글은 선 위에 남는지. 선을 껐다 켜며 같은 자리의 그림을 견준다
async function over(w, h) {
  const page = await open(w, h, BASE, null, 'reduce'), name = `${w}x${h} 평면 관계선`;
  await page.evaluate(() => { const d = Links.draw; Links.draw = a => { window.drawn = a; d(a); }; });
  await choose(page, '몽골의 고려 침입'); await page.locator('#places [aria-current]').click(); await settle(page); await page.waitForTimeout(150);
  const { home, notes } = await page.evaluate(() => {
    const st = document.getElementById('stage').getBoundingClientRect(), low = document.querySelector('.lane.home').getBoundingClientRect().bottom, box = e => e.getBoundingClientRect();
    const has = (r, [x, y], m) => x > r.left - m && x < r.right + m && y > r.top - m && y < r.bottom + m, why = [...document.querySelectorAll('.why')].filter(e => e.checkVisibility()).map(box), card = [...document.querySelectorAll('.air .card, .air .chip, .side, .foot, #globe')].filter(e => e.checkVisibility()).map(box);
    const points = drawn.ties.filter(t => t.strong && t.id.includes('K')).flatMap(t => t.points.slice(1).flatMap(([x, y], i) => [0, 0.25, 0.5, 0.75].map(k => [x + (t.points[i][0] - x) * k + st.left, y + (t.points[i][1] - y) * k + st.top])));
    return { home: points.filter(p => p[1] < low - 6 && p[1] > st.top + 6 && p[0] > box(document.querySelector('.name')).right + 6 && p[0] < st.right - 6 && ![...why, ...card].some(r => has(r, p, 5))), notes: points.filter(p => why.some(r => has(r, p, -6))) };
  });
  const look = async ([x, y]) => (await page.screenshot({ clip: { x: x - 3, y: y - 3, width: 6, height: 6 } })).toString('base64');
  const pick = list => [0, 0.5, 1].map(t => list[Math.round(t * (list.length - 1))]), at = [...pick(home), ...(notes.length ? pick(notes) : [])];
  assert(home.length, `${name}: 한국 줄 안에 선이 없음`);
  await page.addStyleTag({ content: '.why { background: #fff !important; color: transparent !important; }' }); // 비치는 바탕과 글자 가장자리는 빼고 앞뒤만 본다
  const on = []; for (const p of at) on.push(await look(p));
  await page.screenshot({ path: png(`${w}x${h}-lines`) });
  await page.addStyleTag({ content: '.lines { visibility: hidden; }' });
  for (const [i, p] of at.entries()) { const same = await look(p) === on[i]; if (i < 3 ? same : !same) problems.push(`${name}: ${i < 3 ? '한국 줄에 가려짐' : '까닭 글 위로 지나감'} ${p.map(Math.round)}`); }
  await page.context().close(); console.log(`${name} 봄, 한국 줄 안 ${home.length}곳, 까닭 글 밑 ${notes.length}곳`);
}

// 글자색과 바탕의 대비, 그림 글자가 남지 않았는지, 까닭은 몇 개만 보이다가 이어진 카드를 가리키면 나오는지, 덮인 시대 이름이 없는지
async function style(w, h) {
  const page = await open(w, h, BASE, null, 'reduce'), name = `${w}x${h} 모양`, note = x => problems.push(`${name}: ${x}`);
  await page.evaluate(() => { const d = Links.draw; Links.draw = a => { window.drawn = a; d(a); }; });
  const check = async at => (await page.evaluate(() => {
    const g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }), out = [];
    const rgb = (c, on = [255, 255, 255]) => { g.fillStyle = `rgb(${on})`; g.fillRect(0, 0, 1, 1); g.fillStyle = c; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const light = c => { const [r, q, b] = c.map(v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * q + 0.0722 * b; };
    const ratio = (a, b) => { const [x, y] = [light(a), light(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const bands = [...document.querySelectorAll('.band')].map(b => rgb(getComputedStyle(b).backgroundColor)), dark = bands.sort((a, b) => light(a) - light(b))[0] || [255, 255, 255];
    const under = el => { const list = []; for (let e = el; e; e = e.parentElement) { list.push(getComputedStyle(e).backgroundColor); } return list.reduceRight((on, c) => rgb(c, on), [255, 255, 255]); };
    const seen = new Set();
    for (const el of document.querySelectorAll('body *')) {
      const text = [...el.childNodes].filter(n => n.nodeType === 3 && n.data.trim()).map(n => n.data.trim()).join(' ');
      if (!text || el.tagName === 'SCRIPT' || !el.checkVisibility({ opacityProperty: true })) continue;
      const s = getComputedStyle(el), r = ratio(rgb(s.color, under(el)), under(el)), key = `${el.tagName}.${el.className}#${el.id}`;
      if (r < 4.5 && !seen.has(key) && s.color !== 'rgba(0, 0, 0, 0)') { seen.add(key); out.push(`${key} "${text.slice(0, 20)}" 대비 ${r.toFixed(2)}`); }
      if (/[\u{1F300}-\u{1FAFF}\u2600-\u27BF◀▶▲▼↺↻]/u.test(text)) out.push(`그림 글자 ${text}`);
    }
    for (const c of ['#5d6472', '#3f4655']) if (ratio(rgb(c), dark) < 4.5) out.push(`바닥 글 ${c} 대비 ${ratio(rgb(c), dark)}`);
    return out;
  })).forEach(x => note(`${at} ${x}`));
  const count = () => page.locator('.why:visible').count();
  await check('처음'); for (const n of [2, 3]) { await slide(page, n); await check(`${n}단계`); } await slide(page, 1);
  await page.click('#choose'); await check('나라 고르기'); await page.keyboard.press('Escape');
  await page.click('#theme'); await check('테마 목록'); await page.keyboard.press('Escape');
  await tap(page, '#parent'); assert(await page.locator('#menu').isVisible(), '부모 메뉴가 열림'); await check('부모 메뉴'); await page.keyboard.press('Escape');
  await choose(page, '제2차 세계 대전'); await check('이때 세계는'); await page.locator('#places [aria-current]').click(); await settle(page); await page.waitForTimeout(100); await check('설명 창');
  const few = await count(); if (few < 1 || few > 3) note(`까닭 ${few}개`);
  if (w > 600 && h > 600) { // 적히지 않은 선을 마우스로 가리키면 그 까닭도
    const told = await page.locator('.why:visible').allTextContents(), at = await page.evaluate(told => { const s = document.getElementById('stage').getBoundingClientRect(); return drawn.ties.filter(t => t.strong && !told.includes(t.text)).flatMap(t => t.points.map(([x, y]) => [x + s.left, y + s.top, t.text])).filter(([x, y]) => document.elementFromPoint(x, y)?.closest('.floor')); }, told);
    let more = false; for (const [x, y] of at.filter((_, i) => i % 3 === 0).slice(0, 30)) { await page.mouse.move(x, y); await page.waitForTimeout(40); if (more = (await page.locator('.why:visible').allTextContents()).some(t => !told.includes(t))) break; }
    if (!more) note(`가리킨 선 ${at.length}곳에서 까닭이 나오지 않음`);
    await page.mouse.move(5, 5);
  }
  await page.keyboard.press('Escape'); await page.click('#deep'); await settle(page); await page.waitForTimeout(100); await check('3D');
  const theme = page.locator('#themes .item').first(); await page.click('#theme'); await theme.click(); await settle(page); await check('테마');
  await page.screenshot({ path: png(`${w}x${h}-look`) });
  await page.context().close();
}

// 사건의 모형: 제 해와 줄에 서고, 카드와 겹치지 않고, 정말 그려지고, 눌리고, 다가가면 커지고, WebGL이 없으면 없이도 되는지
async function models(w, h) {
  const { of } = need('../js/shapes.js'), kinds = [...new Map(EVENTS.map(e => [of(e), e])).values()], mine = kinds.filter((_, i) => i % 9 === 0), name = `${w}x${h} 모형`, note = x => problems.push(`${name}: ${x}`);
  const pick = async (page, title) => { await page.click('#when'); await page.locator('#find').fill(title); await page.locator('#found .item', { has: page.locator(`b:text-is("${title}")`) }).first().click(); await settle(page); await page.locator('#places [aria-current]').click(); await settle(page); };
  const page = await open(w, h, BASE, null, 'reduce');
  await page.evaluate(() => { const d = Models.draw, l = Links.draw; Models.draw = a => { window.stood = a; d(a); }; Links.draw = a => { window.drawn = a; l(a); }; });
  const look = id => page.evaluate(id => {
    const m = stood.find(m => m.e.id === id), s = document.getElementById('stage').getBoundingClientRect(), c = document.querySelector('.card.now'), r = c?.checkVisibility() && c.getBoundingClientRect(), p = drawn.poles.find(p => p.id === id), t = document.querySelector('.now-year');
    return m && { box: m.box, size: m.size, card: r && [r.left - s.left, r.top - s.top, r.right - s.left, r.bottom - s.top], foot: p?.foot, from: p?.from, base: Space.camera && p && (() => { const e = m.eye, f = e.sr * m.at[0] + e.cr * m.at[1], k = e.k * e.d / (e.d - f * e.st); return [e.cx + (e.cr * m.at[0] - e.sr * m.at[1]) * k, e.cy + f * e.ct * k]; })(), left: s.left, top: s.top, W: s.width, H: s.height };
  }, id);
  const cross = (a, b) => a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1;
  const shot = async (v, hide) => { await page.evaluate(h => { document.querySelector('.models').style.visibility = h ? 'hidden' : ''; }, hide); const [x0, y0, x1, y1] = v.box, x = Math.max(0, x0), y = Math.max(0, y0); return (await page.screenshot({ clip: { x: v.left + x, y: v.top + y, width: Math.max(4, Math.min(v.W, x1) - x), height: Math.max(4, Math.min(v.H, y1) - y) } })).toString('base64'); };
  const check = async (e, at) => {
    const v = await look(e.id); if (!v) return note(`${at} ${e.title} 모형이 없음`);
    if (v.card && cross(v.card, v.box.map((x, i) => x + (i < 2 ? 4 : -4)))) note(`${at} ${e.title} 카드와 겹침 ${v.card.map(Math.round)} / ${v.box.map(Math.round)}`);
    if (v.foot && Math.hypot(v.foot[0] - v.base[0], v.foot[1] - v.base[1]) > 1) note(`${at} ${e.title} 판의 자리와 어긋남 ${v.foot} ${v.base}`);
    const a = await shot(v, false), b = await shot(v, true); await shot(v, false);
    const under = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.card, .chip'), [v.left + (v.box[0] + v.box[2]) / 2, v.top + (v.box[1] + v.box[3]) / 2]); // 자리가 없던 것을 고르면 앞의 카드에 가려지기도 한다
    if (a === b && !under) note(`${at} ${e.title} 그려지지 않음`);
    return v;
  };
  if (!await page.evaluate(() => [...document.querySelectorAll('.card .place')].some(p => p.checkVisibility() && p.textContent === '한국'))) note('전체 보기에 한국 카드가 없음');
  for (const e of mine) { await pick(page, e.title); await page.waitForTimeout(60); await check(e, '평면'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); }
  const ship = EVENTS.find(e => of(e) === 'shipCross'); assert.equal(ship.title, '콜럼버스 항해'); await pick(page, ship.title); await check(ship, '평면'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await pick(page, ship.title); await page.click('#deep'); await settle(page); await page.waitForTimeout(100);
  await check(ship, '3D 0도'); await page.screenshot({ path: png(`${w}x${h}-models`) });
  for (let i = 0; i < 6; i++) await page.click('.turns button >> nth=0'); await settle(page); await page.waitForTimeout(100); await check(ship, '3D 90도');
  for (let i = 0; i < 6; i++) await page.click('.turns button >> nth=1'); await settle(page);
  // 모형을 누르면 그 사건이 열린다
  await page.keyboard.press('Escape'); await settle(page); await page.waitForTimeout(100);
  const v = await look(ship.id);
  if (!v) note('닫은 뒤 모형이 없음'); else {
    const at = [v.left + (v.box[0] + v.box[2]) / 2, v.top + v.box[3] - 6], on = await page.evaluate(([x, y]) => !document.elementFromPoint(x, y)?.closest('.card, .chip, .name'), at);
    if (on) { await page.mouse.click(...at); await settle(page); if (await page.locator('#title').textContent() !== ship.title || !await page.locator('#story').isVisible()) note('눌러도 설명이 안 열림'); await page.keyboard.press('Escape'); } else note('모형 위에 카드가 있음');
  }
  await page.keyboard.press('Escape'); await page.click('#back'); await settle(page); const sizes = [];
  for (const n of [1, 2, 3]) { await slide(page, n); await page.waitForTimeout(60); sizes.push(await page.evaluate(() => Math.max(0, ...stood.map(m => m.size)))); }
  if (!(sizes[0] > 9 && sizes[2] > sizes[0] * 1.2)) note(`다가가도 커지지 않음 ${sizes.map(Math.round)}`);
  await page.context().close();
  const bare = await browser.newContext({ viewport: { width: w, height: h } }); await bare.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : get.call(this, t, ...a); }; });
  const plain = await open(w, h, BASE, bare); await pick(plain, '콜럼버스 항해'); await plain.click('#deep'); await settle(plain);
  if (!await plain.locator('.card.now').isVisible()) note('WebGL이 없을 때 카드가 안 보임'); await bare.close(); console.log(`${name} 봄, 크기 ${sizes.map(Math.round)}`);
}

/* 지도처럼: 가리킨 곳이 확대, 축소, 돌리기, 기울이기, 두 손가락 뒤에도 그 자리에 있는지.
   평면은 마우스 아래의 연도와 줄 안의 높이를, 3D는 고른 사건의 기둥이 닿은 바닥을 화면에서 다시 재어 본다. */
async function anchor(w, h) {
  const page = await open(w, h, BASE, null, 'reduce'), name = `${w}x${h} 중심점`, off = [], wait = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.evaluate(() => { const d = Links.draw; Links.draw = a => { window.drawn = a; d(a); }; });
  const cdp = await page.context().newCDPSession(page), touch = (type, ps) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: ps.map(([x, y], id) => ({ x, y, id })) });
  const go = async t => { await page.click('#when'); await page.locator('#find').fill(t); await page.locator('#found .item', { has: page.locator(`b:text-is("${t}")`) }).first().click(); await settle(page); await page.evaluate(() => document.querySelector('#places [aria-current]').click()); await settle(page);
    const id = EVENTS.find(e => e.title === t).id, st = await page.locator('#stage').boundingBox(), y = await page.locator('#deep').textContent() === '평면 보기' ? (await foot(id))[1] : 0, over = y - (st.y + st.height - 110);
    if (over > 0) { const x = st.x + 110, y = st.y + st.height - 60; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - over, { steps: 4 }); await page.mouse.up(); await settle(page); } }; // 낮은 화면에서는 모형과 카드를 먼저 보여 발이 밑에 있다
  await page.addStyleTag({ content: '.side { opacity: 0; pointer-events: none; }' }); // 창이 덮은 곳의 판도 재려고
  const foot = async id => { await wait(); return page.evaluate(id => { const s = document.getElementById('stage').getBoundingClientRect(), f = drawn.poles.find(p => p.id === id).foot; return [s.left + f[0], s.top + f[1]]; }, id); };
  const lane = n => page.evaluate(n => { const r = [...document.querySelectorAll('.lane')].find(l => l.getAttribute('aria-label') === n).getBoundingClientRect(); return [r.top, r.height]; }, n);
  // 지금 마우스(at) 아래에 있는 판의 자리를 적어 두고, 나중에 그 자리가 화면 어디에 있는지 알려 주는 함수를 준다
  async function pin(deep, e, at) {
    await wait();
    const v = await where(page);
    const tallOf = () => page.evaluate(n => parseFloat([...document.querySelectorAll('.lane')].find(l => l.getAttribute('aria-label') === n).style.height), e.land);
    if (deep) { const f = await foot(e.id), d = [f[0] - at[0], f[1] - at[1]], t = await tallOf(); return async () => { const k = (await where(page)).zoom / v.zoom, g = await foot(e.id); return [g[0] - d[0] * k, g[1] - d[1] * await tallOf() / t]; }; }
    const u = v.mid + (at[0] - v.left - v.W / 2) / (v.W * v.zoom), [y, high] = await lane(e.land), f = (at[1] - y) / high;
    return async () => { await wait(); const n = await where(page), [y, high] = await lane(e.land); return [n.left + n.W / 2 + (u - n.mid) * n.W * n.zoom, y + f * high]; };
  }
  const same = async (now, at, what, most = 1) => { const p = await now(), d = Math.hypot(p[0] - at[0], p[1] - at[1]); off.push(d); if (!(d < most)) problems.push(`${name} ${what}: ${at.map(Math.round)}에서 ${p.map(Math.round)}로 ${d.toFixed(1)}px 움직임`); };
  const zoomTo = async z => { for (let i = 0; i < 40; i++) { const k = z / (await where(page)).zoom; if (Math.abs(k - 1) < 0.01) return; await page.mouse.wheel(0, Math.max(-120, Math.min(120, -Math.log(k) / 0.0025))); await wait(); } };
  for (const deep of [false, true]) {
    if (deep) await page.click('#deep');
    for (const title of ['훈민정음 창제', '미국 독립 선언', '메이지 유신']) {
      const e = EVENTS.find(e => e.title === title), what = `${deep ? '3D' : '평면'} ${title}`;
      if (!deep && await page.locator('#fold').textContent() === '모두 펴기') await tap(page, '#fold');
      await go(title);
      for (const [n, times] of deep ? [[-1, 0], [0, 2], [2, 6], [0, 12], [-2, 18]] : [[0, 0]]) { // 기울이기와 돌리기 단추를 누르는 횟수
        await page.click('#back'); await settle(page);
        for (const [b, k] of [[0, times], [n > 0 ? 2 : 3, Math.abs(n)]]) for (let i = 0; i < k; i++) { await page.locator('.turns button').nth(b).click(); await wait(); }
        if (deep) await go(title);
        const [row, high] = deep ? [] : await lane(e.land); let v = await where(page); const at = (deep ? await foot(e.id) : [v.left + L.place(e.t) * v.W, row + high * 0.6]).map(Math.round); let now = await pin(deep, e, at);
        await page.mouse.move(...at);
        for (const z of [2, 5, 12, 20, 8, 3.5]) { await zoomTo(z); await same(now, at, `${what} ${z}배`, deep ? 2.5 : 0.5); if (deep) now = await pin(deep, e, at); } // 3D는 기둥과 마우스의 1px 안쪽 차이도 함께 커지므로 걸음마다 다시 잰다
        if (!deep) continue;
        const a = await where(page), here = await pin(deep, e, at);
        const from = [Math.round(v.left + v.W * 0.3), at[1] + 40]; await page.mouse.move(...from); await page.mouse.down({ button: 'right' }); // 확대한 곳이 아닌 데서 돌린다
        let b; for (const [dx, dy] of [[30, 10], [-40, 50], [60, -60]]) { await page.mouse.move(from[0] + dx, from[1] + dy, { steps: 4 }); await same(here, at, `${what} 돌리기 ${dx},${dy}`, 2); b ||= await where(page); }
        await page.mouse.up({ button: 'right' }); assert(a.tilt !== b.tilt || a.turn !== b.turn, '돌고 기울어야 한다');
      }
      // 두 손가락: 가운데를 중심으로 벌리고, 3D에서는 비틀어 돌린다. 끌기: 잡은 곳이 따라온다
      const st = await page.locator('#stage').boundingBox(), at = [Math.round(st.x + st.width * 0.6), Math.round(st.y + st.height * 0.55)], f = (d, t) => [1, -1].map(k => [at[0] + k * d * Math.cos(t), at[1] + k * d * Math.sin(t)]);
      await go(title); // 가운데로
      const p = deep ? (await foot(e.id)).map(Math.round) : at, now = await pin(deep, e, p); at.splice(0, 2, ...p);
      await touch('touchStart', f(30, 0)); for (let i = 1; i <= 8; i++) await touch('touchMove', f(30 + i * 4, deep ? i * 0.02 : 0)); await same(now, at, `${what} 두 손가락`, 2.5); await touch('touchEnd', []);
      const to = [at[0] - 30, at[1] + ((await where(page)).low < 0.5 ? -12 : 12)], held = await pin(deep, e, at); await page.mouse.move(...at); await page.mouse.down(); await page.mouse.move(...to, { steps: 5 }); await same(held, to, `${what} 끌기`, 2); await page.mouse.up();
      await page.keyboard.press('Escape'); await settle(page);
    }
  }
  await page.context().close(); console.log(`${name} ${off.length}번 재서 가장 크게 움직인 것 ${Math.max(...off).toFixed(2)}px`);
}

// 위쪽 단추의 글자가 어느 폭에서나 칸 안에 다 들어가는지
async function head(some) {
  const page = await open(1000, 700, BASE, null, 'reduce');
  if (some) { await page.click('#choose'); await page.locator('#chooser label', { hasText: '일본' }).first().click(); await page.keyboard.press('Escape'); }
  for (let w = 320; w <= 1000; w += 5) {
    await page.setViewportSize({ width: w, height: 700 });
    const bad = await page.evaluate(() => [...document.querySelectorAll('header.bar button')].filter(e => e.checkVisibility()).filter(e => { const g = document.createRange(); g.selectNodeContents(e); const q = g.getBoundingClientRect(), r = e.getBoundingClientRect(); return q.top < 0 || q.bottom > 44 || q.left < r.left - 1 || q.right > r.right + 1 || r.right > innerWidth + 1; }).map(e => e.textContent));
    if (bad.length) problems.push(`폭 ${w}${some ? ' 나라 고름' : ''}: 위쪽 단추가 잘림 ${bad}`);
  }
  await page.context().close(); console.log(`위쪽 단추 폭 320~1000${some ? ' 나라 고름' : ''} 봄`);
}

// 3D에서 단추나 화살표를 빠르게 두 번 눌러도 두 칸만큼 움직이는지
async function twice() {
  const page = await open(1180, 820, BASE), now = async () => { await page.evaluate(() => new Promise(r => { let n = 40; const f = () => n-- ? requestAnimationFrame(f) : r(); f(); })); await page.waitForTimeout(500); /* 움직임이 끝날 만큼 그려진 뒤, 저장될 때까지 */ return page.evaluate(() => { const v = JSON.parse(localStorage.getItem('history-timeline.view')); return [v.tilt, v.turn].map(n => Math.round(n * 100) / 100); }); };
  await page.click('#deep'); assert.deepEqual(await now(), [50, 0]);
  const press = (n, times) => page.evaluate(async ([n, times]) => { for (let i = 0; i < times; i++) { document.querySelectorAll('.turns button')[n].click(); await new Promise(r => setTimeout(r, 80)); } }, [n, times]);
  await press(0, 2); assert.deepEqual(await now(), [50, 30], '돌리기 두 번');
  await press(3, 2); assert.deepEqual(await now(), [30, 30], '기울이기 두 번');
  await press(3, 5); await press(2, 1); assert.deepEqual(await now(), [10, 30], '끝에서 더 누른 것은 쌓이지 않음'); await press(0, 23); assert.deepEqual(await now(), [10, 15], '한 바퀴 넘게 돈다');
  await page.evaluate(() => { const b = document.querySelectorAll('.turns button'); b[1].click(); b[2].click(); }); assert.deepEqual(await now(), [20, 0], '돌리며 기울이기');
  await page.locator('#stage').focus(); await page.keyboard.press('Shift+ArrowUp'); await page.keyboard.press('Shift+ArrowUp'); assert.deepEqual(await now(), [40, 0], '화살표 두 번');
  await page.context().close(); console.log('3D 단추 빠르게 두 번 통과');
}

async function speed(w, h, slow, in3d) {
  const page = await open(w, h, null, null, undefined, await chromium.launch({ channel: 'msedge', args: ['--disable-gpu', '--disable-3d-apis'] })), // 그래픽카드로 화면을 넘기는 시간은 빼고. 모형은 그래픽카드 없이 그리면 몇 배 느려서 뺀다
    cdp = await page.context().newCDPSession(page);
  if (await page.locator('#fold').textContent() === '모두 펴기') await tap(page, '#fold');
  if (in3d) await page.click('#deep');
  await slide(page, 3);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
  const run = async move => {
    await page.evaluate(() => { window.gaps = []; let last = performance.now(); const f = now => { gaps.push(now - last); last = now; window.raf = requestAnimationFrame(f); }; window.raf = requestAnimationFrame(f); });
    await move();
    return page.evaluate(() => { cancelAnimationFrame(raf); const g = gaps.slice(2).sort((a, b) => a - b); return { 장: g.length, 가운데: +g[g.length >> 1].toFixed(1), '95%': +g[Math.floor(g.length * 0.95)].toFixed(1), 가장긴: +g.at(-1).toFixed(1) }; });
  };
  const drag = await run(async () => { await page.mouse.move(w * 0.8, h * 0.7); await page.mouse.down(); for (let i = 0; i < 90; i++) { await page.mouse.move(w * 0.8 - i * w * 0.007, h * 0.7 - i * 2); await page.waitForTimeout(8); } await page.mouse.up(); });
  const zoom = await run(async () => { await page.mouse.move(w * 0.6, h * 0.6); for (let i = 0; i < 60; i++) { await page.mouse.wheel(0, i < 30 ? -40 : 40); await page.waitForTimeout(12); } });
  // 시기로 날아가기: 모음을 연 채로
  const flight = await run(async () => { await page.click('#when'); await page.locator('#found .item', { hasText: '고려 건국' }).click(); await page.waitForTimeout(1300); });
  const along = await run(async () => { await page.mouse.move(w * 0.5, h * 0.3); await page.mouse.down(); for (let i = 0; i < 60; i++) { await page.mouse.move(w * 0.5 - i * 3, h * 0.3); await page.waitForTimeout(8); } await page.mouse.up(); });
  const lean = in3d && await run(async () => { await page.mouse.move(w * 0.5, h * 0.6); await page.mouse.down({ button: 'right' }); for (let i = 0; i < 60; i++) { await page.mouse.move(w * 0.5 + (i > 5 ? i - 5 : 0), h * 0.6 - 60 * Math.sin(i / 10)); await page.waitForTimeout(8); } await page.mouse.up({ button: 'right' }); });
  console.log(`${w}x${h}${in3d ? ` 3D 기울이기 ${JSON.stringify(lean)}` : ''}${slow > 1 ? ` CPU ${slow}배 느리게` : ''} 사건 ${EVENTS.length}개, 장면 사이 ms: 끌기 ${JSON.stringify(drag)} 확대 ${JSON.stringify(zoom)} 시기로 가기 ${JSON.stringify(flight)} 띠를 두고 끌기 ${JSON.stringify(along)}`);
  // 그래픽카드를 안 쓰는 가장 나쁜 조건이라, 기울인 판을 그리는 3D와 네 배 느린 폰은 51(그래픽카드를 쓰면 19, 사건으로 날아갈 때는 지구본도 함께 돈다), 목록이 열리고 닫히는 순간이 든 시기로 가기는 102까지 본다
  const most = in3d || slow > 1 ? 51 : 34;
  if ([drag, zoom, along, lean].some(g => g && g['95%'] > most) || flight['95%'] > (slow > 1 ? 102 : most)) problems.push(`${w}x${h}${in3d ? ' 3D' : ''} 끌기나 확대가 끊김`);
  await page.context().browser().close();
}

// 테마 따라가기: 그 테마의 사건만 차례대로 길로 이어지고, 넘길 때마다 그 사건으로 가며 한마디가 나온다
async function theme(w, h) {
  const page = await open(w, h, BASE, null, 'reduce'), name = `${w}x${h} 테마`, note = x => problems.push(`${name}: ${x}`), want = ALL.themes.map(t => ({ ...t, stops: t.stops.filter(s => s.state !== '숨김') })).filter(t => t.stops.length > 1);
  await page.evaluate(() => { const d = Links.draw; Links.draw = a => { window.drawn = a; d(a); }; });
  await page.click('#theme');
  assert.deepEqual(await page.locator('#themes b').allTextContents(), want.map(t => t.name));
  for (const r of await page.evaluate(() => [...document.querySelectorAll('#themes .item')].map(e => e.getBoundingClientRect().height))) assert(r >= 43.9);
  await page.screenshot({ path: png(`${w}x${h}-themes`) }); await page.keyboard.press('Escape');
  const see = () => page.evaluate(() => { const s = document.getElementById('stage').getBoundingClientRect(), c = document.querySelector('.card.now'), r = c?.getBoundingClientRect(), bar = document.getElementById('trail'); return {
    now: c?.checkVisibility() && r.left >= s.left + 60 && r.right <= s.right && r.top >= s.top && r.bottom <= s.bottom && c.contains(document.elementFromPoint(r.left + 60, r.bottom - 8)) ? c.querySelector('b').textContent : '안 보임', text: document.getElementById('word').textContent, route: document.getElementById('route').textContent,
    cards: document.querySelectorAll('.air .card').length, path: drawn.ties.length, strong: drawn.ties.filter(t => t.strong).length, cut: [...bar.querySelectorAll('p')].some(p => p.scrollWidth > p.clientWidth + 1) || bar.scrollHeight > bar.clientHeight + 1, all: [...document.querySelectorAll('.lane')].every(l => !l.hidden) }; });
  for (const t of want) {
    await page.click('#theme'); await page.locator('#themes .item', { hasText: t.name }).click();
    for (const [i, s] of t.stops.entries()) {
      await settle(page); await page.waitForTimeout(40);
      const v = await see(), at = `${t.name} ${i + 1}`;
      assert.deepEqual([v.now, v.text, v.route], [s.event.title, s.text, `${t.name} ${i + 1}/${t.stops.length}`], at); assert.equal(v.cards, new Set(t.stops.map(s => s.event.id)).size, at); assert.equal(v.path, t.stops.length - 1, at); assert.equal(v.strong, i && i < t.stops.length - 1 ? 2 : 1, at);
      if (v.cut) note(`${at} 글이 잘림`); if (!v.all) note(`${at} 안 보이는 줄`);
      if (i % 5 === 0) (await inspect(page, true)).out.filter(x => !/(스페인·포르투갈|이스라엘·팔레스타인|사우디아라비아|이라크·이란) 잘림/.test(x)).forEach(x => note(`${at} ${x}`)); // 번호가 들어가 이 이름들만 끝이 …로 줄어든다
      await page.evaluate(() => document.getElementById('next').click()); // 끝에서는 눌러도 그대로여야 한다
    }
    await settle(page); assert.equal((await see()).route, `${t.name} ${t.stops.length}/${t.stops.length}`, '끝에서는 더 가지 않는다');
  }
  // 카드를 누르면 설명이 열리고 차례도 그리로, 넘기면 설명도 따라간다. 테마에 없는 것으로 가면 테마를 마친다
  await page.click('#prev'); await settle(page); await page.locator('.card.now').click(); await settle(page);
  const last = want.at(-1).stops; assert.equal(await page.textContent('#title'), last.at(-2).event.title); await page.click('#prev'); await settle(page); assert.equal(await page.textContent('#title'), last.at(-3).event.title);
  await page.screenshot({ path: png(`${w}x${h}-theme`) }); await page.keyboard.press('Escape');
  await page.click('#back'); await settle(page); await page.click('#deep'); await settle(page); await page.click('#next'); await settle(page); assert.equal((await see()).route.split(' ').at(-1), `${last.length - 1}/${last.length}`); (await inspect(page, true)).out.forEach(x => note(`3D ${x}`)); await page.click('#deep');
  await page.click('#leave'); await settle(page); assert(await page.locator('#trail').isHidden()); assert(await page.locator('.air .card').count() > 100); assert.equal(await page.locator('[data-stop]').count(), 0);
  await page.click('#theme'); await page.locator('#themes .item').first().click(); await choose(page, '임진왜란'); assert(await page.locator('#trail').isHidden());
  await page.context().close();
  // 장이 아직 없거나 비어 있어도 연표는 그대로
  if (w === 1600) for (const sheet of [undefined, [BASE['이야기 길'][0]]]) { const p = await open(w, h, { ...BASE, '이야기 길': sheet }, null, 'reduce'); assert(/구글 시트에서 읽었어요/.test(await p.textContent('#source')), await p.textContent('#source')); assert(await p.locator('.air .card').count() > 100); assert.equal(await p.locator('#theme').isVisible(), false); await p.context().close(); }
  console.log(`${name} ${want.length}개, 사건 ${want.reduce((n, t) => n + t.stops.length, 0)}번 넘겨 봄`);
}

// 지구본: 고른 사건의 곳이 한가운데에 오고 칠해지는지, 다른 것을 가리지 않는지, 접고 펴기, 테마와 함께, 자리 칸이 없을 때
async function globe(w, h) {
  const page = await open(w, h, BASE, null, 'reduce'), name = `${w}x${h} 지구본`, note = x => problems.push(`${name}: ${x}`), small = Math.min(w, h) < 600;
  const see = async () => { await settle(page); await page.waitForTimeout(60); return page.evaluate(() => {
    const el = document.getElementById('globe'), box = e => e.getBoundingClientRect(), b = box(el), c = el.querySelector('canvas'), on = el.checkVisibility(), hit = q => [...document.querySelectorAll(q)].some(e => { const r = box(e); return e.checkVisibility({ visibilityProperty: true }) && r.left < b.right - 1 && b.left < r.right - 1 && r.top < b.bottom - 1 && b.top < r.bottom - 1; });
    const now = document.querySelector('.air .card.now'), d = on ? c.getContext('2d').getImageData(0, 0, c.width, c.height).data : []; let orange = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 170 && d[i + 1] > 70 && d[i + 1] < 175 && d[i + 2] < 90) orange++; // 칠한 나라와 그 테두리(점은 빨강)
    return { on, pressed: document.getElementById('ball').getAttribute('aria-pressed') === 'true', center: Globe.center(), text: document.getElementById('spot').textContent, orange, sharp: on && c.width >= c.clientWidth, over: on && (hit('#story, .turns, .bar, #trail, .axis') || b.right > innerWidth || [...el.children].some(e => e.scrollWidth > e.clientWidth + 1)), covers: on && !!now && hit('.air .card.now'), blank: el.querySelector('.x').getBoundingClientRect().width };
  }); };
  const check = async (e, what) => {
    const v = await see();
    if (!v.on || !v.pressed) return note(`${what} 안 보임`);
    if (v.text !== e.spot.name) note(`${what} 글 ${v.text}`);
    if (v.center.some((x, i) => Math.abs(x - e.spot.at[i]) > 0.01)) note(`${what} 가운데 ${v.center}`);
    if (e.title !== '남북 유엔 동시 가입' && v.orange < 4) /* 그 사건은 뉴욕에서 있었고 칠할 나라는 지구 반대편 */ note(`${what} 안 칠해짐 ${v.orange}`);
    if (v.over) note(`${what} 단추나 설명을 가림`); if (v.covers) note(`${what} 고른 카드를 가림`); if (!v.sharp) note(`${what} 흐림`); if (v.blank < 43.9) note('접는 단추 작음');
  };
  assert.equal((await see()).on, false, '처음에는 사건을 고를 때까지 접혀 있다');
  const find = async (page, e) => { await page.click('#when'); await page.locator('#find').fill(e.title); await page.locator('#found .item', { has: page.locator(`b:text-is("${e.title}")`) }).first().click(); await settle(page); await page.locator('#places [aria-current]').click(); await settle(page); }, pick = e => find(page, e);
  const some = ['문자 발명', '제2차 세계 대전', '임진왜란', '우크라이나 전쟁', '미국 독립 선언'].map(t => EVENTS.find(e => e.title === t));
  await pick(some[0]);
  if (small) { assert.equal((await see()).on, false, '좁은 화면은 접힌 채로 시작'); await page.click('#ball'); }
  for (const e of some) { await pick(e); await check(e, e.title); }
  await page.screenshot({ path: png(`${w}x${h}-globe`) });
  // 끌면 잡은 땅이 손을 따라오고 연표는 그대로. 멀리 돌리면 나라 이름도 바뀌고, 단추를 누르면 사건 자리로 돌아온다
  const before = await where(page), cv = page.locator('#globe canvas'), names = () => page.evaluate(() => Globe.names().map(n => n.name)), at = () => page.evaluate(() => Globe.center());
  const land = async () => { const b = await cv.boundingBox(); return page.evaluate(([w, c, k]) => { const s = (w / 2 - 2) * k; return { s, c }; }, [b.width, await at(), await page.evaluate(() => Globe.near())]); };
  const pull = async (dx, dy) => { const b = await cv.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(80); };
  const c0 = await at(), { s: size } = await land(), first = await names(); await pull(30, 0); const c1 = await at(), turned = Math.atan2(30 / size, Math.sqrt(1 - (30 / size) ** 2)) / Math.cos(c0[0] * Math.PI / 180) * 180 / Math.PI;
  if (!first.length || first.length > 5) note(`작을 때 이름 ${first}`); if (c1[1] >= c0[1] || Math.abs(c0[1] - c1[1] - turned) > turned * 0.35 + 1) note(`30px 끌어 ${c0}에서 ${c1}`);
  assert.deepEqual(await where(page), before); assert(await page.locator('#story').isVisible()); assert(await page.locator('#home').isVisible());
  await cv.click(); await page.waitForTimeout(60); const big = await cv.boundingBox(), many = await names(); assert(big.width >= Math.min(220, h - 190) && big.x >= 0 && big.x + big.width <= w && big.y >= 0 && big.y + big.height <= h, `크게 ${JSON.stringify(big)}`);
  if (many.length < 4) note(`클 때 이름 ${many}`); await page.screenshot({ path: png(`${w}x${h}-globe-big`) });
  await pull(big.width * 0.3, 20); assert((await names()).join() !== many.join()); await page.mouse.move(big.x + big.width / 2, big.y + big.height / 2); await page.mouse.wheel(0, -300); await page.waitForTimeout(60); assert(await page.evaluate(() => Globe.near()) > 1.5, '굴려서 다가가기');
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('-'); assert.deepEqual(await where(page), before);
  await page.click('#home'); await settle(page); await page.waitForTimeout(60); const back = await at(); if (back.some((v, i) => Math.abs(v - some.at(-1).spot.at[i]) > 0.01)) note(`사건 자리로 ${back}`); assert(await page.locator('#home').isHidden());
  await page.keyboard.press('Escape'); await page.waitForTimeout(60); assert((await cv.boundingBox()).width < 200, 'Esc로 작아짐'); assert(await page.locator('#story').isVisible(), 'Esc는 지구본만');
  await page.click('#deep'); await pick(some[1]); await check(some[1], '3D'); await page.screenshot({ path: png(`${w}x${h}-globe-3d`) }); await page.click('#deep');
  await page.click('#fold-globe'); assert.equal((await see()).on, false); await pick(some[2]); assert.equal((await see()).on, false, '접으면 다시 펼 때까지 접혀 있다');
  await page.reload(); await page.waitForFunction(() => /읽었어요|보여 줘요/.test(document.getElementById('source').textContent)); await pick(some[0]); assert.equal((await see()).on, false, '접은 것을 기억');
  await page.click('#ball'); await check(some[0], '다시 펴기');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  for (const t of ALL.themes.map(t => ({ ...t, stops: t.stops.filter(s => s.state !== '숨김') })).filter(t => t.stops.length > 1)) { await page.click('#theme'); await page.locator('#themes .item', { hasText: t.name }).click(); for (const [i, s] of t.stops.entries()) { await check(s.event, `${t.name} ${i + 1}`); await page.evaluate(() => document.getElementById('next').click()); } }
  await page.context().close();
  // 자리 칸이 비었거나 아예 없으면 표시하지 않을 뿐 연표는 그대로
  const cols = ['장소', '위도', '경도', '나라 코드'].map(k => BASE.사건[0].indexOf(k)), none = await open(w, h, { ...BASE, 사건: BASE.사건.map(r => r.filter((_, i) => !cols.includes(i))) }, null, 'reduce');
  await find(none, some[2]); assert.equal(await none.locator('#globe').isVisible(), false); assert(/구글 시트에서 읽었어요/.test(await none.textContent('#source')));
  await none.click('#ball'); assert.match(await none.textContent('#spot'), /사건을 누르면/); await none.context().close();
  console.log(`${name} 봄`);
}

// 고른 뒤 카드가 보이는지, 3D 눈금이 나라 이름과 겹치거나 잘리지 않는지, 테마의 줄 높이, 묶음 단추가 지금 카드보다 위인지, 긴 나라 이름
async function tidy(w, h) {
  const page = await open(w, h, BASE, null, 'reduce'), name = `${w}x${h} 다듬기`, note = x => problems.push(`${name}: ${x}`), box = `const B = e => e.getBoundingClientRect(), on = (a, b, p = 0) => a.left < b.right - p && b.left < a.right - p && a.top < b.bottom - p && b.top < a.bottom - p, seen = q => [...document.querySelectorAll(q)].filter(e => e.checkVisibility({ visibilityProperty: true }));`;
  const only = async t => { await page.click('#choose'); await page.locator('#chooser label', { hasText: new RegExp(`^${t}$`) }).first().click(); await page.keyboard.press('Escape'); await settle(page); };
  for (const [n, t] of [[3, '미국'], [4, '미국'], [3, '한국'], [3, '몽골']]) {
    await slide(page, n); await only(t);
    const v = await page.evaluate(`{ ${box} const s = B(document.getElementById('stage')), a = B(document.querySelector('.axis')); seen('.air .card').filter(c => { const r = B(c); return r.left >= a.left - 1 && r.right <= s.right + 1 && r.top >= s.top - 1 && r.bottom <= a.top + 6; }).length }`);
    if (!v) note(`${n}단계에서 ${t}만 고르니 온전한 카드가 없음`);
    await tap(page, '#everyone'); await settle(page);
  }
  // 3D를 조금 돌리고 확대해도 눈금은 이름과 겹치거나 잘리지 않는다
  await page.click('#deep'); await settle(page);
  for (const n of [1, 2, 3]) { await slide(page, n); for (let i = 0; i < 4; i++) {
    const bad = await page.evaluate(`{ ${box} const s = B(document.getElementById('stage')); seen('.tick span').flatMap(t => { const r = B(t); return [...seen('.names .name').filter(m => on(r, B(m), 3)).map(m => t.textContent + ' 이름과 겹침 ' + m.textContent), ...(r.left < s.left - 1 || r.right > s.right + 1 ? [t.textContent + ' 잘림'] : [])]; }) }`);
    bad.forEach(x => note(`3D ${n}단계 ${i * 15}도 ${x}`)); await page.locator('.turns button').first().click(); await settle(page);
  } }
  await page.click('#deep'); await page.click('#back'); await settle(page);
  // 테마: 사건이 많은 줄이 높고, 카드가 많이 보인다
  await page.click('#theme'); await page.locator('#themes .item', { hasText: '미국의 형성' }).click(); await settle(page); await page.click('#back'); await settle(page);
  const rows = await page.evaluate(`Object.fromEntries([...document.querySelectorAll('.lane')].map(l => [l.getAttribute('aria-label'), l.getBoundingClientRect().height]))`);
  if (rows.한국 > 45 || rows.미국 < Object.values(rows).reduce((a, b) => a + b) * 0.5) note(`테마 줄 높이 ${JSON.stringify(rows)}`);
  const shown = await page.evaluate(`{ ${box} seen('.air .card').length }`); if (shown < (w > 1000 ? 12 : h > 500 ? 5 : 3)) note(`테마 카드 ${shown}장만 보임`);
  // 지금 카드에 묶음이 있으면 단추가 맨 위에 있다. 모든 카드에 나라 이름이 보인다
  for (let i = 0; i < 6; i++) { const top = await page.evaluate(`{ ${box} seen('.air .chip span').filter(c => { const r = B(c), e = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); return r.left > B(document.querySelector('.axis')).left && r.right < innerWidth && r.top > B(document.getElementById('stage')).top && e && !c.contains(e) && !e.closest('.chip, .foot, #globe, .names, .note'); }).length + seen('.air .card .place').filter(p => p.clientWidth < 12).length * 100 }`); if (top) note(`묶음이 가려졌거나 나라 이름이 없음 ${top}`); await page.click('#next'); await settle(page); }
  await page.click('#leave');
  await page.context().close(); console.log(`${name} 봄`);
}

// 시간선: 고른 사건의 해에 모든 줄을 가로질러 바닥에 그어지고, 카드의 꼭지와 기둥이 닿고, 먼 사건만 흐리고, 닫으면 사라진다
async function line(w, h) {
  const page = await open(w, h, BASE, null, 'reduce'), name = `${w}x${h} 시간선`, note = x => problems.push(`${name}: ${x}`);
  await page.evaluate(() => { const d = Links.draw; Links.draw = a => { window.drawn = a; d(a); }; });
  const pick = async e => { await page.click('#when'); await page.locator('#find').fill(e.title); await page.locator('#found .item', { has: page.locator(`b:text-is("${e.title}")`) }).first().click(); await settle(page); await page.locator('#places [aria-current]').click(); await settle(page); await page.waitForTimeout(60); };
  const check = async (e, what, deep) => {
    const v = await page.evaluate(id => {
      const box = el => el.getBoundingClientRect(), s = box(document.getElementById('stage')), on = [...document.querySelectorAll('.lane')].filter(l => !l.hidden), card = document.querySelector('.air .card.now');
      return { lanes: on.length, lines: on.map(l => l.querySelector('.when-line')).filter(l => !l.hidden).map(l => { const r = box(l); return [r.left - s.left, r.top - s.top, r.right - s.left, r.bottom - s.top]; }), foot: drawn.poles.find(p => p.id === id)?.foot, low: [...document.querySelectorAll('.side')].find(x => x.checkVisibility() && box(x).width >= innerWidth - 1)?.getBoundingClientRect().top - s.top || s.height, point: card && box(card.querySelector('.point')).left + 0.75 - s.left, years: [...document.querySelectorAll('.now-year span')].map(t => [t.textContent, getComputedStyle(t).color, getComputedStyle(t).backgroundColor, box(t).right <= s.right + 1 && box(t).left >= s.left - 1]), far: [...document.querySelectorAll('.air .card.dimmed b')].map(b => b.textContent), press: [...document.querySelectorAll('.air .card.dimmed')].every(c => getComputedStyle(c).pointerEvents === 'auto' && getComputedStyle(c).clipPath === 'none') };
    }, e.id), at = `${what} ${e.title}`;
    if (v.lines.length !== v.lanes) note(`${at} 줄 ${v.lanes}개 가운데 ${v.lines.length}개에만 선`);
    if (deep && !v.years.length && v.foot?.[1] > v.low - 30); // 돌리다 보면 그 사건이 창 밑으로 들어가기도 한다
    else if (!v.years.length || !v.years.every(y => y[3] && y[2].startsWith('rgb('))) note(`${at} 연도 표 ${JSON.stringify(v.years)}`); else if (!v.years.some(y => y[0].replace('기원전 ', '-').startsWith(String(e.start)))) note(`${at} 연도 표 ${v.years}`);
    if (deep) { if (!v.foot || !v.lines.some(r => v.foot[0] > r[0] - 3 && v.foot[0] < r[2] + 3 && v.foot[1] > r[1] - 3 && v.foot[1] < r[3] + 3)) note(`${at} 기둥이 선에 안 닿음 ${v.foot}`); }
    else if (v.lines.some(r => Math.abs(r[0] - v.lines[0][0]) > 0.6 || Math.abs(r[2] - v.lines[0][2]) > 0.6) || Math.abs(v.point - v.lines[0][0] - (e.end === null || e.end === e.start ? 1 : 0)) > 2.5) note(`${at} 꼭지 ${v.point}, 선 ${v.lines[0]}`);
    const p = WORLD.period(e), near = new Set(ALL.links.filter(l => l.from === e || l.to === e).flatMap(l => [l.from.id, l.to.id])), want = EVENTS.filter(x => x !== e && !near.has(x.id) && ((x.end ?? x.start) < p.before || x.start > p.after)).map(x => x.title);
    assert(v.far.every(t => want.includes(t)) && v.press, at); assert.equal(await page.locator('.card.dimmed').count(), what === '테마' ? 0 : await page.locator('.card').evaluateAll((l, w) => l.filter(c => w.includes(c.querySelector('b').textContent)).length, want), at);
  };
  const some = ['임진왜란', '훈민정음 창제', '제2차 세계 대전', '대피라미드'].map(t => EVENTS.find(e => e.title === t));
  for (const e of some) { await pick(e); await check(e, '평면'); }
  await pick(some[0]); await page.screenshot({ path: png(`${w}x${h}-line`) });
  await tap(page, '#fold'); await settle(page); await check(some[0], '접은 뒤'); await tap(page, '#fold'); await settle(page);
  await page.click('#deep'); await settle(page); for (const e of some.slice(0, 3)) { await pick(e); await check(e, '3D', true); }
  await pick(some[0]); await page.screenshot({ path: png(`${w}x${h}-line-3d`) });
  for (let i = 0; i < 6; i++) { await page.click('.turns button >> nth=0'); await settle(page); } await page.waitForTimeout(100); await check(some[0], '3D 90도', true); await page.screenshot({ path: png(`${w}x${h}-line-90`) });
  await page.click('#back'); await settle(page); await page.click('#deep'); await settle(page);
  await page.keyboard.press('Escape'); await settle(page); assert.equal(await page.locator('.when-line:visible').count() + await page.locator('.now-year').count() + await page.locator('.card.dimmed').count(), 0, '닫으면 사라진다');
  const t = ALL.themes.find(t => t.name.startsWith('중동과')); await page.click('#theme'); await page.locator('#themes .item', { hasText: t.name }).click();
  for (const s of t.stops.slice(0, 6)) { await settle(page); await page.waitForTimeout(60); await check(s.event, '테마'); await page.click('#next'); }
  await page.context().close(); console.log(`${name} 봄`);
}

// 나라 순서: 끌어 옮기기, 한국 바로 밑으로, 글쇠, 처음 순서로, 다시 열어도 그대로
async function order(w, h) {
  const page = await open(w, h, BASE, null, 'reduce'), name = `${w}x${h} 나라 순서`, note = x => problems.push(`${name}: ${x}`);
  const lanes = () => page.evaluate(() => [...document.querySelectorAll('.lane')].map(l => l.getAttribute('aria-label'))), rows = () => page.locator('#chooser .row[data-key]').evaluateAll(l => l.map(r => r.dataset.key)), row = k => page.locator(`#chooser .row[data-key="${k}"]`);
  if (await page.locator('#fold').textContent() === '모두 펴기') await tap(page, '#fold');
  await settle(page); const plain = await lanes(); await page.click('#choose'); const was = await rows(); assert(await page.locator('#chooser', { hasText: '처음 순서로' }).count() === 0);
  for (const b of await page.evaluate(() => [...document.querySelectorAll('#chooser .tool')].map(e => { const r = e.getBoundingClientRect(); return [e.title, r.width, r.height, r.left >= 0 && r.right <= innerWidth]; }))) if (b[1] < 43.9 || b[2] < 43.9 || !b[3]) note(`${b} 작거나 잘림`);
  await row('유럽/프랑스').locator('.tool').first().click(); assert.equal((await rows())[0], '유럽/프랑스'); assert.deepEqual((await lanes()).slice(0, 2), ['한국', '프랑스']); // 한국 바로 밑으로
  await page.screenshot({ path: png(`${w}x${h}-order`) });
  // 손잡이를 끌어 일본을 프랑스 위로
  await row('아시아/일본').locator('.grab').scrollIntoViewIfNeeded(); let g = await row('아시아/일본').locator('.grab').boundingBox(); const box = await page.locator('#chooser').boundingBox();
  await page.mouse.move(g.x + 20, g.y + 20); await page.mouse.down(); await page.mouse.move(g.x + 20, g.y - 30, { steps: 3 }); assert.equal(await page.locator('#chooser .drop').count(), 1);
  await page.mouse.move(g.x + 20, box.y + 30); await page.waitForFunction(() => document.getElementById('chooser').scrollTop === 0); await page.mouse.move(g.x + 20, (await row('유럽/프랑스').boundingBox()).y + 2); await page.mouse.up();
  assert.deepEqual((await rows()).slice(0, 2), ['아시아/일본', '유럽/프랑스']); assert.deepEqual((await lanes()).slice(0, 3), ['한국', '일본', '프랑스']);
  await row('아시아/일본').locator('.grab').press('ArrowDown'); assert.deepEqual((await rows()).slice(0, 2), ['유럽/프랑스', '아시아/일본']);
  await page.keyboard.press('Escape'); await settle(page); (await inspect(page, true)).out.forEach(note); await page.click('#deep'); await settle(page); (await inspect(page)).out.forEach(x => note(`3D ${x}`)); await page.click('#deep');
  await page.reload(); await page.waitForTimeout(500); assert.deepEqual((await lanes()).slice(0, 3), ['한국', '프랑스', '일본'], '다시 열어도 그대로');
  await page.click('#choose'); await page.locator('#chooser button', { hasText: '처음 순서로' }).click(); assert.deepEqual(await rows(), was); assert.deepEqual(await lanes(), plain); assert.equal(await page.locator('#chooser button', { hasText: '처음 순서로' }).count(), 0);
  await page.context().close(); console.log(`${name} 바꿔 봄`);
}

// 기둥: 중요성의 차례대로 높고, 확대하거나 돌려도 모형이 꼭대기에 붙어 있고, 구슬을 누르면 그 사건이 열린다
async function pillars(w, h) {
  const page = await open(w, h, BASE, null, 'reduce'), name = `${w}x${h} 기둥`, note = x => problems.push(`${name}: ${x}`), world = new Map(EVENTS.map(e => [e.id, e.world]));
  assert.equal(await page.evaluate(() => Ground.posts.filter(p => p.up).length), 0, '평면에는 기둥이 없다');
  await page.click('#deep'); assert.match(await page.locator('.note').textContent(), /기둥이 높을수록/); await settle(page);
  const parts = [], look = () => page.evaluate(() => ({ row: Math.min(...[...document.querySelectorAll('.lane')].map(l => parseFloat(l.style.height))), posts: Ground.posts.map(({ e, up, foot, head, bead }) => ({ id: e.id, title: e.title, up, foot, head, bead })), stood: Models.stood.map(m => ({ id: m.e.id, title: m.e.title, size: m.size, base: [m.eye, m.at, m.up] })) }));
  const on = ([e, [a, b], z]) => { const f = e.sr * a + e.cr * b, k = e.k * e.d / (e.d - f * e.st - z * e.ct); return [e.cx + (e.cr * a - e.sr * b) * k, e.cy + (f * e.ct - z * e.st) * k]; };
  for (const [zoom, turn, tilt] of [[1, 0, 50], [1, 30, 50], [3, 0, 20], [3, 120, 65], [8, 200, 80], [22, 300, 50]]) {
    await page.evaluate(v => { window.onpagehide = null; addEventListener('pagehide', () => localStorage.setItem('history-timeline.view', v)); }, JSON.stringify({ real: false, closed: { 유럽: false, 중동: false, 아시아: false, 아메리카: false }, ball: false, mid: 0.8, low: 0.4, deep: true, zoom, tilt, turn })); await page.reload(); await page.waitForTimeout(400); await settle(page);
    const v = await look(), at = `${zoom}배 ${turn}도 ${tilt}`; if (!v.posts.length) { note(`${at} 기둥이 없음`); continue; }
    const by = [...v.posts].sort((a, b) => world.get(a.id) - world.get(b.id)); by.forEach((p, i) => { if (i && p.up < by[i - 1].up - 1e-6) note(`${at} ${p.title} 차례`); if (!(p.up > 0) || p.head[1] >= p.foot[1]) note(`${at} ${p.title} 서 있지 않음`); });
    for (const m of v.stood) { const p = v.posts.find(p => p.id === m.id), b = on(m.base); if (!p || p.bead || Math.hypot(b[0] - p.head[0], b[1] - p.head[1]) > 1) note(`${at} ${m.title} 모형이 기둥에서 떨어짐 ${b} ${p?.head}`); }
    if (new Set(v.stood.map(m => m.size)).size > 1) note(`${at} 모형의 크기가 서로 다름`);
    if (v.stood.length) parts.push(v.stood[0].size / v.row); else if (zoom > 2) note(`${at} 모형이 없음`);
    await page.screenshot({ path: png(`${w}x${h}-pillars-${zoom}-${turn}`) });
    if (tilt === 80 && w > 1000) { const whole = await page.evaluate(() => { const top = document.getElementById('stage').getBoundingClientRect().top; return [...document.querySelectorAll('.air .card')].filter(c => c.checkVisibility() && c.getBoundingClientRect().top >= top).length; }); if (whole < 3) note(`${at} 카드가 화면 위로 나감 ${whole}`); }
    if (zoom === 3 && !turn) { // 카드에 가리지 않은 구슬을 눌러 본다
      const hit = await page.evaluate(() => { const s = document.getElementById('stage').getBoundingClientRect(), far = p => Math.min(...Ground.posts.filter(q => q !== p).map(q => Math.hypot(q.head[0] - p.head[0], q.head[1] - p.head[1])), ...Models.stood.map(m => Math.hypot((m.box[0] + m.box[2]) / 2 - p.head[0], (m.box[1] + m.box[3]) / 2 - p.head[1]))); const p = Ground.posts.filter(p => p.bead && p.head[0] > 100 && p.head[0] < s.width - 60 && p.head[1] > 60 && p.head[1] < s.height - 60 && !document.elementFromPoint(s.left + p.head[0], s.top + p.head[1] - 4)?.closest('.card, .chip, .name, .knob, .turns, .cut, .axis, .foot')).sort((a, b) => far(b) - far(a))[0]; return p && { t: p.e.title, x: s.left + p.head[0], y: s.top + p.head[1] - 4 }; });
      if (!hit) { if (v.posts.filter(p => p.bead).length > 3) note('누를 구슬이 없음'); } else { await page.mouse.click(hit.x, hit.y); await settle(page); if (await page.locator('#title').textContent() !== hit.t) note(`구슬을 눌렀는데 ${await page.locator('#title').textContent()} (${hit.t})`); await page.keyboard.press('Escape'); }
    }
  }
  if (Math.max(...parts) / Math.min(...parts) > 1.03) note(`땅과 모형의 비율이 배율마다 다름 ${parts.map(x => x.toFixed(3))}`);
  await page.context().close(); console.log(`${name} 봄`);
}

// 시간 범위: 연표의 선과 아래 막대의 손잡이를 끌면 그 사이만 남는다. 풀기, 글쇠, 다시 열기, 범위 밖으로 가기, 3D, 테마
async function range(w, h) {
  const page = await open(w, h, BASE, null, 'reduce'), name = `${w}x${h} 시간 범위`, note = x => problems.push(`${name}: ${x}`), save = async () => (await where(page)).range, pill = page.locator('.cut');
  const titles = () => page.evaluate(() => [...document.querySelectorAll('.air .card')].map(c => c.querySelector('b').textContent));
  if (await page.locator('#fold').textContent() === '모두 펴기') await tap(page, '#fold'); await settle(page); const all = await titles();
  const only = async what => { await settle(page); const r = await save(), t = await titles(), want = EVENTS.filter(e => e.start >= r.from && e.start <= r.to).map(e => e.title).sort(); assert.deepEqual([...t].sort(), want, what); (await inspect(page)).out.forEach(x => note(`${what} ${x}`)); return r; };
  const spot = async q => { const b = await page.locator(`${q} i`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; }, grab = async (q, dx) => { const [x, y] = await spot(q); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y, { steps: 6 }); await page.mouse.up(); await settle(page); };
  for (const q of ['.grip.from', '.grip.to', '.knob.from', '.knob.to']) { const b = await page.locator(q).evaluate(e => { const s = getComputedStyle(e, '::before'); return [s.width, s.height].map(parseFloat); }); if (b.some(v => v < 43.9)) note(`${q} ${b}`); }
  assert(await pill.isHidden()); await page.screenshot({ path: png(`${w}x${h}-range-none`) });
  await grab('.knob.from', w * 0.45); const a = await only('왼쪽 선'); assert(a.from > -3000 && a.to === 2030 || a.to > 2000, JSON.stringify(a)); assert(await pill.isVisible());
  // 범위를 줄이면 사건이 보이는 높이로 가고, 끝의 카드도 나라 이름 밑으로 들어가지 않는다. 전체 보기를 눌러도 같다
  const shows = async what => { await settle(page); const v = await page.evaluate(() => { const s = document.getElementById('stage').getBoundingClientRect(), edge = s.left + parseFloat(getComputedStyle(document.getElementById('stage')).getPropertyValue('--names')); const list = [...document.querySelectorAll('.air .card')].filter(c => c.checkVisibility()).map(c => [c.querySelector('b').textContent, c.getBoundingClientRect()]).filter(([, r]) => r.bottom > s.top + 30 && r.top < s.bottom - 60); return { n: list.length, cut: list.filter(([, r]) => r.left < edge - 1 || r.right > s.right + 1).map(([t]) => t) }; }); if (v.n < 2) note(`${what} 보이는 카드 ${v.n}장`); if (v.cut.length) note(`${what} 잘린 카드 ${v.cut}`); };
  await shows('줄인 뒤'); await page.click('#back'); await shows('줄인 채 전체 보기');
  await grab('.grip.to', -w * 0.08); const b = await only('오른쪽 손잡이'); assert(b.to < a.to && b.from === a.from, JSON.stringify(b)); await page.screenshot({ path: png(`${w}x${h}-range`) });
  await page.locator('.grip.from').focus(); await page.keyboard.press('ArrowRight'); const k = await only('글쇠'); assert(k.from > b.from && k.from < b.from + 30, `${b.from} → ${k.from}`); assert.equal(+await page.locator('.grip.from').getAttribute('aria-valuenow'), k.from);
  await page.reload(); await page.waitForTimeout(500); await only('다시 열기');
  await page.click('#deep'); await settle(page); await only('3D'); for (let i = 0; i < 2; i++) await page.locator('.turns button').nth(1).click(); await only('3D로 돌려서'); await page.screenshot({ path: png(`${w}x${h}-range-3d`) }); await page.click('#deep');
  await page.click('#theme'); await page.locator('#themes .item').first().click(); await settle(page); assert(await pill.isHidden(), '테마에서는 범위를 쉰다'); const stops = ALL.themes.map(t => t.stops.filter(s => s.state !== '숨김')).find(l => l.length > 1); assert.equal((await titles()).length, new Set(stops.map(s => s.event.id)).size);
  await page.click('#next'); await settle(page); await page.reload(); await page.waitForTimeout(600); assert(/ 2\//.test(await page.locator('#route').textContent()), '보던 테마에서 이어 간다'); assert(await page.locator('.air .card.now').isVisible(), '빈 화면이 아니다');
  await page.click('#leave'); const c = await only('테마를 마친 뒤'); assert(await pill.isVisible());
  await page.click('#when'); await page.locator('#find').fill('문자 발명'); await page.locator('#found .item').first().click(); const d = await only('범위 밖으로 가기'); assert(d.from <= -3000 && d.to === c.to, JSON.stringify(d)); await page.keyboard.press('Escape'); if (await page.locator('#shut').isVisible()) await page.click('#shut');
  await pill.click(); await settle(page); assert.equal(await save(), null); assert.deepEqual((await titles()).sort(), all.sort());
  await page.context().close(); console.log(`${name} 바꿔 봄`);
}

/* 물건처럼 제자리에: 옮기고 돌리고 기울이는 동안 바닥 글자, 모형, 카드의 판 위 자리와 높이, 보이는 카드의 차례가 그대로인지.
   모형이나 카드를 누르고 닫을 때 배율, 자리, 각도와 모든 모형의 화면 자리가 그대로인지(좁은 화면에서는 창에 가려질 때 가려진 만큼만) */
async function still(w, h) {
  const own = await chromium.launch({ channel: 'msedge' }), page = await open(w, h, BASE, null, 'reduce', own), name = `${w}x${h} 제자리`, note = x => problems.push(`${name}: ${x}`), wait = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  page.on('console', m => process.env.DBG && console.log(name, m.text().slice(0, 200)));
  const hook = () => page.evaluate(() => { const d = Links.draw, c = Space.camera; Links.draw = a => { window.drawn = a; d(a); }; Space.camera = a => (window.view3 = c(a)); });
  const set = async v => { await page.evaluate(v => { window.onpagehide = null; addEventListener('pagehide', () => localStorage.setItem('history-timeline.view', v)); }, JSON.stringify({ real: false, closed: { 유럽: false, 중동: false, 아시아: false, 아메리카: false }, ball: false, mid: 0.7, low: 0.4, ...v })); await page.reload(); await page.waitForTimeout(500); await settle(page); await hook(); await page.mouse.move(2, 2); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(600); await wait(); };
  // 지금 그려진 것들의 판 위 자리
  const all = async () => { const v = await where(page); return page.evaluate(v => {
    const fx = v.mid * v.W * v.zoom, eye = view3.eye, r = n => Math.round(n * 10) / 10, high = ({ at: [a, b] }, [, y]) => { const f = eye.sr * a + eye.cr * b, q = (y - eye.cy) / (eye.k * eye.d); return (f * eye.ct - q * (eye.d - f * eye.st)) / (eye.st - q * eye.ct); }; // 화면의 높이에서 공중의 높이를 거꾸로 잰다
    const posts = new Map(Ground.posts.map(p => [p.e.id, p]));
    return { words: Ground.words.map(t => [`${t.id} ${t.at.map(x => x.toFixed(5))}`, `${t.land}${t.text} ${r(t.size)}`]), posts: [...posts.values()].map(p => [p.e.id, `${r(p.at[0] + fx)} ${r(p.up)}`, p.at[1], p.bead]), cards: drawn.poles.map(p => [p.id, high(posts.get(p.id), p.head)]) };
  }, v); };
  let seen = 0;
  for (const zoom of [1, 3, 8]) {
    await set({ deep: true, zoom, tilt: 50, turn: 0 });
    const words = new Map(), posts = new Map(), cards = new Set(), first = await all(), sky = first.cards[0]?.[1]; if (!first.words.length && zoom > 1) note(`${zoom}배 바닥 글자가 없음`); if (zoom > 1 && !await page.evaluate(() => Models.stood.length)) note(`${zoom}배 모형이 없음`);
    const look = async what => {
      const v = await all(), same = v.posts.find(p => posts.has(p[0])), off = same ? posts.get(same[0]).b - same[2] : 0; seen++; // off: 초점이 옮겨 간 만큼
      for (const [k, t] of v.words) { if (words.has(k) && words.get(k) !== t) note(`${zoom}배 ${what} 글자 ${k} ${words.get(k)} → ${t}`); words.set(k, t); }
      for (const [id, t, b, bead] of v.posts) { const was = posts.get(id); if (was && (was.t !== t || Math.abs(was.b - b - off) > 0.6 || (bead && !was.bead))) note(`${zoom}배 ${what} 모형 ${id} ${was.t} ${was.b} ${was.bead} → ${t} ${b + off} ${bead}`); posts.set(id, { t, b: b + off, bead }); } // 모형은 처음 한 번 깎는 동안 구슬이다
      for (const [id, z] of v.cards) { if (Math.abs(z - sky) > 1.5) note(`${zoom}배 ${what} 카드 ${id}의 높이 ${z.toFixed(1)}, 다른 카드 ${sky.toFixed(1)}`); cards.add(id); }
      // 한 번이라도 카드가 있던 사건은 화면에 있는 동안 늘 카드가 있다
      for (const [id] of v.posts) if (cards.has(id) && !v.cards.some(c => c[0] === id)) { const off = await page.evaluate(id => { const p = Ground.posts.find(p => p.e.id === id), s = document.getElementById('stage'); return p.head[0] < 70 || p.head[0] > s.clientWidth - 70 || p.head[1] < 0 || p.head[1] > s.clientHeight; }, id); if (!off) note(`${zoom}배 ${what} ${id} 카드가 사라짐`); }
    };
    await look('처음');
    const st = await page.locator('#stage').boundingBox(), x = st.x + w * 0.5, y = st.y + st.height * 0.6, drag = async (dx, dy, button, what) => { await page.mouse.move(x, y); await page.mouse.down({ button }); for (let i = 1; i <= 6; i++) { await page.mouse.move(x + dx * i / 6, y + dy * i / 6); await wait(); await look(what); } await page.mouse.up({ button }); };
    for (let i = 0; i < 8; i++) await drag(-150, i % 2 ? 25 : -25, 'right', `${i * 45}도 돌리기`);
    await drag(-90, 50, 'left', '옮기기'); await drag(120, -70, 'left', '되옮기기'); await drag(0, -90, 'right', '기울이기'); await drag(0, 200, 'right', '세우기');
  }
  // 누르기와 닫기
  const snap = () => page.evaluate(() => { dispatchEvent(new Event('pagehide')); const v = JSON.parse(localStorage.getItem('history-timeline.view')); return { v: [v.zoom, v.mid, v.low, v.tilt, v.turn], at: Object.fromEntries([...Ground.posts.map(p => [p.e.id, p.head]), ...[...document.querySelectorAll('.air .card')].filter(c => c.checkVisibility()).map(c => { const r = c.getBoundingClientRect(); return [c.querySelector('b').textContent, [r.x, r.y]]; })]), bead: Ground.posts.filter(p => p.bead).length }; });
  for (const deep of [true, false]) for (const zoom of [1, 5]) {
    await set({ deep, zoom, tilt: 50, turn: deep ? 20 : 0 });
    const list = await page.evaluate(deep => { const s = document.getElementById('stage').getBoundingClientRect(), out = []; for (const m of deep ? Ground.posts : [...document.querySelectorAll('.air .card')].filter(c => c.checkVisibility())) { const r = deep ? { x: s.left + m.head[0], y: s.top + m.head[1], t: m.e.title } : (b => ({ x: b.x + 40, y: b.y + 20, t: m.querySelector('b').textContent }))(m.getBoundingClientRect()); const on = document.elementFromPoint(r.x, r.y); if (r.x > s.left + 90 && r.x < s.right - 20 && r.y > s.top + 60 && r.y < s.bottom - 60 && on && (deep ? !on.closest('.card, .chip, .name, .turns, .knob, .note, .why') : on.closest('.card') === m)) out.push(r); } return out.filter((_, i, l) => i % Math.ceil(l.length / 5) === 0); }, deep);
    let last = '';
    for (const c of list) {
      await page.waitForFunction(t => t === null || Ground.posts.some(p => p.e.title === t && p.bead) || Models.stood.some(m => m.e.title === t), deep ? c.t : null, { timeout: 9000 }).catch(() => note(`${c.t} 모형이 안 돌아옴`)); await wait(); // 그래픽카드가 바쁘면 그림판이 잠깐 끊긴다
      const a = await snap(); await page.mouse.click(c.x, c.y); await settle(page); await wait(); const b = await snap(), what = `${deep ? '3D' : '평면'} ${zoom}배 ${c.t}`;
      if (!await page.locator('#story').isVisible()) { note(`${what} 설명 창이 안 열림: ${await page.evaluate(c => { const o = document.elementFromPoint(c.x, c.y); return `${o?.className} ${o?.id} ${o?.textContent.slice(0, 20)} ${document.querySelector('.card.now b')?.textContent}`; }, c)}, 앞서 ${last}`); continue; }
      const t = await page.locator('#title').textContent(), ds = Object.keys(a.at).filter(k => b.at[k]).map(k => [Math.hypot(b.at[k][0] - a.at[k][0], b.at[k][1] - a.at[k][1]), k]).sort((p, q) => q[0] - p[0]), most = ds[0]?.[0] || 0;
      if ([0, 3, 4].some(i => Math.abs(a.v[i] - b.v[i]) > 1e-9)) note(`${what} 누르니 배율이나 각도가 ${a.v} → ${b.v}`);
      if (h < w && w > 1000 && most > 0.6) note(`${what} 누르니 ${ds[0][1]} ${ds.filter(d => d[0] > 0.6).length}/${ds.length}개가 ${most.toFixed(1)}px 움직임`);
      const lost = Object.keys(a.at).filter(k => !b.at[k]); if (most < 1 && lost.length) note(`${what} 누르니 사라짐 ${lost.slice(0, 4)}`);
      const over = await page.evaluate(() => { const s = document.getElementById('story').getBoundingClientRect(), g = document.getElementById('stage').getBoundingClientRect(), id = document.querySelector('.card.now b')?.textContent, p = Ground.posts.find(p => p.e.title === id), c = document.querySelector('.card.now')?.getBoundingClientRect(), [x, y] = p ? [p.head[0] + g.left, p.head[1] + g.top] : [c.left + 60, c.bottom - 10]; return x > s.left && x < s.right && y > s.top && y < s.bottom; }); if (over) note(`${what} 누른 것이 창에 가림`);
      await page.keyboard.press('Escape'); await settle(page); await wait(); last = c.t; const d = await snap(); if (b.v.some((x, i) => Math.abs(x - d.v[i]) > 1e-9)) note(`${what} 닫으니 ${b.v} → ${d.v}`);
      if (String(a.v) !== String(d.v)) await set({ deep, zoom, tilt: 50, turn: deep ? 20 : 0 });
    }
    if (!list.length) note(`${deep ? '3D' : '평면'} ${zoom}배 누를 것이 없음`);
  }
  await set({ deep: true, zoom: 3, tilt: 50, turn: 20 });
  const lost = await page.evaluate(async () => {
    const x = Models.canvas.getContext('webgl').getExtension('WEBGL_lose_context'), nap = ms => new Promise(r => setTimeout(r, ms)), at = () => Ground.posts.map(p => `${p.e.id} ${p.head.map(Math.round)}`).sort().join(), before = at();
    const rest = async () => { for (let n = -1; n !== Models.stood.length; await nap(700)) n = Models.stood.length; };
    await rest(); const n = Models.stood.length; x.loseContext(); await nap(200); const gone = Models.stood.length, mid = (dispatchEvent(new Event('resize')), document.getElementById('fold').click(), document.getElementById('fold').click(), await nap(500), at()); x.restoreContext(); await nap(1000); await rest(); return { n, gone, back: Models.stood.length, same: before === at(), mid: before === mid };
  });
  if (lost.gone || lost.back !== lost.n || !lost.same) note(`그림판이 끊겼다 돌아온 뒤 ${JSON.stringify(lost)}`);
  await own.close(); console.log(`${name} ${seen}번 재 봄`);
}

const sizes = [[1600, 900], [1180, 820], [844, 390], [390, 844]].filter(s => !process.env.SIZE || process.env.SIZE === s.join('x')); // SIZE=390x844이면 그 크기만
// 거의 옆에서 보기: 모든 나라의 줄이 화면에 들어오고, 여러 각도에서 긴 시대마다 이름이 보이고, 확대해도 튀지 않는지
async function lean(w, h) {
  const page = await open(w, h, BASE, null, 'reduce'), name = `${w}x${h} 눕힘`, note = x => problems.push(`${name}: ${x}`);
  const set = async v => { await page.evaluate(v => { window.onpagehide = null; addEventListener('pagehide', () => localStorage.setItem('history-timeline.view', v)); }, JSON.stringify({ real: false, closed: { 유럽: false, 중동: false, 아시아: false, 아메리카: false }, ball: false, mid: 0.7, low: 0.45, ...v })); await page.reload(); await page.waitForFunction(() => document.querySelector('.whole i').style.width); await settle(page); };
  for (const zoom of [2.5, 7, 22, 60]) for (const turn of [0, 30, 180, 210, 340]) {
    await set({ deep: true, zoom, tilt: 88, turn });
    const v = await page.evaluate(() => { const s = document.getElementById('stage').getBoundingClientRect(), box = e => e.getBoundingClientRect(), mid = e => { const r = box(e); return [r.top - s.top, r.bottom - s.top]; }; return { H: s.height, rows: [...document.querySelectorAll('.lane')].map(l => [l.getAttribute('aria-label'), l.hidden, ...mid(l)]), cards: [...[...document.querySelectorAll('.air .card')].filter(c => c.checkVisibility()).map(c => c.querySelector('.place').textContent), ...Models.stood.map(m => m.e.land || '여러 나라')], lone: (() => { let region = null; const out = new Set(); for (const n of document.querySelectorAll('.names .name')) { if (n.tagName === 'BUTTON') region = n; else if (region?.hidden && !n.hidden) out.add(`${region.textContent}(${n.textContent}만)`); } return [...out]; })(), ticks: document.querySelectorAll('.tick').length, names: [...document.querySelectorAll('.names .name')].filter(n => n.checkVisibility()).length }; }), at = `${zoom}배 ${turn}도`;
    for (const [n, hidden, a, b] of v.rows) if ((turn % 180 === 0 || (w > h && zoom > 20)) && (hidden || b < 0 || a > v.H - 20 || (turn % 180 === 0 && (a < 0 || b > v.H)))) note(`${at} ${n} 줄이 화면 밖 ${a} ${b}`);
    if (!turn && v.lone.length) note(`${at} 지역 이름이 없음 ${v.lone}`);
    if (!v.ticks || v.names < 1) note(`${at} 연도 ${v.ticks}개, 나라 이름 ${v.names}개`);
    if (zoom < 30 && new Set(v.cards).size < Math.min(h < 600 ? 3 : 4, v.cards.length)) note(`${at} 카드와 모형의 나라 ${[...new Set(v.cards)]}`);
    if (!turn && zoom === 22) await page.screenshot({ path: png(`${w}x${h}-side`) });
  }
  // 카드 위에서 확대하면 그 사건이 제자리에 있다
  await set({ deep: true, zoom: 7, tilt: 88, turn: 0 });
  const place = t => page.evaluate(t => { const c = [...document.querySelectorAll('.air .card')].find(c => c.checkVisibility() && (!t || c.querySelector('b').textContent === t)), r = c?.getBoundingClientRect(); return c && { t: c.querySelector('b').textContent, x: c.querySelector('.point').getBoundingClientRect().left, cx: r.left + 30, cy: r.top + 20 }; }, t);
  const a = await place(); await page.mouse.move(a.cx, a.cy); await page.mouse.wheel(0, -60); await settle(page); const b = await place(a.t); if (!b || Math.abs(a.x - b.x) > 12) note(`확대하니 ${a.t}이 ${a.x}에서 ${b?.x}로`);
  // 여러 각도의 시대 이름
  for (const zoom of [2.5, 7, 22]) for (const tilt of [20, 50, 72]) for (const turn of [0, 45, 90, 135, 180, 270]) {
    await set({ deep: true, zoom, tilt, turn }); const at = `${zoom}배 ${tilt}도 기울여 ${turn}도`;
    (await inspect(page)).out.filter(x => x.startsWith('시대')).forEach(x => note(`${at} ${x}`));
    const n = await page.evaluate(() => Ground.words.length); if (!n) note(`${at} 시대 이름이 없음`);
  }
  await page.context().close(); console.log(`${name} 봄`);
}

const parts = {
  closed: () => [...sizes.map(s => levels(...s, true)), levels(390, 844, true, true)], // 지역을 접은 채 다섯 단계
  opened: () => [...sizes.map(s => levels(...s, false)), levels(1600, 900, false, true)], // 펴고 다섯 단계
  hands: () => [hands(), table()],
  world: () => sizes.map(s => world(...s)),
  seek: () => [seek()],
  story: () => [...sizes, [820, 1180]].map(s => story(...s)),
  lands: () => sizes.map(s => lands(...s)),
  eras: () => sizes.map(s => eras(...s)),
  deep: () => [...sizes, [820, 1180]].map(s => deep(...s)),
  anchor: () => sizes.map(s => anchor(...s)),
  over: () => sizes.map(s => over(...s)),
  theme: () => sizes.map(s => theme(...s)),
  globe: () => sizes.map(s => globe(...s)),
  line: () => sizes.map(s => line(...s)),
  style: () => [...sizes, [500, 900]].map(s => style(...s)),
  lean: () => sizes.map(s => lean(...s)),
  order: () => sizes.map(s => order(...s)),
  still: () => sizes.map(s => still(...s)),
  pillars: () => sizes.map(s => pillars(...s)),
  range: () => sizes.map(s => range(...s)),
  models: () => sizes.map(s => models(...s)),
  tidy: () => sizes.map(s => tidy(...s)),
  head: () => [head(false), head(true)],
  twice: () => [twice()],
  file: () => [file()],
};
const want = process.argv.slice(3), run = k => !want.length || want.includes(k);
const done = await Promise.allSettled(Object.keys(parts).filter(run).flatMap(k => parts[k]()));
if (run('speed')) for (const s of [[1600, 900, 1], [390, 844, 4], [1600, 900, 1, true], [390, 844, 4, true]]) done.push(...await Promise.allSettled([speed(...s)]));
await browser.close();
for (const d of done) if (d.status === 'rejected') problems.push(d.reason.stack || String(d.reason));
console.log(problems.length ? [...new Set(problems)].join('\n') : '화면 시험 통과');
process.exit(problems.length ? 1 : 0);
