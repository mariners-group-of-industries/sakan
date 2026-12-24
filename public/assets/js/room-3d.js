/**
 * 3D rooms: each room is a 360° picture made from a 3D model, once per wood.
 * A second, invisible picture (.ids) holds the product id of every point, so any piece
 * can be found, outlined and shown in its own wood.
 */
const PATH = '/assets/images/rooms-3d/';
const VERSION = 1;
const IDS_WIDTH = 4096;
const RAD = Math.PI / 180;

// Where the pieces are, in degrees from the middle of the picture. `size` is how wide a view shows a piece well.
export const ROOMS = {
  living: {
    label: 'living room',
    start: { yaw: -62, pitch: -12, fov: 92 },
    pieces: [
      { id: 9, name: 'Sofa set', yaw: -87.3, pitch: -12, size: 76 },
      { id: 10, name: 'Tea table', yaw: -87.8, pitch: -27, size: 58 },
      { id: 13, name: 'Side table', yaw: -68.3, pitch: -13.5, size: 42 },
      { id: 12, name: 'TV cabinet', yaw: 71.4, pitch: -24, size: 76 },
      { id: 14, name: 'Bookshelf', yaw: 123.5, pitch: -12, size: 76 },
      { id: 39, name: 'Wood door', yaw: 155.6, pitch: -5.6, size: 78 },
      { id: 31, name: 'Bookcase', yaw: -168.9, pitch: -10.9, size: 78 }
    ]
  },
  bedroom: {
    label: 'bedroom',
    start: { yaw: -70, pitch: -12, fov: 96 },
    pieces: [
      { id: 1, name: 'King bed', yaw: -81.5, pitch: -22, size: 92 },
      { id: 13, name: 'Nightstand', yaw: -63.8, pitch: -12.5, size: 42 },
      { id: 6, name: 'Dressing table', yaw: 46.8, pitch: -16, size: 84 },
      { id: 39, name: 'Wood door', yaw: 118, pitch: -7.5, size: 96 },
      { id: 4, name: 'Almirah', yaw: -145.5, pitch: -9.1, size: 96 }
    ]
  },
  dining: {
    label: 'dining room',
    start: { yaw: -45, pitch: -10, fov: 94 },
    pieces: [
      { id: 7, name: 'Dining set', yaw: -57.8, pitch: -24, size: 92 },
      { id: 24, name: 'Serving trolley', yaw: 49, pitch: -27, size: 64 },
      { id: 39, name: 'Wood door', yaw: -119.7, pitch: -5.1, size: 66 },
      { id: 30, name: 'Crockery cabinet', yaw: -76, pitch: -2.8, size: 54 }
    ]
  }
};

const VERTEX = `#version 300 es
in vec2 corner; out vec2 at;
void main() { at = corner; gl_Position = vec4(corner, 0., 1.); }`;

const FRAGMENT = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec2 at; out vec4 colour;
uniform sampler2D mahogany, teak, ids;
uniform vec3 ahead, right, up;
uniform vec2 lens, pixel;
uniform float wood[64];
uniform bool mixed, outlined;
uniform int picked, pointed;
uniform float glow;
const float PI = 3.14159265;

vec2 place(vec2 p) {
  vec3 d = normalize(ahead + right * p.x * lens.x + up * p.y * lens.y);
  return vec2(atan(d.x, d.y) / (2. * PI) + .5, .5 - asin(clamp(d.z, -1., 1.)) / PI);
}
int idAt(ivec2 t) {
  ivec2 size = textureSize(ids, 0);
  return int(texelFetch(ids, ivec2((t.x + size.x) % size.x, clamp(t.y, 0, size.y - 1)), 0).r * 255. + .5);
}
vec4 blend(vec2 uv, out ivec4 found) {
  vec2 t = uv * vec2(textureSize(ids, 0)) - .5; ivec2 i = ivec2(floor(t)); vec2 f = fract(t);
  found = ivec4(idAt(i), idAt(i + ivec2(1, 0)), idAt(i + ivec2(0, 1)), idAt(i + ivec2(1, 1)));
  return vec4((1. - f.x) * (1. - f.y), f.x * (1. - f.y), (1. - f.x) * f.y, f.x * f.y);
}
float woodAt(vec2 uv) {
  ivec4 n; vec4 w = blend(uv, n);
  return dot(w, vec4(wood[n.x & 63], wood[n.y & 63], wood[n.z & 63], wood[n.w & 63]));
}
vec2 inside(vec2 uv) {
  ivec4 n; vec4 w = blend(uv, n);
  return vec2(dot(w, vec4(equal(n, ivec4(picked)))), dot(w, vec4(equal(n, ivec4(pointed)))));
}
void main() {
  vec2 uv = place(at);
  vec3 c = texture(mahogany, uv).rgb;
  if (mixed) {
    vec2 s = 1.2 / vec2(textureSize(ids, 0));
    float w = max(woodAt(uv), max(max(woodAt(uv + vec2(s.x, 0.)), woodAt(uv - vec2(s.x, 0.))), max(woodAt(uv + vec2(0., s.y)), woodAt(uv - vec2(0., s.y)))));
    if (w > 0.) c = mix(c, texture(teak, uv).rgb, w);
  }
  if (outlined) {
    vec2 here = inside(uv), ring = vec2(0.);
    for (int i = 0; i < 12; i++) { float a = float(i) * PI / 6.; ring = max(ring, inside(place(at + vec2(cos(a), sin(a)) * pixel * 2.2))); }
    vec2 line = ring * (1. - here);
    c += c * (here.x * glow * .35 + here.y * .10 * float(pointed != picked));
    c = mix(c, vec3(1., .985, .95), max(line.x * .95, line.y * .7));
  }
  colour = vec4(c, 1.);
}`;

function program(gl) {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('3D view is not supported here');
  return p;
}

const turn = (degrees) => ((degrees % 360) + 540) % 360 - 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

/**
 * @param canvas where to draw
 * @param on.pick(id, viaPicture) a piece was chosen in the picture
 * @param on.moved() the visitor turned or zoomed the view
 * @param on.busy(isBusy) pictures are loading
 * @param on.lost(error) the view cannot continue
 */
export function createViewer(canvas, on) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl || !window.DecompressionStream || !window.createImageBitmap) throw new Error('3D view is not supported here');
  const shader = program(gl);
  const u = (name) => gl.getUniformLocation(shader, name);
  const at = Object.fromEntries(['mahogany', 'teak', 'ids', 'ahead', 'right', 'up', 'lens', 'pixel', 'wood', 'mixed', 'outlined', 'picked', 'pointed', 'glow'].map((n) => [n, u(n)]));
  gl.useProgram(shader);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(shader, 'corner'));
  gl.vertexAttribPointer(gl.getAttribLocation(shader, 'corner'), 2, gl.FLOAT, false, 0, 0);
  gl.uniform1i(at.mahogany, 0);
  gl.uniform1i(at.teak, 1);
  gl.uniform1i(at.ids, 2);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  for (const unit of [0, 1, 2]) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    const filter = unit === 2 ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(unit === 2 ? [0, 0, 0, 255] : [234, 226, 214, 255]));
  }

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const large = gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 5120 && !window.matchMedia('(pointer: coarse)').matches && !navigator.connection?.saveData;
  const wood = new Float32Array(64);
  const wanted = new Float32Array(64);
  const view = { yaw: 0, pitch: 0, fov: 90 };
  const speed = { yaw: 0, pitch: 0 };
  const loaded = { mahogany: 0, teak: 0 };
  let room = '';
  let ids = null;
  let selectable = new Set();
  let picked = 0;
  let pointed = 0;
  let glow = 0;
  let flight = null;
  let markers = [];
  let loading = new AbortController();
  let pending = 0;
  let frame = 0;
  let last = 0;
  let moving = false;    // the frame before this one asked for another
  let quality = 1;       // share of the screen's own resolution while moving; less on slow devices
  let late = [];         // for the latest frames in motion: did it come late?
  let still = 0;         // timer for one full-resolution picture once it stops
  let settled = true;

  /* ---- Pictures ---- */
  async function get(file) {
    const response = await fetch(`${PATH}${file}?v=${VERSION}`, { signal: loading.signal });
    if (!response.ok) throw new Error(`Could not load ${file}`);
    return response;
  }
  function busy(change) {
    pending = Math.max(0, pending + change);
    on.busy?.(pending > 0);
  }
  async function picture(finish) {
    if (loaded[finish]) return;
    loaded[finish] = 1;
    const mine = loading;
    busy(1);
    try {
      let shown = 0;
      const put = async (name, level) => {
        const bitmap = await createImageBitmap(await (await get(`${room}-${finish}-${name}.webp`)).blob());
        if (mine.signal.aborted || shown > level) return bitmap.close();
        shown = level;
        gl.activeTexture(gl.TEXTURE0 + (finish === 'teak' ? 1 : 0));
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bitmap);
        bitmap.close();
        loaded[finish] = 2;
        draw();
      };
      await Promise.all([put('sm', 1), put(large ? 'lg' : 'md', 2)]);
    } catch (error) {
      if (!mine.signal.aborted) {
        loaded[finish] = loaded[finish] === 2 ? 2 : 0;
        if (!loaded[finish]) on.lost?.(error);
      }
    } finally {
      if (!mine.signal.aborted) busy(-1);
    }
  }
  async function outlines() {
    const mine = loading;
    try {
      const stream = (await get(`${room}.ids`)).body.pipeThrough(new DecompressionStream('gzip'));
      const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
      if (mine.signal.aborted) return;
      ids = bytes;
      gl.activeTexture(gl.TEXTURE2);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, IDS_WIDTH, bytes.length / IDS_WIDTH, 0, gl.RED, gl.UNSIGNED_BYTE, bytes);
      draw();
    } catch (error) {
      if (!mine.signal.aborted) on.lost?.(error);
    }
  }

  /* ---- The view ---- */
  function lens() {
    const aspect = canvas.clientWidth / canvas.clientHeight || 1.5;
    const x = Math.tan((view.fov / 2) * RAD) * clamp(Math.sqrt(aspect / 1.5), 0.6, 1.25);
    return [x, x / aspect];
  }
  function axes() {
    const [sy, cy, sp, cp] = [Math.sin(view.yaw * RAD), Math.cos(view.yaw * RAD), Math.sin(view.pitch * RAD), Math.cos(view.pitch * RAD)];
    return { ahead: [sy * cp, cy * cp, sp], right: [cy, -sy, 0], up: [-sy * sp, -cy * sp, cp] };
  }
  function idUnder(x, y) {
    if (!ids) return 0;
    const box = canvas.getBoundingClientRect();
    const [lx, ly] = lens();
    const { ahead, right, up } = axes();
    const px = ((x - box.left) / box.width * 2 - 1) * lx;
    const py = (1 - (y - box.top) / box.height * 2) * ly;
    const d = ahead.map((a, i) => a + right[i] * px + up[i] * py);
    const height = ids.length / IDS_WIDTH;
    const column = Math.floor((Math.atan2(d[0], d[1]) / (2 * Math.PI) + 0.5) * IDS_WIDTH) % IDS_WIDTH;
    const row = Math.floor((0.5 - Math.asin(d[2] / Math.hypot(...d)) / Math.PI) * height);
    const id = ids[clamp(row, 0, height - 1) * IDS_WIDTH + column];
    return selectable.has(id) ? id : 0;
  }
  function limit() {
    view.fov = clamp(view.fov, 28, 100);
    const room_ = Math.max(8, 78 - Math.atan(lens()[1]) / RAD);
    view.pitch = clamp(view.pitch, -room_, room_ * 0.7);
    view.yaw = turn(view.yaw);
  }
  function place(marker, basis, [lx, ly]) {
    const [sy, cy, sp, cp] = [Math.sin(marker.yaw * RAD), Math.cos(marker.yaw * RAD), Math.sin(marker.pitch * RAD), Math.cos(marker.pitch * RAD)];
    const d = [sy * cp, cy * cp, sp];
    const dot = (a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2];
    const depth = dot(basis.ahead);
    const x = dot(basis.right) / depth / lx;
    const y = dot(basis.up) / depth / ly;
    const seen = depth > 0.05 && Math.abs(x) < 0.97 && Math.abs(y) < 0.94;
    marker.element.style.visibility = seen ? 'visible' : 'hidden';
    if (seen) marker.element.style.transform = `translate(-50%, -50%) translate(${((x + 1) / 2 * canvas.clientWidth).toFixed(1)}px, ${((1 - y) / 2 * canvas.clientHeight).toFixed(1)}px)`;
  }
  function step(now) {
    frame = 0;
    const dt = Math.min(50, now - last || 16);
    // Most of the latest frames late: draw fewer pixels while it moves. One slow frame alone changes nothing.
    if (moving && quality > 0.5) {
      late.push(now - last > 25);
      if (late.length > 16) late.shift();
      if (late.length === 16 && late.filter(Boolean).length > 9) {
        quality = Math.max(0.5, quality * 0.75);
        late = [];
      }
    }
    last = now;
    let more = false;
    if (flight) {
      const t = clamp((now - flight.since) / flight.time, 0, 1);
      for (const k of ['yaw', 'pitch', 'fov']) view[k] = flight.from[k] + flight.by[k] * ease(t);
      if (t < 1) more = true;
      else flight = null;
    } else if (Math.abs(speed.yaw) + Math.abs(speed.pitch) > 0.002 && !pointers.size) {
      view.yaw += speed.yaw * dt;
      view.pitch += speed.pitch * dt;
      const slow = Math.exp(-dt / 180);
      speed.yaw *= slow;
      speed.pitch *= slow;
      more = true;
    }
    if (held.size) {
      const by = dt * 0.055 * (view.fov / 80);
      view.yaw += (held.has('ArrowRight') - held.has('ArrowLeft')) * by;
      view.pitch += (held.has('ArrowUp') - held.has('ArrowDown')) * by;
      more = true;
    }
    for (let i = 0; i < 64; i++) {
      const goal = loaded.teak === 2 ? wanted[i] : 0;
      if (wood[i] === goal) continue;
      wood[i] = calm.matches || Math.abs(goal - wood[i]) < 0.01 ? goal : wood[i] + (goal - wood[i]) * (1 - Math.exp(-dt / 130));
      more = true;
    }
    if (glow > 0) {
      glow = Math.max(0, glow - dt / 900);
      more = true;
    }
    limit();

    moving = more;
    clearTimeout(still);
    if (more || pointers.size) settled = quality === 1;
    else if (!settled) still = setTimeout(() => { settled = true; draw(); }, 120);
    const ratio = Math.min(window.devicePixelRatio || 1, 2) * (settled ? 1 : quality);
    const [w, h] = [Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio)];
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    gl.viewport(0, 0, w, h);
    const basis = axes();
    const size = lens();
    for (const k of ['ahead', 'right', 'up']) gl.uniform3fv(at[k], basis[k]);
    gl.uniform2fv(at.lens, size);
    gl.uniform2f(at.pixel, 2 / canvas.clientWidth, 2 / canvas.clientHeight);
    gl.uniform1fv(at.wood, wood);
    gl.uniform1i(at.mixed, ids && wood.some(Boolean) ? 1 : 0);
    gl.uniform1i(at.outlined, ids && (picked || pointed) ? 1 : 0);
    gl.uniform1i(at.picked, picked || -1);
    gl.uniform1i(at.pointed, pointed || -1);
    gl.uniform1f(at.glow, glow);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    for (const marker of markers) place(marker, basis, size);
    if (more) draw();
  }
  function draw() {
    if (!frame) frame = requestAnimationFrame(step);
  }
  function fly(to, time = 1000) {
    speed.yaw = speed.pitch = 0;
    const from = { ...view };
    flight = { from, by: { yaw: turn(to.yaw - from.yaw), pitch: to.pitch - from.pitch, fov: (to.fov ?? from.fov) - from.fov }, since: performance.now(), time: calm.matches ? 1 : time };
    draw();
  }

  /* ---- Mouse, touch and keys ---- */
  const pointers = new Map();
  const held = new Set();
  let pressed = null;
  let spread = 0;
  const events = {
    pointerdown(e) {
      if (e.button > 0) return;
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      flight = null;
      speed.yaw = speed.pitch = 0;
      pressed = pointers.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
      spread = 0;
    },
    pointermove(e) {
      const before = pointers.get(e.pointerId);
      if (!before) {
        if (e.pointerType === 'mouse') point(idUnder(e.clientX, e.clientY));
        return;
      }
      const [dx, dy] = [e.clientX - before[0], e.clientY - before[1]];
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 7) {
        pressed = null;
        canvas.classList.add('is-turning');
        point(0);
        on.moved?.();
      }
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const now = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (spread) view.fov *= spread / now;
        spread = now;
        on.moved?.();
      } else if (!pressed) {
        const perPixel = Math.atan(lens()[0]) / RAD * 2 / canvas.clientWidth;
        const now = performance.now();
        const dt = Math.max(1, now - (events.time || now - 16));
        events.time = now;
        view.yaw -= dx * perPixel;
        view.pitch += dy * perPixel;
        speed.yaw = speed.yaw * 0.6 - dx * perPixel / dt * 0.4;
        speed.pitch = speed.pitch * 0.6 + dy * perPixel / dt * 0.4;
      }
      draw();
    },
    pointerup(e) {
      if (!pointers.delete(e.pointerId)) return;
      canvas.classList.remove('is-turning');
      spread = 0;
      if (calm.matches || performance.now() - (events.time || 0) > 60) speed.yaw = speed.pitch = 0;
      if (pressed && performance.now() - pressed.t < 600) {
        const id = idUnder(e.clientX, e.clientY);
        if (id) on.pick?.(id);
      }
      pressed = null;
      draw();
    },
    pointercancel(e) {
      pointers.delete(e.pointerId);
      canvas.classList.remove('is-turning');
      pressed = null;
      spread = 0;
      draw();
    },
    pointerleave: () => point(0),
    wheel(e) {
      // On the page the wheel keeps scrolling; it zooms in full screen, or with Ctrl.
      if (!e.ctrlKey && !canvas.closest('.is-full')) return;
      e.preventDefault();
      flight = null;
      view.fov *= Math.exp(clamp(e.deltaY, -120, 120) * 0.0014);
      on.moved?.();
      draw();
    },
    keydown(e) {
      if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        flight = null;
        held.add(e.key);
        on.moved?.();
        draw();
      } else if ('+=-_'.includes(e.key) && !e.ctrlKey && !e.metaKey) zoom('+='.includes(e.key) ? 0.8 : 1.25);
    },
    keyup: (e) => held.delete(e.key),
    blur: () => held.clear(),
    webglcontextlost(e) {
      e.preventDefault();
      on.lost?.(new Error('The 3D view stopped'));
    }
  };
  for (const [name, handler] of Object.entries(events)) canvas.addEventListener(name, handler, { passive: false });
  new ResizeObserver(draw).observe(canvas);

  function point(id) {
    if (id === pointed) return;
    pointed = id;
    canvas.classList.toggle('is-piece', Boolean(id));
    for (const m of markers) m.element.classList.toggle('is-pointed', m.id === id);
    draw();
  }
  function zoom(by) {
    fly({ yaw: view.yaw, pitch: view.pitch, fov: clamp(view.fov * by, 28, 100) }, 350);
    on.moved?.();
  }

  return {
    /** Opens a room. `pieces` are the ones for sale, each with the element that marks it. */
    show(name, pieces) {
      loading.abort();
      loading = new AbortController();
      pending = 0;
      room = name;
      ids = null;
      loaded.mahogany = loaded.teak = 0;
      wood.fill(0);
      picked = pointed = 0;
      markers = pieces;
      selectable = new Set(pieces.map((p) => p.id));
      const { start } = ROOMS[name];
      Object.assign(view, start);
      if (!calm.matches) {
        view.yaw -= 28;
        fly(start, 2400);
      }
      canvas.setAttribute('aria-label', `360° view of the ${ROOMS[name].label}. Arrow keys look around, plus and minus zoom.`);
      picture('mahogany');
      outlines();
      if (wanted.some(Boolean)) picture('teak');
    },
    /** Marks a piece; `look` turns the view towards it. */
    select(piece, look) {
      picked = piece.id;
      glow = calm.matches ? 0 : 1;
      if (look) fly({ yaw: piece.yaw, pitch: piece.pitch, fov: piece.size });
      draw();
    },
    /** Shows each piece in its own wood: { productId: 'mahogany' | 'teak' }. */
    woods(choice) {
      wanted.fill(0);
      for (const [id, finish] of Object.entries(choice)) wanted[id] = finish === 'teak' ? 1 : 0;
      if (room && wanted.some(Boolean)) picture('teak');
      draw();
    },
    zoom
  };
}
