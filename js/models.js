'use strict';
// 사건을 대표하는 작은 3D 모형을 카툰처럼 그린다: 빛은 세 단계로 딱 끊고, 짙은 테두리를 두른다. 모양은 shapes.js에 있고, 언제 어디에 세울지는 app.js가 정한다.
// 연표 판과 같은 카메라(space.js)로 본다. 모형의 자리: x 오른쪽, y 보는 사람 쪽, z 위. 받침의 반지름이 0.56, 높이는 1쯤.
(function (root) {
  const { SHAPES, YAW, HIGH, mesh, of } = root.Shapes, RAD = Math.PI / 180;

  // 판의 점을 화면으로 옮기는 식은 space.js의 camera.to와 같다
  // uLine: 테두리의 굵기(px)와 뒤로 미는 깊이. 0이 아니면 o(바깥쪽) 방향으로 그만큼 부풀린 모습을 한 색으로 그린다
  const VERTEX = `attribute vec3 p, n, c, o; uniform vec4 uCam, uAng, uAt; uniform vec2 uView, uYaw; uniform vec3 uBase; uniform mediump float uShade; uniform float uFloor; uniform mediump vec2 uLine; varying vec3 col, nor;
    vec3 spin(vec3 v) { return vec3(v.x * uYaw.x - v.y * uYaw.y, v.x * uYaw.y + v.y * uYaw.x, v.z); }
    vec3 eyeOf(vec3 q) { float f = uAng.w * q.x + uAng.z * q.y, w = uCam.z - f * uAng.y - q.z * uAng.x, k = uCam.w * uCam.z / w; return vec3(uCam.xy + vec2(uAng.z * q.x - uAng.w * q.y, f * uAng.x - q.z * uAng.y) * k, w); }
    void main() {
      vec3 q = spin(p) * uAt.w + uAt.xyz, right = vec3(uAng.z, -uAng.w, 0.), front = vec3(uAng.w, uAng.z, 0.);
      if (uShade > 0.) { q += (right * .55 - front * .3) * (q.z - uFloor); q.z = uFloor; }
      vec3 s = eyeOf(q);
      float a = uCam.z * .03, b = uCam.z * 6., w = s.z;
      if (uLine.x > 0.) { vec2 d = eyeOf(q + spin(o) * uAt.w * .05).xy - s.xy; s.xy += d / max(length(d), 1e-4) * uLine.x; w += uLine.y; }
      gl_Position = vec4((s.x / uView.x * 2. - 1.) * s.z, (1. - s.y / uView.y * 2.) * s.z, ((b + a) / (b - a) - 2. * a * b / (b - a) / w) * s.z, s.z);
      nor = spin(n);
      col = c.r < 0. ? mix(min(uBase * 1.18 + .03, 1.), vec3(1.), c.g) : c;
    }`;
  // 깃발처럼 수직 방향의 길이가 절반인 면은 그늘이 옅고, 흰 물건은 잿빛이 되지 않게 덜 어둡다. 그늘은 조금 푸르다
  const FRAGMENT = `precision mediump float; varying vec3 col, nor; uniform float uShade, uFade; uniform vec2 uLine, uTurn; const vec3 PAPER = vec3(.97, .965, .95);
    void main() {
      if (uShade > 0.) { gl_FragColor = vec4(.06, .07, .1, 1.) * uShade; return; }
      if (uLine.x > 0.) { gl_FragColor = vec4(mix(vec3(.227, .184, .29), PAPER, uFade), 1.); return; }
      vec3 n = normalize(nor) * (gl_FrontFacing ? -1. : 1.), sun = normalize(vec3(uTurn.x * .35 + uTurn.y * .7, -uTurn.y * .35 + uTurn.x * .7, .9));
      float lit = dot(n, sun), k = lit < .3 ? .66 : lit < .68 ? .86 : 1.04, white = clamp((min(col.r, min(col.g, col.b)) - .62) / .3, 0., 1.);
      vec3 blue = lit < .68 ? mix(vec3(1.), vec3(.9, .9, 1.06), 1. - .45 * white) : vec3(1.);
      vec3 tone = blue * (1. - (1. - k) * (1. - .52 * white));
      if (length(nor) < .75) tone = mix(vec3(1.), tone, .15);
      gl_FragColor = vec4(mix(min(col * tone, 1.), PAPER, uFade), 1.);
    }`;
  const canvas = document.createElement('canvas');
  canvas.className = 'models';
  canvas.setAttribute('aria-hidden', 'true');
  let gl = null, at = null, made = new Map(), ok = false, dpr = 1, used = false;

  function start() {
    gl = canvas.getContext('webgl', { antialias: true, stencil: true, alpha: true });
    if (!gl) return false;
    const program = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(program, s); }
    ['p', 'n', 'c', 'o'].forEach((n, i) => gl.bindAttribLocation(program, i, n));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    at = Object.fromEntries(['uCam', 'uAng', 'uAt', 'uView', 'uYaw', 'uBase', 'uShade', 'uFade', 'uFloor', 'uLine', 'uTurn'].map(n => [n, gl.getUniformLocation(program, n)]));
    for (const i of [0, 1, 2, 3]) gl.enableVertexAttribArray(i);
    gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.STENCIL_TEST);
    made = new Map();
    return true;
  }
  try { ok = start(); } catch { ok = false; } // 안 되는 기기에서는 모형 없이 지금 모습 그대로
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ok = false; made = new Map(); root.Models.changed(); }); // 그동안은 구슬로 두고, 자리는 그대로다
  const can = ok; // 처음에 됐으면, 그림판이 잠깐 끊겨도 배치는 모형이 있는 그대로 둔다
  canvas.addEventListener('webglcontextrestored', () => { ok = start(); root.Models.changed(); });

  function size(w, h) {
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const STAND = 0.045; // 받침의 높이. 색은 지역마다 달라 그릴 때 칠한다
  // 받침의 세모들. 색 자리의 -1은 지역 색이고, 그다음 수만큼 희게 한다
  const stand = [0, 1].flatMap(i => Array.from({ length: 28 }, (_, k) => {
    const [a, b] = [k, k + 1].map(v => v / 28 * 2 * Math.PI), at = (t, r, z) => [Math.cos(t) * r, Math.sin(t) * r, z], lo = t => at(t, 0.56, 0), hi = t => at(t, 0.54, STAND);
    return i ? [[0, 0, STAND], hi(a), hi(b)].flatMap(p => [...p, 0, 0, 1, -1, 0.45, 0]) : [lo(a), lo(b), hi(b), lo(a), hi(b), hi(a)].flatMap(p => [...p, ...at((a + b) / 2, 1, 0), -1, 0.12, 0]);
  }).flat());
  // 점마다 바깥쪽 방향: 그 점에 모인 세모들의 반대쪽(각이 넓은 세모일수록 크게). 깃발처럼 얇은 것도 가장자리에서는 바깥을 본다
  function outward(v) {
    const n = v.length / 9, sum = new Map(), key = i => `${Math.round(v[i * 9] * 2000)},${Math.round(v[i * 9 + 1] * 2000)},${Math.round(v[i * 9 + 2] * 2000)}`, keys = Array.from({ length: n }, (_, i) => key(i)), out = new Float32Array(n * 12);
    for (let t = 0; t < n; t += 3) for (let k = 0; k < 3; k++) {
      if (!sum.has(keys[t + k])) sum.set(keys[t + k], [0, 0, 0]);
      const s = sum.get(keys[t + k]), [e, f] = [1, 2].map(m => { const d = [0, 1, 2].map(j => v[(t + k) * 9 + j] - v[(t + (k + m) % 3) * 9 + j]), l = Math.hypot(...d) || 1; return d.map(x => x / l); }), angle = Math.acos(Math.min(1, Math.max(-1, e[0] * f[0] + e[1] * f[1] + e[2] * f[2])));
      e.forEach((x, j) => { s[j] += (x + f[j]) * angle; });
    }
    for (let i = 0; i < n; i++) {
      const s = sum.get(keys[i]), l = Math.hypot(...s);
      out.set(v.subarray(i * 9, i * 9 + 9), i * 12);
      out.set(l > 1e-3 ? s.map(x => x / l) : v.subarray(i * 9 + 3, i * 9 + 6), i * 12 + 9);
    }
    return out;
  }
  function part(name) {
    if (!made.has(name)) {
      const shape = mesh(name), all = new Float32Array(stand.length + shape.length), buffer = gl.createBuffer();
      for (let i = 2; i < shape.length; i += 9) shape[i] += STAND;
      all.set(stand);
      all.set(shape, stand.length);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, outward(all), gl.STATIC_DRAW);
      made.set(name, { buffer, stand: stand.length / 9, n: shape.length / 9 });
    }
    return made.get(name);
  }
  // 모형을 깎는 데 하나에 몇 ms씩 걸려서, 쓸 것을 한 장면에 조금씩만 깎는다. 다 되기 전에는 app.js가 구슬을 둔다
  let wait = 0;
  const queue = new Set();
  function ready(name) {
    if (made.has(name)) return true;
    if (!ok) return false;
    queue.add(name);
    wait ||= requestAnimationFrame(cut);
    return false;
  }
  function cut() {
    const t0 = performance.now();
    wait = 0;
    for (const name of queue) { queue.delete(name); if (ok) part(name); if (performance.now() - t0 > 5) break; }
    if (queue.size) wait = requestAnimationFrame(cut);
    root.Models.changed();
  }

  // list: [{ name, at: [판의 가로, 세로], up: 받침이 놓인 높이(기둥 위), size, color, faded, eye }]. eye: 그 모형을 보는 카메라의 값(space.js의 eye)
  function draw(list) {
    root.Models.stood = list; // 지금 서 있는 모형(시험에서 본다)
    if (!ok || (!list.length && !used)) return;
    used = !!list.length;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.uniform2f(at.uView, canvas.width / dpr, canvas.height / dpr);
    const shade = on => { gl.uniform1f(at.uShade, on ? 0.15 : 0); gl[on ? 'enable' : 'disable'](gl.BLEND); gl.depthMask(!on); };
    // 그림자는 스텐실로 겹친 곳을 한 번만 칠한다: 바닥은 0인 곳에, 받침 위는 그 받침의 번호가 적힌 곳에만
    list.forEach((m, i) => {
      const { buffer, stand, n } = part(m.name), { eye: e } = m, yaw = (YAW[m.name] ?? -24) * RAD, top = (m.up || 0) + STAND * m.size;
      const line = Math.min(3.2, Math.max(0.6, m.size * e.k * 0.0105)), lean = Math.min(20, e.st / Math.max(0.07, e.ct)); // 기울기의 tan. 86도까지만
      m.set = () => {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        for (const k of [0, 1, 2, 3]) gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 48, k * 12);
        gl.uniform4f(at.uCam, e.cx, e.cy, e.d, e.k);
        gl.uniform4f(at.uAng, e.ct, e.st, e.cr, e.sr);
        gl.uniform4f(at.uAt, m.at[0], m.at[1], m.up || 0, m.size);
        gl.uniform2f(at.uYaw, Math.cos(yaw), Math.sin(yaw));
        gl.uniform3f(at.uBase, ...m.color.match(/\d+/g).map(v => v / 255)); // rgb(…)
        gl.uniform1f(at.uFade, m.faded ? 0.5 : 0);
        gl.uniform2f(at.uTurn, e.cr, e.sr);
      };
      m.set();
      if (!m.up) { // 기둥 위에 선 것은 바닥에 그림자를 드리우지 않는다
        shade(true);
        gl.uniform1f(at.uFloor, 0);
        gl.stencilFunc(gl.EQUAL, 0, 255);
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
        gl.drawArrays(gl.TRIANGLES, 0, stand + n);
      }
      Object.assign(m, { stand, n, top, line: [line, Math.max(m.size * 0.05, line * (1.2 + 1.3 * lean))], id: 2 + i * 2 % 250 });
    });
    for (const m of list) {
      m.set();
      shade(false);
      gl.stencilFunc(gl.ALWAYS, m.id, 255);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      gl.drawArrays(gl.TRIANGLES, 0, m.stand);
      shade(true);
      gl.uniform1f(at.uFloor, m.top + 0.001 * m.size);
      gl.stencilFunc(gl.EQUAL, m.id, 255);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
      gl.drawArrays(gl.TRIANGLES, m.stand, m.n);
      shade(false);
      gl.stencilFunc(gl.ALWAYS, 0, 255);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      gl.drawArrays(gl.TRIANGLES, m.stand, m.n);
      gl.uniform2f(at.uLine, ...m.line); // 테두리: 조금 부풀려 뒤에 둔다
      gl.drawArrays(gl.TRIANGLES, 0, m.stand + m.n);
      gl.uniform2f(at.uLine, 0, 0);
    }
  }
  // high: 크기가 1일 때의 높이, changed: 기다리던 모형이 다 깎였다(app.js가 다시 그린다)
  root.Models = { canvas, size, draw, ready, changed() {}, of: e => can && of(e) || null, high: name => HIGH[name] + STAND, WIDE: 0.56, stood: [] };
})(this);
