// 화면 시험과 그림 찍기. 쓰는 법: node test/ui.mjs [playwright-core의 index.mjs 주소(file://…)]
// 구글 시트는 가짜 답으로 바꿔 시험한다. 그림은 docs/shots에 둔다.
import assert from 'assert';
import { createRequire } from 'module';
const { chromium } = await import(process.argv[2] || 'playwright-core');
const need = createRequire(import.meta.url), BASE = need('../js/base-data.js'), T = need('../js/table.js');
const EVENTS = T.events(BASE.사건, T.lands(BASE.나라).items).items;
const page0 = new URL('../index.html', import.meta.url).href, shots = new URL('../docs/shots/', import.meta.url);
const browser = await chromium.launch({ channel: 'msedge' });
const problems = [];

// sheets가 없으면 인터넷이 끊긴 것처럼, 있으면 그 표로 구글처럼 답한다(섞인 열에서 적은 쪽을 빼는 것까지).
async function open(w, h, sheets, context, reducedMotion, own) {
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
  await page.goto(page0);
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
    const L = need('../js/layout.js'), stops = [];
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
  assert.equal(await page.locator('#bubble:popover-open').count(), 0);
  // 누르기: 제목, 연도, 별, 한 줄 설명
  const b = await cardAt(page, '산업 혁명');
  await page.mouse.click(b.x + 40, b.y + 40);
  assert.deepEqual(await page.locator('#bubble > *').allTextContents(), ['산업 혁명', '약 1760~1840년', '★★★★★', EVENTS.find(e => e.title === '산업 혁명').line]);
  await page.screenshot({ path: png('844x390-bubble') });
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#bubble:popover-open').count(), 0);
  // 묶음: 펼치고, 그 안의 사건을 누르면 말풍선
  await slide(page, 1);
  const chip = page.locator('.closed .chip').first(), size = await chip.boundingBox();
  assert(size.width >= 44 && size.height >= 44);
  await chip.click();
  const names = await page.locator('#bubble .item b').allTextContents();
  assert.equal(`+${names.length}`, await chip.textContent());
  await page.screenshot({ path: png('844x390-bundle') });
  await page.locator('#bubble .item').first().click();
  assert.equal(await page.locator('#bubble h2').textContent(), names[0]);
  await page.keyboard.press('Escape');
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
  const page = await open(1600, 900, { 나라: lands, 사건: t, 시대: BASE.시대 }), ctx = page.context(), done = () => page.waitForFunction(() => /읽었어요|보여 줘요/.test(document.getElementById('source').textContent));
  const errors = await page.locator('.error').allTextContents();
  console.log(errors.join('\n'), `\n물은 횟수 ${ctx.asked}`);
  assert.equal(errors.length, 4);
  assert(errors[0].startsWith('사건 4번째 줄 "고조선 건국"') && errors[1].startsWith('사건 14번째 줄') && errors[2].startsWith('사건 15번째 줄') && errors[3].includes('아틀란티스'));
  assert.equal(await page.locator('.lane').last().locator('.name').textContent(), '오스트레일리아');
  assert.equal(await page.locator('.card').count(), N - 4 - 1);
  assert.equal(await page.locator('.card img').count(), 0);
  assert.equal(await page.locator('.card b', { hasText: '<img' }).textContent(), '<img src=x onerror=alert(1)>');
  assert.equal(await page.locator('.card .draft').count(), N - 4 - 1 - 1 - old);
  assert.equal(await page.locator('#parent').textContent(), '부모 메뉴 (틀린 줄 4)');
  await page.click('#parent'); await page.screenshot({ path: png('1600x900-errors') });
  // 바뀐 것이 없으면 한 줄씩 다시 읽지 않는다
  ctx.asked = 0; await page.click('#again'); await done();
  assert.equal(ctx.asked, 6);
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
    ctx.sheets = { 나라: BASE.나라, 사건: wrong, 시대: BASE.시대 };
    await off.evaluate(() => { document.getElementById('source').textContent = ''; document.getElementById('again').click(); });
    await off.waitForFunction(() => /보여 줘요/.test(document.getElementById('source').textContent));
    assert.equal(await off.locator('.card').count(), N);
  }
  await ctx.close();
  console.log('틀린 줄, 섞인 값, 태그, 나라 더하기, 저장 통과');
}

// 끌기와 확대가 매끄러운지. 폰 흉내는 CPU를 4배 느리게 한다. 다른 시험이 끝난 뒤에 혼자 잰다.
async function speed(w, h, slow) {
  const page = await open(w, h, null, null, undefined, await chromium.launch({ channel: 'msedge', args: ['--disable-gpu'] })), // 그래픽카드로 화면을 넘기는 시간은 빼고
    cdp = await page.context().newCDPSession(page);
  if (await page.locator('#fold').textContent() === '모두 펴기') await page.click('#fold');
  await slide(page, 3);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
  const run = async move => {
    await page.evaluate(() => { window.gaps = []; let last = performance.now(); const f = now => { gaps.push(now - last); last = now; window.raf = requestAnimationFrame(f); }; window.raf = requestAnimationFrame(f); });
    await move();
    return page.evaluate(() => { cancelAnimationFrame(raf); const g = gaps.slice(2).sort((a, b) => a - b); return { 장: g.length, 가운데: +g[g.length >> 1].toFixed(1), '95%': +g[Math.floor(g.length * 0.95)].toFixed(1), 가장긴: +g.at(-1).toFixed(1) }; });
  };
  const drag = await run(async () => { await page.mouse.move(w * 0.8, h * 0.7); await page.mouse.down(); for (let i = 0; i < 90; i++) { await page.mouse.move(w * 0.8 - i * w * 0.007, h * 0.7 - i * 2); await page.waitForTimeout(8); } await page.mouse.up(); });
  const zoom = await run(async () => { await page.mouse.move(w * 0.6, h * 0.6); for (let i = 0; i < 60; i++) { await page.mouse.wheel(0, i < 30 ? -40 : 40); await page.waitForTimeout(12); } });
  console.log(`${w}x${h}${slow > 1 ? ` CPU ${slow}배 느리게` : ''} 사건 ${EVENTS.length}개, 장면 사이 ms: 끌기 ${JSON.stringify(drag)} 확대 ${JSON.stringify(zoom)}`);
  if (drag['95%'] > 34 || zoom['95%'] > 34) problems.push(`${w}x${h} 끌기나 확대가 끊김`);
  await page.context().browser().close();
}

const sizes = [[1600, 900], [1180, 820], [844, 390], [390, 844]];
const done = await Promise.allSettled([...sizes.flatMap(s => [levels(...s, true), levels(...s, false)]), levels(1600, 900, false, true), levels(390, 844, true, true), hands(), table()]);
for (const s of [[1600, 900, 1], [390, 844, 4]]) done.push(...await Promise.allSettled([speed(...s)]));
await browser.close();
for (const d of done) if (d.status === 'rejected') problems.push(d.reason.stack || String(d.reason));
console.log(problems.length ? [...new Set(problems)].join('\n') : '화면 시험 통과');
process.exit(problems.length ? 1 : 0);
