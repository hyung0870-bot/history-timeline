'use strict';
// 사건 하나의 설명 창(가로 화면은 옆 칸, 세로 화면은 아래 칸). 연표를 움직이는 일은 app.js가 한다.
const Story = (() => {
  const $ = id => document.getElementById(id), add = Bubble.add;
  const box = $('story'), body = $('tale'), read = $('read'), slot = $('photo'), big = $('big');
  const on = { close() {}, card() {}, world() {} }; // app.js가 채운다
  let shown = null;

  const button = (parent, cls, text, press) => {
    const el = add(parent, 'button', cls, text);
    el.type = 'button';
    el.addEventListener('click', press);
    return el;
  };
  function link(parent, url, text) {
    const el = add(parent, 'a', '', text);
    Object.assign(el, { href: url, target: '_blank', rel: 'noopener noreferrer' });
    return el;
  }
  const URLS = /https?:\/\/[^\s,;]+/g, urls = s => s.match(URLS) || [], words = s => s.replace(URLS, ' ').replace(/\s+/g, ' ').replace(/^[\s,;]+|[\s,;]+$/g, '');
  const plain = u => { const s = u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''); try { return decodeURI(s); } catch { return s; } }; // %로 적힌 한글을 글자로

  // 시트에 적힌 그림이 먼저. 시트의 칸이 비었으면 img/credits.json(js/pictures.js)의 것을 쓴다.
  function pictureOf(e) {
    const { file, text, from, use } = e.picture, name = s => (s || '').split(/[\\/]/).pop();
    const wiki = s => plain((s || '').split(/FilePath\/|File:/)[1] || '').replace(/\?.*/, '').replace(/%2C/gi, ',').replace(/ /g, '_'); // 위키미디어의 파일 이름
    const own = PICTURES[e.id], known = own && (!file || name(file) === name(own.file) || (wiki(file) && wiki(file) === wiki(own.page))) ? own : {}; // 표에 적힌 것이 가진 그림과 같은 그림인지
    if (!file && !known.file) return null;
    const src = known.file ? `img/${known.file}` : /^https:\/\//.test(file) ? file : `img/${name(file)}`;
    return {
      src: SMALL[e.id] && known.file ? SMALL[e.id] : src, text: text || known.text || '', by: words(from) || known.by || '',
      page: urls(from)[0] || known.page, use: words(use) || known.use || '', useAt: urls(use)[0] || known.useAt, less: !!known.file,
    };
  }
  function credit(parent, p) {
    const row = add(parent, 'p', 'credit');
    if (p.by) add(row, 'span', '', `만든 이: ${p.by}`);
    if (p.use) p.useAt ? link(row, p.useAt, p.use) : add(row, 'span', '', p.use);
    if (p.less) add(row, 'span', '', '크기를 줄임'); // CC 조건: 바꾼 것을 밝힌다
    if (p.page) link(row, p.page, '그림이 있던 곳');
  }
  function picture(e) {
    const p = pictureOf(e);
    slot.replaceChildren();
    if (!p) return null;
    const fig = add(slot, 'figure'), photo = button(fig, 'photo', '', () => {
      big.replaceChildren();
      const img = add(big, 'img');
      img.src = p.src;
      img.alt = p.text || e.title;
      const said = add(big, 'div');
      if (p.text) add(said, 'p', '', p.text);
      credit(said, p);
      button(big, 'more', '닫기', () => big.hidePopover());
      big.showPopover();
    }), img = add(photo, 'img');
    photo.setAttribute('aria-label', `그림 크게 보기: ${p.text || e.title}`);
    img.alt = '';
    img.addEventListener('error', () => fig.remove()); // 그림 파일이 없으면 빈 자리를 남기지 않는다
    img.src = p.src;
    if (p.text) add(fig, 'figcaption', '', p.text);
    return p;
  }

  function part(title, text) {
    const lines = text.split('\n').map(s => s.trim()).filter(Boolean);
    if (!lines.length) return;
    add(body, 'h3', '', title);
    for (const s of lines) add(body, 'p', '', s);
  }

  // groups: 이어진 사건 [{ name, items: [{ event, why }] }]
  function show(e, groups) {
    const at = shown === e.id ? read.scrollTop : 0;
    shown = e.id;
    $('title').textContent = e.title;
    const meta = $('facts');
    meta.replaceChildren();
    add(meta, 'span', '', `${e.land || `${e.region} ${HT.MANY}`} · ${Table.when(e, true)}`);
    const stars = add(meta, 'span', 'stars');
    for (let i = 0; i < 5; i++) add(stars, 'i', i < e.stars ? 'on' : '');
    stars.setAttribute('role', 'img');
    stars.setAttribute('aria-label', `별 5개 중 ${e.stars}개`);
    if (e.state !== '확인함') add(meta, 'span', 'draft', '확인 전');

    body.replaceChildren();
    const photo = picture(e);
    if (e.line) add(body, 'p', 'line', e.line);
    part('왜 일어났을까?', e.why);
    part('어떻게 진행됐을까?', e.how);
    part('그래서 무엇이 달라졌을까?', e.so);
    if (groups.length) add(body, 'h3', '', '이어진 사건');
    for (const g of groups) {
      add(body, 'h4', '', g.name);
      for (const { event, why } of g.items) {
        const el = button(body, 'item', '', () => on.card(event));
        add(el, 'b', '', event.title);
        add(el, 'span', 'when', `${event.land || `${event.region} ${HT.MANY}`} · ${Table.when(event)}`);
        if (why) add(el, 'span', '', why);
      }
    }
    button(body, 'more', '이때 세계는', () => on.world(e));
    if (e.sources.length) add(body, 'h3', '', '출처');
    const told = new Set(); // '출처'와 '설명 출처'에 같은 주소가 있으면 한 번만
    for (const s of e.sources) {
      for (const u of urls(s)) if (!told.has(plain(u)) && told.add(plain(u))) link(add(body, 'p', 'source'), u, plain(u));
      if (words(s)) add(body, 'p', 'source', words(s));
    }
    if (photo) { add(body, 'h3', '', '그림'); credit(body, photo); }
    box.hidden = false;
    read.scrollTop = at;
  }
  $('close').addEventListener('click', () => on.close());

  return { on, show, focus: () => box.focus({ preventScroll: true }), hide() { box.hidden = true; shown = null; } };
})();
