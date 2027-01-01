// 화면 시험과 그림 찍기. 쓰는 법: node test/ui.mjs [playwright-core의 index.mjs 주소(file://…)] [closed|opened|hands|world|seek|story|lands|eras|deep|over|head|twice|file|speed …]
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
    let rows = ctx.sheets[q.get('sheet')], n = +q.get('headers');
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
  await page.waitForFunction(() => /읽었어요|보여 줘요/.test(document.getElementById('source').textContent));
  await page.waitForTimeout(100);
  return page;
}

const png = name => decodeURI(new URL(name + '.png', shots).pathname).slice(1);

// 지금 화면에서 겹치거나 잘린 것을 찾는다.
const inspect = (page, letters) => page.evaluate(letters => {
  const out = [], box = el => el.getBoundingClientRect(), stage = box(document.getElementById('stage')), axis = box(document.querySelector('.axis'));
  const cardsSeen = [], chipsSeen = [];
  const hit = (a, b) => a.left < b.right - 0.6 && b.left < a.right - 0.6 && a.top < b.bottom - 0.6 && b.top < a.bottom - 0.6;
  const pairs = list => list.forEach(([t, a], i) => list.slice(i + 1).forEach(([u, b]) => hit(a, b) && out.push(`${t}와 ${u} 겹침`)));
  document.querySelectorAll('.lane').forEach(lane => {
    if (lane.hidden) return;
    const L = box(lane), where = lane.querySelector('.name').textContent;
    const cards = [...lane.querySelectorAll('.card')].filter(c => !c.hidden).map(c => [c.querySelector('b').textContent, box(c), c]);
    const chips = [...lane.querySelectorAll('.chip span')].map(c => ['묶음' + c.textContent, box(c), c]);
    const names = [...lane.querySelectorAll('.band span')].filter(s => s.checkVisibility({ visibilityProperty: true })).map(s => ['시대 ' + s.textContent, box(s)]);
    for (const [t, b, el] of cards) {
      const low = Math.max(b.bottom, box(el.lastChild).bottom);
      if (b.top < L.top - 0.3 || low > L.bottom + 0.3) out.push(`${where} ${t} 위아래 잘림 ${Math.max(L.top - b.top, low - L.bottom).toFixed(1)}`);
      if (el.scrollWidth > el.clientWidth + 1) out.push(`${t} 글이 옆으로 넘침`);
      if (b.width < 43.9 || b.height < 43.9) out.push(`${t} 누르는 곳 작음`);
      cardsSeen.push(t);
      const place = el.querySelector('.place');
      if (place.checkVisibility() && (place.scrollWidth > place.clientWidth + 1 || box(place).top > box(el.firstChild).bottom - 2)) out.push(`${t}의 나라 이름 ${place.textContent} 잘림`);
      // 묶음 단추는 제 카드의 빈자리에만 있어야 한다
      const metaBottom = box(el.firstChild).bottom;
      for (const [u, c] of chips) {
        if (!hit(b, c)) continue;
        if (Math.abs(b.right - c.right) > 6) out.push(`${t}와 다른 카드의 ${u} 겹침`);
        else chipsSeen.push([where + t, +u.slice(3)]);
        for (const x of el.querySelectorAll('.meta span')) if (x.checkVisibility() && box(x).top < metaBottom - 2 && hit(box(x), c)) out.push(`${t}의 ${x.textContent}와 ${u} 겹침`);
        for (const x of el.querySelectorAll('b, .when')) if ([...x.getClientRects()].some(r => r.left < c.right && r.right > c.left && r.top + 3 < c.bottom && r.bottom - 3 > c.top) /* 글꼴의 위아래 빈 여백 3px */) out.push(`${t}의 글과 ${u} 겹침`);
      }
      for (const [u, c] of names) if (hit(b, c)) out.push(`${t}와 ${u} 겹침`);
    }
    pairs(cards); pairs(chips); pairs(names);
    for (const [t, b] of names) if (b.right > stage.right || b.left < stage.left) out.push(`${t} 잘림`);
    const name = lane.querySelector('.name');
    if (name.scrollWidth > name.clientWidth || name.scrollHeight > name.clientHeight) out.push(`줄 이름 ${where} 잘림`);
    if (name.tagName === 'BUTTON' && box(name).height < 43.5) out.push(`줄 이름 ${where} 누르는 곳 작음 ${box(name).height}`);
  });
  pairs([...document.querySelectorAll('.tick span')].map(s => ['눈금 ' + s.textContent, box(s)]));
  if (!document.querySelector('.tick')) out.push('눈금 없음');
  if (axis.bottom > stage.bottom + 0.5 || axis.top < stage.top) out.push('눈금이 화면 밖');
  if (box(document.querySelector('.home')).top !== stage.top) out.push('한국사가 맨 위에 없음');
  document.querySelectorAll('.bar > *').forEach(el => { const b = box(el); if (b.width && (b.left < 0 || b.right > innerWidth + 0.5 || el.clientWidth && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > 46))) out.push(`메뉴 ${el.id || el.textContent} 잘림`); });
  if (letters) document.querySelectorAll('body *').forEach(el => { if (el.checkVisibility() && el.childNodes.length && parseFloat(getComputedStyle(el).fontSize) < 14) out.push(`작은 글자 ${el.className}`); });
  const rest = box(document.querySelector('.rest')), long = box(document.querySelector('.long'));
  const last = [...document.querySelectorAll('.lane')].filter(l => !l.hidden).at(-1);
  return { out, cards: cardsSeen, chips: chipsSeen, fits: box(last).bottom <= rest.bottom + 0.5 && Math.abs(long.top - rest.top) < 0.5 };
}, letters);
const LEVELS = ['전체', '시대', '세기', '사건', '장면'];
const slide = async (page, n) => { await page.locator('#zoom').fill(String(n)); await page.waitForTimeout(400); await page.waitForFunction(t => document.getElementById('level').textContent === t, LEVELS[n - 1]); };
const wheel = (page, on, o) => page.evaluate(([on, o]) => { [...document.querySelectorAll(on)].find(e => e.checkVisibility()).dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, ...o })); return new Promise(r => requestAnimationFrame(r)); }, [on, o]); // 연표가 먼저 그린 뒤에 돌아온다
const pan = (page, dx) => wheel(page, '#stage', { deltaX: dx }), roll = (page, dy) => wheel(page, '.home .name', { deltaY: dy });
const cardAt = (page, title) => page.evaluate(t => { const c = [...document.querySelectorAll('.lane:not([hidden]) .card')].find(c => !c.hidden && c.querySelector('b').textContent === t); return c && c.getBoundingClientRect().toJSON(); }, title);

// 다섯 단계를 끝에서 끝까지, 위에서 아래까지 훑는다. 나올 때가 된 사건은 카드나 묶음으로 꼭 보여야 한다.
async function levels(w, h, closed, real) {
  const name = `${w}x${h}-${closed ? 'closed' : 'open'}`, page = await open(w, h, null, null, 'reduce'); // 움직임이 끝나기를 기다리지 않게
  const phone = Math.min(w, h) < 600;
  assert.equal(await page.locator('#fold').textContent(), phone ? '모두 펴기' : '모두 접기', '폰은 접고 PC와 태블릿은 편 채로 시작');
  if (phone !== closed) await page.click('#fold');
  if (real) await page.click('#real');
  const W = await page.evaluate(() => document.querySelector('.axis').clientWidth);
  for (let n = 1; n <= 5; n++) {
    await slide(page, n);
    const found = new Set(), cards = new Set(), chips = new Map(), total = W * [1, 2.5, 7, 22, 90][n - 1];
    const span = await page.evaluate(() => [document.querySelector('.rest').clientHeight, [...document.querySelectorAll('.long .lane')].reduce((s, l) => s + parseFloat(l.style.height), 0)]);
    // 4, 5단계는 사건이 있는 곳만 들른다
    const stops = [];
    if (n < 4) for (let x = 0; x < total; x += W * 0.8) stops.push(x);
    else for (const x of EVENTS.map(e => L.place(e.t, real) * total).sort((a, b) => a - b)) if (!stops.length || x > stops.at(-1) + W - 100) stops.push(Math.max(0, x - 100));
    for (let y = 0; ; y += span[0] * 0.8) {
      await roll(page, -1e9); if (y) await roll(page, y);
      let was = 0; await pan(page, -1e9);
      for (const x of stops) {
        if (x) await pan(page, x - was); was = x;
        const r = await inspect(page, x === stops[0]);
        r.out.forEach(o => found.add(o)); r.cards.forEach(c => cards.add(c)); r.chips.forEach(([k, v]) => chips.set(k, v));
        if (closed && phone && !r.fits) found.add('한국사와 지역 줄이 한 화면에 안 들어옴');
      }
      if (y + span[0] >= span[1]) break;
    }
    const due = EVENTS.filter(e => 6 - e.stars <= n && (!closed || e.region === '한국' || e.stars >= 3));
    const seen = due.filter(e => cards.has(e.title)).length, held = [...chips.values()].reduce((a, b) => a + b, 0);
    if (seen + held !== due.length) found.add(`나와야 할 ${due.length}개 가운데 카드 ${seen}, 묶음 ${held}`);
    problems.push(...[...found].map(x => `${name}${real ? ' 진짜' : ''} ${n}단계: ${x}`));
    console.log(`${name} ${n}단계${real ? ' 진짜 길이' : ''}: 카드 ${cards.size}, 묶음 속 ${held}, 문제 ${found.size}`);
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
  const level = () => page.locator('#level').textContent(), top = () => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.long')).transform).f);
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
  const chip = page.locator('.closed .chip').first(), size = await chip.boundingBox();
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
  await touch('touchStart', [[500, 250]]); for (const d of [20, 50, 80]) await touch('touchMove', [[500 - d, 250 - d]]); await touch('touchEnd', []); await wait();
  assert.notEqual(await tick(), before, '가로로 끌기'); assert(Math.abs(await top() - y0 + 80) < 2, '세로로 끌기');
  // 이름 칸에서 휠은 세로로, 배율은 그대로
  const y1 = await top(), box = await page.locator('.home .name').boundingBox();
  await page.mouse.move(box.x + 30, box.y + 20); await page.mouse.wheel(0, 60); await wait();
  assert(Math.abs(await top() - y1 + 60) < 2, '이름 칸 휠은 세로로'); assert.equal(await level(), '시대');
  const homeY = (await page.locator('div.home').boundingBox()).y;
  assert.equal(homeY, 44, '한국사는 넘겨도 맨 위');
  const old = await tick();
  await page.locator('#real').focus(); await page.keyboard.press('ArrowRight'); await wait();
  assert.notEqual(await tick(), old, '화살표 키로 옮기기');
  // 넘긴 자리와 접은 상태를 기억한다
  await page.waitForTimeout(500);
  const state = [await tick(), await top(), await page.locator('.lane').count(), await level()];
  await page.reload(); await page.waitForTimeout(600);
  assert.deepEqual([await tick(), await top(), await page.locator('.lane').count(), await level()], state, '다시 열어도 그 자리');
  // 모두 접기, 확인 전 사건 끄기(지금은 모두 초안이라 하나도 없다)
  await page.click('#fold'); await page.click('#fold'); await wait();
  assert.equal(await page.locator('.lane.land, .lane.open').count(), 0);
  await page.click('#parent'); await page.screenshot({ path: png('844x390-parent') });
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
  assert.equal(await page.locator('.lane').last().locator('.name').textContent(), '오스트레일리아');
  assert.equal(await page.locator('.card').count(), N - 4 - 1);
  assert.equal(await page.locator('.card img').count(), 0);
  assert.equal(await page.locator('.card b', { hasText: '<img' }).textContent(), '<img src=x onerror=alert(1)>');
  assert.equal(await page.locator('.card .draft').count(), N - 4 - 1 - 1 - old);
  assert.equal(await page.locator('#parent').textContent(), `부모 메뉴 (틀린 줄 ${wrongs})`);
  await page.click('#parent'); await page.screenshot({ path: png('1600x900-errors') });
  // 바뀐 것이 없으면 한 줄씩 다시 읽지 않는다
  ctx.asked = 0; await page.click('#again'); await done();
  assert.equal(ctx.asked, 10);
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
const settle = page => page.evaluate(() => new Promise(r => { let was = '', same = 0; const f = () => { const now = [...document.querySelectorAll('.tick, .whole i, .long')].map(e => e.style.transform).join() + document.querySelector('.lane').style.height; same = now === was ? same + 1 : 0; was = now; same > 4 ? r() : requestAnimationFrame(f); }; f(); }));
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
  if (x(lo) < axis.left - 3 || x(hi) > axis.right + 3) out.push(`앞뒤가 화면 밖 ${Math.round(x(lo) - axis.left)} ${Math.round(x(hi) - axis.right)}`);
  if (W.width && (W.left < stage.right - 1 && W.top < stage.bottom - 1)) out.push('모음이 연표를 덮음');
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
  // 닫으면 띠도 사라지고 연표가 넓어진다
  const wide = await page.evaluate(() => document.getElementById('stage').clientWidth * document.getElementById('stage').clientHeight);
  await page.click('#shut'); await settle(page);
  const after = await page.evaluate(() => [document.getElementById('stage').clientWidth * document.getElementById('stage').clientHeight, [...document.querySelectorAll('.span')].filter(s => s.checkVisibility()).length, document.querySelectorAll('.now').length, document.getElementById('world').hidden]);
  assert(after[0] > wide); assert.deepEqual(after.slice(1), [0, 0, true]);
  // 진짜 길이로 보다가 골라도, 고른 채로 바꿔도 맞다
  await choose(page, '제1차 세계 대전'); await page.click('#real'); await settle(page);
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
  assert(steps > 20, `옮겨 가는 장면 ${steps}`);
  // 카드의 설명 창에서
  const near = await cardAt(page, '제2차 세계 대전'); await page.mouse.click(near.x + 60, near.y + 40);
  assert.equal(await page.locator('#tale > .more').textContent(), '이때 세계는'); assert(await page.locator('#world').isHidden());
  await page.keyboard.press('Escape'); assert(await page.locator('#world').isVisible(), '설명을 닫으면 모음으로');
  const other = await page.evaluate(() => { const c = [...document.querySelectorAll('.lane:not([hidden]) .card:not([hidden])')].find(c => { const r = c.getBoundingClientRect(); return r.left > 100 && r.right < 800 && r.top > 50 && r.bottom < 700 && !c.textContent.includes('제2차 세계 대전'); }); const r = c.getBoundingClientRect(); return { t: c.querySelector('b').textContent, x: r.left + 40, y: r.bottom - 8 }; });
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
  const names = () => page.evaluate(() => [...document.querySelectorAll('.lane .name')].map(n => n.textContent));
  const press = async t => { await page.locator('#chooser label', { has: page.locator('input') }).filter({ hasText: new RegExp(`^${t}$`) }).first().click(); };
  const entries = BASE.나라.slice(1).map(r => ({ region: r[1], name: r[2] })), state = () => page.locator('#choose').textContent();
  const spot = await page.evaluate(() => [document.getElementById('choose').getBoundingClientRect().toJSON(), document.querySelector('.name').getBoundingClientRect().toJSON()]);
  assert(spot[0].left === spot[1].left && Math.abs(spot[0].width - spot[1].width) < 1 && Math.abs(spot[0].bottom - spot[1].top) < 1 && spot[0].height >= 44, '나라 열 바로 위의 단추');
  await page.click('#choose');
  const regions = [...new Set(entries.map(e => e.region))];
  assert.deepEqual(await page.locator('#chooser label').allTextContents(), regions.flatMap(r => { const m = entries.filter(e => e.region === r); return m.length > 1 ? [r, ...m.map(e => e.name)] : [r]; }));
  assert.equal(await page.locator('#chooser input:checked').count(), 0);
  for (const b of await page.evaluate(() => [...document.querySelectorAll('#chooser label')].map(l => { const r = l.getBoundingClientRect(); return [l.textContent, r.width, r.height, r.left >= 0 && r.right <= innerWidth && l.scrollWidth <= l.clientWidth + 1]; }))) if (b[1] < 44 || b[2] < 43.9 || !b[3]) note(`${b} 작거나 잘림`);
  for (const t of ['영국', '프랑스', '이집트']) await press(t);
  assert.deepEqual(await names(), ['영국', '프랑스', '이집트']); assert.equal(await state(), '나라 3곳만 보는 중');
  await page.screenshot({ path: png(`${name}-chooser`) });
  assert.equal(await page.locator('.card').count(), EVENTS.filter(e => ['영국', '프랑스', '이집트'].includes(e.land)).length);
  // 지역을 한꺼번에 켜고 끄기. 마지막 하나를 끄면 모두 보기로 돌아간다
  await press('중동'); assert.deepEqual((await names()).slice(2), ['중동 여러 나라', '이집트', '이라크·이란', '사우디아라비아', '튀르키예']); assert.equal(await state(), '나라 6곳만 보는 중');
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
  await page.click('#shut'); await page.click('#everyone'); assert.equal(await state(), '나라 고르기');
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
    if (!list.length) out.push('카드가 없음');
    list.forEach((c, i) => {
      const r = box(c); if (r.left < stage.left - 1 || r.right > stage.right + 1 || r.top < stage.top - 1 || r.bottom > stage.bottom + 1) out.push(`화면 밖 ${title(c)}`);
      if (on(r, bars)) out.push(`단추에 가림 ${title(c)}`);
      for (const d of list.slice(i + 1)) if (on(r, box(d))) out.push(`겹침 ${title(c)} / ${title(d)}`);
      const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height * 0.7); if (!c.contains(e)) out.push(`눌리지 않음 ${title(c)}`);
    });
    if (drawn.poles.filter(p => !p.faint).length !== list.length) out.push('기둥과 카드 수가 다름');
    for (const { id, foot: [x, y] } of drawn.poles) {
      if (x < 1 || y < 1 || x > stage.width - 1 || y > stage.height - 1) continue;
      const lanes = document.elementsFromPoint(stage.left + x, stage.top + y).filter(e => e.matches('.lane')).map(e => e.querySelector('.name').textContent.trim());
      if (!lanes.some(n => land[id].includes(n))) out.push(`기둥이 다른 줄에 ${id} ${lanes}`);
    }
    for (const c of document.querySelectorAll('.air .chip')) { const r = box(c); if (r.width < 43.9 || r.height < 43.9) out.push('묶음이 작음'); }
    return [list.length, out.map(s => `${when} ${s}`), drawn.ties.length];
  }, [when, Object.fromEntries(EVENTS.map(e => [e.id, [e.land, e.region, `${e.region} 여러 나라`, '여러 나라']]))]);
  const check = async when => { const [n, out] = await see(when); out.forEach(note); return n; };
  const press = async (n, times) => { for (let i = 0; i < times; i++) { await page.locator('.turns button').nth(n).click(); await wait(); } };
  await page.click('#deep'); await wait(); assert.equal(await page.locator('#deep').textContent(), '평면 보기'); assert(await page.locator('.turns').isVisible());
  for (const b of await page.locator('.turns button').all()) { const r = await b.boundingBox(); assert(r.width >= 44 && r.height >= 44 && await b.getAttribute('aria-label')); }
  // 바닥의 글자는 가장 먼 줄에서도 14px
  const least = await page.evaluate(() => Math.min(...[...document.querySelectorAll('.floor .band span, .floor .name > span, .floor .tick span')].filter(e => e.checkVisibility() && e.textContent).map(e => Math.min(e.getBoundingClientRect().width / e.offsetWidth * parseFloat(getComputedStyle(e).fontSize), e.getBoundingClientRect().height / 1.2 + 1))));
  if (least < 13.9) note(`바닥 글자 ${least}px`);
  const counts = [];
  for (let n = 1; n <= 5; n++) { await slide(page, n); counts.push(await check(LEVELS[n - 1])); }
  await page.screenshot({ path: png(`${name}-3d`) });
  await slide(page, 2);
  for (const [n, times, what] of [[2, 3, '눕힘'], [0, 3, '왼쪽'], [3, 5, '세움'], [1, 6, '오른쪽']]) { await press(n, times); await check(what); }
  if (w > 800) await page.screenshot({ path: png(`${name}-3d-turned`) });
  await press(0, 3); await press(2, 2);
  // 끌기: 옆으로 끌면 때가, 위아래로 끌면 기울기가 바뀌고 설명 창은 열리지 않는다
  const state = () => page.evaluate(() => [getComputedStyle(document.querySelector('.floor')).transform, document.querySelector('.home .tick, .tick').style.transform + document.querySelector('.whole i').style.transform]);
  const s0 = await state(), x = w * 0.5, y = (await page.locator('#stage').boundingBox()).y + (await page.locator('#stage').boundingBox()).height * 0.7;
  const drag = async (dx, dy) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up(); await wait(); };
  await drag(-80, 4); const s1 = await state(); assert.equal(s1[0], s0[0]); assert.notEqual(s1[1], s0[1]);
  await drag(4, -50); const s2 = await state(); assert.notEqual(s2[0], s1[0]); assert.equal(s2[1], s1[1]); assert(await page.locator('#story').isHidden());
  // 시대를 누르면 그 시대로, 전체 보기로 돌아온다
  await page.click('#back'); await settle(page); assert.equal(await page.locator('#level').textContent(), '전체');
  const era = await page.evaluate(() => { for (const b of document.querySelectorAll('.floor .band')) { const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, on = document.elementFromPoint(x, y); if (r.width > 30 && r.width < innerWidth / 2 && on?.closest('.floor .lane') === b.closest('.lane') && !on.closest('.name')) return [x, y]; } });
  await page.mouse.click(...era); await settle(page); assert.notEqual(await page.locator('#level').textContent(), '전체', '시대로 확대'); await check('시대로 감');
  // 사건을 고르면 설명 창이 열리고 카드가 보이며 이어진 선에 까닭이 적힌다
  await choose(page, '3·1 운동'); await page.locator('#places [aria-current]').click(); await settle(page); await wait();
  assert.equal(await page.locator('#title').textContent(), '3·1 운동'); assert(await page.locator('.air .card.now').isVisible()); await check('고름');
  const ties = await page.evaluate(() => drawn.ties.filter(t => t.strong).map(t => t.text)), notes = await page.locator('.why:visible').allTextContents(), want = BASE.연결.slice(1).filter(r => r[0] === 'K1919-01' || r[2] === 'K1919-01');
  assert.equal(ties.length, want.length); assert(notes.length && notes.every(t => ties.includes(t)), '까닭');
  const hide = await page.evaluate(() => { const b = e => e.getBoundingClientRect(), on = (a, c) => a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom, keep = [document.querySelector('.card.now'), document.querySelector('.turns')]; return [...document.querySelectorAll('.why')].filter(n => n.checkVisibility() && keep.some(k => on(b(n), b(k)))).length; });
  if (hide) note('까닭이 고른 카드나 단추를 가림');
  await page.screenshot({ path: png(`${name}-3d-story`) });
  // 나라를 고르면 그 줄만, 관계선도 보이는 사건끼리
  await page.keyboard.press('Escape'); await page.click('#choose'); await page.locator('#chooser label', { hasText: '일본' }).first().click(); await page.keyboard.press('Escape'); await wait();
  assert.equal(await page.locator('.lane').count(), 1 + 0 * (await check('일본만'))); await page.click('#choose'); await page.click('#everyone'); await page.keyboard.press('Escape'); await wait();
  // 자판, 기억, 평면으로
  const before = await state(); await page.locator('#stage').focus(); await page.keyboard.press('ArrowUp'); await wait(); assert.notEqual((await state())[0], before[0], '자판으로 기울임');
  await page.reload(); await wait(); assert.equal(await page.locator('#deep').textContent(), '평면 보기', '다시 열어도 3D');
  await page.click('#deep'); await wait(); assert.equal(await page.locator('.air .card:visible, .turns:visible').count(), 0); (await inspect(page)).out.forEach(note);
  await page.context().close();
  console.log(`${name} 3D 통과, 단계마다 카드 ${counts.join(' ')}`);
}

// 설명 창: 칸을 차례대로, 빈 칸은 감추고, 이어진 사건으로 가고, 그림을 크게 본다
async function story(w, h) {
  const at = k => BASE.사건[0].indexOf(k), rows = BASE.사건.map(r => [...r]), row = id => rows.find(r => r[0] === id), put = (id, o) => Object.entries(o).forEach(([k, v]) => { row(id)[at(k)] = v; });
  put('K1919-01', { 왜: '첫째 문단\n\n  둘째 문단 <b>굵게</b>', '무슨 일': '', 그래서: '달라진 일', 출처: 'https://example.org/a, 어느 책', '설명 출처': 'https://example.org/b', 그림: 'K1919-01.jpg', '그림 설명': '시험 그림', '그림 출처': '어느 화가 https://example.org/그림', '그림 이용 조건': 'CC BY 4.0 https://creativecommons.org/licenses/by/4.0/' });
  put('K1945-01', { 왜: '', '무슨 일': '', 그래서: '', 그림: 'none.jpg' });
  const page = await open(w, h, { ...BASE, 사건: rows }, null, 'reduce'), ctx = page.context(), name = `${w}x${h}`, note = x => problems.push(`${name} 설명 창: ${x}`);
  await ctx.route('**/img/K1919-01.jpg', r => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="640"><rect width="960" height="640" fill="#58a"/></svg>' }));
  await ctx.route('**/img/none.jpg', r => r.abort());
  const title = () => page.locator('#title').textContent(), heads = () => page.locator('#tale h3').allTextContents();
  await choose(page, '3·1 운동'); await page.locator('#places [aria-current]').click(); await settle(page);
  assert.equal(await title(), '3·1 운동'); assert.equal(await page.locator('#facts > :first-child').textContent(), '한국 · 1919년 3월 1일');
  assert.deepEqual(await heads(), ['왜 일어났을까?', '그래서 무엇이 달라졌을까?', '이어진 사건', '출처'], '빈 칸은 감춘다');
  assert.deepEqual(await page.evaluate(() => { const out = []; for (let p = [...document.querySelectorAll('#tale h3')].find(e => e.textContent.startsWith('왜')).nextElementSibling; p.tagName === 'P'; p = p.nextElementSibling) out.push(p.textContent); return out; }), ['첫째 문단', '둘째 문단 <b>굵게</b>'], '줄바꿈은 문단으로, 태그는 글자로');
  assert.deepEqual(await page.locator('#tale .source').allTextContents(), ['example.org/a', '어느 책', 'example.org/b']);
  assert.deepEqual(await page.locator('#tale .source a').evaluateAll(a => a.map(e => [e.href, e.target, e.rel])), ['a', 'b'].map(x => [`https://example.org/${x}`, '_blank', 'noopener noreferrer']));
  const want = BASE.연결.slice(1).filter(r => r[0] === 'K1919-01' || r[2] === 'K1919-01'), item = r => { const e = EVENTS.find(e => e.id === (r[0] === 'K1919-01' ? r[2] : r[0])); return `${e.title}${e.land || e.region + ' 여러 나라'} · ${T.when(e)}${r[5]}`; };
  assert.deepEqual((await page.locator('#tale .item').allTextContents()).sort(), want.map(item).sort());
  assert.equal(await page.locator('figure').count(), 1); assert.deepEqual(await page.locator('.credit').first().locator('> *').allTextContents(), ['만든 이: 어느 화가', 'CC BY 4.0', '크기를 줄임', '그림이 있던 곳']);
  const bad = await page.evaluate(() => {
    const out = [], s = document.getElementById('story').getBoundingClientRect(), stage = document.getElementById('stage').getBoundingClientRect(), tale = document.getElementById('tale');
    if (s.left < stage.right - 1 && s.top < stage.bottom - 1 || s.right > innerWidth + 0.5 || s.bottom > innerHeight) out.push('창이 연표를 덮거나 화면 밖');
    if (tale.scrollWidth > tale.clientWidth) out.push('가로로 넘침');
    for (const e of document.querySelectorAll('#tale > p:not(.source), #tale .item')) if (parseFloat(getComputedStyle(e).fontSize) < 16) out.push('본문이 작음 ' + e.textContent);
    for (const e of document.querySelectorAll('#story *')) if (e.textContent && parseFloat(getComputedStyle(e).fontSize) < 14) out.push('작은 글자 ' + e.textContent);
    for (const e of document.querySelectorAll('#story button, #story a')) { const r = e.getBoundingClientRect(); if (r.height < 43.9 || r.width < 43.9) out.push(`누르는 곳 작음 ${e.textContent} ${r.width}x${r.height}`); }
    const c = document.querySelector('.card.now')?.getBoundingClientRect(); if (!c || c.left < stage.left || c.right > stage.right + 0.5) out.push('고른 카드가 안 보임');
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
  assert.equal(await title(), '민족 자결주의'); assert.deepEqual(await page.locator('.lane .name').allTextContents(), ['한국', '미국']); assert.equal(await page.locator('#tale').evaluate(e => e.scrollTop), 0);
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
  if (await page.locator('#fold').textContent() === '모두 펴기') await page.click('#fold');
  const now = new Date(), NOW = L.time(now.getFullYear(), [now.getMonth() + 1, now.getDate()]);
  // 지금 보이는 만큼을 재서 견준다
  const shown = () => page.evaluate(() => ({ note: document.querySelector('.note.on')?.textContent, lit: document.querySelector('.band.lit')?.textContent })); // 곧 사라지므로 누르자마자 읽는다
  const fits = async (era, text, said) => {
    const [a, b] = [era.from, era.open ? NOW : era.to].map(t => L.place(t)), v = await page.evaluate(() => { dispatchEvent(new Event('pagehide')); const v = JSON.parse(localStorage.getItem('history-timeline.view')), W = document.querySelector('.axis').clientWidth; return { ...v, W }; });
    Object.assign(v, said);
    const x = q => v.W / 2 + (q - v.mid) * v.W * v.zoom, [l, r] = [x(a), x(b)], full = Math.min(90, 0.92 / (b - a));
    if (Math.abs(v.zoom / full - 1) > 0.001) note(`${text} 배율 ${v.zoom}, 맞는 배율 ${full}`);
    if (l < -1 || r > v.W + 1 || (full < 90 && r - l < v.W * 0.9)) note(`${text} ${Math.round(l)}~${Math.round(r)} / ${v.W}`);
    if (v.lit !== era.name || !v.note?.replace(/\u00a0/g, ' ').startsWith(`${era.name} ${T.when(era)}`)) note(`${text} 이름 표시 ${v.note} / ${v.lit}`);
    if (era.open && !v.note.endsWith('오늘까지')) note(`${text} 오늘까지`);
  };
  // 전체 보기에서 줄마다 모든 시대를: 띠의 가운데(카드가 없는 곳)를 누른다. 아주 좁은 띠도.
  let tried = 0, tiny = 0;
  for (const region of new Set(BASE.나라.slice(1).map(r => r[1]))) for (const land of BASE.나라.slice(1).filter(r => r[1] === region).map(r => r[2] === '여러 나라' ? null : r[2])) {
    for (const era of ALL.eras.filter(e => e.region === region && e.land === land)) {
      if (w < 1000 && tried++ % 3) continue; // 폰에서는 셋 가운데 하나만
      const spot = await page.evaluate(([lane, a, b]) => {
        const el = [...document.querySelectorAll('.lane')].find(l => l.getAttribute('aria-label') === lane), W = document.querySelector('.axis').clientWidth, left = document.querySelector('.axis').getBoundingClientRect().left;
        const y = el.offsetTop; return { y, h: el.offsetHeight, x0: left + a * W, x1: left + b * W };
      }, [land || region, L.place(era.from), L.place(era.to)]);
      await roll(page, -1e9); if (region !== '한국') await roll(page, Math.max(0, spot.y - 40)); // 그 줄이 보이게
      const at = await page.evaluate(([lane, x0, x1]) => {
        const el = [...document.querySelectorAll('.lane')].find(l => l.getAttribute('aria-label') === lane), r = el.getBoundingClientRect(), x = (x0 + x1) / 2;
        for (let dy = 4; dy < r.height; dy += 4) for (const dx of [0, 3, -3, (x1 - x0) / 4, (x0 - x1) / 4]) { const t = document.elementFromPoint(x + dx, r.top + dy); if (t && el.contains(t) && !t.closest('.card, .chip, .name')) return [x + dx, r.top + dy]; }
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
  const card = await cardAt(page, '훈민정음 창제') || await cardAt(page, '6·25 전쟁'), level = () => page.locator('#level').textContent();
  await page.mouse.click(card.x + 40, card.y + 30); assert.equal(await level(), '전체'); assert(await page.locator('#story').isVisible()); await page.keyboard.press('Escape'); await settle(page);
  if (await page.locator('.chip').count()) await page.locator('.chip').first().click(); else await page.click('#when');
  assert.equal(await page.locator(':popover-open').count(), 1);
  // 떠 있는 창을 닫으려고 빈 곳을 누른 것은 시대로 가지 않는다
  const empty = await page.evaluate(() => { const b = document.querySelector('.home .band:not([hidden])'), r = document.querySelector('.home').getBoundingClientRect(); for (let x = r.right - 5; x > 100; x -= 7) for (let y = r.top + 4; y < r.bottom; y += 6) if (document.elementFromPoint(x, y)?.closest('.band, .bands')) return [x, y]; });
  await page.mouse.click(...empty); await settle(page); assert.equal(await page.locator(':popover-open').count(), 0); assert.equal(await level(), '전체', '창을 닫는 누르기');
  await page.mouse.move(...empty); await page.mouse.down(); await page.mouse.move(empty[0] - 30, empty[1], { steps: 3 }); await page.mouse.up(); await settle(page); assert.equal(await level(), '전체', '끌기');
  // 옆 칸이 열려 있으면 남은 너비에 맞춘다
  await choose(page, '3·1 운동'); const jo = ALL.eras.find(e => e.name === '일제 강점기');
  await page.locator('.home .band', { hasText: '일제 강점기' }).focus(); await page.keyboard.press('Enter'); let said = await shown(); await settle(page); await fits(jo, '옆 칸을 연 채 자판으로', said);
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
    for (const src of Object.values(SMALL)) { const i = new Image(); i.src = src; await i.decode(); if (Math.max(i.naturalWidth, i.naturalHeight) > 300) n++; }
    return n;
  });
  assert.equal(seen, EVENTS.length, '인터넷 없이 안 보이는 그림이 있음');
  await page.evaluate(() => document.querySelector('.card:not([hidden])').click());
  await page.waitForFunction(() => document.querySelector('#tale figure img')?.naturalWidth > 300);
  await page.screenshot({ path: png('one-file-offline') }); await ctx.close();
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
  await choose(page, '몽골 제국'); await page.locator('#places [aria-current]').click(); await settle(page); await page.waitForTimeout(150);
  const { home, notes } = await page.evaluate(() => {
    const st = document.getElementById('stage').getBoundingClientRect(), low = document.querySelector('.home').getBoundingClientRect().bottom, box = e => e.getBoundingClientRect();
    const has = (r, [x, y], m) => x > r.left - m && x < r.right + m && y > r.top - m && y < r.bottom + m, why = [...document.querySelectorAll('.why')].filter(e => e.checkVisibility()).map(box), card = [...document.querySelectorAll('.home .card, .home .chip')].filter(e => e.checkVisibility()).map(box);
    const points = drawn.ties.filter(t => t.strong && t.id.includes('K')).flatMap(t => t.points.slice(1).flatMap(([x, y], i) => [0, 0.25, 0.5, 0.75].map(k => [x + (t.points[i][0] - x) * k + st.left, y + (t.points[i][1] - y) * k + st.top])));
    return { home: points.filter(p => p[1] < low - 6 && p[1] > st.top + 6 && p[0] > box(document.querySelector('.name')).right + 6 && p[0] < st.right - 6 && ![...why, ...card].some(r => has(r, p, 5))), notes: points.filter(p => why.some(r => has(r, p, -6))) };
  });
  const look = async ([x, y]) => (await page.screenshot({ clip: { x: x - 3, y: y - 3, width: 6, height: 6 } })).toString('base64');
  const pick = list => [0, 0.5, 1].map(t => list[Math.round(t * (list.length - 1))]), at = [...pick(home), ...(notes.length ? pick(notes) : [])];
  assert(home.length, `${name}: 한국 줄 안에 선이 없음`);
  await page.addStyleTag({ content: '.why { background: #fff !important; }' }); // 살짝 비치는 바탕은 빼고 앞뒤만 본다
  const on = []; for (const p of at) on.push(await look(p));
  await page.screenshot({ path: png(`${w}x${h}-lines`) });
  await page.addStyleTag({ content: '.lines { visibility: hidden; }' });
  for (const [i, p] of at.entries()) { const same = await look(p) === on[i]; if (i < 3 ? same : !same) problems.push(`${name}: ${i < 3 ? '한국 줄에 가려짐' : '까닭 글 위로 지나감'} ${p.map(Math.round)}`); }
  await page.context().close(); console.log(`${name} 봄, 한국 줄 안 ${home.length}곳, 까닭 글 밑 ${notes.length}곳`);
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
  const page = await open(1180, 820, BASE), now = async () => { await page.waitForTimeout(900); return page.evaluate(() => { const v = JSON.parse(localStorage.getItem('history-timeline.view')); return [v.tilt, v.turn].map(n => Math.round(n * 100) / 100); }); };
  await page.click('#deep'); assert.deepEqual(await now(), [50, 0]);
  const press = (n, times) => page.evaluate(async ([n, times]) => { for (let i = 0; i < times; i++) { document.querySelectorAll('.turns button')[n].click(); await new Promise(r => setTimeout(r, 80)); } }, [n, times]);
  await press(0, 2); assert.deepEqual(await now(), [50, 12], '돌리기 두 번');
  await press(3, 2); assert.deepEqual(await now(), [40, 12], '기울이기 두 번');
  await press(0, 3); await press(1, 1); assert.deepEqual(await now(), [40, 12], '끝에서 더 누른 것은 쌓이지 않음');
  await page.evaluate(() => { const b = document.querySelectorAll('.turns button'); b[1].click(); b[2].click(); }); assert.deepEqual(await now(), [45, 6], '돌리며 기울이기');
  await page.locator('#stage').focus(); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); assert.deepEqual(await now(), [55, 6], '화살표 두 번');
  await page.context().close(); console.log('3D 단추 빠르게 두 번 통과');
}

async function speed(w, h, slow, in3d) {
  const page = await open(w, h, null, null, undefined, await chromium.launch({ channel: 'msedge', args: ['--disable-gpu'] })), // 그래픽카드로 화면을 넘기는 시간은 빼고
    cdp = await page.context().newCDPSession(page);
  if (await page.locator('#fold').textContent() === '모두 펴기') await page.click('#fold');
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
  const lean = in3d && await run(async () => { await page.mouse.move(w * 0.5, h * 0.6); await page.mouse.down(); for (let i = 0; i < 60; i++) { await page.mouse.move(w * 0.5 + (i > 5 ? i - 5 : 0), h * 0.6 - 60 * Math.sin(i / 10)); await page.waitForTimeout(8); } await page.mouse.up(); });
  console.log(`${w}x${h}${in3d ? ` 3D 기울이기 ${JSON.stringify(lean)}` : ''}${slow > 1 ? ` CPU ${slow}배 느리게` : ''} 사건 ${EVENTS.length}개, 장면 사이 ms: 끌기 ${JSON.stringify(drag)} 확대 ${JSON.stringify(zoom)} 시기로 가기 ${JSON.stringify(flight)} 띠를 두고 끌기 ${JSON.stringify(along)}`);
  // CPU를 4배 늦추고 그래픽카드도 안 쓰는 가장 나쁜 조건이라, 3D는 51, 목록이 열리고 닫히는 순간이 든 시기로 가기는 102까지 본다
  const most = slow > 1 && in3d ? 51 : 34;
  if ([drag, zoom, along, lean].some(g => g && g['95%'] > most) || flight['95%'] > (slow > 1 ? 102 : 34)) problems.push(`${w}x${h}${in3d ? ' 3D' : ''} 끌기나 확대가 끊김`);
  await page.context().browser().close();
}

const sizes = [[1600, 900], [1180, 820], [844, 390], [390, 844]];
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
  over: () => sizes.map(s => over(...s)),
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
