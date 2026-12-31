// 화면 시험과 그림 찍기. 쓰는 법: node test/ui.mjs [playwright-core의 index.mjs 주소(file://…)]
// 구글 시트는 가짜 답으로 바꿔 시험한다. 그림은 docs/shots에 둔다.
import assert from 'assert';
import { createRequire } from 'module';
const { chromium } = await import(process.argv[2] || 'playwright-core');
const need = createRequire(import.meta.url), BASE = need('../js/base-data.js'), C = need('../js/config.js'), L = need('../js/layout.js');
const EVENTS = need('../js/table.js').events(BASE.사건).items;
const page0 = new URL('../index.html', import.meta.url).href, shots = new URL('../docs/shots/', import.meta.url);
const browser = await chromium.launch({ channel: 'msedge' });
const problems = [];

// sheets가 없으면 인터넷이 끊긴 것처럼, 있으면 그 표로 구글처럼 답한다(섞인 열에서 적은 쪽을 빼는 것까지).
async function open(w, h, sheets, context, reducedMotion) {
  const ctx = context || await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, reducedMotion });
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
  await page.goto(page0);
  await page.waitForFunction(() => /읽었어요|보여 줘요/.test(document.getElementById('source').textContent));
  await page.waitForTimeout(100);
  return page;
}

// 지금 화면에서 겹치거나 잘린 것을 찾는다.
const inspect = page => page.evaluate(() => {
  const out = [], stage = document.getElementById('stage').getBoundingClientRect();
  const box = el => el.getBoundingClientRect(), seen = [];
  const hit = (a, b) => a.left < b.right - 0.6 && b.left < a.right - 0.6 && a.top < b.bottom - 0.6 && b.top < a.bottom - 0.6;
  document.querySelectorAll('.lane').forEach(lane => {
    const L = box(lane), cards = [...lane.querySelectorAll('.card')].filter(c => !c.hidden).map(c => [c.querySelector('b').textContent, box(c), c]);
    const chips = [...lane.querySelectorAll('.chip span')].map(c => ['묶음' + c.textContent, box(c)]);
    const names = [...lane.querySelectorAll('.band span')].filter(s => s.checkVisibility({ visibilityProperty: true })).map(s => [s.textContent, box(s)]);
    for (const [t, b, el] of cards) {
      const low = Math.max(b.bottom, box(el.lastChild).bottom);
      if (b.top < L.top || low > L.bottom) out.push(`${t} 위아래 잘림 ${(low - L.bottom).toFixed(1)}`);
      if (el.scrollWidth > el.clientWidth + 1) out.push(`${t} 글이 옆으로 넘침`);
      if (b.width < 43.9 || b.height < 43.9) out.push(`${t} 누르는 곳 작음`);
      for (const [u, c] of [...chips, ...names]) if (hit(b, c)) out.push(`${t}와 ${u} 겹침`);
      if (b.right > stage.left && b.left < stage.right) seen.push(t);
    }
    const flat = [...cards, ...chips, ...names];
    for (const list of [cards, [...chips, ...names]]) list.forEach(([t, a], i) => list.slice(i + 1).forEach(([u, b]) => hit(a, b) && out.push(`${t}와 ${u} 겹침`)));
    for (const [t, b] of names) if (b.right > stage.right || b.left < stage.left) out.push(`시대 ${t} 잘림`);
  });
  const ticks = [...document.querySelectorAll('.tick span')].map(s => [s.textContent, box(s)]);
  ticks.forEach(([t, a], i) => ticks.slice(i + 1).forEach(([u, b]) => hit(a, b) && out.push(`눈금 ${t}와 ${u} 겹침`)));
  if (!ticks.length) out.push('눈금 없음');
  document.querySelectorAll('.bar > *').forEach(el => { const b = box(el); if (b.width && (b.left < 0 || b.right > innerWidth + 0.5 || el.scrollWidth > el.clientWidth + 1 && el.clientWidth)) out.push(`메뉴 ${el.id || el.textContent} 잘림`); });
  document.querySelectorAll('body *').forEach(el => { if (el.checkVisibility() && el.childNodes.length && parseFloat(getComputedStyle(el).fontSize) < 14) out.push(`작은 글자 ${el.className}`); });
  return { out, seen };
});
const slide = async (page, n) => { await page.locator('#zoom').fill(String(n)); await page.waitForTimeout(450); assert.equal(await page.locator('#level').textContent(), `${n}단계`); };
const pan = (page, dx) => page.evaluate(dx => { document.getElementById('stage').dispatchEvent(new WheelEvent('wheel', { deltaX: dx, bubbles: true, cancelable: true })); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, dx);
const cardAt = (page, title) => page.evaluate(t => { const c = [...document.querySelectorAll('.card')].find(c => !c.hidden && c.querySelector('b').textContent === t); return c && c.getBoundingClientRect().toJSON(); }, title);

async function levels(w, h) {
  await Promise.all([false, true].map(async real => {
    const page = await open(w, h, null, null, 'reduce'); // 움직임이 끝나기를 기다리지 않게
    const seats = [...L.seat(EVENTS, w - 28, C.ROWS[h < 500 ? 'small' : 'big'], real).values()];
    if (real) await page.click('#real');
    for (let n = 1; n <= 5; n++) {
      await slide(page, n);
      const found = new Set(), all = new Set();
      await pan(page, -1e9);
      for (let i = 0, last = ''; i < 130; i++) {
        const r = await inspect(page);
        r.out.forEach(x => found.add(x)); r.seen.forEach(x => all.add(x));
        await pan(page, (w - 28) * 0.8);
        const now = await page.locator('.axis').innerHTML();
        if (now === last) break;
        last = now;
      }
      assert.equal(all.size, seats.filter(s => s.level <= n).length, `${w}x${h} ${n}단계: 계산한 카드가 화면에 다 나옴`);
      problems.push(...[...found].map(x => `${w}x${h} ${n}단계${real ? ' 진짜' : ''}: ${x}`));
      console.log(`${w}x${h} ${n}단계${real ? ' 진짜 길이' : ''} 훑음, 카드 ${all.size}개, 문제 ${found.size}`);
      // 6·25 전쟁이 보이는 곳으로 가서 찍는다
      let c;
      while (!(c = await cardAt(page, '6·25 전쟁')) || c.left < 0) await pan(page, -(w - 28) * 0.8);
      await pan(page, c.left + 63 - w / 2);
      if (!real || n === 1) await page.screenshot({ path: decodeURI(new URL(`${w}x${h}-${real ? 'real' : n}.png`, shots).pathname).slice(1) });
    }
    await page.context().close();
  }));
}

async function hands() {
  const page = await open(800, 360), mid = { x: 414, y: 100 }, tick = () => page.locator('.axis').innerHTML(), wait = () => page.waitForTimeout(120);
  const level = () => page.locator('#level').textContent();
  // 휠: 커서 아래의 때는 그대로 있고 단계가 오른다
  const at = await cardAt(page, '산업 혁명'), cx = at.left + 63;
  await page.mouse.move(cx, 150);
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -100);
  await wait();
  assert.equal(await level(), '2단계'); assert.equal(await page.locator('#zoom').inputValue(), '2');
  assert(Math.abs((await cardAt(page, '산업 혁명')).left + 63 - cx) < 3, '휠이 커서 자리를 지킴');
  // 끌기: 카드 위에서 끌어도 움직이고, 손을 떼도 말풍선이 뜨지 않는다
  const a = await cardAt(page, '산업 혁명');
  await page.mouse.move(a.x + 60, a.y + 30); await page.mouse.down(); await page.mouse.move(a.x - 40, a.y + 30, { steps: 5 }); await page.mouse.up(); await wait();
  assert(Math.abs((await cardAt(page, '산업 혁명')).left - a.left + 100) < 2, '끈 만큼 움직임');
  assert.equal(await page.locator('#bubble:popover-open').count(), 0);
  // 누르기: 제목, 연도, 별, 한 줄 설명
  const b = await cardAt(page, '산업 혁명');
  await page.mouse.click(b.x + 60, b.y + 40);
  assert.deepEqual(await page.locator('#bubble > *').allTextContents(), ['산업 혁명', '약 1760~1840년', '★★★★★', BASE.사건.find(r => r[2] === '산업 혁명')[8]]);
  await page.screenshot({ path: decodeURI(new URL('800x360-bubble.png', shots).pathname).slice(1) });
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#bubble:popover-open').count(), 0);
  // 묶음: 펼치고, 그 안의 사건을 누르면 말풍선
  await slide(page, 1);
  const chip = page.locator('.chip').first(), size = await chip.boundingBox();
  assert(size.width >= 44 && size.height >= 44);
  await chip.click();
  const names = await page.locator('#bubble .item b').allTextContents();
  assert(names.length >= 1);
  await page.screenshot({ path: decodeURI(new URL('800x360-bundle.png', shots).pathname).slice(1) });
  await page.locator('#bubble .item').first().click();
  assert.equal(await page.locator('#bubble h2').textContent(), names[0]);
  await page.keyboard.press('Escape');
  // 두 손가락
  const cdp = await page.context().newCDPSession(page), touch = (type, xs) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: xs.map((x, id) => ({ x, y: mid.y, id })) });
  await touch('touchStart', [380, 440]);
  for (let i = 1; i <= 10; i++) await touch('touchMove', [380 - i * 15, 440 + i * 15]);
  await touch('touchEnd', []); await wait();
  assert.equal(await level(), '2단계', '벌리면 확대');
  const before = await tick();
  await touch('touchStart', [500]); await touch('touchMove', [450]); await touch('touchMove', [400]); await touch('touchEnd', []); await wait();
  assert.notEqual(await tick(), before, '한 손가락으로 끌기');
  const old = await tick();
  await page.locator('#real').focus(); await page.keyboard.press('ArrowRight'); await wait();
  assert.notEqual(await tick(), old, '화살표 키로 옮기기');
  // 확인 전 사건을 끄면 지금은 모두 초안이라 하나도 없다
  await page.click('#parent'); await page.screenshot({ path: decodeURI(new URL('800x360-parent.png', shots).pathname).slice(1) });
  await page.click('#drafts');
  assert.equal(await page.locator('.card').count(), 0);
  await page.context().close();
  console.log('휠, 끌기, 누르기, 묶음, 두 손가락, 부모 메뉴 통과');
}

async function table() {
  const at = k => BASE.사건[0].indexOf(k), copy = () => BASE.사건.map(r => [...r]);
  // 섞인 값, 빈 줄, 태그가 든 제목, 확인함과 숨김
  const t = copy();
  t[3][at('시작 연도')] = '약 2333'; t[12][at('월일')] = '봄'; t[13][at('끝 연도')] = '모름';
  t[1][at('제목')] = '<img src=x onerror=alert(1)>'; t[1][at('상태')] = '확인함'; t[2][at('상태')] = '숨김';
  t.splice(8, 0, []);
  const page = await open(1600, 900, { 사건: t, 시대: BASE.시대 }), ctx = page.context();
  const errors = await page.locator('.error').allTextContents();
  console.log(errors.join('\n'), `\n물은 횟수 ${ctx.asked}`);
  assert.equal(errors.length, 3);
  assert(errors[0].startsWith('사건 4번째 줄 "고조선 건국"') && errors[1].startsWith('사건 14번째 줄') && errors[2].startsWith('사건 15번째 줄'));
  assert.equal(await page.locator('.card').count(), 50 - 3 - 1);
  assert.equal(await page.locator('.card img').count(), 0);
  assert.equal(await page.locator('.card b').first().textContent(), '<img src=x onerror=alert(1)>');
  assert.equal(await page.locator('.card .draft').count(), 45);
  assert.equal(await page.locator('#parent').textContent(), '부모 메뉴 (틀린 줄 3)');
  await page.click('#parent'); await page.screenshot({ path: decodeURI(new URL('1600x900-errors.png', shots).pathname).slice(1) });
  // 바뀐 것이 없으면 한 줄씩 다시 읽지 않는다
  ctx.asked = 0; await page.click('#again'); await page.waitForFunction(() => /읽었어요/.test(document.getElementById('source').textContent));
  assert.equal(ctx.asked, 4);
  // 고치면 바뀌고, 인터넷이 끊기면 마지막 표를 쓴다
  const u = copy(); u[1][at('제목')] = '글자의 시작'; ctx.sheets.사건 = u;
  await page.click('#again'); await page.waitForFunction(() => document.querySelector('.card b').textContent === '글자의 시작');
  assert.equal(await page.locator('.error').count(), 0);
  await page.close();
  const off = await open(1600, 900, null, ctx);
  assert.equal(await off.locator('.card b').first().textContent(), '글자의 시작');
  assert.match(await off.locator('#source').textContent(), /저장해 둔 표/);
  // 장이 없어져 다른 장이 오거나 비면 마지막 표를 지킨다
  for (const wrong of [BASE.시대, [[...BASE.사건[0]]]]) {
    ctx.sheets = { 사건: wrong, 시대: BASE.시대 };
    await off.evaluate(() => { document.getElementById('source').textContent = ''; document.getElementById('again').click(); });
    await off.waitForFunction(() => /보여 줘요/.test(document.getElementById('source').textContent));
    console.log(await off.locator('#source').textContent());
    assert.equal(await off.locator('.card').count(), 50);
  }
  await ctx.close();
  console.log('틀린 줄, 섞인 값, 태그, 저장 통과');
}

const done = await Promise.allSettled([...[[1600, 900], [800, 360], [844, 390], [390, 844]].map(s => levels(...s)), hands(), table()]);
await browser.close();
for (const d of done) if (d.status === 'rejected') problems.push(d.reason.stack || String(d.reason));
console.log(problems.length ? [...new Set(problems)].join('\n') : '화면 시험 통과');
process.exit(problems.length ? 1 : 0);
