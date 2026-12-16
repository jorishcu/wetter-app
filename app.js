// Mein Wetter – vergleicht sechs Wettermodelle und 122 Ensemble-Läufe (über Open-Meteo, kostenlos)
// und bildet daraus eine gemeinsame Vorhersage, die Einigkeit der Modelle und Regenwahrscheinlichkeiten.
app: {
  const API = "https://api.open-meteo.com/v1/forecast";
  const ENS = "https://ensemble-api.open-meteo.com/v1/ensemble";
  const GEO = "https://geocoding-api.open-meteo.com/v1/search";
  const DAYS_MAX = 14;

  // Die Wettermodelle, die verglichen werden.
  // weight: wie stark das Modell in die gemeinsame Vorhersage eingeht ("eu" = nur in Europa stärker)
  const MODELS = [
    { id: "icon_seamless", name: "ICON", org: "Deutscher Wetterdienst", weight: 1.5, eu: true,
      about: "Das Modell des Deutschen Wetterdienstes. Über Deutschland rechnet es mit einem sehr feinen Raster von etwa 2 km und erkennt dadurch Schauer und Gewitter oft besonders gut. Es rechnet etwa 7 Tage voraus." },
    { id: "ecmwf_ifs025", name: "ECMWF", org: "Europäisches Zentrum (EZMW)", weight: 1.5,
      about: "Das Modell des Europäischen Zentrums für mittelfristige Wettervorhersage in Reading. Es gilt seit Jahren als eines der genauesten Modelle der Welt, vor allem für mehrere Tage im Voraus. Es rechnet 15 Tage voraus." },
    { id: "gfs_seamless", name: "GFS", org: "US-Wetterdienst (NOAA)", weight: 1,
      about: "Das globale Modell des US-Wetterdienstes. Es wird viermal am Tag neu gerechnet und reicht 16 Tage weit. Über Europa ist es etwas gröber als ICON und ECMWF." },
    { id: "meteofrance_seamless", name: "ARPEGE", org: "Météo-France", weight: 1,
      about: "Die Modelle des französischen Wetterdienstes (ARPEGE und das feine AROME). Rund um Frankreich sehr detailliert, rechnet aber nur etwa 4 Tage voraus." },
    { id: "ukmo_seamless", name: "UKMO", org: "Met Office, Großbritannien", weight: 1,
      about: "Das Modell des britischen Wetterdienstes. Weltweit eines der besseren Modelle, rechnet etwa 6 bis 7 Tage voraus." },
    { id: "gem_seamless", name: "GEM", org: "Wetterdienst Kanada", weight: 1,
      about: "Das Modell des kanadischen Wetterdienstes. Rechnet etwa 10 Tage voraus und liegt bei Regenmengen manchmal etwas höher als die anderen." }
  ];
  // Ensembles: dasselbe Modell viele Male mit leicht veränderten Startwerten
  const ENS_MODELS = [
    { id: "icon_seamless", key: "icon_seamless_eps", name: "ICON" },
    { id: "ecmwf_ifs025", key: "ecmwf_ifs025_ensemble", name: "ECMWF" },
    { id: "gfs_seamless", key: "ncep_gefs_seamless", name: "GFS" }
  ];
  const RAIN_DAY = 0.5;  // ab so viel mm am Tag zählt es als "Regen"
  const RAIN_HOUR = 0.1; // ab so viel mm pro Stunde

  // Städte, die beim ersten Besuch in der Liste stehen
  const START = [
    { name: "Hamburg", lat: 53.5507, lon: 9.993 },
    { name: "Berlin", lat: 52.5244, lon: 13.4105 },
    { name: "München", lat: 48.1374, lon: 11.5755 },
    { name: "Köln", lat: 50.9333, lon: 6.95 },
    { name: "Frankfurt", lat: 50.1155, lon: 8.6842 },
    { name: "Leipzig", lat: 51.3396, lon: 12.3713 }
  ];

  // WMO-Wettercodes, wie Open-Meteo sie liefert
  const LABEL = {
    0: "Klar", 1: "Überwiegend klar", 2: "Teils bewölkt", 3: "Bedeckt",
    45: "Nebel", 48: "Reifnebel",
    51: "Leichter Nieselregen", 53: "Nieselregen", 55: "Starker Nieselregen",
    56: "Gefrierender Nieselregen", 57: "Gefrierender Nieselregen",
    61: "Leichter Regen", 63: "Regen", 65: "Starker Regen",
    66: "Gefrierender Regen", 67: "Gefrierender Regen",
    71: "Leichter Schneefall", 73: "Schneefall", 75: "Starker Schneefall", 77: "Schneegriesel",
    80: "Leichte Schauer", 81: "Schauer", 82: "Heftige Schauer",
    85: "Schneeschauer", 86: "Starke Schneeschauer",
    95: "Gewitter", 96: "Gewitter mit Hagel", 99: "Gewitter mit Hagel"
  };
  const kind = c =>
    c === 0 ? "sun" : c <= 2 ? "part" : c <= 48 ? "cloud" : c >= 95 ? "storm" :
    (c >= 71 && c <= 77) || c === 85 || c === 86 ? "snow" : "rain";
  const label = (c, day) => (c === 0 && day ? "Sonnig" : LABEL[c] || "Unbekannt");
  const SEVERITY = ["sun", "part", "cloud", "rain", "snow", "storm"];

  const SKY = {
    sun:   { day: ["#3f9be8", "#a9d7ff"], night: ["#0d2447", "#24497a"] },
    part:  { day: ["#4f97d6", "#b8d9f5"], night: ["#11284a", "#2c4a72"] },
    cloud: { day: ["#7a90a8", "#c4d0dc"], night: ["#1a2738", "#36475c"] },
    rain:  { day: ["#55687e", "#9aaabb"], night: ["#141e2b", "#2d3b4c"] },
    storm: { day: ["#3b4656", "#7a8696"], night: ["#0f141c", "#262f3b"] },
    snow:  { day: ["#8fa6bd", "#e1e9f1"], night: ["#1c2a3b", "#3d5068"] }
  };
  const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  const WDL = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

  const $ = id => document.getElementById(id);

  // Schutz gegen halb aktualisierte Seiten: Hat der Browser noch eine alte index.html im
  // Zwischenspeicher, fehlen Teile der Seite. Dann alle Dateien frisch holen und neu laden.
  if (["tabs", "spanBox", "report", "dlg", "nav", "map", "periodBox", "blocks", "view-einstellungen", "places", "dz", "vlearn"].some(id => !$(id))) {
    let tried = false;
    try { tried = sessionStorage.getItem("wetter-neu-geladen"); sessionStorage.setItem("wetter-neu-geladen", "1"); } catch (e) {}
    if (!tried) Promise.all([location.href, "style.css", "app.js"].map(u => fetch(u, { cache: "reload" }).catch(() => {})))
      .then(() => location.reload());
    break app;
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const r = n => Math.round(n);
  const num = (n, d = 1) => n.toLocaleString("de-DE", { maximumFractionDigits: d });
  const dayName = (d, i) => i === 0 ? "Heute" : i === 1 ? "Morgen" : WDL[d.date.getDay()];
  const dayShort = (d, i) => i === 0 ? "Heute" : WD[d.date.getDay()] + ", " + d.date.getDate() + ".";

  // ---------- Statistik ----------
  // gewichteter Median: der Wert in der Mitte, wenn man jedes Modell nach seinem Gewicht zählt
  function wmedian(vals, ws) {
    const a = vals.map((v, i) => [v, ws ? ws[i] : 1]).sort((x, y) => x[0] - y[0]);
    const total = a.reduce((s, x) => s + x[1], 0);
    let acc = 0;
    for (let i = 0; i < a.length; i++) {
      acc += a[i][1];
      if (acc > total / 2) return a[i][0];
      if (acc === total / 2) return (a[i][0] + a[i + 1][0]) / 2;
    }
    return a[a.length - 1][0];
  }
  const pct = (vals, p) => {
    const s = [...vals].sort((x, y) => x - y), i = (s.length - 1) * p, lo = Math.floor(i);
    return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo);
  };
  // Wetterlage, die die (gewichtet) meisten Modelle vorhersagen; bei Gleichstand die heftigere
  function vote(items) {
    const count = {};
    items.forEach(x => { const k = kind(x.code); count[k] = (count[k] || 0) + x.w; });
    const k = Object.keys(count).sort((a, b) => count[b] - count[a] || SEVERITY.indexOf(b) - SEVERITY.indexOf(a))[0];
    const same = items.filter(x => kind(x.code) === k).map(x => x.code);
    const mid = wmedian(same);
    return { k, code: same.reduce((best, c) => Math.abs(c - mid) < Math.abs(best - mid) ? c : best, same[0]) };
  }
  // Wie einig sind sich die Modelle? (Spanne der Temperaturen in Grad)
  const agree = spread => spread <= 1.5 ? { t: "hoch", n: 3 } : spread <= 3 ? { t: "mittel", n: 2 } : { t: "gering", n: 1 };
  // bei den Ensembles ist die Spanne (10 bis 90 %) von Natur aus größer
  const agreeEns = spread => spread <= 2.5 ? { t: "hoch", n: 3 } : spread <= 5 ? { t: "mittel", n: 2 } : { t: "gering", n: 1 };
  const dots = n => "●".repeat(n) + "○".repeat(3 - n);
  const inEurope = c => c.lat > 34 && c.lat < 72 && c.lon > -25 && c.lon < 45;

  // ---------- gespeicherte Einstellungen ----------
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  let cities = load("wetter-staedte", START);
  if (!Array.isArray(cities) || !cities.length) cities = START.slice();
  let cur = Math.max(0, Math.min(load("wetter-auswahl", 0), cities.length - 1));
  let span = load("wetter-tage", 7) === 14 ? 14 : 7;
  let chartMode = load("wetter-kurve", "temp") === "rain" ? "rain" : "temp";

  // ---------- Zeichnungen ----------
  const sunG = (x, y, s) => `<g><circle cx="${x}" cy="${y}" r="${s * 1.5}" fill="#ffc53d" opacity=".25"/><circle cx="${x}" cy="${y}" r="${s}" fill="#ffc53d"/><path d="M${x - s * .55} ${y + s * .35}a${s} ${s} 0 0 0 ${s * 1.3} ${s * .4}" stroke="#fff3c4" stroke-width="${s * .12}" fill="none" stroke-linecap="round"/></g>`;
  const moonG = (x, y, s, mask) => `<g><circle cx="${x}" cy="${y}" r="${s}" fill="#f3f0dc"/><circle cx="${x + s * .45}" cy="${y - s * .3}" r="${s * .9}" fill="${mask}"/></g>`;
  const CLOUD = "M-46 20h92a24 24 0 0 0 0-48 34 34 0 0 0-64-8 26 26 0 0 0-28 56z";
  const cloudG = (x, y, s, fill = "#fff", sh = "#d9e3ee") => `<g transform="translate(${x} ${y}) scale(${s})"><path d="${CLOUD}" fill="${sh}" transform="translate(4 6)"/><path d="${CLOUD}" fill="${fill}"/></g>`;
  const drops = (x, y, s, n, col = "#7fc4ff") => Array.from({ length: n }, (_, i) => `<path d="M${x + (i - (n - 1) / 2) * 16 * s} ${y}l${-4 * s} ${14 * s}" stroke="${col}" stroke-width="${4 * s}" stroke-linecap="round"/>`).join("");
  const flakes = (x, y, s, n) => Array.from({ length: n }, (_, i) => `<circle cx="${x + (i - (n - 1) / 2) * 16 * s}" cy="${y + (i % 2) * 8 * s}" r="${4 * s}" fill="#fff"/>`).join("");
  const bolt = (x, y, s) => `<path d="M${x} ${y}l${-12 * s} ${22 * s}h${10 * s}l${-6 * s} ${18 * s}l${20 * s}-${26 * s}h${-10 * s}l${6 * s}-${14 * s}z" fill="#ffc53d"/>`;

  function icon(k, night) {
    const lum = night ? moonG(34, 30, 14, "var(--card)") : sunG(34, 30, 13);
    const body = {
      sun: night ? moonG(50, 50, 22, "var(--card)") : sunG(50, 50, 20),
      part: lum + cloudG(56, 62, .5),
      cloud: cloudG(44, 48, .45, "#c9d6e3", "#9fb1c4") + cloudG(56, 62, .5),
      rain: cloudG(50, 46, .55, "#b9c7d6", "#8fa2b7") + drops(50, 70, 1, 3),
      storm: cloudG(50, 44, .55, "#8e9cad", "#6c7b8d") + bolt(54, 60, 1),
      snow: cloudG(50, 46, .55) + flakes(50, 74, 1, 3)
    }[k];
    return `<svg viewBox="0 0 100 100" aria-hidden="true">${body}</svg>`;
  }

  // ---------- Großes Wetterbild: Zeichentrick-Landschaft, die zum aktuellen Wetter passt ----------
  function scene(k, night) {
    const [a, b] = SKY[k][night ? "night" : "day"];
    const clear = k === "sun" || k === "part", wet = k === "rain" || k === "storm", snow = k === "snow";
    const rnd = (i, m) => ((Math.sin(i * 12.9898 + m * 78.233) * 43758.5453) % 1 + 1) % 1; // feste "Zufallszahlen"
    // Farben der Landschaft je nach Wetter
    const P = snow ? { far: night ? "#55687f" : "#b9c8d8", cap: "#fff", mid: night ? "#8496ab" : "#e3eaf2", near: night ? "#a3b3c4" : "#f1f5f9", front: night ? "#b8c5d3" : "#ffffff",
        tree: night ? "#24413a" : "#3d6b57", tree2: night ? "#1c352f" : "#2f5847", wall: night ? "#7c8797" : "#f3e6d3", roof: night ? "#6b3a44" : "#b5525f", path: night ? "#94a3b4" : "#dfe6ee" }
      : night ? { far: "#1b2d4a", cap: "#3a5072", mid: "#16304a", near: "#112840", front: "#0c1f33", tree: "#0f2a2c", tree2: "#0b2124", wall: "#33445c", roof: "#3a2c3c", path: "#2a3c55" }
      : clear ? { far: "#8fb3cf", cap: "#f4f8fb", mid: "#79b562", near: "#5b9d4c", front: "#4a8a3f", tree: "#2f7a45", tree2: "#25643a", wall: "#fbf1de", roof: "#d0584a", path: "#e8d6a8" }
      : { far: "#93a3b3", cap: "#d9e1e8", mid: "#6f9468", near: "#5b8257", front: "#4d7349", tree: "#3d6a4c", tree2: "#325a40", wall: "#e9e2d6", roof: "#a65a52", path: "#c9bfa5" };
    const win = night ? "#ffd66b" : "#9fc4e0";
    let d = `<defs>
      <linearGradient id="sk-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
      <linearGradient id="sk-v" x1="0" y1="0" x2="0" y2="1"><stop offset=".35" stop-opacity="0"/><stop offset="1" stop-opacity=".5"/></linearGradient>
      <radialGradient id="sk-glow"><stop offset="0" stop-color="${night ? "#dfe8ff" : "#fff6c2"}" stop-opacity=".75"/><stop offset="1" stop-color="${night ? "#dfe8ff" : "#fff6c2"}" stop-opacity="0"/></radialGradient>
      <radialGradient id="sk-sun" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fff9d6"/><stop offset=".55" stop-color="#ffd54a"/><stop offset="1" stop-color="#f7a823"/></radialGradient>
      <radialGradient id="sk-moon" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d4dcea"/></radialGradient>
      <radialGradient id="sk-win"><stop offset="0" stop-color="#ffd66b" stop-opacity=".55"/><stop offset="1" stop-color="#ffd66b" stop-opacity="0"/></radialGradient>
    </defs><rect width="800" height="400" fill="url(#sk-g)"/>`;

    // Sterne (nachts, wenn der Himmel offen ist)
    if (night && !wet && !snow && k !== "cloud")
      d += Array.from({ length: 46 }, (_, i) => `<circle class="sk-tw" style="animation-delay:${(rnd(i, 1) * 4).toFixed(2)}s" cx="${(rnd(i, 2) * 800).toFixed(0)}" cy="${(rnd(i, 3) * 210).toFixed(0)}" r="${(0.8 + rnd(i, 4) * 1.6).toFixed(1)}" fill="#fff"/>`).join("");

    // Sonne oder Mond
    if (clear) {
      const sx = 640, sy = 112;
      d += `<circle cx="${sx}" cy="${sy}" r="150" fill="url(#sk-glow)"/>`;
      if (night) d += `<circle cx="${sx}" cy="${sy}" r="40" fill="url(#sk-moon)"/><circle cx="${sx - 12}" cy="${sy - 8}" r="7" fill="#c3cddd" opacity=".7"/><circle cx="${sx + 12}" cy="${sy + 10}" r="5" fill="#c3cddd" opacity=".6"/><circle cx="${sx + 6}" cy="${sy - 16}" r="3.5" fill="#c3cddd" opacity=".6"/>`;
      else d += `<g class="sk-rays">${Array.from({ length: 16 }, (_, i) => { const w = i * 22.5 * Math.PI / 180, r1 = 58, r2 = i % 2 ? 80 : 96;
          return `<path d="M${(sx + Math.cos(w - .08) * r1).toFixed(1)} ${(sy + Math.sin(w - .08) * r1).toFixed(1)}L${(sx + Math.cos(w) * r2).toFixed(1)} ${(sy + Math.sin(w) * r2).toFixed(1)}L${(sx + Math.cos(w + .08) * r1).toFixed(1)} ${(sy + Math.sin(w + .08) * r1).toFixed(1)}z" fill="#ffd54a" opacity=".85"/>`; }).join("")}</g>` +
        `<circle cx="${sx}" cy="${sy}" r="48" fill="url(#sk-sun)"/><ellipse cx="${sx - 16}" cy="${sy - 18}" rx="14" ry="8" fill="#fff" opacity=".45"/>`;
    }
    // Ferne Berge mit Schneekappen
    d += `<path d="M0 250L70 196 120 222 205 150 280 214 330 190 400 232 470 170 540 218 610 182 690 226 760 188 800 210V300H0z" fill="${P.far}" opacity="${clear && !night ? .75 : .9}"/>` +
      `<path d="M205 150l-22 25 12-4 10 9 9-11 12 5zM470 170l-20 23 11-3 9 8 9-10 11 4zM610 182l-17 19 10-3 7 6 8-8 9 3z" fill="${P.cap}" opacity=".9"/>`;
    // Vögel bei schönem Wetter
    if (clear && !night) d += `<g class="sk-birds" fill="none" stroke="#33475c" stroke-width="2.4" stroke-linecap="round">` +
      [[300, 90, 1], [330, 76, .8], [355, 98, .7]].map(([x, y, s]) => `<path d="M${x - 10 * s} ${y}q${5 * s} ${-6 * s} ${10 * s} 0q${5 * s} ${-6 * s} ${10 * s} 0"/>`).join("") + `</g>`;

    // Wolken: zwei Schichten, die unterschiedlich schnell ziehen
    const cl = (x, y, s, top, bot, o = 1) => `<g transform="translate(${x} ${y}) scale(${s})" opacity="${o}">` +
      `<ellipse cx="0" cy="34" rx="92" ry="12" fill="#000" opacity=".08"/>` +
      `<path d="M-88 30a28 28 0 0 1 10-46 40 40 0 0 1 58-22 48 48 0 0 1 86 8 32 32 0 0 1 38 30 22 22 0 0 1-6 30z" fill="${bot}"/>` +
      `<path d="M-82 22a26 26 0 0 1 10-40 38 38 0 0 1 56-20 45 45 0 0 1 82 8 30 30 0 0 1 34 28c-40 10-140 12-182 24z" fill="${top}"/>` +
      `<path d="M-62 -6a22 22 0 0 1 18-22M-30 -32a32 32 0 0 1 40-8" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity="${night ? .15 : .5}"/></g>`;
    const C = night ? { t: "#5e6f86", b: "#3f4f66" } : { t: "#ffffff", b: "#d5dfe9" };
    const D = night ? { t: "#3c485a", b: "#2a3443" } : k === "storm" ? { t: "#8d98a7", b: "#6a7585" } : wet ? { t: "#b8c3cf", b: "#94a2b2" } : snow ? { t: "#f1f5f9", b: "#cdd7e2" } : { t: "#e9eef3", b: "#c3cfdb" };
    const back = { sun: "", part: cl(250, 70, .8, C.t, C.b, .9), cloud: cl(150, 80, 1.1, D.t, D.b) + cl(470, 60, .9, D.t, D.b) + cl(720, 95, 1, D.t, D.b),
      rain: cl(130, 70, 1.2, D.t, D.b) + cl(430, 55, 1.1, D.t, D.b) + cl(720, 80, 1.2, D.t, D.b), storm: cl(120, 60, 1.3, D.t, D.b) + cl(420, 50, 1.2, D.t, D.b) + cl(720, 70, 1.3, D.t, D.b),
      snow: cl(160, 75, 1.1, D.t, D.b) + cl(480, 60, 1, D.t, D.b) + cl(740, 85, 1, D.t, D.b) }[k];
    const front = { sun: "", part: cl(560, 150, 1.05, C.t, C.b), cloud: cl(300, 135, 1.3, C.t === "#ffffff" ? "#f4f7fa" : C.t, D.b) + cl(620, 150, 1.2, "#f4f7fa", D.b, night ? .6 : 1),
      rain: cl(280, 120, 1.4, D.t, D.b) + cl(600, 110, 1.3, D.t, D.b), storm: cl(260, 110, 1.5, D.t, D.b) + cl(590, 100, 1.4, D.t, D.b),
      snow: cl(290, 125, 1.3, D.t, D.b) + cl(610, 120, 1.2, D.t, D.b) }[k];
    if (k === "cloud" && night) d += `<g opacity=".9">`; else d += `<g>`;
    d += `<g class="drift slow">${back}</g><g class="drift">${front}</g></g>`;

    // Hügel mit Bäumen
    const pine = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-3" y="-6" width="6" height="12" fill="#5b4330"/>` +
      `<path d="M0 -58L-18 -24h8L-22 -6h44L10 -24h8z" fill="${P.tree2}"/><path d="M0 -58L-18 -24h8L-22 -6h22z" fill="${P.tree}"/>` +
      (snow ? `<path d="M0 -58l-9 17 5-2 4 4 4-4 5 2zM-14 -26l8 0-4 5zM6 -26l8 0-4 5z" fill="#fff"/>` : "") + `</g>`;
    const oak = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-4 0V-24h8V0z" fill="#6a4a33"/>` +
      `<circle cx="0" cy="-36" r="20" fill="${P.tree2}"/><circle cx="-12" cy="-28" r="14" fill="${P.tree2}"/><circle cx="12" cy="-30" r="15" fill="${P.tree}"/><circle cx="-4" cy="-42" r="13" fill="${P.tree}"/>` +
      (snow ? `<path d="M-18 -46q18 -16 36 0q-8 -3 -18 -2q-10 -1 -18 2z" fill="#fff"/>` : clear && !night ? `<circle cx="-8" cy="-46" r="5" fill="#fff" opacity=".18"/>` : "") + `</g>`;
    d += `<path d="M0 282C120 246 230 262 330 276S560 238 800 256V400H0z" fill="${P.mid}"/>`;
    d += [[40, 268, .7], [78, 262, .85], [118, 262, .65], [372, 268, .6], [402, 262, .75], [760, 254, .8]].map(([x, y, s], i) => i % 2 ? pine(x, y, s) : oak(x, y, s * .9)).join("");

    // Dorf: Häuser mit Fenstern, Kirche, Rauch aus den Schornsteinen
    const house = (x, y, w, h, roofC, i) => {
      const lit = night && rnd(i, 9) > .25;
      return `<g transform="translate(${x} ${y})">` +
        `<rect x="${w * .62}" y="${-h - 22}" width="9" height="20" fill="${night ? "#4b3b3b" : "#8a5a44"}"/>` +
        `<g class="sk-smoke" style="animation-delay:${(i * 1.3).toFixed(1)}s"><circle cx="${w * .62 + 4.5}" cy="${-h - 28}" r="6" fill="${night ? "#8a97a8" : "#e7ecf1"}" opacity=".8"/><circle cx="${w * .62 + 10}" cy="${-h - 40}" r="8" fill="${night ? "#8a97a8" : "#e7ecf1"}" opacity=".55"/></g>` +
        `<rect x="0" y="${-h}" width="${w}" height="${h}" fill="${P.wall}"/><rect x="${w - 8}" y="${-h}" width="8" height="${h}" fill="#000" opacity=".08"/>` +
        `<path d="M-6 ${-h + 2}L${w / 2} ${-h - 26}L${w + 6} ${-h + 2}z" fill="${roofC}"/>` +
        (snow ? `<path d="M-6 ${-h + 2}L${w / 2} ${-h - 26}L${w + 6} ${-h + 2}l-6 0L${w / 2} ${-h - 19}L0 ${-h + 2}z" fill="#fff"/><path d="M${w / 2 - 14} ${-h - 18}L${w / 2} ${-h - 26}L${w / 2 + 14} ${-h - 18}z" fill="#fff"/>` : "") +
        `<rect x="${w * .38}" y="-15" width="${w * .24}" height="15" rx="2" fill="${night ? "#2b2030" : "#7b4d36"}"/>` +
        (lit ? `<circle cx="${w * .22}" cy="${-h * .62}" r="16" fill="url(#sk-win)"/>` : "") +
        `<rect x="${w * .12}" y="${-h * .72}" width="${w * .2}" height="${h * .26}" fill="${lit ? "#ffd66b" : win}" stroke="#fff" stroke-width="1.5"/>` +
        (w > 40 ? `<rect x="${w * .68}" y="${-h * .72}" width="${w * .2}" height="${h * .26}" fill="${night && rnd(i, 7) > .5 ? "#ffd66b" : win}" stroke="#fff" stroke-width="1.5"/>` : "") + `</g>`;
    };
    const church = (x, y) => `<g transform="translate(${x} ${y})"><rect x="0" y="-46" width="40" height="46" fill="${P.wall}"/><rect x="10" y="-92" width="20" height="50" fill="${P.wall}"/>` +
      `<path d="M8 -92L20 -128 32 -92z" fill="${night ? "#2f3d52" : "#5a6c82"}"/><path d="M20 -128v-10M15 -134h10" stroke="${night ? "#c7b46a" : "#d8b44a"}" stroke-width="2.5"/>` +
      `<circle cx="20" cy="-76" r="6" fill="${night ? "#ffd66b" : "#fff"}" stroke="${night ? "#a88a3a" : "#5a6c82"}" stroke-width="2"/><path d="M20 -76v-4M20 -76h3" stroke="#333" stroke-width="1.2"/>` +
      `<path d="M-4 -44L20 -62 44 -44z" fill="${P.roof}"/>` + (snow ? `<path d="M8 -92L20 -128 32 -92l-4 0L20 -118 12 -92z" fill="#fff"/><path d="M-4 -44L20 -62 44 -44l-5 0L20 -56 1 -44z" fill="#fff"/>` : "") +
      `<path d="M14 0v-14a6 6 0 0 1 12 0V0z" fill="${night ? "#2b2030" : "#7b4d36"}"/></g>`;
    d += `<path d="M380 400C420 360 470 330 560 312S690 290 800 286V400z" fill="${P.near}"/>`;
    d += church(610, 300) + house(520, 312, 56, 40, P.roof, 1) + house(668, 300, 48, 36, night ? "#3b4458" : "#d9893f", 2) + house(726, 296, 54, 42, P.roof, 3);
    d += pine(586, 306, .7) + oak(790, 300, .8);

    // Vorne: Wiese, Weg, Zaun, großer Baum, Blumen
    d += `<path d="M0 330C140 304 260 318 360 340S560 386 640 400H0z" fill="${P.front}"/>`;
    d += `<path d="M250 400C262 372 300 352 360 340C392 334 430 330 470 322C430 334 400 344 380 356C340 378 322 392 318 400z" fill="${P.path}" opacity=".9"/>`;
    d += `<g stroke="${night ? "#3d3a3a" : snow ? "#8d7a66" : "#9a7650"}" stroke-width="4" stroke-linecap="round">` +
      Array.from({ length: 6 }, (_, i) => `<path d="M${30 + i * 34} ${338 - i * 4}v-22"/>`).join("") +
      `<path d="M28 ${328}L${30 + 5 * 34} ${318 - 5 * 4 + 10}M28 ${336}L${30 + 5 * 34} ${326 - 5 * 4 + 10}" stroke-width="3"/></g>`;
    d += oak(16, 344, 1.5);
    if (clear && !night) d += Array.from({ length: 16 }, (_, i) => { const x = 40 + rnd(i, 5) * 300, y = 352 + rnd(i, 6) * 40;
      return `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="3" fill="${["#ff6b8a", "#ffd23f", "#ffffff", "#c38bff"][i % 4]}"/><circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="1.2" fill="#f7a823"/>`; }).join("");
    if (snow) d += `<path d="M0 334C140 308 260 322 360 344S560 388 640 400H0z" fill="#fff" opacity=".35"/>`;

    // Regen, Schnee, Blitz
    if (wet) d += `<g class="sk-rain" stroke="${night ? "#9fb4cc" : "#e4f0ff"}" stroke-width="2" stroke-linecap="round" opacity="${k === "storm" ? .75 : .6}">` +
      Array.from({ length: 70 }, (_, i) => { const x = rnd(i, 11) * 900 - 50, y = rnd(i, 12) * 480 - 80; return `<path d="M${x.toFixed(0)} ${y.toFixed(0)}l-7 18"/>`; }).join("") +
      Array.from({ length: 70 }, (_, i) => { const x = rnd(i, 11) * 900 - 50 + 24, y = rnd(i, 12) * 480 - 80 - 96; return `<path d="M${x.toFixed(0)} ${y.toFixed(0)}l-7 18"/>`; }).join("") + `</g>`;
    if (snow) d += `<g class="sk-snow" fill="#fff">` + Array.from({ length: 80 }, (_, i) => { const x = rnd(i, 13) * 840 - 20, y = rnd(i, 14) * 520 - 120;
      return `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(1.5 + rnd(i, 15) * 2.5).toFixed(1)}" opacity="${(.6 + rnd(i, 16) * .4).toFixed(2)}"/><circle cx="${x.toFixed(0)}" cy="${(y - 120).toFixed(0)}" r="${(1.5 + rnd(i, 15) * 2.5).toFixed(1)}" opacity="${(.6 + rnd(i, 16) * .4).toFixed(2)}"/>`; }).join("") + `</g>`;
    if (k === "storm") d += `<rect class="sk-flash" width="800" height="400" fill="#fff"/><path class="sk-bolt" d="M470 120l-22 52h16l-14 44 38-60h-17l15-36z" fill="#ffe27a" stroke="#fff6c2" stroke-width="2"/>`;
    return d + `<rect width="800" height="400" fill="url(#sk-v)"/>`;
  }

  // ---------- Daten holen ----------
  async function getJSON(url) {
    const res = await fetch(url);
    if (res.status === 429) throw new Error("limit");
    if (!res.ok) throw new Error("Wetterdienst antwortet nicht (" + res.status + ")");
    return res.json();
  }

  const getModels = c => getJSON(API + "?" + new URLSearchParams({
    latitude: c.lat, longitude: c.lon, timezone: "auto", forecast_days: DAYS_MAX,
    models: MODELS.map(m => m.id).join(","),
    current: "apparent_temperature,is_day,wind_speed_10m,relative_humidity_2m",
    hourly: "temperature_2m,precipitation,weather_code,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,sunshine_duration"
  }));

  // UV-Index: nur wenige Modelle rechnen ihn, daher Open-Meteos automatische Auswahl
  const getUV = c => getJSON(API + "?" + new URLSearchParams({
    latitude: c.lat, longitude: c.lon, timezone: "auto", forecast_days: DAYS_MAX,
    current: "uv_index", hourly: "uv_index", daily: "uv_index_max"
  }));
  function mergeUV(data, uv) {
    if (!uv) return;
    const hu = new Map((uv.hourly?.time || []).map((t, i) => [t, uv.hourly.uv_index[i]]));
    const du = new Map((uv.daily?.time || []).map((t, i) => [t, uv.daily.uv_index_max[i]]));
    data.hours.forEach(h => { if (h) h.uv = hu.get(h.t) ?? null; });
    data.days.forEach(d => { d.uv = du.get(d.key) ?? null; });
    data.uvNow = uv.current?.uv_index ?? null;
  }
  // Stufen wie beim Bundesamt für Strahlenschutz / WHO
  function uvLevel(v) {
    const u = Math.round(v);
    return u <= 2 ? { t: "niedrig", c: "#3fa34d", tip: "Kein Sonnenschutz nötig." }
      : u <= 5 ? { t: "mäßig", c: "#e6b800", tip: "Mittags Sonnenschutz empfohlen: Sonnencreme, Sonnenbrille." }
      : u <= 7 ? { t: "hoch", c: "#f08a24", tip: "Sonnenschutz nötig: Sonnencreme, Hut, mittags Schatten suchen." }
      : u <= 10 ? { t: "sehr hoch", c: "#d7301f", tip: "Mittags möglichst drinnen oder im Schatten bleiben." }
      : { t: "extrem", c: "#8e3fb0", tip: "Mittags nicht in die Sonne – Haut verbrennt in wenigen Minuten." };
  }
  const uvBadge = (v, long) => v == null ? "" : `<span class="uv" style="--uv:${uvLevel(v).c}">UV ${Math.round(v)}${long ? " · " + uvLevel(v).t : ""}</span>`;

  const getEnsemble = c => getJSON(ENS + "?" + new URLSearchParams({
    latitude: c.lat, longitude: c.lon, timezone: "auto", forecast_days: DAYS_MAX,
    models: ENS_MODELS.map(m => m.id).join(","),
    hourly: "precipitation",
    daily: "precipitation_sum,temperature_2m_max,temperature_2m_min"
  }));

  // ---------- Daten zusammenführen ----------
  // Werte eines Modells holen (Open-Meteo hängt den Modellnamen an: temperature_2m_icon_seamless)
  const series = (block, v, m) => block[v + "_" + m.id] || [];

  function combine(raw, city, L) {
    const H = raw.hourly, D = raw.daily;
    const W = MODELS.map(m => m.eu && !inEurope(city) ? 1 : m.weight);
    // Selbst gelernt: eigene Gewichte für Temperatur (WT) und Regen (WR) und eine Korrektur je Modell
    const WT = L ? L.tw : W, WR = L ? L.rw : W;
    const TB = L ? L.tb : MODELS.map(() => 0), HB = L ? L.hb : TB, LB = L ? L.lb : TB;
    const nowKey = (raw.current?.time || "").slice(0, 13);
    const start = Math.max(0, H.time.findIndex(t => t.slice(0, 13) >= nowKey));
    const isDay = series(H, "is_day", MODELS[0]).length ? series(H, "is_day", MODELS[0]) : H.is_day || [];

    const hours = H.time.map((t, i) => {
      const per = MODELS.map((m, mi) => ({
        temp: series(H, "temperature_2m", m)[i],
        rain: series(H, "precipitation", m)[i],
        code: series(H, "weather_code", m)[i], w: WR[mi], wt: WT[mi], tb: TB[mi]
      }));
      const ok = per.filter(x => x.temp != null);
      if (!ok.length) return null;
      const temps = ok.map(x => x.temp - x.tb), rains = ok.map(x => x.rain || 0), ws = ok.map(x => x.wt), wr = ok.map(x => x.w);
      const v = vote(ok.filter(x => x.code != null));
      return {
        t, per, n: ok.length,
        temp: wmedian(temps, ws), min: Math.min(...temps), max: Math.max(...temps),
        rain: wmedian(rains, wr), rainMin: Math.min(...rains), rainMax: Math.max(...rains),
        wet: rains.filter(x => x >= RAIN_HOUR).length,
        k: v.k, code: v.code, night: isDay[i] === 0, prob: null
      };
    });

    const days = D.time.map((t, i) => {
      const per = MODELS.map((m, mi) => ({
        lo: series(D, "temperature_2m_min", m)[i],
        hi: series(D, "temperature_2m_max", m)[i],
        rain: series(D, "precipitation_sum", m)[i],
        code: series(D, "weather_code", m)[i],
        wind: series(D, "wind_speed_10m_max", m)[i],
        sun: series(D, "sunshine_duration", m)[i], w: WT[mi], wr: WR[mi], hb: HB[mi], lb: LB[mi]
      }));
      const ok = per.filter(x => x.hi != null && x.lo != null);
      if (!ok.length) return null;
      const ws = ok.map(x => x.w), his = ok.map(x => x.hi - x.hb), los = ok.map(x => x.lo - x.lb), rains = ok.map(x => x.rain || 0), wr = ok.map(x => x.wr);
      const v = vote(ok.filter(x => x.code != null));
      const [y, mo, d] = t.split("-").map(Number);
      const winds = ok.filter(x => x.wind != null), suns = ok.filter(x => x.sun != null);
      return {
        key: t, date: new Date(y, mo - 1, d), per, n: ok.length,
        hi: wmedian(his, ws), lo: wmedian(los, ws),
        hiMin: Math.min(...his), hiMax: Math.max(...his), loMin: Math.min(...los), loMax: Math.max(...los),
        rain: wmedian(rains, wr), rainMax: Math.max(...rains), wet: rains.filter(x => x >= RAIN_DAY).length,
        wind: winds.length ? wmedian(winds.map(x => x.wind), winds.map(x => x.w)) : null,
        sun: suns.length ? wmedian(suns.map(x => x.sun), suns.map(x => x.w)) : null,
        spread: Math.max(Math.max(...his) - Math.min(...his), Math.max(...los) - Math.min(...los)),
        k: v.k, code: v.code, ens: null
      };
    }).filter(Boolean);
    days.forEach(setAgree);

    return { now: raw.current || {}, hours, start, days, weights: WT, learned: L || null, ens: null };
  }

  // Einigkeit: bei 3+ Modellen aus deren Spanne, sonst aus den Ensembles
  function setAgree(d) {
    d.agree = d.n >= 3 ? agree(d.spread)
      : d.ens ? agreeEns(d.ens.hi90 - d.ens.hi10)
      : { t: "unklar", n: 0 };
    d.agreeFrom = d.n >= 3 ? "models" : d.ens ? "ens" : "none";
  }

  // Alle Läufe einer Größe einsammeln, z. B. precipitation_member07_ecmwf_ifs025_ensemble
  function members(block, v) {
    return Object.keys(block).filter(k =>
      k.startsWith(v + "_member") || ENS_MODELS.some(m => k === v + "_" + m.key)).map(k => block[k]);
  }

  function mergeEnsemble(data, raw) {
    const hourIdx = new Map(raw.hourly.time.map((t, i) => [t, i]));
    const hp = members(raw.hourly, "precipitation");
    data.hours.forEach(h => {
      if (!h) return;
      const i = hourIdx.get(h.t);
      if (i == null) return;
      const v = hp.map(s => s[i]).filter(x => x != null);
      if (v.length >= 10) { h.prob = r(v.filter(x => x >= RAIN_HOUR).length / v.length * 100); h.runs = v.length; }
    });
    const dayIdx = new Map(raw.daily.time.map((t, i) => [t, i]));
    const dp = members(raw.daily, "precipitation_sum"), dh = members(raw.daily, "temperature_2m_max"), dl = members(raw.daily, "temperature_2m_min");
    data.days.forEach(d => {
      const i = dayIdx.get(d.key);
      if (i == null) return;
      const p = dp.map(s => s[i]).filter(x => x != null), hi = dh.map(s => s[i]).filter(x => x != null), lo = dl.map(s => s[i]).filter(x => x != null);
      if (p.length < 10 || hi.length < 10) return;
      d.ens = {
        runs: p.length,
        prob: r(p.filter(x => x >= RAIN_DAY).length / p.length * 100),
        rain50: pct(p, .5), rain90: pct(p, .9),
        hi10: pct(hi, .1), hi50: pct(hi, .5), hi90: pct(hi, .9),
        lo10: pct(lo, .1), lo50: pct(lo, .5), lo90: pct(lo, .9)
      };
      // Wo kaum noch normale Modelle rechnen, wird ein gewichteter Durchschnitt aus
      // diesen Modellen und den Ensembles (die zusammen doppelt zählen) gebildet
      if (d.n < 3) {
        const ok = d.per.filter(x => x.hi != null && x.lo != null), EW = 2;
        const avg = (f, e) => (ok.reduce((s, x) => s + f(x) * x.w, 0) + e * EW) / (ok.reduce((s, x) => s + x.w, 0) + EW);
        d.hi = avg(x => x.hi, d.ens.hi50);
        d.lo = avg(x => x.lo, d.ens.lo50);
        d.rain = avg(x => x.rain || 0, d.ens.rain50);
      }
      setAgree(d);
    });
    data.ens = { runs: Math.max(0, ...data.days.map(d => d.ens?.runs || 0)) };
  }

  // ---------- Farbe nach Temperatur ----------
  // -20° dunkelblau · 0° fast weiß · 10° gelb · 20° orange · 30° rot · 40° dunkelrot
  const TSTOPS = [[-20, [58, 42, 140]], [-10, [47, 95, 208]], [-5, [90, 156, 240]], [0, [214, 234, 255]], [5, [247, 240, 184]],
    [10, [255, 224, 102]], [15, [255, 194, 58]], [20, [255, 154, 46]], [25, [248, 107, 42]], [30, [224, 48, 42]], [35, [163, 18, 42]], [40, [107, 15, 58]]];
  function tcol(t) {
    if (t <= TSTOPS[0][0]) return `rgb(${TSTOPS[0][1]})`;
    for (let i = 1; i < TSTOPS.length; i++) {
      const [t1, c1] = TSTOPS[i], [t0, c0] = TSTOPS[i - 1];
      if (t <= t1) { const f = (t - t0) / (t1 - t0); return `rgb(${c0.map((v, j) => Math.round(v + (c1[j] - v) * f))})`; }
    }
    return `rgb(${TSTOPS[TSTOPS.length - 1][1]})`;
  }
  // Farbverlauf für einen Balken von lo bis hi
  function tgrad(lo, hi) {
    if (hi - lo < 0.5) return tcol((lo + hi) / 2);
    const n = Math.min(12, Math.max(2, Math.ceil((hi - lo) / 2.5)));
    return `linear-gradient(90deg, ${[...Array(n + 1)].map((_, i) => `${tcol(lo + (hi - lo) * i / n)} ${(i / n * 100).toFixed(0)}%`).join(", ")})`;
  }
  // Temperaturzahl lesbar einfärben (sehr helle Farben auf hellem Grund abdunkeln)
  const tink = t => t > -3 && t < 13 ? `color-mix(in srgb, ${tcol(t)} 55%, #6b5a1e)` : tcol(t);

  // ---------- Texte ----------
  const rainWord = mm => mm < 0.1 ? "trocken" : mm < 1 ? "kaum Regen" : mm < 5 ? `etwas Regen (etwa ${num(mm)} mm)` : mm < 15 ? `viel Regen (etwa ${r(mm)} mm)` : `sehr viel Regen (etwa ${r(mm)} mm)`;
  function dayText(x) {
    const s = [label(x.code, true) + ", " + r(x.lo) + " bis " + r(x.hi) + " Grad"];
    const rk = kind(x.code);
    if (rk !== "snow") s.push(rainWord(x.rain || 0));
    else s.push((x.rain || 0) >= 1 ? `Schnee oder Schneeregen, etwa ${num(x.rain)} mm` : "nur wenig Schnee");
    if (x.sun != null) { const h = x.sun / 3600; s.push(h >= 6 ? `viel Sonne (${r(h)} Std.)` : h >= 2 ? `zeitweise Sonne (${r(h)} Std.)` : h >= 0.5 ? "kaum Sonne" : "keine Sonne"); }
    if (x.wind != null) s.push(x.wind >= 50 ? `stürmisch (bis ${r(x.wind)} km/h)` : x.wind >= 35 ? `sehr windig (bis ${r(x.wind)} km/h)` : x.wind >= 22 ? "windig" : "wenig Wind");
    return s.join(", ") + ".";
  }

  function rainSentence(d) {
    if (d.ens) {
      const p = d.ens.prob, how = p >= 80 ? "sehr wahrscheinlich" : p >= 55 ? "wahrscheinlich" : p >= 30 ? "möglich" : p >= 10 ? "eher unwahrscheinlich" : "sehr unwahrscheinlich";
      return `Regen ist <b>${how}</b>: ${p} % Regenwahrscheinlichkeit (${d.ens.runs} Ensemble-Läufe)` +
        (p >= 30 ? `, meist bis etwa ${num(Math.max(d.ens.rain50, 0.1))} mm, im ungünstigen Fall ${num(d.ens.rain90)} mm.` : ".");
    }
    return d.wet === 0 ? "Regen erwartet keins der Modelle." : `${d.wet} von ${d.n} Modellen sagen Regen, meist um ${num(d.rain)} mm.`;
  }

  function verdict(d) {
    const range = `Höchstwerte zwischen ${r(d.hiMin)}° und ${r(d.hiMax)}°`;
    const t = d.agreeFrom === "ens"
      ? `So weit voraus rechnen nur noch ${d.n === 1 ? "ein Modell" : d.n + " Modelle"}. Die Ensembles sehen Höchstwerte zwischen ${r(d.ens.hi10)}° und ${r(d.ens.hi90)}° – Einigkeit <b>${d.agree.t}</b>.`
      : d.agree.n === 3 ? `Die Modelle sind sich <b>sehr einig</b>: ${range}. Darauf kannst du dich ziemlich verlassen.`
      : d.agree.n === 2 ? `Die Modelle sind sich <b>ungefähr einig</b>: ${range}. Am wahrscheinlichsten sind etwa ${r(d.hi)}°.`
      : d.agree.n === 1 ? `Die Modelle sind sich <b>uneinig</b>: ${range}. Die ${r(d.hi)}° sind nur eine grobe Schätzung – schau später noch mal rein.`
      : "Für diesen Tag gibt es zu wenige Daten für eine sichere Aussage.";
    return t + " " + rainSentence(d);
  }

  // ---------- Anzeige ----------
  let data = null, sel = 0, focusModel = -1, city = null;

  function renderCities() {
    $("cities").innerHTML = cities.map((c, i) =>
      `<div class="chip${i === cur ? " on" : ""}"><button type="button" class="n" data-i="${i}" aria-pressed="${i === cur}">${esc(c.name)}</button></div>`).join("");
    $("cities").hidden = cities.length < 2;
    $("places").innerHTML = cities.map((c, i) =>
      `<li class="${i === cur ? "on" : ""}"><button type="button" class="pn" data-i="${i}" aria-pressed="${i === cur}">` +
      (c.gps ? `<svg class="pin" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-7.3 7-12.5A7 7 0 0 0 5 9.5C5 14.7 12 22 12 22z"/><circle cx="12" cy="9.5" r="2.5"/></svg>` : "") +
      `${esc(c.name)}${i === cur ? " <small>ausgewählt</small>" : ""}</button>` +
      (cities.length > 1 ? `<button type="button" class="x" data-del="${i}" aria-label="${esc(c.name)} entfernen">×</button>` : "") + `</li>`).join("");
  }

  // Ruhiger Himmel (Shader) hinter dem oberen Teil der Startseite
  function placeSky(h, night) {
    const root = document.documentElement, cv = $("skyfx");
    if (!window.Sky || root.dataset.look !== "ruhig") { delete root.dataset.sky; return; }
    const i = data.hours.indexOf(h), nb = [data.hours[i - 1], data.hours[i + 1]].filter(Boolean);
    const dusk = nb.some(x => x.night !== h.night);
    const s = window.Sky.set(cv, h.k, night, dusk);
    root.style.setProperty("--sky-ink", s.ink);
    root.dataset.sky = s.dark ? "dark" : "light";
  }
  function sizeSky() {
    const hero = document.querySelector(".hero"), cv = $("skyfx");
    if (!hero || !cv || hero.offsetParent === null) return;
    cv.style.height = Math.round(hero.getBoundingClientRect().bottom + window.scrollY + 200) + "px";
    if (window.Sky) window.Sky.refresh();
  }
  window.addEventListener("resize", sizeSky);
  if (document.fonts) document.fonts.ready.then(sizeSky);

  function renderNow() {
    const { now, hours, start, days } = data, h = hours[start] || hours.find(Boolean), d0 = days[0];
    const night = now.is_day === 0 || (now.is_day == null && h.night);
    $("sky").innerHTML = scene(h.k, night);
    placeSky(h, night);
    $("city").innerHTML = (city.gps ? `<svg class="pin" viewBox="0 0 24 24" aria-label="Dein Standort"><path d="M12 22s7-7.3 7-12.5A7 7 0 0 0 5 9.5C5 14.7 12 22 12 22z"/><circle cx="12" cy="9.5" r="2.5"/></svg>` : "") + esc(city.name);
    $("temp").textContent = r(h.temp) + "°";
    $("cond").textContent = label(h.code, !night) + (now.apparent_temperature != null ? " · gefühlt " + r(now.apparent_temperature) + "°" : "");
    const a = agree(h.max - h.min);
    $("meta").innerHTML = [
      `Höchst ${r(d0.hi)}° / Tiefst ${r(d0.lo)}°`,
      `Einigkeit ${a.t} <span class="dots">${dots(a.n)}</span>`,
      d0.ens ? `Regen heute ${d0.ens.prob} %` : `Regen: ${d0.wet}/${d0.n} Modelle`,
      now.wind_speed_10m != null ? `Wind ${r(now.wind_speed_10m)} km/h` : "",
      data.uvNow != null ? `UV-Index ${uvBadge(data.uvNow, true)}` : "",
      now.relative_humidity_2m != null ? `Luftfeuchte ${r(now.relative_humidity_2m)} %` : ""
    ].filter(Boolean).map(s => `<span>${s}</span>`).join("");
    const DROP = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c3.5 4.6 6 8.1 6 11a6 6 0 0 1-12 0c0-2.9 2.5-6.4 6-11z"/></svg>`;
    const SUN = `<svg class="ic sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>`;
    const WIND = `<svg class="ic wind" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/></svg>`;
    $("report").innerHTML = days.slice(0, 3).map((d, i) => {
      const prob = d.ens ? d.ens.prob : null, mm = d.rain || 0, sunH = d.sun != null ? d.sun / 3600 : null;
      return `<button type="button" class="rc" data-goday="${i}" aria-label="${dayName(d, i)}: ${esc(dayText({ code: d.code, lo: d.lo, hi: d.hi, rain: d.rain, sun: d.sun, wind: d.wind }))}">` +
        `<span class="rd">${i < 2 ? dayName(d, i) : WDL[d.date.getDay()]}</span>${icon(d.k, false)}<span class="rl">${esc(label(d.code, true))}</span>` +
        `<span class="rt"><b style="color:${tink(d.hi)}">${r(d.hi)}°</b><span style="color:${tink(d.lo)}">${r(d.lo)}°</span></span>` +
        `<span class="rbar" style="background:${tgrad(d.lo, d.hi)}"></span>` +
        `<span class="rr${(prob ?? (mm >= 0.1 ? 50 : 0)) >= 50 ? " wet" : ""}">${DROP}<b>${prob != null ? prob + " %" : d.wet + "/" + d.n}</b></span>` +
        `<small>${mm >= 0.1 ? "etwa " + num(mm) + " mm" : "trocken"}</small>` +
        `<span class="rx">${sunH != null ? `<span>${SUN}${num(sunH, 0)} Std.</span>` : ""}${d.wind != null ? `<span>${WIND}${r(d.wind)} km/h</span>` : ""}</span>${d.uv != null ? `<span class="ruv">${uvBadge(d.uv, true)}</span>` : ""}</button>`;
    }).join("");
    sizeSky();
  }

  function renderHours() {
    const { hours, start } = data;
    $("hours").innerHTML = hours.slice(start, start + 24).filter(Boolean).map((x, j) => {
      const rain = x.prob != null ? (x.prob >= 10 ? `<span class="p" title="Regenwahrscheinlichkeit aus ${x.runs} Ensemble-Läufen">${x.prob} %</span>` : "")
        : x.wet ? `<span class="p" title="${x.wet} von ${x.n} Modellen sagen Regen">${x.wet}/${x.n} Regen</span>` : "";
      return `<div class="h"><small>${j ? +x.t.slice(11, 13) + " Uhr" : "Jetzt"}</small>${icon(x.k, x.night)}<b>${r(x.temp)}°</b>` +
        `<span class="sp" title="Spanne der Modelle">${r(x.min)}–${r(x.max)}°</span>${rain}${x.uv != null && x.uv >= 0.5 ? uvBadge(x.uv) : ""}</div>`;
    }).join("");
  }

  function renderDays() {
    $("span7").setAttribute("aria-pressed", span === 7);
    $("span14").setAttribute("aria-pressed", span === 14);
    $("days").innerHTML = daysHTML(span, sel);
  }
  function daysHTML(n, selI) {
    const days = data.days.slice(0, n);
    const lowAll = days.map(d => Math.min(d.loMin, d.ens ? d.ens.lo10 : d.loMin));
    const highAll = days.map(d => Math.max(d.hiMax, d.ens ? d.ens.hi90 : d.hiMax));
    const mn = Math.min(...lowAll), mx = Math.max(...highAll), sp = Math.max(1, mx - mn);
    const P = v => ((v - mn) / sp * 100).toFixed(1);
    return days.map((d, i) => {
      const rain = d.ens ? (d.ens.prob >= 20 ? `<span class="rain">${d.ens.prob} % Regen</span>` : "")
        : d.wet ? `<span class="rain">${d.wet}/${d.n} Regen</span>` : "";
      return `<button type="button" class="d${i >= 7 ? " far" : ""}" data-day="${i}" aria-pressed="${i === selI}">` +
        `<span class="dn">${dayShort(d, i)}<span class="ag">Einigkeit ${d.agree.t}</span>${rain}${d.uv != null && d.uv >= 3 ? `<span class="duv">${uvBadge(d.uv, true)}</span>` : ""}</span>` +
        `${icon(d.k, false)}<span class="lo">${r(d.lo)}°</span>` +
        `<span class="track"><i class="band" style="left:${P(lowAll[i])}%;right:${100 - P(highAll[i])}%"></i>` +
        `<i class="core" style="left:${P(d.lo)}%;right:${100 - P(d.hi)}%;background:${tgrad(d.lo, d.hi)}"></i></span>` +
        `<span class="hi">${r(d.hi)}°</span></button>`;
    }).join("");
  }

  function renderModels() {
    const d = data.days[sel];
    if (!d) return;
    $("mtitle").textContent = (sel < 2 ? dayName(d, sel) : WDL[d.date.getDay()] + ", " + d.date.getDate() + ".") + ": Was die Modelle sagen";
    const lows = [d.loMin, d.lo], highs = [d.hiMax, d.hi];
    if (d.ens) { lows.push(d.ens.lo10); highs.push(d.ens.hi90); }
    const mn = Math.min(...lows) - 1, mx = Math.max(...highs) + 1, sp = mx - mn;
    const P = v => ((v - mn) / sp * 100).toFixed(1);
    const bar = x => `<span class="lo">${r(x.lo)}°</span><span class="track"><i class="core" style="left:${P(x.lo)}%;right:${100 - P(x.hi)}%;background:${tgrad(x.lo, x.hi)}"></i></span><span class="hi">${r(x.hi)}°</span>`;
    const mm = v => (v || 0) >= 0.05 ? num(v) + " mm" : "trocken";
    let html = `<div class="m cons"><span class="mn"><b>Gemeinsame Vorhersage</b><small>gewichtet aus ${d.n} Modell${d.n === 1 ? "" : "en"}</small></span>` +
      `${icon(d.k, false)}${bar(d)}<span class="mm">${mm(d.rain)}</span></div>`;
    html += MODELS.map((m, i) => {
      const x = d.per[i], w = data.weights[i];
      const name = `<span class="mn"><b>${esc(m.name)}${w > 1 ? ` <em>×${num(w)}</em>` : ""}</b><small>${esc(m.org)}</small>` +
        `<button type="button" class="more" data-open="${i}">Vorhersage ansehen ›</button></span>`;
      return x.hi == null
        ? `<div class="m none">${name}<span class="nd">Rechnet nicht so weit voraus</span></div>`
        : `<div class="m${i === focusModel ? " hot" : ""}" data-m="${i}" tabindex="0" aria-label="${esc(m.name)} in der Kurve hervorheben">${name}${icon(kind(x.code), false)}${bar(x)}<span class="mm">${mm(x.rain)}</span></div>`;
    }).join("");
    if (d.ens) html += `<div class="m ensrow"><span class="mn"><b>Ensembles</b><small>${d.ens.runs} Läufe von ICON, ECMWF und GFS</small></span>` +
      `<span></span><span class="lo">${r(d.ens.lo50)}°</span><span class="track"><i class="band" style="left:${P(d.ens.lo10)}%;right:${100 - P(d.ens.hi90)}%"></i><i class="core" style="left:${P(d.ens.lo50)}%;right:${100 - P(d.ens.hi50)}%;background:${tgrad(d.ens.lo50, d.ens.hi50)}"></i></span>` +
      `<span class="hi">${r(d.ens.hi50)}°</span><span class="mm">${d.ens.prob} %</span></div>`;
    $("models").innerHTML = html;
    $("verdict").innerHTML = verdict(d) + (d.uv != null ? ` UV-Index bis ${uvBadge(d.uv, true)} – ${uvLevel(d.uv).tip}` : "");
  }

  // ---------- Kurven (Temperatur oder Regen), 48 Stunden ----------
  // o: andere Kurve, z. B. auf der Startseite ({ svg, mode, out, cur })
  function drawChart(o) {
    const main = !o;
    o = o || { svg: $("chart"), mode: chartMode, out: $("readout"), cur: "cursor" };
    const svg = o.svg, cm = o.mode, fm = main ? focusModel : -1;
    if (!data || (!main && !svg.clientWidth)) return;
    if (main) {
      $("tabTemp").setAttribute("aria-pressed", chartMode === "temp");
      $("tabRain").setAttribute("aria-pressed", chartMode === "rain");
      $("keyTemp").hidden = chartMode !== "temp";
      $("keyRain").hidden = chartMode !== "rain";
    }
    const W = svg.clientWidth || 600, Hh = (cm === "rain" ? 270 : 240) - (main ? 0 : 40);
    const pad = { l: 38, r: 10, t: 14, b: 28 };
    const hs = data.hours.slice(data.start, data.start + 48).filter(Boolean);
    if (hs.length < 2) return;
    const X = i => pad.l + i / (hs.length - 1) * (W - pad.l - pad.r);
    const rainMode = cm === "rain";
    // Regen: oben die Mengen (mm), unten ein Streifen mit der Wahrscheinlichkeit
    const probH = rainMode ? 46 : 0, plotB = Hh - pad.b - (rainMode ? probH + 12 : 0);
    const val = rainMode ? (p => p.rain) : (p => p.temp);
    const all = hs.flatMap(h => h.per.map(val).filter(v => v != null));
    const lo = rainMode ? 0 : Math.floor(Math.min(...all)) - 1;
    const hi = rainMode ? Math.max(1, Math.ceil(Math.max(...all) * 2) / 2) : Math.ceil(Math.max(...all)) + 1;
    const Y = v => pad.t + (hi - v) / (hi - lo) * (plotB - pad.t);
    const step = rainMode ? (hi > 4 ? 2 : hi > 2 ? 1 : 0.5) : (hi - lo > 12 ? 4 : 2);
    const unit = rainMode ? " mm" : "°";
    let s = "";
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step)
      s += `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${pad.l - 6}" y="${Y(v) + 4}" text-anchor="end">${num(v)}${rainMode ? "" : "°"}</text>`;
    hs.forEach((h, i) => {
      const hr = +h.t.slice(11, 13);
      if (hr === 0) {
        const dt = new Date(h.t.slice(0, 10) + "T12:00");
        s += `<line class="midnight" x1="${X(i)}" x2="${X(i)}" y1="${pad.t}" y2="${Hh - pad.b}"/>`;
        if (X(i) < W - 28) s += `<text class="ax day" x="${X(i) + 4}" y="${pad.t + 10}">${WD[dt.getDay()]}</text>`;
      }
      if (hr % (W < 520 ? 12 : 6) === 0 && X(i) > pad.l + 20 && X(i) < W - 24)
        s += `<text class="ax" x="${X(i)}" y="${Hh - 8}" text-anchor="middle">${hr} Uhr</text>`;
    });
    const bw = Math.max(2, (W - pad.l - pad.r) / hs.length - 1.5);
    if (rainMode) {
      // Balken: gemeinsame Menge; helle Balken: höchste Menge eines Modells
      hs.forEach((h, i) => {
        if (h.rainMax > 0) s += `<rect class="rband" x="${X(i) - bw / 2}" y="${Y(h.rainMax)}" width="${bw}" height="${Y(0) - Y(h.rainMax)}"/>`;
        if (h.rain > 0) s += `<rect class="rbar" x="${X(i) - bw / 2}" y="${Y(h.rain)}" width="${bw}" height="${Y(0) - Y(h.rain)}"/>`;
      });
    } else {
      const band = hs.map((h, i) => `${X(i)},${Y(h.max)}`).join(" ") + " " + hs.map((h, i) => `${X(i)},${Y(h.min)}`).reverse().join(" ");
      s += `<polygon class="band" points="${band}"/>`;
    }
    MODELS.forEach((m, mi) => {
      const pts = hs.map((h, i) => h.per[mi][rainMode ? "rain" : "temp"] == null ? null : `${X(i)},${Y(h.per[mi][rainMode ? "rain" : "temp"])}`).filter(Boolean);
      if (pts.length > 1) s += `<polyline class="ml${mi === fm ? " hot" : ""}" points="${pts.join(" ")}"/>`;
    });
    if (!rainMode) s += `<polyline class="cons" points="${hs.map((h, i) => `${X(i)},${Y(h.temp)}`).join(" ")}"/>`;
    if (fm >= 0) {
      const last = hs.map((h, i) => [i, val(h.per[fm])]).filter(x => x[1] != null).pop();
      if (last) s += `<text class="tag" x="${Math.min(X(last[0]), W - pad.r) - 4}" y="${Math.max(pad.t + 12, Y(last[1]) - 8)}" text-anchor="end">${esc(MODELS[fm].name)}</text>`;
    }
    if (rainMode) {
      const py = plotB + 12;
      s += `<text class="ax" x="${pad.l - 6}" y="${py + probH / 2 + 4}" text-anchor="end">%</text>`;
      s += `<rect class="pbg" x="${pad.l}" y="${py}" width="${W - pad.l - pad.r}" height="${probH}" rx="4"/>`;
      hs.forEach((h, i) => {
        const p = h.prob != null ? h.prob : r(h.wet / h.n * 100);
        if (p > 0) s += `<rect class="pbar" x="${X(i) - bw / 2}" y="${py + probH - probH * p / 100}" width="${bw}" height="${probH * p / 100}" opacity="${.35 + .65 * p / 100}"/>`;
      });
      s += `<text class="ax plab" x="${pad.l + 6}" y="${py + 13}">Regenwahrscheinlichkeit</text>`;
    }
    s += `<line id="${o.cur}" class="cursor" y1="${pad.t}" y2="${Hh - pad.b}" x1="-10" x2="-10"/>`;
    svg.style.height = Hh + "px";
    svg.setAttribute("viewBox", `0 0 ${W} ${Hh}`);
    svg.innerHTML = s;
    svg.onpointermove = e => {
      const rect = svg.getBoundingClientRect(), x = (e.clientX - rect.left) / rect.width * W;
      const i = Math.max(0, Math.min(hs.length - 1, Math.round((x - pad.l) / (W - pad.l - pad.r) * (hs.length - 1))));
      const h = hs[i], dt = new Date(h.t.slice(0, 10) + "T12:00");
      const c = $(o.cur); c.setAttribute("x1", X(i)); c.setAttribute("x2", X(i));
      const f = fm >= 0 ? val(h.per[fm]) : null;
      o.out.innerHTML = `<b>${WD[dt.getDay()]}, ${+h.t.slice(11, 13)} Uhr:</b> ` + (rainMode
        ? (h.prob != null ? `Regenwahrscheinlichkeit ${h.prob} % · ` : `${h.wet} von ${h.n} Modellen Regen · `) + `gemeinsam ${num(h.rain)} mm · Modelle ${num(h.rainMin)} bis ${num(h.rainMax)} mm`
        : `gemeinsam ${num(h.temp)}° · Modelle ${num(h.min)}° bis ${num(h.max)}°`) +
        (f != null ? ` · ${esc(MODELS[fm].name)} ${num(f)}${unit}` : "");
    };
  }
  const chartObserver = new ResizeObserver(() => drawChart());
  chartObserver.observe($("chart"));

  function setFocus(i) {
    focusModel = focusModel === i ? -1 : i;
    document.querySelectorAll(".m[data-m]").forEach(el => el.classList.toggle("hot", +el.dataset.m === focusModel));
    drawChart();
  }

  // ---------- Einzelansicht eines Modells ----------
  function openModel(mi) {
    const m = MODELS[mi], w = data.weights[mi];
    const rows = data.days.map((d, i) => ({ d, i, x: d.per[mi] })).filter(o => o.x.hi != null);
    const diffs = rows.map(o => Math.abs(o.x.hi - o.d.hi));
    const avg = diffs.length ? diffs.reduce((a, b) => a + b, 0) / diffs.length : 0;
    $("dlgTitle").textContent = m.name + " – " + m.org;
    $("dlgBody").innerHTML =
      `<p>${esc(m.about)}</p>` +
      `<p class="facts"><span>Hier: <b>${rows.length} von ${data.days.length} Tagen</b></span><span>Gewicht <b>×${num(w)}</b></span>` +
      `<span>Weicht im Schnitt <b>${num(avg)}°</b> von der gemeinsamen Vorhersage ab</span></p>` +
      `<div class="mdays">` + rows.map(({ d, i, x }) => {
        const diff = x.hi - d.hi;
        return `<div class="md"><div class="mdh">${icon(kind(x.code), false)}<b>${dayShort(d, i)}</b>` +
          `<span class="mt">${r(x.lo)}° / <b>${r(x.hi)}°</b></span>` +
          `<span class="dv ${Math.abs(diff) >= 1.5 ? "big" : ""}">${Math.abs(diff) < 0.5 ? "wie gemeinsam" : (diff > 0 ? "+" : "−") + num(Math.abs(diff)) + "° zu gemeinsam"}</span></div>` +
          `<p>${esc(dayText(x))}</p></div>`;
      }).join("") + `</div>`;
    const dlg = $("dlg");
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    dlg.scrollTop = 0;
  }
  $("dlgClose").addEventListener("click", () => $("dlg").close ? $("dlg").close() : $("dlg").removeAttribute("open"));
  $("dlg").addEventListener("click", e => { if (e.target === $("dlg")) $("dlg").close(); });

  // ---------- Laden ----------
  function status(text, err) {
    $("status").textContent = text;
    $("status").className = "status" + (err ? " err" : "");
  }
  function renderAll() {
    if (sel >= Math.min(span, data.days.length)) sel = 0;
    renderNow(); renderHours(); renderDays(); renderModels(); drawChart(); renderInfo(); renderHome();
  }

  let lastLoad = 0, busy = 0, retry, loading = false, failed = false;
  let lastRaw = null, lastUV = null, lastEns = null, lastTime = "";
  async function refresh() {
    const c = cities[cur], ticket = ++busy;
    clearTimeout(retry);
    renderCities();
    loading = true;
    status(`Frage ${MODELS.length} Wettermodelle für ${c.name} ab …`);
    const ensP = getEnsemble(c).catch(() => null); // läuft parallel
    updateNowcast(c);                               // Regenradar für diesen Ort, auch parallel
    if (radar.map) radar.place();
    if (view === "check") loadCheck(c);
    try {
      const uvP = getUV(c).catch(() => null); // läuft parallel
      const raw = await getModels(c);
      if (ticket !== busy) return; // inzwischen wurde eine andere Stadt gewählt
      city = c;
      lastRaw = raw; lastUV = await uvP; lastEns = null;
      data = combine(raw, c, learnedFor(c));
      mergeUV(data, lastUV);
      renderAll();
      learnToday(c); // einmal am Tag neu lernen (läuft im Hintergrund)
      lastLoad = Date.now(); loading = false; failed = false;
      lastTime = new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
      status(`Stand: ${lastTime} Uhr · ${MODELS.length} Modelle verglichen · Ensembles laden …`);
      const ens = await ensP;
      if (ticket !== busy) return;
      lastEns = ens || null;
      if (ens) { mergeEnsemble(data, ens); renderAll(); }
      showStatus();
    } catch (e) {
      if (ticket !== busy) return;
      loading = false; failed = true;
      status(e.message === "limit"
        ? "Der Wetterdienst hat für heute zu viele Anfragen von deiner Internetadresse bekommen. Bitte später noch mal versuchen."
        : "Das Wetter konnte gerade nicht geladen werden. Prüf deine Internetverbindung – in einer Minute versuche ich es noch einmal.", true);
      retry = setTimeout(refresh, 60 * 1000);
    }
  }

  function showStatus() {
    if (!data || !lastTime) return;
    status(`Stand: ${lastTime} Uhr · ${MODELS.length} Modelle` + (data.ens ? ` und ${data.ens.runs} Ensemble-Läufe` : "") + " verglichen" +
      (data.learned ? ` · Gewichte selbst gelernt aus ${data.learned.days} Tagen` : "") + (lastEns ? "" : " · Ensembles gerade nicht erreichbar"));
  }
  // Mit neu gelernten Werten alles neu zusammenrechnen, ohne neu zu laden
  function rebuild() {
    if (!lastRaw || !city) return;
    data = combine(lastRaw, city, learnedFor(city));
    mergeUV(data, lastUV);
    if (lastEns) mergeEnsemble(data, lastEns);
    renderAll(); showStatus();
  }

  function select(i) {
    cur = i; sel = 0; focusModel = -1;
    save("wetter-auswahl", cur);
    refresh();
  }

  // Ortsname zu Koordinaten (OpenStreetMap), z. B. "HafenCity, Hamburg"
  async function placeName(c) {
    try {
      const res = await fetch("https://nominatim.openstreetmap.org/reverse?" + new URLSearchParams({ format: "jsonv2", lat: c.lat, lon: c.lon, zoom: 14, "accept-language": "de" }));
      if (!res.ok) return null;
      const a = (await res.json()).address || {};
      const town = a.city || a.town || a.village || a.municipality;
      const part = a.suburb || a.quarter || a.city_district || a.neighbourhood || a.borough;
      return part && town && part !== town ? `${part}, ${town}` : part || town || null;
    } catch { return null; }
  }
  // Früher gespeicherte "Mein Standort"-Einträge nachträglich benennen
  cities.forEach(async (c, i) => {
    if (c.name !== "Mein Standort") return;
    const n = await placeName(c);
    if (!n) return;
    c.name = n; c.gps = true; save("wetter-staedte", cities);
    renderCities();
    if (i === cur && city && city.lat === c.lat && city.lon === c.lon) { city.name = n; $("city").textContent = n; }
  });

  function addCity(c) {
    const isGps = x => x.gps || x.name === "Mein Standort";
    // Eigener Standort: nur mit dem bisherigen Standort-Eintrag zusammenlegen, nie mit einer gespeicherten Stadt
    let i = c.gps ? cities.findIndex(isGps)
      : cities.findIndex(x => !isGps(x) && Math.abs(x.lat - c.lat) < .01 && Math.abs(x.lon - c.lon) < .01);
    if (i < 0) cities.push(c), i = cities.length - 1;
    else if (c.gps) cities[i] = c;
    save("wetter-staedte", cities);
    select(i);    if (view === "einstellungen") location.hash = "jetzt";
  }

  // ---------- Regenradar (Deutscher Wetterdienst) ----------
  // Eine Kartenebene des DWD mit Radarbildern alle 5 Minuten: gemessen und 2 Stunden Vorhersage.
  const WMS = "https://maps.dwd.de/geoserver/dwd/wms";
  const RLAYER = "dwd:Niederschlagsradar";
  const RBOUNDS = [[45.6, 1.5], [56.3, 18.6]]; // Gebiet, das das Radar abdeckt (Süd-West, Nord-Ost)
  const STEP = 5 * 60000, PAST = 12, AHEAD = 24; // 1 Stunde zurück, 2 Stunden voraus
  const RAIN_MMH = 0.1;                         // ab 0,1 mm pro Stunde zählt es als Regen
  // Farben wie in der DWD-Legende (mm pro Stunde)
  const RCOL = [[0.1, "#33ffff"], [0.2, "#1accaa"], [0.4, "#019934"], [1, "#66bb22"], [2, "#99cc00"], [3, "#cccc00"],
    [5, "#ffff00"], [7.5, "#ffcc00"], [10, "#ff9900"], [15, "#ff6600"], [30, "#ff0000"], [45, "#e8004f"], [75, "#cc0099"], [100, "#6600cc"], [150, "#0000ff"]];
  const rcol = mmh => { let c = "var(--line)"; for (const [v, col] of RCOL) if (mmh >= v) c = col; return c; };
  const iso = t => new Date(t).toISOString().slice(0, 19) + ".000Z";
  const hhmm = t => new Date(t).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  const inRadar = c => c.lat > RBOUNDS[0][0] && c.lat < RBOUNDS[1][0] && c.lon > RBOUNDS[0][1] && c.lon < RBOUNDS[1][1];
  const intensity = mmh => mmh < 1 ? "leichter Regen" : mmh < 4 ? "mäßiger Regen" : mmh < 10 ? "kräftiger Regen" : "Starkregen";

  // Regenwerte für einen Ort: eine einzige Abfrage für alle Zeitpunkte
  async function radarSeries(c) {
    const now = Date.now(), from = Math.floor(now / STEP) * STEP - (PAST + 3) * STEP, to = from + (PAST + AHEAD + 6) * STEP;
    const d = 0.004;
    const p = new URLSearchParams({
      service: "WMS", version: "1.1.1", request: "GetFeatureInfo", layers: RLAYER, query_layers: RLAYER,
      info_format: "application/json", feature_count: 60, srs: "EPSG:4326",
      bbox: [c.lon - d, c.lat - d, c.lon + d, c.lat + d].join(","), width: 3, height: 3, x: 1, y: 1,
      time: iso(from) + "/" + iso(to)
    });
    const j = await getJSON(WMS + "?" + p);
    const f = (j.features || []).map(x => x.properties).filter(x => x && x.TIME);
    if (!f.length) return null;
    const ref = Math.max(...f.map(x => Date.parse(x.REFERENCE_TIME || x.TIME)));
    const pts = f.map(x => ({ t: Date.parse(x.TIME), mmh: x.RV_ANALYSIS <= -900 ? null : Math.max(0, x.RV_ANALYSIS * 12) }))
      .filter(x => x.t >= ref - PAST * STEP && x.t <= ref + AHEAD * STEP).sort((a, b) => a.t - b.t);
    if (pts.every(x => x.mmh == null)) return { ref, pts: [], nodata: true };
    return { ref, pts };
  }

  // Ein Satz: regnet es, und wann ändert sich das?
  function nowcastText(s) {
    const minutes = t => Math.max(5, Math.round((t - Date.now()) / STEP) * 5);
    const cur = s.pts.filter(x => x.t <= s.ref && x.mmh != null).pop();
    const fc = s.pts.filter(x => x.t > s.ref && x.mmh != null);
    if (!cur) return { wet: false, text: "Keine Radardaten für diesen Ort." };
    if (cur.mmh >= RAIN_MMH) {
      const stop = fc.findIndex((x, i) => x.mmh < RAIN_MMH && (!fc[i + 1] || fc[i + 1].mmh < RAIN_MMH));
      const max = Math.max(cur.mmh, ...fc.slice(0, stop < 0 ? fc.length : stop).map(x => x.mmh));
      return { wet: true, text: `Es regnet gerade (<b>${intensity(cur.mmh)}</b>). ` +
        (stop < 0 ? "Laut Radar regnet es mindestens die nächsten 2 Stunden weiter." : `Laut Radar hört es in etwa <b>${minutes(fc[stop].t)} Minuten</b> auf.`) +
        (max >= 4 ? ` Zwischendurch bis zu ${intensity(max)}.` : "") };
    }
    const start = fc.findIndex(x => x.mmh >= RAIN_MMH);
    if (start < 0) return { wet: false, text: "Gerade trocken – und laut Radar bleibt es die <b>nächsten 2 Stunden trocken</b>." };
    const max = Math.max(...fc.slice(start, start + 6).map(x => x.mmh));
    return { wet: true, text: `Gerade trocken. In etwa <b>${minutes(fc[start].t)} Minuten</b> beginnt ${intensity(max)}.` };
  }

  let rseries = null, rcity = null;
  async function updateNowcast(c) {
    const box = $("nowcast");
    if (!inRadar(c)) { rseries = null; rcity = c; box.hidden = true; renderRadarPoint(); return; }
    try {
      const s = await radarSeries(c);
      if (c !== cities[cur]) return;
      rseries = s; rcity = c;
    } catch (e) { rseries = null; rcity = c; }
    if (rseries && !rseries.nodata) {
      const n = nowcastText(rseries);
      box.innerHTML = `<span class="dot"></span><span>${n.text}</span>`;
      box.classList.toggle("wet", n.wet);
      box.hidden = false;
    } else box.hidden = true;
    renderRadarPoint();
    if (radar.map) radar.load();
  }

  function renderRadarPoint() {
    const c = rcity || cities[cur];
    $("rnowTitle").textContent = "Regen in " + c.name;
    if (!inRadar(c) || !rseries || rseries.nodata) {
      $("rnowText").innerHTML = inRadar(c) && rseries ? "Für diesen Ort gibt es gerade keine Radardaten." :
        `Das Regenradar des DWD gibt es nur für Deutschland und die Grenzgebiete – <b>${esc(c.name)}</b> liegt außerhalb. Die Karte zeigt trotzdem das Radar über Deutschland.`;
      return;
    }
    $("rnowText").innerHTML = nowcastText(rseries).text;
  }

  // Karte mit Leaflet (wird erst geladen, wenn man den Radar-Bereich öffnet)
  let leafletP = null;
  function loadLeaflet() {
    if (window.L) return Promise.resolve();
    if (!leafletP) leafletP = new Promise((res, rej) => {
      const css = document.createElement("link");
      css.rel = "stylesheet"; css.href = "vendor/leaflet/leaflet.css";
      document.head.appendChild(css);
      const js = document.createElement("script");
      js.src = "vendor/leaflet/leaflet.js"; js.onload = res; js.onerror = rej;
      document.head.appendChild(js);
    });
    return leafletP;
  }

  const radar = {
    map: null, frames: [], idx: 0, timer: null, marker: null, ref: 0, loadedAt: 0,
    async show() {
      try { await loadLeaflet(); } catch (e) { $("radarTime").textContent = "Die Karte konnte nicht geladen werden."; return; }
      if (!this.map) this.init();
      this.map.invalidateSize();
      this.place();
      if (Date.now() - this.loadedAt > 5 * 60000) this.load();
    },
    init() {
      this.map = L.map("map", { zoomControl: true, attributionControl: true, minZoom: 4, maxZoom: 11 });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 11, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · Radar © <a href="https://www.dwd.de/">DWD</a>'
      }).addTo(this.map);
      this.map.fitBounds([[47.2, 5.8], [55.1, 15.1]]);
      $("rslider").addEventListener("input", e => { this.stop(); this.go(+e.target.value); });
      $("rplay").addEventListener("click", () => this.timer ? this.stop() : this.play());
    },
    place() {
      const c = cities[cur];
      if (this.marker) this.marker.remove();
      this.marker = L.circleMarker([c.lat, c.lon], { radius: 7, color: "#fff", weight: 3, fillColor: "#e8590c", fillOpacity: 1 }).addTo(this.map).bindTooltip(c.name);
      if (inRadar(c)) this.map.setView([c.lat, c.lon], Math.max(this.map.getZoom(), 7));
      else this.map.fitBounds([[47.2, 5.8], [55.1, 15.1]]);
    },
    async load() {
      // Zeitpunkt der letzten Messung: aus der Ortsabfrage, sonst Mitte Deutschlands
      let ref = rseries && rseries.ref;
      if (!ref) { try { ref = (await radarSeries({ lat: 51, lon: 10 }))?.ref; } catch (e) {} }
      if (!ref) { $("radarTime").textContent = "Radar gerade nicht erreichbar."; return; }
      if (ref === this.ref && this.frames.length) return;
      this.ref = ref; this.loadedAt = Date.now();
      this.frames.forEach(f => f.layer.remove());
      const sw = L.CRS.EPSG3857.project(L.latLng(RBOUNDS[0])), ne = L.CRS.EPSG3857.project(L.latLng(RBOUNDS[1]));
      const w = 900, h = Math.round(w * (ne.y - sw.y) / (ne.x - sw.x));
      this.frames = [];
      for (let k = -PAST; k <= AHEAD; k++) {
        const t = ref + k * STEP;
        const url = WMS + "?" + new URLSearchParams({
          service: "WMS", version: "1.1.1", request: "GetMap", layers: RLAYER, styles: "", format: "image/png", transparent: "true",
          srs: "EPSG:3857", bbox: [sw.x, sw.y, ne.x, ne.y].join(","), width: w, height: h, time: iso(t)
        });
        const layer = L.imageOverlay(url, RBOUNDS, { opacity: 0, interactive: false, className: "rframe" }).addTo(this.map);
        this.frames.push({ t, layer });
      }
      $("rslider").max = this.frames.length - 1;
      $("radarTime").textContent = "Letzte Messung: " + hhmm(ref) + " Uhr";
      this.go(PAST);
    },
    go(i) {
      if (!this.frames.length) return;
      this.frames[this.idx]?.layer.setOpacity(0);
      this.idx = i;
      const f = this.frames[i];
      f.layer.setOpacity(.8);
      $("rslider").value = i;
      const diff = Math.round((f.t - this.ref) / 60000);
      $("rlabel").textContent = hhmm(f.t) + " Uhr · " + (diff === 0 ? "jetzt" : diff < 0 ? `vor ${-diff} Min.` : `in ${diff} Min.`);
      $("rlabel").classList.toggle("fc", diff > 0);
    },
    play() {
      if (!this.frames.length) return;
      $("rplay").textContent = "❚❚"; $("rplay").setAttribute("aria-label", "Anhalten");
      const tick = () => {
        const next = this.idx >= this.frames.length - 1 ? 0 : this.idx + 1;
        this.go(next);
        this.timer = setTimeout(tick, next === this.frames.length - 1 ? 1500 : 350);
      };
      tick();
    },
    stop() {
      clearTimeout(this.timer); this.timer = null;
      $("rplay").textContent = "▶"; $("rplay").setAttribute("aria-label", "Abspielen");
    }
  };

  // ---------- Info: Liste der Modelle ----------
  function renderInfo() {
    $("mlist").innerHTML = MODELS.map((m, i) =>
      `<div><b>${esc(m.name)}</b>${data && data.weights[i] > 1 ? ` <em class="w">×${num(data.weights[i])}</em>` : ""}<small>${esc(m.org)}</small>` +
      `<p>${esc(m.about)}</p><button type="button" class="more" data-open="${i}">Vorhersage ansehen ›</button></div>`).join("");
  }
  $("mlist").addEventListener("click", e => { const o = e.target.closest("[data-open]"); if (o && data) openModel(+o.dataset.open); });

  // ---------- Check: Wie genau waren die Modelle? ----------
  // 1. Nächste Wetterstation finden und nur deren Messwerte nehmen (Bright Sky / DWD)
  // 2. Alte Vorhersagen genau für die Koordinaten dieser Station holen (Open-Meteo "Previous Runs")
  // 3. Für den gewählten Zeitraum (ganze, abgeschlossene Tage) vergleichen
  const PREV = "https://previous-runs-api.open-meteo.com/v1/forecast";
  const OBS = "https://api.brightsky.dev/weather";
  // Verglichen wird immer die Vorhersage vom Vortag
  const LEADS = [1], PERIODS = [1, 3, 7, 14], VDAYS = 45, RAIN_DAY_V = 0.5; // 45 Tage: 30 zum Lernen + 14 zum Prüfen
  const RAIN_H = 0.1, NEAR_H = 2; // ab 0,1 mm in einer Stunde zählt als Regen; ±2 Std. gilt als "knapp daneben"
  const vlead = 1;
  let vperiod = load("wetter-zeitraum", 7);
  if (!PERIODS.includes(vperiod)) vperiod = 7;
  let vres = null, vkey = "", vbusy = 0;

  const ymd = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const dm = k => { const [, m, d] = k.split("-"); return +d + "." + +m + "."; };

  let vnone = "";
  async function loadCheck(c) {
    const key = c.lat + "," + c.lon;
    if (vres && vkey === key && Date.now() - vres.at < 3600e3) return renderCheck();
    const ticket = ++vbusy;
    $("vintro").textContent = "Sucht die nächste Wetterstation …";
    clearCheck();
    const end = new Date(), start = new Date(); start.setDate(start.getDate() - VDAYS - 1);
    try {
      // 1. Messwerte und Station
      const res = await fetch(OBS + "?" + new URLSearchParams({ lat: c.lat, lon: c.lon, date: ymd(start), last_date: ymd(end), max_dist: 30000 }));
      if (!res.ok && res.status !== 404) throw new Error("obs " + res.status);
      const obs = res.ok ? await res.json() : null;
      if (ticket !== vbusy) return;
      const st = obs && pickStation(obs);
      if (!st) {
        vres = null; vnone = key;
        $("vintro").innerHTML = `Für <b>${esc(c.name)}</b> gibt es keine Wetterstation mit Messwerten in der Nähe (bis 30 km). Ohne Messwerte kann die App die Vorhersagen nicht überprüfen.`;
        return;
      }
      // 2. Alte Vorhersagen für genau diese Station
      $("vintro").innerHTML = `Station <b>${esc(st.name)}</b> gefunden. Lädt die alten Vorhersagen für genau diesen Ort …`;
      const vars = LEADS.flatMap(l => [`temperature_2m_previous_day${l}`, `precipitation_previous_day${l}`]);
      const q = { latitude: st.lat, longitude: st.lon, timezone: "auto", past_days: VDAYS + 1, forecast_days: 1,
        models: MODELS.map(m => m.id).join(","), hourly: vars.join(",") };
      if (typeof st.height === "number") q.elevation = st.height; // Temperatur auf die Höhe der Station umrechnen
      const prev = await getJSON(PREV + "?" + new URLSearchParams(q));
      if (ticket !== vbusy) return;
      vres = verifyRows(prev, st, c);
      vkey = key;
      renderCheck();
    } catch (e) {
      if (ticket !== vbusy) return;
      $("vintro").textContent = e.message === "limit"
        ? "Open-Meteo hat für heute zu viele Anfragen von deiner Internetadresse bekommen. Morgen geht es wieder."
        : "Die Daten für den Check konnten gerade nicht geladen werden. Versuch es später noch mal.";
    }
  }
  function clearCheck() { ["vtemp", "vrain"].forEach(id => $(id).innerHTML = ""); ["vhour", "vtlNames", "vtl", "vlearn"].forEach(id => $(id).innerHTML = ""); $("vseries").innerHTML = ""; }

  // Die Station, von der die meisten Messwerte stammen – und nur deren Werte
  function pickStation(obs) {
    const src = new Map((obs.sources || []).map(s => [s.id, s]));
    const stId = s => s && (s.dwd_station_id || s.wmo_station_id || s.id);
    const count = new Map();
    (obs.weather || []).forEach(w => { const id = stId(src.get(w.source_id)); if (id) count.set(id, (count.get(id) || 0) + 1); });
    if (!count.size) return null;
    const best = [...count].sort((a, b) => b[1] - a[1])[0][0];
    const s = [...src.values()].filter(x => stId(x) === best).sort((a, b) => (a.observation_type === "historical" ? -1 : 1))[0];
    const weather = obs.weather.filter(w => stId(src.get(w.source_id)) === best);
    return { name: s.station_name, lat: s.lat, lon: s.lon, height: s.height, dist: s.distance, weather };
  }

  // ---------- Selbstlernend ----------
  // Aus den letzten 30 Tagen: Wie weit lag jedes Modell daneben, und ist es typischerweise zu warm oder zu kalt?
  // Daraus: Gewichte (wer genauer war, zählt mehr; zwischen ×0,5 und ×3) und eine Korrektur je Modell.
  const LEARN_DAYS = 30, LEARN_MIN_H = 240, W_MIN = 0.5, W_MAX = 3;
  let learnOn = load("wetter-lernen", true) !== false;
  const dayShift = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  function normW(raw) {
    const ok = raw.filter(v => v != null), m = ok.length ? mean(ok) : 1;
    return raw.map(v => v == null ? 1 : Math.min(W_MAX, Math.max(W_MIN, v / m)));
  }
  function learnFrom(rows, endDay) {
    const from = dayShift(endDay, -LEARN_DAYS);
    const rs = rows.filter(r => r.d < endDay && r.d >= from);
    const byDay = new Map();
    rs.forEach(r => { const x = byDay.get(r.d) || []; x.push(r); byDay.set(r.d, x); });
    const out = { days: byDay.size, tb: [], hb: [], lb: [], tmae: [], rmae: [], n: [] };
    MODELS.forEach((m, mi) => {
      const t = rs.filter(r => r.t[mi] != null && r.o.t != null);
      out.n[mi] = t.length;
      if (t.length < LEARN_MIN_H) { out.tb[mi] = out.hb[mi] = out.lb[mi] = 0; out.tmae[mi] = out.rmae[mi] = null; return; }
      const b = mean(t.map(r => r.t[mi] - r.o.t));
      out.tb[mi] = b;
      out.tmae[mi] = mean(t.map(r => Math.abs(r.t[mi] - b - r.o.t)));
      // Höchst- und Tiefstwert je Tag getrennt, Regenmenge je Tag
      const hi = [], lo = [], rain = [];
      byDay.forEach(x => {
        const tt = x.filter(r => r.t[mi] != null && r.o.t != null);
        if (tt.length >= 20) {
          hi.push(Math.max(...tt.map(r => r.t[mi])) - Math.max(...tt.map(r => r.o.t)));
          lo.push(Math.min(...tt.map(r => r.t[mi])) - Math.min(...tt.map(r => r.o.t)));
        }
        const pp = x.filter(r => r.p[mi] != null && r.o.p != null);
        if (pp.length >= 20) rain.push(Math.abs(pp.reduce((s, r) => s + r.p[mi], 0) - pp.reduce((s, r) => s + r.o.p, 0)));
      });
      out.hb[mi] = hi.length >= 7 ? mean(hi) : b;
      out.lb[mi] = lo.length >= 7 ? mean(lo) : b;
      out.rmae[mi] = rain.length >= 7 ? mean(rain) : null;
    });
    out.ok = out.tmae.filter(v => v != null).length >= 3;
    out.tw = normW(out.tmae.map(v => v == null ? null : 1 / Math.max(0.3, v) ** 2));
    out.rw = normW(out.rmae.map(v => v == null ? null : 1 / (v + 0.5) ** 2));
    return out;
  }
  // Gelernte gemeinsame Vorhersage für eine Stunde
  function learnedCons(r, P) {
    const t = r.t.map((v, mi) => v == null ? null : [v - P.tb[mi], P.tw[mi]]).filter(Boolean);
    const p = r.p.map((v, mi) => v == null ? null : [v, P.rw[mi]]).filter(Boolean);
    return { ct: t.length >= 2 ? wmedian(t.map(x => x[0]), t.map(x => x[1])) : null, cp: p.length >= 2 ? wmedian(p.map(x => x[0]), p.map(x => x[1])) : null };
  }
  // Ehrlicher Test: jeder geprüfte Tag nutzt nur, was vor diesem Tag gelernt werden konnte
  function addLearned(v) {
    const rows = v.rows[1];
    v.days.slice(-14).forEach(day => {
      const P = learnFrom(rows, day);
      rows.filter(r => r.d === day).forEach(r => { const x = P.ok ? learnedCons(r, P) : { ct: null, cp: null }; r.ctl = x.ct; r.cpl = x.cp; });
    });
    v.learned = v.days.length ? learnFrom(rows, dayShift(v.days[v.days.length - 1], 1)) : { ok: false };
  }
  const learnKey = c => c.lat.toFixed(2) + "," + c.lon.toFixed(2);
  const todayStr = () => ymd(new Date());
  function learnedFor(c) {
    if (!learnOn) return null;
    const x = load("wetter-gelernt", {})[learnKey(c)];
    return x && x.p && x.p.ok && x.day >= dayShift(todayStr(), -3) ? x.p : null; // höchstens 3 Tage alt
  }
  let learning = null;
  function learnToday(c) {
    if (!learnOn || learning) return;
    const x = load("wetter-gelernt", {})[learnKey(c)];
    if (x && x.day === todayStr()) return; // heute schon gelernt (oder es gibt keine Station)
    const key = c.lat + "," + c.lon;
    learning = (async () => {
      await loadCheck(c);
      const v = vres && vkey === key ? vres : null;
      if (!v && vnone !== key) return; // Fehler beim Laden: beim nächsten Mal noch mal versuchen
      const L = v && v.learned.ok ? v.learned : null, rd = a => a.map(n => +n.toFixed(2));
      const all = load("wetter-gelernt", {});
      all[learnKey(c)] = { day: todayStr(), p: L && { ...L, tb: rd(L.tb), hb: rd(L.hb), lb: rd(L.lb), tmae: L.tmae.map(n => n == null ? null : +n.toFixed(2)), rmae: L.rmae.map(n => n == null ? null : +n.toFixed(2)), tw: rd(L.tw), rw: rd(L.rw) } };
      save("wetter-gelernt", all);
      if (city === c) rebuild();
    })().finally(() => { learning = null; });
  }

  // Je Stunde: Messung, Vorhersage jedes Modells und gemeinsame Vorhersage – für jede Vorlaufzeit
  function verifyRows(prev, st, c) {
    const H = prev.hourly, off = (prev.utc_offset_seconds || 0) * 1000;
    const localKey = t => new Date(t + off).toISOString().slice(0, 13); // "2026-12-16T09" in Ortszeit
    const om = new Map();
    st.weather.forEach(w => om.set(localKey(Date.parse(w.timestamp)), { t: w.temperature, p: w.precipitation }));
    const W = MODELS.map(m => m.eu && !inEurope(c) ? 1 : m.weight);
    const today = localKey(Date.now()).slice(0, 10);
    const idx = H.time.map((t, i) => [t.slice(0, 13), i]).filter(([k]) => k.slice(0, 10) < today && om.has(k)); // nur abgeschlossene Tage
    const rows = {};
    LEADS.forEach(L => {
      const T = MODELS.map(m => series(H, `temperature_2m_previous_day${L}`, m));
      const P = MODELS.map(m => series(H, `precipitation_previous_day${L}`, m));
      rows[L] = idx.map(([k, i]) => {
        const t = T.map(s => s[i]), p = P.map(s => s[i]);
        const okT = t.map((v, mi) => [v, W[mi]]).filter(x => x[0] != null);
        const okP = p.map((v, mi) => [v, W[mi]]).filter(x => x[0] != null);
        return { k, d: k.slice(0, 10), o: om.get(k), t, p,
          ct: okT.length >= 2 ? wmedian(okT.map(x => x[0]), okT.map(x => x[1])) : null,
          cp: okP.length >= 2 ? wmedian(okP.map(x => x[0]), okP.map(x => x[1])) : null };
      });
    });
    const days = [...new Set(idx.map(([k]) => k.slice(0, 10)))].sort();
    const v = { at: Date.now(), rows, days, station: st };
    addLearned(v);
    return v;
  }

  // Fehler und Trefferquote für eine Vorlaufzeit im gewählten Zeitraum
  function statsFor(L, period) {
    const days = vres.days.slice(-period), first = days[0];
    const rows = vres.rows[L].filter(r => r.d >= first);
    const who = [...MODELS.map((m, mi) => ({ name: m.name, ft: r => r.t[mi], fp: r => r.p[mi] })),
      { name: "Gemeinsam", cons: true, ft: r => r.ct, fp: r => r.cp },
      { name: "Gelernt", cons: true, ft: r => r.ctl, fp: r => r.cpl }];
    const list = who.map(w => {
      let n = 0, ae = 0, bias = 0;
      const dsum = new Map();
      rows.forEach(r => {
        const f = w.ft(r);
        if (f != null && r.o.t != null) { n++; ae += Math.abs(f - r.o.t); bias += f - r.o.t; }
        const fp = w.fp(r);
        if (fp != null && r.o.p != null) {
          const x = dsum.get(r.d) || { f: 0, o: 0, h: 0 };
          x.f += fp; x.o += r.o.p; x.h++; dsum.set(r.d, x);
        }
      });
      let ok = 0, miss = 0, fa = 0, nd = 0;
      dsum.forEach(x => {
        if (x.h < 20) return; // nur fast vollständige Tage
        nd++;
        const fr = x.f >= RAIN_DAY_V, orr = x.o >= RAIN_DAY_V;
        if (fr === orr) ok++; else if (orr) miss++; else fa++;
      });
      return { name: w.name, cons: !!w.cons, n, mae: n ? ae / n : null, bias: n ? bias / n : null, days: nd, acc: nd ? ok / nd : null, ok, miss, fa };
    });
    return { list, rows, days };
  }

  function renderCheck() {
    document.querySelectorAll("#periodBox button").forEach(b => b.setAttribute("aria-pressed", +b.dataset.period === vperiod));
    if (!vres) return;
    const c = cities[cur], st = vres.station;
    const { list, days } = statsFor(vlead, vperiod);
    const minHours = Math.min(48, vperiod * 20);
    const valid = list.filter(x => x.mae != null && x.n >= minHours);
    if (!valid.length || !days.length) {
      $("vintro").innerHTML = `Für <b>${esc(c.name)}</b> passen alte Vorhersagen und Messwerte in diesem Zeitraum nicht genug zusammen, um die Modelle fair zu vergleichen.`;
      clearCheck(); return;
    }
    const range = days.length === 1 ? dm(days[0]) : `${dm(days[0])} bis ${dm(days[days.length - 1])}`;
    // Langer Text nur mit Erklärtexten, sonst eine kurze Zeile mit Station und Zeitraum
    $("vintro").innerHTML = `<span class="long">Was die Modelle <b>jeweils am Vortag</b> vorhergesagt haben – verglichen mit dem, was die Station <b>${esc(st.name)}</b>` +
      (st.dist != null ? ` (${num(st.dist / 1000, 0)} km von ${esc(c.name)})` : "") + ` an genau diesen Tagen wirklich gemessen hat (${range}). Die Vorhersagen gelten genau für den Ort der Station.` +
      (vperiod <= 3 ? ` <span class="pr">Bei so wenigen Tagen spielt auch Glück eine Rolle.</span>` : "") + `</span>` +
      `<span class="short">Station ${esc(st.name)}${st.dist != null ? ` · ${num(st.dist / 1000, 0)} km` : ""} · ${range}</span>`;

    // Temperatur-Rangliste
    const t = valid.slice().sort((a, b) => a.mae - b.mae), tmax = Math.max(...t.map(x => x.mae));
    const bestT = t.find(x => !x.cons);
    $("vtemp").innerHTML = t.map(x => {
      const b = x.bias, tend = Math.abs(b) < 0.3 ? "trifft im Schnitt" : b > 0 ? `eher zu warm (+${num(b)}°)` : `eher zu kalt (−${num(-b)}°)`;
      return `<div class="r${x === bestT ? " best" : ""}${x.cons ? " cons" : ""}"><b>${esc(x.name)}</b>` +
        `<span class="bar"><i style="width:${(x.mae / tmax * 100).toFixed(1)}%"></i></span><span class="v">${num(x.mae)}°</span>` +
        `<small>${x === bestT ? "<em>am genauesten</em> · " : ""}${tend}</small></div>`;
    }).join("");

    // Regen-Rangliste
    const rr = list.filter(x => x.acc != null && x.days >= Math.min(5, days.length)).sort((a, b) => b.acc - a.acc || a.miss - b.miss);
    const bestR = rr.find(x => !x.cons);
    $("vrain").innerHTML = rr.length ? rr.map(x =>
      `<div class="r${x === bestR ? " best" : ""}${x.cons ? " cons" : ""}"><b>${esc(x.name)}</b>` +
      `<span class="bar"><i style="width:${(x.acc * 100).toFixed(1)}%"></i></span><span class="v">${r(x.acc * 100)}&nbsp;%</span>` +
      `<small>${x === bestR ? "<em>am genauesten</em> · " : ""}${x.ok} von ${x.days} ${x.days === 1 ? "Tag" : "Tagen"} richtig · ${x.miss}× Regen verpasst · ${x.fa}× Fehlalarm</small></div>`).join("")
      : `<p class="empty">Keine vollständigen Regendaten.</p>`;

    renderHourRain();
    drawSeries();
    drawTimeline();
    renderLearn();
  }

  // Was die App gelernt hat (letzte 30 Tage, Stand heute)
  function renderLearn() {
    $("learnBox").querySelectorAll("[data-learn]").forEach(b => b.setAttribute("aria-pressed", String((b.dataset.learn === "on") === learnOn)));
    const L = vres && vres.learned;
    if (!L || !L.ok) { $("vlearn").innerHTML = `<p class="empty">Hier gibt es noch zu wenige Tage mit Messwerten, um etwas zu lernen. Die App nutzt die festen Gewichte.</p>`; return; }
    const corr = v => Math.abs(v) < 0.15 ? "–" : (v > 0 ? "−" : "+") + num(Math.abs(v)) + "°";
    $("vlearn").innerHTML = `<p class="hint">Gelernt aus den letzten <b>${L.days} Tagen</b> an der Station ${esc(vres.station.name)}. ` +
      (learnOn ? "Die Vorhersage auf der Startseite nutzt diese Werte." : "<b>Ausgeschaltet</b> – die Vorhersage nutzt die festen Gewichte.") + `</p>` +
      `<div class="ltabwrap"><table class="ltab"><thead><tr><th>Modell</th><th>Gewicht<br>Temperatur</th><th>Korrektur<br>Höchst / Tiefst</th><th>Gewicht<br>Regen</th></tr></thead><tbody>` +
      MODELS.map((m, mi) => L.tmae[mi] == null
        ? `<tr><td>${esc(m.name)}</td><td colspan="3" class="nd">zu wenige Daten</td></tr>`
        : `<tr><td>${esc(m.name)}</td><td><span class="lw" style="--w:${(L.tw[mi] / W_MAX * 100).toFixed(0)}%"></span>×${num(L.tw[mi])}</td>` +
          `<td>${corr(L.hb[mi])} / ${corr(L.lb[mi])}</td><td><span class="lw" style="--w:${(L.rw[mi] / W_MAX * 100).toFixed(0)}%"></span>×${num(L.rw[mi])}</td></tr>`).join("") +
      `</tbody></table></div><p class="hint">Gewicht: Wer zuletzt genauer war, zählt mehr (×1 = normal). Korrektur: So viel rechnet die App auf das Modell drauf (+) oder zieht ab (−), weil es hier zuletzt meist zu kalt oder zu warm lag.</p>`;
  }
  $("learnBox").addEventListener("click", e => {
    const b = e.target.closest("[data-learn]");
    if (!b) return;
    learnOn = b.dataset.learn === "on"; save("wetter-lernen", learnOn);
    renderLearn(); rebuild();
    if (learnOn && city) learnToday(city);
  });
  $("learnBox").querySelectorAll("[data-learn]").forEach(b => b.setAttribute("aria-pressed", String((b.dataset.learn === "on") === learnOn)));

  // ---------- Regen nach Uhrzeit ----------
  const hourKey = (k, h) => new Date(Date.parse(k + ":00Z") + h * 3600e3).toISOString().slice(0, 13);
  const WHO = () => [{ name: "Gemeinsam", cons: true, fp: r => r.cp }, { name: "Gelernt", cons: true, fp: r => r.cpl }, ...MODELS.map((m, mi) => ({ name: m.name, fp: r => r.p[mi] }))];

  // Jede Stunde einordnen: Treffer, knapp daneben, verpasst, Fehlalarm (trocken/trocken zählt nicht)
  function hourStats(rows) {
    const byK = new Map(rows.map(r => [r.k, r]));
    const wet = v => v != null && v >= RAIN_H;
    const nearBy = (k, f) => { for (let h = -NEAR_H; h <= NEAR_H; h++) { const x = byK.get(hourKey(k, h)); if (x && wet(f(x))) return true; } return false; };
    return WHO().map(w => {
      let hit = 0, near = 0, miss = 0, fa = 0;
      rows.forEach(r => {
        const f = w.fp(r), o = r.o.p;
        if (f == null || o == null) return;
        const fr = wet(f), orr = wet(o);
        if (fr && orr) hit++;
        else if (orr) nearBy(r.k, w.fp) ? near++ : miss++;
        else if (fr) nearBy(r.k, x => x.o.p) ? near++ : fa++;
      });
      const n = hit + near + miss + fa;
      return { name: w.name, cons: !!w.cons, hit, near, miss, fa, n, exact: n ? hit / n : null, close: n ? (hit + near) / n : null };
    });
  }

  function renderHourRain() {
    const { rows } = statsFor(vlead, vperiod);
    const obsWet = rows.filter(r => r.o.p != null && r.o.p >= RAIN_H).length;
    const list = hourStats(rows).filter(x => x.n > 0).sort((a, b) => b.exact - a.exact || b.close - a.close);
    if (!list.length) { $("vhour").innerHTML = `<p class="empty">In diesem Zeitraum hat es nicht geregnet, und kein Modell hat Regen vorhergesagt – alle lagen richtig.</p>`; return; }
    const best = list.find(x => !x.cons);
    const pc = (a, n) => (a / n * 100).toFixed(1) + "%";
    $("vhour").innerHTML = `<p class="hsum">Gemessen: <b>${obsWet} ${obsWet === 1 ? "Stunde" : "Stunden"} mit Regen</b> in ${vperiod === 1 ? "einem Tag" : vperiod + " Tagen"}.</p>` + list.map(x =>
      `<div class="r${x === best ? " best" : ""}${x.cons ? " cons" : ""}"><b>${esc(x.name)}</b>` +
      `<span class="bar stack">${[["sh", x.hit], ["sn", x.near], ["sm", x.miss], ["sf", x.fa]].filter(a => a[1]).map(([c, a]) => `<i class="${c}" style="width:${pc(a, x.n)}"></i>`).join("")}</span>` +
      `<span class="v">${r(x.exact * 100)}&nbsp;%</span>` +
      `<small>${x === best ? "<em>am genauesten</em> · " : ""}${x.hit} Treffer · ${x.near} knapp daneben · ${x.miss} verpasst · ${x.fa} Fehlalarm – mit ±2 Std. ${r(x.close * 100)} %</small></div>`).join("");
  }

  // Zeitleiste: eine Zeile für die Messung, darunter je Modell; jedes Kästchen = 1 Stunde
  function drawTimeline() {
    const svg = $("vtl"), box = $("vtlScroll");
    if (!vres || !box.clientWidth) return;
    const { rows } = statsFor(vlead, vperiod);
    if (!rows.length) { svg.innerHTML = ""; $("vtlNames").innerHTML = ""; return; }
    const lines = [{ name: "Gemessen", obs: true, fp: r => r.o.p }, ...WHO()];
    const t0 = Date.parse(rows[0].k + ":00Z"), hours = Math.round((Date.parse(rows[rows.length - 1].k + ":00Z") - t0) / 3600e3) + 1;
    const cw = Math.max(box.clientWidth / hours, 6), W = Math.ceil(cw * hours);
    const top = 22, rh = 22, gap = 4, Hh = top + lines.length * (rh + gap) + 4;
    const X = r => (Date.parse(r.k + ":00Z") - t0) / 3600e3 * cw;
    const Y = i => top + i * (rh + gap) + (i ? 6 : 0); // Messung etwas abgesetzt
    const lvl = v => v >= 4 ? 3 : v >= 1 ? 2 : v >= RAIN_H ? 1 : 0;
    let s = "";
    // Tage und Uhrzeiten
    let lastLabelX = -99;
    for (let h = 0; h < hours; h++) {
      const k = new Date(t0 + h * 3600e3).toISOString().slice(0, 13), hh = +k.slice(11, 13), x = h * cw;
      if (hh === 0 && h) s += `<line class="midnight" x1="${x}" x2="${x}" y1="${top - 4}" y2="${Hh}"/>`;
      const label = hh === 0 ? dm(k.slice(0, 10)) : (cw * 6 >= 34 && hh % 6 === 0 ? hh + "h" : "");
      if (label && x - lastLabelX > 36 && x < W - 20) { s += `<text class="ax${hh === 0 ? " day" : ""}" x="${x + 3}" y="14">${label}</text>`; lastLabelX = x; }
    }
    // Hintergrund: wann es wirklich geregnet hat
    rows.forEach(r => { if (r.o.p != null && r.o.p >= RAIN_H) s += `<rect class="wetcol" x="${X(r)}" y="${Y(1) - 3}" width="${cw}" height="${Hh - Y(1)}"/>`; });
    lines.forEach((l, i) => {
      s += `<rect class="lane" x="0" y="${Y(i)}" width="${W}" height="${rh}" rx="4"/>`;
      rows.forEach(r => { const v = l.fp(r), q = v == null ? 0 : lvl(v); if (q) s += `<rect class="c${q}${l.obs ? " o" : ""}" x="${X(r) + .5}" y="${Y(i)}" width="${Math.max(cw - 1, 1)}" height="${rh}"/>`; });
    });
    s += `<line id="vtc" class="cursor" y1="${top - 4}" y2="${Hh}" x1="-9" x2="-9"/>`;
    svg.setAttribute("viewBox", `0 0 ${W} ${Hh}`);
    svg.style.width = W + "px"; svg.style.height = Hh + "px";
    svg.innerHTML = s;
    $("vtlNames").innerHTML = lines.map((l, i) => `<span class="${l.obs ? "o" : l.cons ? "c" : ""}" style="top:${Y(i)}px;height:${rh}px">${esc(l.name)}</span>`).join("");
    $("vtlNames").style.height = Hh + "px";
    if (box.dataset.p !== String(vperiod)) { box.scrollLeft = W; box.dataset.p = vperiod; } // neueste Stunden zuerst zeigen
    const show = e => {
      const rect = svg.getBoundingClientRect(), x = (e.clientX - rect.left) / rect.width * W;
      let best = rows[0];
      rows.forEach(r => { if (Math.abs(X(r) + cw / 2 - x) < Math.abs(X(best) + cw / 2 - x)) best = r; });
      const cx = X(best) + cw / 2;
      $("vtc").setAttribute("x1", cx); $("vtc").setAttribute("x2", cx);
      const d = new Date(best.d + "T12:00"), h = +best.k.slice(11, 13), mm = v => v == null ? "–" : v < 0.05 ? "trocken" : num(v) + " mm";
      $("vtlOut").innerHTML = `<b>${WD[d.getDay()]}, ${dm(best.d)}, ${(h + 23) % 24}–${h} Uhr: gemessen ${mm(best.o.p)}</b> · ` +
        WHO().map(w => `${esc(w.name)} ${mm(w.fp(best))}`).join(" · ");
    };
    svg.onpointermove = show; svg.onpointerdown = show;
  }

  // Messung gegen Vorhersage im gewählten Zeitraum (gewählte Vorlaufzeit)
  function drawSeries() {
    const svg = $("vseries");
    if (!vres || !svg.clientWidth) return;
    const { rows } = statsFor(vlead, vperiod);
    $("vseriesTitle").textContent = "Messung gegen Vorhersage vom Vortag";
    if (rows.length < 2) { svg.innerHTML = ""; return; }
    const W = svg.clientWidth, Hh = 240, pad = { l: 34, r: 10, t: 14, b: 28 };
    const vals = rows.flatMap(r => [r.o.t, r.ct, ...r.t]).filter(v => v != null);
    const lo = Math.floor(Math.min(...vals)) - 1, hi = Math.ceil(Math.max(...vals)) + 1;
    const t0 = Date.parse(rows[0].k + ":00"), t1 = Date.parse(rows[rows.length - 1].k + ":00");
    const X = r => pad.l + (Date.parse(r.k + ":00") - t0) / Math.max(1, t1 - t0) * (W - pad.l - pad.r);
    const Y = v => pad.t + (hi - v) / (hi - lo) * (Hh - pad.t - pad.b);
    let s = "";
    const step = hi - lo > 12 ? 4 : 2;
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step)
      s += `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${pad.l - 6}" y="${Y(v) + 4}" text-anchor="end">${v}°</text>`;
    let lastLabelX = -99;
    const few = vperiod <= 3;
    rows.forEach(r => {
      const h = +r.k.slice(11, 13), x = X(r);
      if (h === 0) s += `<line class="midnight" x1="${x}" x2="${x}" y1="${pad.t}" y2="${Hh - pad.b}"/>`;
      const label = few ? (h % 6 === 0 ? (h === 0 ? dm(r.d) : h + " Uhr") : "") : (h === 0 ? dm(r.d) : "");
      if (label && x - lastLabelX > 40 && x < W - 24) { s += `<text class="ax" x="${x + 3}" y="${Hh - 8}">${label}</text>`; lastLabelX = x; }
    });
    const path = f => {
      let d = "", pen = false;
      rows.forEach(r => { const v = f(r); if (v == null) { pen = false; return; } d += (pen ? "L" : "M") + X(r).toFixed(1) + " " + Y(v).toFixed(1); pen = true; });
      return d;
    };
    MODELS.forEach((m, mi) => s += `<path class="ml" d="${path(r => r.t[mi])}"/>`);
    s += `<path class="cons" d="${path(r => r.ct)}"/><path class="lrn" d="${path(r => r.ctl)}"/><path class="obs" d="${path(r => r.o.t)}"/>`;
    s += `<line id="vsc" class="cursor" y1="${pad.t}" y2="${Hh - pad.b}" x1="-9" x2="-9"/>`;
    svg.setAttribute("viewBox", `0 0 ${W} ${Hh}`);
    svg.innerHTML = s;
    svg.onpointermove = e => {
      const rect = svg.getBoundingClientRect(), x = (e.clientX - rect.left) / rect.width * W;
      let best = rows[0];
      rows.forEach(r => { if (Math.abs(X(r) - x) < Math.abs(X(best) - x)) best = r; });
      $("vsc").setAttribute("x1", X(best)); $("vsc").setAttribute("x2", X(best));
      const d = new Date(best.d + "T12:00");
      $("vseriesOut").innerHTML = `<b>${WD[d.getDay()]}, ${dm(best.d)}, ${+best.k.slice(11, 13)} Uhr:</b> gemessen ${best.o.t == null ? "–" : num(best.o.t) + "°"}` +
        (best.ct != null ? ` · gemeinsam ${num(best.ct)}°` : "") + (best.ctl != null ? ` · gelernt ${num(best.ctl)}°` : "") + " · " + MODELS.map((m, mi) => best.t[mi] == null ? "" : `${m.name} ${num(best.t[mi])}°`).filter(Boolean).join(" · ");
    };
  }
  const checkObserver = new ResizeObserver(() => { if (view === "check") { drawSeries(); drawTimeline(); } });
  checkObserver.observe($("vseries"));

  $("periodBox").addEventListener("click", e => {
    const b = e.target.closest("button[data-period]");
    if (!b) return;
    vperiod = +b.dataset.period; save("wetter-zeitraum", vperiod);
    renderCheck();
  });

  // ---------- Startseite zum Selbstbauen ----------
  const BLOCKS = [
    { id: "nowcast", name: "Regen-Kurzmeldung", about: "Regnet es gleich? Laut Radar, für die nächsten 2 Stunden." },
    { id: "report", name: "Kurz gesagt", about: "Heute, morgen, übermorgen auf einen Blick." },
    { id: "hours", name: "Die nächsten 24 Stunden", about: "Stunde für Stunde zum Wischen." },
    { id: "radar", name: "Regenradar (klein)", about: "Kleine Karte mit dem aktuellen Radarbild." },
    { id: "temp", name: "Temperatur-Kurve", about: "48 Stunden, alle Modelle." },
    { id: "rain", name: "Regen-Kurve", about: "48 Stunden Regenmenge und Wahrscheinlichkeit." },
    { id: "week", name: "Die nächsten 7 Tage", about: "Tagesliste mit Temperaturbalken." },
    { id: "uv", name: "UV-Index", about: "Wie stark die Sonne ist – mit Tipp." },
    { id: "acc", name: "Wer lag zuletzt richtig?", about: "Das genaueste Modell der letzten 7 Tage." }
  ];
  const DEFAULT_LAYOUT = BLOCKS.map(b => ({ id: b.id, on: ["nowcast", "report", "hours"].includes(b.id) }));
  function loadLayout() {
    const saved = load("wetter-start", null);
    if (!Array.isArray(saved)) return DEFAULT_LAYOUT.map(x => ({ ...x }));
    const list = saved.filter(x => BLOCKS.some(b => b.id === x.id));
    BLOCKS.forEach(b => { if (!list.some(x => x.id === b.id)) list.push({ id: b.id, on: false }); }); // neue Bausteine hinten anfügen
    return list;
  }
  let layout = loadLayout();
  const isOn = id => layout.some(x => x.id === id && x.on);

  function applyLayout() {
    const box = $("blocks");
    layout.forEach(x => {
      const el = box.querySelector(`[data-blk="${x.id}"]`);
      box.appendChild(el);
      el.hidden = !x.on;
    });
    if (data) renderHome();
  }

  function renderCfg() {
    $("cfgList").innerHTML = layout.map((x, i) => {
      const b = BLOCKS.find(b => b.id === x.id);
      return `<li class="${x.on ? "on" : ""}"><span class="cn"><b>${esc(b.name)}</b><small>${esc(b.about)}</small></span>` +
        `<button type="button" data-mv="${i},-1" aria-label="${esc(b.name)} nach oben"${i === 0 ? " disabled" : ""}>↑</button>` +
        `<button type="button" data-mv="${i},1" aria-label="${esc(b.name)} nach unten"${i === layout.length - 1 ? " disabled" : ""}>↓</button>` +
        `<button type="button" class="tg" data-tg="${i}" aria-pressed="${x.on}" aria-label="${esc(b.name)} ${x.on ? "ausblenden" : "anzeigen"}">${x.on ? "−" : "+"}</button></li>`;
    }).join("");
  }
  $("cfgList").addEventListener("click", e => {
    const mv = e.target.closest("[data-mv]"), tg = e.target.closest("[data-tg]");
    if (mv) {
      const [i, d] = mv.dataset.mv.split(",").map(Number), j = i + d;
      if (j < 0 || j >= layout.length) return;
      [layout[i], layout[j]] = [layout[j], layout[i]];
    } else if (tg) layout[+tg.dataset.tg].on = !layout[+tg.dataset.tg].on;
    else return;
    save("wetter-start", layout);
    renderCfg(); applyLayout();
    const focus = mv ? $("cfgList").querySelector(`[data-mv="${+mv.dataset.mv.split(",")[0] + +mv.dataset.mv.split(",")[1]},${mv.dataset.mv.split(",")[1]}"]`) : $("cfgList").querySelector(`[data-tg="${tg.dataset.tg}"]`);
    if (focus && !focus.disabled) focus.focus();
  });
  $("cfgReset").addEventListener("click", () => {
    layout = DEFAULT_LAYOUT.map(x => ({ ...x }));
    save("wetter-start", layout);
    renderCfg(); applyLayout();
  });

  // ---------- Design ----------
  let design = Object.assign({}, window.DESIGN_DEFAULT, load("wetter-design", {}));
  const COLORS = [["#2f7fd0", "Blau"], ["#0f9bb3", "Türkis"], ["#2e9e5b", "Grün"], ["#7b5cd6", "Lila"], ["#d9468f", "Pink"],
    ["#e8590c", "Orange"], ["#d33a2c", "Rot"], ["#5f6b7a", "Grau"]];
  // [Schlüssel, Überschrift, Auswahl] – halbe Breite, je zwei nebeneinander
  const DHALF = [
    ["look", "Stil", [["ruhig", "Ruhig"], ["bunt", "Verspielt"]]],
    ["theme", "Hell oder dunkel", [["auto", "Auto"], ["light", "Hell"], ["dark", "Dunkel"]]],
    ["cards", "Kästen", [["solid", "Deckend"], ["glass", "Durchsichtig"]]],
    ["r", "Ecken", [[0, "Eckig"], [1, "Rund"]]],
    ["motion", "Bewegung", [["on", "An"], ["off", "Aus"]]],
    ["fs", "Schriftgröße", [[0.9, "Klein"], [1, "Normal"], [1.15, "Groß"]]],
    ["font", "Schriftart", [["modern", "Modern"], ["klassisch", "Klassisch"]]],
    ["tips", "Erklärtexte", [["on", "An"], ["off", "Aus"]]]
  ];
  const BGS = [["plain", "Einfarbig"], ["grad", "Verlauf"], ["sunset", "Abendrot"], ["night", "Nacht"]];
  function renderDesign() {
    const seg = (k, opts) => `<div class="seg" role="group">` + opts.map(([v, n]) =>
      `<button type="button" data-dk="${k}" data-dv="${v}" aria-pressed="${String(design[k]) === String(v)}"` +
      (k === "font" ? ` style="font-family:${window.FONTS[v]}"` : k === "fs" ? ` style="font-size:${13.5 * v}px"` : "") + `>${n}</button>`).join("") + `</div>`;
    $("dz").innerHTML =
      `<div class="row full"><b>Akzentfarbe</b><div class="swatches">${COLORS.map(([c, n]) =>
        `<button type="button" data-accent="${c}" style="--sw:${c}" aria-label="${n}" title="${n}" aria-pressed="${design.accent === c}"></button>`).join("")}</div></div>` +
      `<div class="row full"><b>Hintergrund</b><div class="bgtiles" role="group" aria-label="Hintergrund">${BGS.map(([v, n]) =>
        `<button type="button" data-dk="bg" data-dv="${v}" aria-pressed="${design.bg === v}"><i class="bgt-${v}"></i>${n}</button>`).join("")}</div></div>` +
      DHALF.map(([k, title, opts]) => `<div class="row"><b>${title}</b>${seg(k, opts)}</div>`).join("");
  }
  function setDesign(patch) {
    design = window.applyDesign(Object.assign(design, patch));
    save("wetter-design", design);
    renderDesign();
    if (data) { renderNow(); drawChart(); renderHome(); }
    if (radar.map) radar.map.invalidateSize();
  }
  $("dz").addEventListener("click", e => {
    const a = e.target.closest("[data-accent]"), o = e.target.closest("[data-dk]");
    if (a) setDesign({ accent: a.dataset.accent });
    else if (o) { const k = o.dataset.dk, v = o.dataset.dv; setDesign({ [k]: k === "r" || k === "fs" ? +v : v }); }
    else return;
    const again = a ? $("dz").querySelector(`[data-accent="${a.dataset.accent}"]`) : $("dz").querySelector(`[data-dk="${o.dataset.dk}"][data-dv="${o.dataset.dv}"]`);
    if (again) again.focus();
  });
  $("designReset").addEventListener("click", () => { design = { ...window.DESIGN_DEFAULT }; setDesign({}); });
  // Einstellungen: Ort, Startseite, Design, Info
  const PANES = { ort: "paneOrt", start: "paneStart", design: "paneDesign", info: "paneInfo" };
  let pane = "ort";
  function showPane(p) {
    pane = PANES[p] ? p : "ort";
    document.querySelectorAll("#cfgTabs button").forEach(x => x.setAttribute("aria-pressed", x.dataset.tab === pane));
    Object.entries(PANES).forEach(([k, id]) => { $(id).hidden = k !== pane; });
    if (pane === "start") renderCfg();
    if (pane === "design") renderDesign();
    if (pane === "info") renderInfo();
  }
  $("cfgTabs").addEventListener("click", e => {
    const b = e.target.closest("[data-tab]");
    if (b) showPane(b.dataset.tab);
  });

  function renderHome() {
    if (!data) return;
    if (isOn("temp")) drawChart({ svg: $("hchartT"), mode: "temp", out: $("hchartTOut"), cur: "hcurT" });
    if (isOn("rain")) drawChart({ svg: $("hchartR"), mode: "rain", out: $("hchartROut"), cur: "hcurR" });
    if (isOn("week")) $("hweek").innerHTML = daysHTML(7, -1);
    if (isOn("uv")) renderHomeUV();
    if (isOn("radar") && view === "jetzt") homeRadar.show();
    if (isOn("acc")) renderHomeAcc(true);
  }

  function renderHomeUV() {
    const v = data.uvNow, d0 = data.days[0];
    if (v == null && (!d0 || d0.uv == null)) { $("huv").innerHTML = `<p class="empty">Gerade kein UV-Wert verfügbar.</p>`; return; }
    const now = v ?? 0, L = uvLevel(now), max = d0?.uv;
    const today = data.hours.filter(h => h && h.t.slice(0, 10) === data.hours[data.start]?.t.slice(0, 10) && h.uv != null);
    const top = Math.max(3, ...today.map(h => h.uv));
    const bars = today.filter(h => { const hr = +h.t.slice(11, 13); return hr >= 6 && hr <= 20; }).map(h =>
      `<i style="height:${Math.max(3, h.uv / top * 100)}%;background:${uvLevel(h.uv).c}" title="${+h.t.slice(11, 13)} Uhr: UV ${num(h.uv)}"><span>${+h.t.slice(11, 13) % 3 === 0 ? +h.t.slice(11, 13) : ""}</span></i>`).join("");
    $("huv").innerHTML = `<div class="uvbig" style="--uv:${L.c}"><b>${Math.round(now)}</b><span>${L.t}</span></div>` +
      `<div class="uvtxt"><p><b>Jetzt UV ${Math.round(now)}</b>${max != null ? ` · heute bis ${uvBadge(max, true)}` : ""}</p><p>${esc(uvLevel(Math.max(now, max ?? 0)).tip)}</p></div>` +
      (bars ? `<div class="uvbars" aria-label="UV-Index heute im Tagesverlauf">${bars}</div>` : "");
  }

  async function renderHomeAcc(load) {
    const el = $("hacc"), c = cities[cur];
    if (load && (!vres || vkey !== c.lat + "," + c.lon)) {
      el.textContent = "Prüft die Vorhersagen der letzten 7 Tage …";
      await loadCheck(c);
    }
    if (!vres || vkey !== c.lat + "," + c.lon) { el.innerHTML = esc($("vintro").textContent) + " <b>Zum Check ›</b>"; return; }
    const list = statsFor(1, 7).list.filter(x => x.mae != null && x.n >= 48);
    if (!list.length) { el.innerHTML = "Noch zu wenige Messwerte für einen Vergleich. <b>Zum Check ›</b>"; return; }
    const models = list.filter(x => !x.cons).sort((a, b) => a.mae - b.mae), best = models[0], cons = list.find(x => x.cons && x.name === (learnOn ? "Gelernt" : "Gemeinsam")) || list.find(x => x.cons);
    const rain = statsFor(1, 7).list.filter(x => !x.cons && x.acc != null).sort((a, b) => b.acc - a.acc)[0];
    el.innerHTML = `<span class="accmedal">🏆</span><span><b class="accname">${esc(best.name)}</b> war in den letzten 7 Tagen am genauesten: ` +
      `im Schnitt nur <b>${num(best.mae)}°</b> daneben` + (cons ? ` (gemeinsame Vorhersage: ${num(cons.mae)}°)` : "") + "." +
      (rain ? ` Beim Regen lag <b>${esc(rain.name)}</b> vorn (${r(rain.acc * 100)} % der Tage richtig).` : "") +
      ` <small>Station ${esc(vres.station.name)} · Vorhersage vom Vortag</small> <b class="go">Zum Check ›</b></span>`;
  }

  // Kleine Radarkarte: das neueste Radarbild, ohne Bedienung; Antippen öffnet das große Radar
  const homeRadar = {
    map: null, layer: null, marker: null, ref: 0,
    async show() {
      try { await loadLeaflet(); } catch (e) { $("hmapTime").textContent = "Karte nicht verfügbar"; return; }
      if (!this.map) {
        this.map = L.map("hmap", { zoomControl: false, attributionControl: true, dragging: false, scrollWheelZoom: false, doubleClickZoom: false,
          boxZoom: false, keyboard: false, touchZoom: false, tap: false });
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 11, attribution: '© <a href="https://www.openstreetmap.org/copyright">OSM</a> · <a href="https://www.dwd.de/">DWD</a>' }).addTo(this.map);
        this.map.on("click", () => { location.hash = "radar"; });
      }
      this.map.invalidateSize();
      const c = cities[cur];
      if (this.marker) this.marker.remove();
      this.marker = L.circleMarker([c.lat, c.lon], { radius: 6, color: "#fff", weight: 3, fillColor: "#e8590c", fillOpacity: 1, interactive: false }).addTo(this.map);
      if (inRadar(c)) this.map.setView([c.lat, c.lon], 8); else this.map.fitBounds([[47.2, 5.8], [55.1, 15.1]]);
      let ref = rseries && rseries.ref;
      if (!ref) { try { ref = (await radarSeries({ lat: 51, lon: 10 }))?.ref; } catch (e) {} }
      if (!ref) { $("hmapTime").textContent = "Radar gerade nicht erreichbar"; return; }
      $("hmapTime").textContent = "Radarbild " + hhmm(ref) + " Uhr";
      if (ref === this.ref) return;
      this.ref = ref;
      const sw = L.CRS.EPSG3857.project(L.latLng(RBOUNDS[0])), ne = L.CRS.EPSG3857.project(L.latLng(RBOUNDS[1]));
      const w = 900, h = Math.round(w * (ne.y - sw.y) / (ne.x - sw.x));
      const url = WMS + "?" + new URLSearchParams({ service: "WMS", version: "1.1.1", request: "GetMap", layers: RLAYER, styles: "", format: "image/png",
        transparent: "true", srs: "EPSG:3857", bbox: [sw.x, sw.y, ne.x, ne.y].join(","), width: w, height: h, time: iso(ref) });
      if (this.layer) this.layer.remove();
      this.layer = L.imageOverlay(url, RBOUNDS, { opacity: .8, interactive: false, className: "rframe" }).addTo(this.map);
    }
  };

  $("hweek").addEventListener("click", e => {
    const b = e.target.closest("button[data-day]");
    if (!b || !data) return;
    sel = +b.dataset.day; renderDays(); renderModels();
    location.hash = "tage";
  });
  new ResizeObserver(() => {
    if (view !== "jetzt" || !data) return;
    if (isOn("temp")) drawChart({ svg: $("hchartT"), mode: "temp", out: $("hchartTOut"), cur: "hcurT" });
    if (isOn("rain")) drawChart({ svg: $("hchartR"), mode: "rain", out: $("hchartROut"), cur: "hcurR" });
  }).observe($("blocks"));

  // ---------- Menüpunkte ----------
  // Untere Leiste: vier Reiter. „Vorschau“ fasst Stunden-Verlauf, Tage und Radar zusammen.
  const VIEWS = ["jetzt", "verlauf", "tage", "radar", "check", "einstellungen"];
  const TABS = ["jetzt", "vorschau", "check", "einstellungen"];
  const tabOf = v => ["tage", "verlauf", "radar"].includes(v) ? "vorschau" : v;
  const FIRST = { jetzt: "jetzt", vorschau: "verlauf", check: "check", einstellungen: "einstellungen" };
  let view = "";
  function route() {
    let h = location.hash.slice(1);
    if (h === "info") { showPane("info"); h = "einstellungen"; history.replaceState(null, "", "#einstellungen"); }
    const v = VIEWS.includes(h) ? h : "jetzt";
    if (v === view) return;
    const first = !view, dir = first ? 0 : Math.sign(VIEWS.indexOf(v) - VIEWS.indexOf(view));
    view = v;
    document.documentElement.dataset.view = v;
    document.querySelectorAll(".view").forEach(s => { s.hidden = s.dataset.view !== v; });
    document.querySelectorAll("#nav a").forEach(a => a.dataset.tab === tabOf(v) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    if (tabOf(v) === "vorschau") $("nav").querySelector('[data-tab="vorschau"]').href = "#" + v; // Vorschau merkt sich die Unterseite
    if (v === "einstellungen") showPane(pane);
    setMini(false);
    if (v !== "radar") radar.stop();
    if (v === "radar") radar.show();
    if (v === "verlauf") drawChart();
    if (v === "jetzt") { renderHome(); sizeSky(); }
    if (v === "check") loadCheck(cities[cur]);
    if (!first) window.scrollTo(0, 0);
    const el = $("view-" + v);
    if (dir && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.classList.remove("in-l", "in-r"); void el.offsetWidth; el.classList.add(dir > 0 ? "in-r" : "in-l");
    }
  }
  window.addEventListener("hashchange", route);

  // Wischen nach links/rechts wechselt den Menüpunkt
  // (nicht auf Karte, Diagrammen und Leisten, die man selbst seitlich schiebt)
  const NOSWIPE = "#map, svg, .hours, .cities, .tlscroll, .seg, input, dialog, .tabbar, .results, .radarbar";
  let sw = null;
  document.addEventListener("touchstart", e => {
    const t = e.touches[0];
    sw = e.touches.length === 1 && !e.target.closest(NOSWIPE) && t.clientX > 24 && t.clientX < innerWidth - 24
      ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
  }, { passive: true });
  document.addEventListener("touchend", e => {
    if (!sw) return;
    const t = e.changedTouches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y;
    const ok = Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy) && Date.now() - sw.at < 700;
    sw = null;
    if (!ok) return;
    const i = TABS.indexOf(tabOf(view)) + (dx < 0 ? 1 : -1);
    if (i >= 0 && i < TABS.length) location.hash = FIRST[TABS[i]];
  }, { passive: true });
  setInterval(() => { if (view === "radar" && radar.map && Date.now() - radar.loadedAt > 5 * 60000) updateNowcast(cities[cur]); }, 60000);

  // ---------- Bedienung ----------
  $("cities").addEventListener("click", e => {
    const b = e.target.closest("button[data-i]");
    if (b) select(+b.dataset.i);
  });
  $("places").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.del) {
      const d = +b.dataset.del;
      cities.splice(d, 1);
      save("wetter-staedte", cities);
      select(Math.max(0, d <= cur ? cur - 1 : cur));
    } else { select(+b.dataset.i); location.hash = "jetzt"; }
  });

  $("report").addEventListener("click", e => {
    const b = e.target.closest("[data-goday]");
    if (!b || !data) return;
    sel = +b.dataset.goday; renderDays(); renderModels();
    location.hash = "tage";
  });
  $("days").addEventListener("click", e => {
    const b = e.target.closest("button[data-day]");
    if (!b || !data) return;
    sel = +b.dataset.day;
    renderDays(); renderModels();
    $("modelbox").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  });
  $("spanBox").addEventListener("click", e => {
    const b = e.target.closest("button[data-span]");
    if (!b || !data) return;
    span = +b.dataset.span; save("wetter-tage", span);
    if (sel >= span) sel = 0;
    renderDays(); renderModels();
  });
  $("tabs").addEventListener("click", e => {
    const b = e.target.closest("button[data-mode]");
    if (!b) return;
    chartMode = b.dataset.mode; save("wetter-kurve", chartMode);
    $("readout").textContent = "Fahr mit dem Finger oder der Maus über die Kurve.";
    drawChart();
  });

  $("models").addEventListener("click", e => {
    const o = e.target.closest("[data-open]");
    if (o) return openModel(+o.dataset.open);
    const m = e.target.closest("[data-m]");
    if (m) setFocus(+m.dataset.m);
  });
  $("models").addEventListener("keydown", e => {
    const m = e.target.closest("[data-m]");
    if (m && e.target === m && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setFocus(+m.dataset.m); }
  });

  // Stadtsuche: tippt man etwas, wird kurz gewartet und dann gesucht
  let found = [], timer;
  async function search() {
    const q = $("q").value.trim(), box = $("results");
    if (q.length < 2) { box.hidden = true; return; }
    try {
      const res = await fetch(GEO + "?" + new URLSearchParams({ name: q, count: 6, language: "de" }));
      found = (await res.json()).results || [];
    } catch (e) { found = []; }
    if ($("q").value.trim() !== q) return;
    box.innerHTML = found.length
      ? found.map((f, i) => `<button type="button" data-f="${i}">${esc(f.name)} <small>${esc([f.admin1, f.country].filter(Boolean).join(", "))}</small></button>`).join("")
      : "<p>Keine Stadt gefunden.</p>";
    box.hidden = false;
  }
  $("q").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(search, 300); });
  $("search").addEventListener("submit", e => {
    e.preventDefault();
    clearTimeout(timer);
    if (found[0] && !$("results").hidden) pick(0); else search();
  });
  function pick(i) {
    const f = found[i];
    addCity({ name: f.name, lat: f.latitude, lon: f.longitude });
    $("q").value = ""; $("results").hidden = true; found = [];
  }
  $("results").addEventListener("click", e => {
    const b = e.target.closest("button[data-f]");
    if (b) pick(+b.dataset.f);
  });
  document.addEventListener("click", e => { if (!$("search").contains(e.target)) $("results").hidden = true; });
  document.addEventListener("keydown", e => { if (e.key === "Escape") $("results").hidden = true; });

  // Eigener Standort (der Browser fragt vorher um Erlaubnis)
  $("locate").addEventListener("click", () => {
    if (!navigator.geolocation) return status("Dein Browser kann den Standort nicht bestimmen.", true);
    status("Bestimme deinen Standort …");
    navigator.geolocation.getCurrentPosition(
      async p => {
        const c = { name: "Mein Standort", gps: true, lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3) };
        status("Suche den Namen deines Ortes …");
        c.name = await placeName(c) || c.name;
        addCity(c);
      },
      () => status("Standort nicht verfügbar – hast du die Erlaubnis abgelehnt?", true),
      { timeout: 10000 }
    );
  });

  // Neu laden, sobald man die App wieder öffnet (wenn die Daten älter als 5 Minuten sind)
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && Date.now() - lastLoad > 5 * 60 * 1000) refresh();
  });

  // Untere Leiste: beim Runterscrollen klein (nur Symbole), beim Hochscrollen wieder groß – wie bei iOS
  function setMini(on) { $("nav").classList.toggle("mini", on); document.documentElement.classList.toggle("navmini", on); }
  let lastY = scrollY;
  addEventListener("scroll", () => {
    const y = scrollY, dy = y - lastY;
    if (Math.abs(dy) < 8) return;
    setMini(dy > 0 && y > 80 && y + innerHeight < document.documentElement.scrollHeight - 40);
    lastY = y;
  }, { passive: true });
  $("nav").addEventListener("click", e => { if (e.target.closest("[aria-current]") && $("nav").classList.contains("mini")) { e.preventDefault(); setMini(false); } });

  applyLayout();
  route();
  refresh();
}
