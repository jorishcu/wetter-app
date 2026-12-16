// Ruhiger Himmel: ein WebGL-Shader hinter der Startseite.
// Weiche Lichtflecken treiben sehr langsam, dazu je nach Wetter Sterne, feiner Regen,
// Schneeflocken oder ein seltenes Wetterleuchten. Die Farben stammen aus dem Figma-Entwurf
// „Himmel-Stimmungen“. Ohne WebGL zeigt die Seite einen einfachen Farbverlauf.
(function () {
  "use strict";

  // Stimmung: Hintergrund oben/mitte/unten, drei Lichtflecken, Schriftfarbe, Wirkungen
  const MOODS = {
    klar:        { bg: ["#8fc0ec", "#cfe4f5", "#f6efe6"], blob: ["#ffd7a8", "#b9dcf7", "#fff4e4"], ink: "#14202e" },
    leicht:      { bg: ["#9cc3e6", "#d6e5f1", "#f3efe9"], blob: ["#ffe2bd", "#c6d8ea", "#f4f6f8"], ink: "#14202e", veil: .35 },
    daemmerung:  { bg: ["#9fa6cf", "#e8bfb6", "#f7dcc4"], blob: ["#ffc9a0", "#c7b3dc", "#ffe3c8"], ink: "#1d1a2e" },
    bewoelkt:    { bg: ["#aeb9c6", "#d6dce3", "#eceef1"], blob: ["#c3ccd7", "#e6e9ee", "#b4bfcc"], ink: "#18222e", veil: .6 },
    regen:       { bg: ["#5a6f84", "#7e91a3", "#a3b1bf"], blob: ["#6f879e", "#93a5b6", "#506478"], ink: "#f3f6f9", veil: .5, rain: 1 },
    schnee:      { bg: ["#d7dfe9", "#eef1f6", "#f8f8fb"], blob: ["#ffffff", "#e3ddef", "#dde8f3"], ink: "#1a2230", snow: 1 },
    gewitter:    { bg: ["#262b3d", "#3d4259", "#5a5677"], blob: ["#6e6893", "#2f3550", "#84809f"], ink: "#eef0f7", veil: .5, rain: .8, flash: 1 },
    nacht:       { bg: ["#0b1322", "#172240", "#26305a"], blob: ["#34427a", "#1d2a52", "#4a4f8a"], ink: "#eef1f8", stars: 1 },
    nachtwolken: { bg: ["#111926", "#1e2838", "#2c3646"], blob: ["#2f3b50", "#1a2333", "#3b465c"], ink: "#eef1f8", veil: .6, stars: .25 },
    nachtregen:  { bg: ["#0f1620", "#1b2532", "#2a3544"], blob: ["#2b394c", "#18212d", "#38475b"], ink: "#eef1f8", veil: .5, rain: .9 },
    nachtschnee: { bg: ["#1a2536", "#2b3850", "#3f4d66"], blob: ["#4b5a78", "#24314a", "#5d6a88"], ink: "#eef1f8", snow: 1 }
  };

  // Wetterart der App (sun, part, cloud, rain, snow, storm) + Tageszeit → Stimmung
  function moodFor(k, night, dusk) {
    if (k === "storm") return "gewitter";
    if (night) return k === "rain" ? "nachtregen" : k === "snow" ? "nachtschnee" : k === "cloud" ? "nachtwolken" : "nacht";
    if (dusk && (k === "sun" || k === "part")) return "daemmerung";
    return { sun: "klar", part: "leicht", cloud: "bewoelkt", rain: "regen", snow: "schnee" }[k] || "klar";
  }

  const VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uTime, uDpr;
uniform vec3 uC0, uC1, uC2, uB0, uB1, uB2;
uniform float uVeil, uStars, uRain, uSnow, uFlash;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 4; i++){ v += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return v; }
float blob(vec2 w, vec2 c, float s){ vec2 d = w - c; return exp(-dot(d, d) * s); }

void main(){
  vec2 uv = gl_FragCoord.xy / uRes;            // 0..1, y nach oben
  float asp = uRes.x / uRes.y;
  vec2 R = uRes / min(uRes.x, uRes.y);          // Fläche in Einheiten der kürzeren Seite
  vec2 p = uv * R;
  float t = uTime * .03;                        // sehr langsam

  // weiches Verziehen, damit die Flecken organisch wirken
  vec2 q = vec2(fbm(p * 1.1 + vec2(t, -t)), fbm(p * 1.1 + vec2(5.2 - t, 1.3 + t)));
  vec2 w = p + .38 * (q - .5);

  vec3 col = mix(uC2, uC1, smoothstep(0., .62, uv.y));
  col = mix(col, uC0, smoothstep(.45, 1., uv.y));

  vec2 c0 = R * vec2(.18 + .10 * sin(t * 2.1), .86 + .05 * cos(t * 1.7));
  vec2 c1 = R * vec2(.84 + .08 * cos(t * 1.3 + 1.), .58 + .07 * sin(t * 1.9));
  vec2 c2 = R * vec2(.40 + .14 * sin(t * 1.1 + 2.), .16 + .05 * cos(t * 2.3));
  col = mix(col, uB0, .9 * blob(w, c0, 3.6));
  col = mix(col, uB1, .65 * blob(w, c1, 4.2));
  col = mix(col, uB2, .55 * blob(w, c2, 3.0));

  // Wolkenschleier
  if (uVeil > 0.) {
    float v = fbm(w * vec2(1.6, 2.6) + vec2(uTime * .012, 0.));
    col = mix(col, mix(uB1, uC1, .5), uVeil * .55 * smoothstep(.42, .78, v));
  }

  // Sterne: wenige, ruhig funkelnd, nur oben
  if (uStars > 0.) {
    vec2 g = gl_FragCoord.xy / (34. * uDpr);
    vec2 id = floor(g), f = fract(g) - .5;
    float h = hash(id);
    if (h > .93) {
      vec2 o = vec2(hash(id + 3.1), hash(id + 7.7)) - .5;
      float d = length(f - o * .6);
      float tw = .55 + .45 * sin(uTime * (.4 + h * .9) + h * 60.);
      col += uStars * tw * smoothstep(.09, 0., d) * smoothstep(.35, .85, uv.y) * .8;
    }
  }

  // feiner Regen: dünne, schräge, halbtransparente Fäden
  if (uRain > 0.) {
    vec2 r = gl_FragCoord.xy / uDpr;
    r.x += r.y * .18;
    float lane = floor(r.x / 7.);
    float hl = hash(vec2(lane, 1.7));
    float y = r.y / 90. + uTime * (1.1 + hl * .7) + hl * 10.;
    float seg = fract(y);
    float line = smoothstep(.9, .3, abs(fract(r.x / 7.) - .5) * 7.) * smoothstep(0., .25, seg) * smoothstep(.55, .25, seg);
    col = mix(col, vec3(1.), uRain * .16 * line * step(.55, hl));
  }

  // Schnee: drei Ebenen weicher Flocken, die langsam fallen und pendeln
  if (uSnow > 0.) {
    for (int i = 0; i < 3; i++) {
      float fi = float(i), sc = 18. + fi * 10.;
      vec2 s = p * sc * .5;
      s.y += uTime * (.22 + fi * .08) * sc * .06;
      s.x += sin(s.y * .35 + fi * 2.) * .35;
      vec2 id = floor(s), f = fract(s) - .5;
      float h = hash(id + fi * 13.);
      if (h > .88) {
        vec2 o = vec2(hash(id + 1.3), hash(id + 4.9)) - .5;
        float d = length(f - o * .5);
        col = mix(col, vec3(1.), uSnow * (.55 - fi * .12) * smoothstep(.12 - fi * .02, 0., d));
      }
    }
  }

  col += uFlash * .22 * smoothstep(.0, 1., uv.y);

  col = pow(max(col, 0.), vec3(1. / 2.2));
  // feines Korn gegen Streifen im Verlauf
  col += (hash(gl_FragCoord.xy + fract(uTime * 7.) * 91.) - .5) * (3. / 255.);
  gl_FragColor = vec4(col, 1.);
}`;

  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const KEYS = ["veil", "stars", "rain", "snow", "flash"];
  function state(name) {
    const m = MOODS[name] || MOODS.klar;
    // Farben linear mischen (sonst entsteht zwischen Blau und Pfirsich ein grauer Rand)
    const lin = h => hex(h).map(v => Math.pow(v, 2.2));
    const s = { c: m.bg.map(lin), b: m.blob.map(lin) };
    KEYS.forEach(k => s[k] = m[k] || 0);
    return s;
  }
  function mix(a, b, t) {
    const o = { c: a.c.map((v, i) => v.map((x, j) => x + (b.c[i][j] - x) * t)), b: a.b.map((v, i) => v.map((x, j) => x + (b.b[i][j] - x) * t)) };
    KEYS.forEach(k => o[k] = a[k] + (b[k] - a[k]) * t);
    return o;
  }

  let canvas, gl, prog, U = {}, cur = state("klar"), from = cur, to = cur, fadeStart = 0, raf = 0, last = 0, visible = true, mood = null;
  const t0 = performance.now();

  function still() {
    const m = document.documentElement.dataset.motion;
    return m === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function init(el) {
    canvas = el;
    try { gl = canvas.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: "low-power" }); } catch (e) { gl = null; }
    if (!gl) return false;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
    const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) { gl = null; return false; }
    prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl = null; return false; }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    ["uRes", "uTime", "uDpr", "uC0", "uC1", "uC2", "uB0", "uB1", "uB2", "uVeil", "uStars", "uRain", "uSnow", "uFlash"].forEach(n => U[n] = gl.getUniformLocation(prog, n));
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; });
    canvas.addEventListener("webglcontextrestored", () => { init(canvas); kick(); });
    if ("IntersectionObserver" in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; kick(); }).observe(canvas);
    document.addEventListener("visibilitychange", kick);
    window.addEventListener("resize", () => { if (!raf) frame(performance.now()); });
    return true;
  }

  function size() {
    // weiche Flächen brauchen keine volle Auflösung: höchstens 1,5-fach rendern
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return dpr;
  }

  function frame(now) {
    raf = 0;
    if (!gl) return;
    const dpr = size();
    const k = Math.min(1, (now - fadeStart) / 1600);
    cur = mix(from, to, k * k * (3 - 2 * k));
    const secs = still() ? 40 : (now - t0) / 1000;
    // seltenes, weiches Wetterleuchten (etwa alle 11 Sekunden)
    const ph = (secs % 11) / 11, fl = cur.flash * (still() ? 0 : Math.max(0, 1 - Math.abs(ph - .92) * 40) + .6 * Math.max(0, 1 - Math.abs(ph - .95) * 50));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uTime, secs);
    gl.uniform1f(U.uDpr, dpr);
    ["uC0", "uC1", "uC2"].forEach((n, i) => gl.uniform3fv(U[n], cur.c[i]));
    ["uB0", "uB1", "uB2"].forEach((n, i) => gl.uniform3fv(U[n], cur.b[i]));
    gl.uniform1f(U.uVeil, cur.veil); gl.uniform1f(U.uStars, cur.stars); gl.uniform1f(U.uRain, cur.rain); gl.uniform1f(U.uSnow, cur.snow); gl.uniform1f(U.uFlash, fl);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    last = now;
    if (k < 1 || (!still() && visible && !document.hidden)) raf = requestAnimationFrame(tick);
  }
  // etwa 30 Bilder pro Sekunde reichen für so langsame Bewegung und schonen den Akku
  function tick(now) { if (now - last < 32) { raf = requestAnimationFrame(tick); return; } frame(now); }
  function kick() { if (!raf && gl) raf = requestAnimationFrame(frame); }

  function fallback(name) {
    const m = MOODS[name] || MOODS.klar;
    canvas.style.background = `radial-gradient(60% 45% at 20% 15%, ${m.blob[0]}d0, transparent 70%), radial-gradient(55% 40% at 85% 45%, ${m.blob[1]}a0, transparent 70%), linear-gradient(180deg, ${m.bg[0]}, ${m.bg[1]} 55%, ${m.bg[2]})`;
  }

  // Öffentlich: Sky.set(el, Wetterart, Nacht?, Dämmerung?) → gibt die Stimmung zurück
  window.Sky = {
    MOODS,
    moodFor,
    set(el, k, night, dusk) {
      const name = moodFor(k, night, dusk);
      if (canvas !== el) { canvas = el; if (!init(el)) gl = null; from = to = cur = state(name); mood = null; }
      if (name !== mood) {
        if (!gl) fallback(name);
        else { from = cur; to = state(name); fadeStart = mood == null ? -1e9 : performance.now(); }
        mood = name;
      }
      kick();
      return { name, ink: MOODS[name].ink, dark: hex(MOODS[name].ink).reduce((a, b) => a + b) > 1.5 };
    },
    refresh: kick
  };
})();
