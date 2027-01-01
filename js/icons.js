'use strict';
// 얇은 선으로 직접 그린 아이콘. 24×24 칸, 글자색을 따른다. 사건의 분야는 시트에 적힌 이름 그대로 찾는다.
const Icon = (() => {
  const PATHS = {
    나라: 'M4.5 18.5h15M5 15.5 3.8 7.5l4.7 3.6L12 5l3.5 6.1 4.7-3.6L19 15.5z',
    전쟁: 'M4.5 4.5 15 15M19.5 4.5 9 15M12.6 17.4l4.8-4.8M6.6 12.6l4.8 4.8M16 16l3.5 3.5M8 16l-3.5 3.5',
    문화: 'M12 7.2C10 5.8 7.4 5.2 4 5.2v12.6c3.4 0 6 .6 8 2 2-1.4 4.6-2 8-2V5.2c-3.4 0-6 .6-8 2zM12 7.2v12.6',
    과학: 'M9 4h6M10.3 4v5.8L5.2 18a1.4 1.4 0 0 0 1.2 2.1h11.2a1.4 1.4 0 0 0 1.2-2.1l-5.1-8.2V4M7.8 14.5h8.4',
    교류: 'M12 3.5v12.2M12 3.5c3.3 2.6 5.2 5.6 6 9h-6M9.5 7.2C7.8 8.8 6.6 10.6 6 12.5h3.5M3.5 15.7h17l-2.6 4.3H6.1z',
    생활: 'M4 11.2 12 4.5l8 6.7M6.2 9.6V19.5h11.6V9.6M10 19.5v-5.3h4v5.3',
    globe: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM3.5 12h17M12 3.5c-4.6 4.7-4.6 12.3 0 17M12 3.5c4.6 4.7 4.6 12.3 0 17',
    left: 'M14.5 5.5 8 12l6.5 6.5', right: 'M9.5 5.5 16 12l-6.5 6.5', up: 'M5.5 14.5 12 8l6.5 6.5', down: 'M5.5 9.5 12 16l6.5-6.5',
    close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
    turnLeft: 'M4.5 4.8v5h5M5 9.8a7.6 7.6 0 1 1-.4 4.4', turnRight: 'M19.5 4.8v5h-5M19 9.8a7.6 7.6 0 1 0 .4 4.4',
    more: 'M5 12h.01M12 12h.01M19 12h.01', cube: 'M12 3.5 4.5 7.6v8.8L12 20.5l7.5-4.1V7.6zM4.5 7.6 12 11.7l7.5-4.1M12 11.7v8.8', frame: 'M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15',
    grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', top: 'M5 4.5h14M12 20V9M6.8 13.8 12 8.6l5.2 5.2',
    dot: 'M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  };
  const NS = 'http://www.w3.org/2000/svg';
  function make(name) {
    const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', PATHS[name] || PATHS.dot);
    svg.append(path);
    return svg;
  }
  for (const el of document.querySelectorAll('[data-icon]')) el.prepend(make(el.dataset.icon)); // index.html의 단추
  return make;
})();
