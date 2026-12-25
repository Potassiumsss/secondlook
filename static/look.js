// The glasses: a few thousand dots in plain WebGL that look at whatever you are doing.
(() => {
  const canvas = document.querySelector("#look"), spot = document.querySelector(".glasses");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const gl = canvas.getContext("webgl");
  if (!gl) return; // The drawn glasses stay.

  // Each dot: position, normal, kind (0 frame, 1 eye, 2 pupil, 3 glint), random seed.
  const dots = [];
  const add = (p, n, kind) => dots.push(...p, ...n, kind, Math.random());
  const disc = (count, radius, x, y, kind, side) => {
    for (let i = 0; i < count; i++) {
      const r = radius * Math.sqrt((i + .5) / count), a = i * 2.39996;
      add([side * 1.3 + x + r * Math.cos(a), y + r * Math.sin(a), 0], [side, 0, 1], kind);
    }
  };
  // Dots on a tube that follows a path.
  const tube = (count, radius, path) => {
    for (let i = 0; i < count; i++) {
      const t = i / count, a = i * 2.39996, p = path(t), q = path(t + .001);
      const d = q.map((v, k) => v - p[k]), len = Math.hypot(...d), [x, y, z] = d.map(v => v / len);
      const up = Math.abs(z) > .9 ? [0, 1, 0] : [0, 0, 1];
      let u = [y * up[2] - z * up[1], z * up[0] - x * up[2], x * up[1] - y * up[0]];
      const ul = Math.hypot(...u); u = u.map(v => v / ul);
      const v = [y * u[2] - z * u[1], z * u[0] - x * u[2], x * u[1] - y * u[0]];
      const n = u.map((c, k) => c * Math.cos(a) + v[k] * Math.sin(a));
      add(p.map((c, k) => c + n[k] * radius), n, 0);
    }
  };
  for (const side of [-1, 1]) disc(1900, .93, 0, 0, 1, side);
  for (const side of [-1, 1]) {
    tube(3600, .13, t => [side * 1.3 + Math.cos(t * 6.2832), Math.sin(t * 6.2832), 0]);
    tube(1500, .09, t => [side * (2.4 + .1 * t), .25 - Math.max(0, t - .7) * 2.2, -3.2 * t]);
    disc(800, .4, 0, 0, 2, side);
    disc(70, .11, -.14, .15, 3, side);
  }
  tube(600, .11, t => [(t - .5) * .7, .12 + .16 * Math.sin(t * 3.1416), .04]);

  const shader = (type, source) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    gl.attachShader(program, s);
  };
  const program = gl.createProgram();
  shader(gl.VERTEX_SHADER, `
    attribute vec3 pos, normal; attribute vec2 meta;
    uniform vec2 size, center, turn, gaze, mouse, ring;
    uniform float unit, dpr, push, wave, blink, born;
    varying vec3 color;
    void main() {
      float kind = meta.x, seed = meta.y;
      vec3 p = pos, n = normal;
      if (kind > .5) {
        float side = n.x;
        vec2 eye = p.xy - vec2(side * 1.3, 0.);
        if (kind > 1.5) eye += gaze * .44;
        float bulge = .3 * (1. - dot(eye, eye));
        n = normalize(vec3(eye * .6, 1.));
        eye.y *= 1. - blink;
        p = vec3(eye.x + side * 1.3, eye.y, bulge - .1 + (kind - 1.) * .05);
      }
      float a = 6.2832 * seed, start = clamp(born * 1.6 - seed * .6, 0., 1.);
      start = 1. - pow(1. - start, 3.);
      p += (1. - start) * vec3(cos(a * 7.) * 3., sin(a * 13.) * 2.5, cos(a * 29.) * 3.);
      float cy = cos(turn.x), sy = sin(turn.x), cx = cos(turn.y), sx = sin(turn.y);
      mat3 spin = mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy) * mat3(1., 0., 0., 0., cx, sx, 0., -sx, cx);
      p = spin * p; n = spin * n;
      float near = 8. / (8. - p.z);
      vec2 at = center + vec2(p.x, -p.y) * unit * near;

      vec2 away = at - mouse;
      float gap = length(away) / unit;
      at += normalize(away + .001) * unit * push * (.25 + .6 * seed) * exp(-gap * gap * 5.);
      vec2 out_ = at - ring;
      float edge = length(out_) / unit - wave * 6.;
      at += normalize(out_ + .001) * unit * .35 * seed * exp(-edge * edge * 6.) * (1. - wave);

      float light = max(dot(n, normalize(vec3(-.4, .7, .7))), 0.);
      vec3 ink = vec3(.114, .102, .086);
      color = kind > 2.5 || (kind > .5 && kind < 1.5) ? vec3(1.) : kind > 1.5 ? ink : mix(ink, vec3(.62, .47, .16), pow(light, 5.));
      float dot_ = kind > .5 && kind < 1.5 ? .036 + .022 * light : .044;
      gl_PointSize = max(1.5, dot_ * unit * near * (.4 + .6 * start)) * dpr;
      gl_Position = vec4(at.x / size.x * 2. - 1., 1. - at.y / size.y * 2., -p.z / 12., 1.);
    }`);
  shader(gl.FRAGMENT_SHADER, `
    precision mediump float; varying vec3 color;
    void main() {
      float r = length(gl_PointCoord - .5), a = 1. - smoothstep(.38, .5, r);
      if (a < .1) discard;
      gl_FragColor = vec4(color * a, a);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dots), gl.STATIC_DRAW);
  [["pos", 3, 0], ["normal", 3, 12], ["meta", 2, 24]].forEach(([name, count, offset]) => {
    const at = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, count, gl.FLOAT, false, 32, offset);
  });
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const place = {};
  const set = (name, ...v) => gl["uniform" + v.length + "f"](place[name] ??= gl.getUniformLocation(program, name), ...v);

  // Everything eases from `now` to `goal`; drawing stops once nothing moves.
  const now = { x: .5, y: .1, mx: -999, my: -999, push: 0 }, goal = { ...now };
  let born = calm || document.querySelector("main h2.verdict") ? 1 : 0;
  let wave = 1, ring = [0, 0], blink = 1, reading = false, frame = 0, last = 0, box, eyes;

  function draw(time) {
    const step = Math.min((time - last) / 1000, .05), ease = calm ? 1 : 1 - Math.exp(-step * 9);
    last = time;
    if (reading) goal.x = .55 + .4 * Math.sin(time / 260);
    let moving = reading;
    for (const k in now) {
      now[k] += (goal[k] - now[k]) * ease;
      if (Math.abs(goal[k] - now[k]) > .002) moving = true;
    }
    born = Math.min(1, born + step / 1.4);
    wave = Math.min(1, wave + step / .9);
    blink = Math.min(1, blink + step / .22);
    set("size", box.width, box.height);
    set("center", eyes.x, eyes.y);
    set("unit", eyes.unit);
    set("dpr", canvas.width / box.width);
    set("turn", now.x * .6, now.y * .4);
    set("gaze", now.x, -now.y);
    set("mouse", now.mx, now.my);
    set("push", now.push);
    set("ring", ...ring);
    set("wave", wave);
    set("blink", .94 * Math.sin(blink * Math.PI));
    set("born", born);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, dots.length / 8);
    frame = moving || born < 1 || wave < 1 || blink < 1 ? requestAnimationFrame(draw) : 0;
  }
  function wake() {
    if (frame || !box?.width) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  }
  function lookAt(x, y) {
    const dx = x - box.left - eyes.x, dy = y - box.top - eyes.y, far = Math.hypot(dx, dy) + eyes.unit * 1.5;
    goal.x = dx / far;
    goal.y = dy / far;
    wake();
  }
  function measure() {
    box = canvas.getBoundingClientRect();
    if (!box.width) return;
    const s = spot.getBoundingClientRect(), dpr = Math.min(devicePixelRatio, 2);
    eyes = { x: s.left - box.left + s.width / 2, y: s.top - box.top + s.height / 2, unit: s.width / 5.4 };
    canvas.width = box.width * dpr;
    canvas.height = box.height * dpr;
    gl.viewport(0, 0, canvas.width, canvas.height);
    wake();
  }
  new ResizeObserver(measure).observe(canvas);
  measure();
  spot.style.visibility = "hidden";
  canvas.addEventListener("webglcontextlost", () => { canvas.hidden = true; spot.style.visibility = ""; });
  if (calm) return;

  addEventListener("scroll", () => { box = canvas.getBoundingClientRect(); }, { passive: true });
  addEventListener("pointermove", event => {
    if (!box.width || reading) return;
    goal.mx = event.clientX - box.left;
    goal.my = event.clientY - box.top;
    if (now.push < .01) { now.mx = goal.mx; now.my = goal.my; }
    goal.push = event.pointerType === "mouse" ? 1 : 0;
    lookAt(event.clientX, event.clientY);
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { goal.push = 0; wake(); });
  addEventListener("pointerdown", event => {
    if (!box.width) return;
    if (event.target.closest("header")) { ring = [event.clientX - box.left, event.clientY - box.top]; wave = 0; }
    blink = 0;
    wake();
  });
  // Follow the keyboard too: look at the focused control, and along the line while typing.
  const follow = event => {
    if (!box.width || reading) return;
    const r = event.target.getBoundingClientRect(), typed = event.type === "input" ? (event.target.selectionStart ?? 20) % 40 / 40 : .5;
    lookAt(r.left + r.width * typed, r.top + r.height / 2);
  };
  addEventListener("focusin", follow);
  addEventListener("input", follow);
  document.querySelector("form")?.addEventListener("submit", () => { reading = true; goal.push = 0; goal.y = .15; if (box.width) wake(); });
  addEventListener("pageshow", () => { reading = false; });
})();

// Cards tip towards the mouse.
if (matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) {
  for (const card of document.querySelectorAll(".tilt")) {
    card.addEventListener("pointermove", event => {
      const x = event.offsetX / card.offsetWidth - .5, y = event.offsetY / card.offsetHeight - .5;
      const most = Math.min(14, 2400 / card.offsetWidth);
      card.style.transform = `perspective(700px) rotateX(${-y * most}deg) rotateY(${x * most}deg)`;
    });
    card.addEventListener("pointerleave", () => { card.style.transform = ""; });
  }
}

// The magnifier: a bigger copy of the message with the clues marked, cut to a circle.
(() => {
  const scan = document.querySelector(".scan");
  if (!scan) return;
  const copy = scan.firstElementChild.cloneNode(true), ring = document.createElement("i");
  copy.className = "zoom";
  copy.setAttribute("aria-hidden", "true");
  scan.append(copy, ring);
  scan.classList.add("on");
  const marks = [...scan.firstElementChild.querySelectorAll("mark")], notes = document.querySelectorAll(".clues li");
  const move = (x, y) => {
    scan.style.setProperty("--x", x + "px");
    scan.style.setProperty("--y", y + "px");
    const box = scan.getBoundingClientRect();
    marks.forEach((mark, i) => {
      const hit = [...mark.getClientRects()].some(r => {
        const dx = Math.max(r.left - box.left - x, 0, x - r.right + box.left), dy = Math.max(r.top - box.top - y, 0, y - r.bottom + box.top);
        return Math.hypot(dx, dy) < 30;
      });
      notes[i].classList.toggle("found", hit);
    });
  };
  const rest = () => {
    const box = scan.getBoundingClientRect(), r = marks[1].getClientRects()[0];
    move(r.left - box.left + r.width / 2, r.top - box.top + r.height / 2);
  };
  const point = event => { const box = scan.getBoundingClientRect(); move(event.clientX - box.left, event.clientY - box.top); };
  scan.addEventListener("pointermove", point);
  scan.addEventListener("pointerdown", point);
  document.fonts.ready.then(rest);
  addEventListener("resize", rest);
})();
