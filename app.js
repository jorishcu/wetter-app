// Mein Wetter – vergleicht sechs Wettermodelle (über Open-Meteo, kostenlos)
// und bildet daraus eine gemeinsame Vorhersage plus "Einigkeit" der Modelle.
{
  const API = "https://api.open-meteo.com/v1/forecast";
  const GEO = "https://geocoding-api.open-meteo.com/v1/search";
  const REFRESH_MIN = 15;

  // Die Wettermodelle, die verglichen werden
  const MODELS = [
    { id: "icon_seamless",        name: "ICON",       org: "Deutscher Wetterdienst" },
    { id: "ecmwf_ifs025",         name: "ECMWF",      org: "Europäisches Zentrum (EZMW)" },
    { id: "gfs_seamless",         name: "GFS",        org: "US-Wetterdienst (NOAA)" },
    { id: "meteofrance_seamless", name: "ARPEGE",     org: "Météo-France" },
    { id: "ukmo_seamless",        name: "UKMO",       org: "Met Office, Großbritannien" },
    { id: "gem_seamless",         name: "GEM",        org: "Wetterdienst Kanada" }
  ];
  const RAIN_DAY = 0.5;  // ab so viel mm am Tag zählt ein Modell "Regen"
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
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const r = n => Math.round(n);
  const num = (n, d = 1) => n.toLocaleString("de-DE", { maximumFractionDigits: d });

  // ---------- Statistik ----------
  const median = a => {
    const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  // Wetterlage, die die meisten Modelle vorhersagen (bei Gleichstand die heftigere)
  function vote(codes) {
    const count = {};
    codes.forEach(c => { const k = kind(c); count[k] = (count[k] || 0) + 1; });
    const k = Object.keys(count).sort((a, b) => count[b] - count[a] || SEVERITY.indexOf(b) - SEVERITY.indexOf(a))[0];
    const same = codes.filter(c => kind(c) === k);
    const code = median(same); // typischer Code dieser Art
    return { k, code: same.reduce((best, c) => Math.abs(c - code) < Math.abs(best - code) ? c : best, same[0]) };
  }
  // Wie einig sind sich die Modelle? (Spanne der Temperaturen in Grad)
  const agree = spread => spread <= 1.5 ? { t: "hoch", n: 3 } : spread <= 3 ? { t: "mittel", n: 2 } : { t: "gering", n: 1 };
  const dots = n => "●".repeat(n) + "○".repeat(3 - n);

  // ---------- gespeicherte Einstellungen ----------
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  let cities = load("wetter-staedte", START);
  if (!Array.isArray(cities) || !cities.length) cities = START.slice();
  let cur = Math.max(0, Math.min(load("wetter-auswahl", 0), cities.length - 1));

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

  function scene(k, night) {
    const [a, b] = SKY[k][night ? "night" : "day"];
    const lumi = k === "sun" || k === "part" ? (night ? moonG(620, 110, 48, a) : sunG(620, 110, 56)) : "";
    const clouds = {
      sun: "", part: cloudG(520, 170, 1.3),
      cloud: cloudG(250, 120, 1.6, "#e3e9ef", "#b9c5d1") + cloudG(560, 150, 1.9, "#f2f5f8", "#c8d2dc"),
      rain: cloudG(260, 110, 1.8, "#c3ccd6", "#97a4b2") + cloudG(580, 130, 2, "#d3dae2", "#a6b2bf"),
      storm: cloudG(260, 110, 1.9, "#8a95a3", "#66717f") + cloudG(580, 120, 2.1, "#9ea8b5", "#77828f"),
      snow: cloudG(260, 110, 1.7, "#f4f7fa", "#cfd8e1") + cloudG(580, 130, 1.9)
    }[k];
    const fall = k === "rain" || k === "storm"
      ? Array.from({ length: 6 }, (_, i) => `<g transform="translate(0 ${(i % 3) * 30})">${drops(170 + i * 95, 180, 1.6, 3, "#cfe6ff")}</g>`).join("")
      : k === "snow" ? Array.from({ length: 7 }, (_, i) => `<g transform="translate(0 ${(i % 3) * 36})">${flakes(140 + i * 90, 190, 1.5, 3)}</g>`).join("") : "";
    const stars = night && (k === "sun" || k === "part")
      ? Array.from({ length: 30 }, (_, i) => `<circle cx="${(i * 137) % 800}" cy="${(i * 53) % 200}" r="${1 + i % 2}" fill="#fff" opacity=".7"/>`).join("") : "";
    const hills = k === "snow" ? ["#e8eef4", "#d5dee8", "#c3cfdb"] : night ? ["#18304f", "#10243d", "#0a1a2d"] : ["#5aa36a", "#3f8a52", "#2f6f42"];
    return `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
      <linearGradient id="v" x1="0" y1="0" x2="0" y2="1"><stop offset=".4" stop-opacity="0"/><stop offset="1" stop-opacity=".35"/></linearGradient></defs>
      <rect width="800" height="400" fill="url(#g)"/>${stars}${lumi}<g class="drift">${clouds}</g>${fall}${k === "storm" ? bolt(600, 190, 3) : ""}
      <path d="M0 300C140 250 260 270 380 290S640 250 800 270V400H0z" fill="${hills[0]}" opacity=".9"/>
      <path d="M0 330C160 300 300 320 460 335S700 310 800 320V400H0z" fill="${hills[1]}"/>
      <path d="M0 365C200 345 420 370 800 355V400H0z" fill="${hills[2]}"/>
      <rect width="800" height="400" fill="url(#v)"/>`;
  }

  // ---------- Daten holen und zusammenführen ----------
  async function getWeather(c) {
    const p = new URLSearchParams({
      latitude: c.lat, longitude: c.lon, timezone: "auto", forecast_days: 7,
      models: MODELS.map(m => m.id).join(","),
      current: "apparent_temperature,is_day,wind_speed_10m,relative_humidity_2m",
      hourly: "temperature_2m,precipitation,weather_code,is_day",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum"
    });
    const res = await fetch(API + "?" + p);
    if (res.status === 429) throw new Error("limit");
    if (!res.ok) throw new Error("Wetterdienst antwortet nicht (" + res.status + ")");
    return combine(await res.json());
  }

  // Werte eines Modells holen (Open-Meteo hängt den Modellnamen an: temperature_2m_icon_seamless)
  const series = (block, v, m) => block[v + "_" + m.id] || [];

  function combine(raw) {
    const H = raw.hourly, D = raw.daily;
    const nowKey = (raw.current?.time || "").slice(0, 13);
    const start = Math.max(0, H.time.findIndex(t => t.slice(0, 13) >= nowKey));
    const isDay = series(H, "is_day", MODELS[0]).length ? series(H, "is_day", MODELS[0]) : H.is_day || [];

    const hours = H.time.map((t, i) => {
      const per = MODELS.map(m => ({
        temp: series(H, "temperature_2m", m)[i],
        rain: series(H, "precipitation", m)[i],
        code: series(H, "weather_code", m)[i]
      }));
      const ok = per.filter(x => x.temp != null);
      if (!ok.length) return null;
      const temps = ok.map(x => x.temp), v = vote(ok.filter(x => x.code != null).map(x => x.code));
      return {
        t, per, n: ok.length,
        temp: median(temps), min: Math.min(...temps), max: Math.max(...temps),
        wet: ok.filter(x => (x.rain || 0) >= RAIN_HOUR).length,
        k: v.k, code: v.code, night: isDay[i] === 0
      };
    });

    const days = D.time.map((t, i) => {
      const per = MODELS.map(m => ({
        lo: series(D, "temperature_2m_min", m)[i],
        hi: series(D, "temperature_2m_max", m)[i],
        rain: series(D, "precipitation_sum", m)[i],
        code: series(D, "weather_code", m)[i]
      }));
      const ok = per.filter(x => x.hi != null && x.lo != null);
      if (!ok.length) return null;
      const his = ok.map(x => x.hi), los = ok.map(x => x.lo), rains = ok.map(x => x.rain || 0);
      const v = vote(ok.filter(x => x.code != null).map(x => x.code));
      const spread = Math.max(Math.max(...his) - Math.min(...his), Math.max(...los) - Math.min(...los));
      const [y, mo, d] = t.split("-").map(Number);
      return {
        date: new Date(y, mo - 1, d), per, n: ok.length,
        hi: median(his), lo: median(los),
        hiMin: Math.min(...his), hiMax: Math.max(...his), loMin: Math.min(...los), loMax: Math.max(...los),
        rain: median(rains), rainMax: Math.max(...rains), wet: rains.filter(x => x >= RAIN_DAY).length,
        spread, agree: agree(spread), k: v.k, code: v.code
      };
    }).filter(Boolean);

    return { now: raw.current || {}, hours, start, days };
  }

  // ---------- Anzeige ----------
  let data = null, sel = 0, focusModel = -1;

  function renderCities() {
    $("cities").innerHTML = cities.map((c, i) =>
      `<div class="chip${i === cur ? " on" : ""}"><button type="button" class="n" data-i="${i}" aria-pressed="${i === cur}">${esc(c.name)}</button>` +
      (i === cur && cities.length > 1 ? `<button type="button" class="x" data-del="${i}" aria-label="${esc(c.name)} entfernen">×</button>` : "") +
      `</div>`).join("");
  }

  const rainText = (wet, n) => wet === 0 ? "kein Modell sagt Regen" : wet === n ? `alle ${n} Modelle sagen Regen` : `${wet} von ${n} Modellen sagen Regen`;

  function renderNow(c) {
    const { now, hours, start, days } = data, h = hours[start] || hours.find(Boolean), d0 = days[0];
    const night = now.is_day === 0 || (now.is_day == null && h.night);
    $("sky").innerHTML = scene(h.k, night);
    $("city").textContent = c.name;
    $("temp").textContent = r(h.temp) + "°";
    $("cond").textContent = label(h.code, !night) + (now.apparent_temperature != null ? " · gefühlt " + r(now.apparent_temperature) + "°" : "");
    const a = agree(h.max - h.min);
    $("meta").innerHTML = [
      `Höchst ${r(d0.hi)}° / Tiefst ${r(d0.lo)}°`,
      `Einigkeit ${a.t} <span class="dots">${dots(a.n)}</span>`,
      `${h.n} Modelle: ${r(h.min)}° bis ${r(h.max)}°`,
      now.wind_speed_10m != null ? `Wind ${r(now.wind_speed_10m)} km/h` : "",
      now.relative_humidity_2m != null ? `Luftfeuchte ${r(now.relative_humidity_2m)} %` : ""
    ].filter(Boolean).map(s => `<span>${s}</span>`).join("");
  }

  function renderHours() {
    const { hours, start } = data;
    $("hours").innerHTML = hours.slice(start, start + 24).filter(Boolean).map((x, j) =>
      `<div class="h"><small>${j ? +x.t.slice(11, 13) + " Uhr" : "Jetzt"}</small>${icon(x.k, x.night)}<b>${r(x.temp)}°</b>` +
      `<span class="sp" title="Spanne der Modelle">${r(x.min)}–${r(x.max)}°</span>` +
      (x.wet ? `<span class="p" title="${esc(rainText(x.wet, x.n))}">${x.wet}/${x.n} Regen</span>` : "") + `</div>`).join("");
  }

  function renderDays() {
    const { days } = data;
    const mn = Math.min(...days.map(d => d.loMin)), mx = Math.max(...days.map(d => d.hiMax)), sp = Math.max(1, mx - mn);
    const pct = v => ((v - mn) / sp * 100).toFixed(1);
    $("days").innerHTML = days.map((d, i) =>
      `<button type="button" class="d" data-day="${i}" aria-pressed="${i === sel}">` +
      `<span class="dn">${i ? WD[d.date.getDay()] + ", " + d.date.getDate() + "." : "Heute"}` +
      `<span class="ag">Einigkeit ${d.agree.t}</span>${d.wet ? `<span class="rain">${d.wet}/${d.n} Regen</span>` : ""}</span>` +
      `${icon(d.k, false)}<span class="lo">${r(d.lo)}°</span>` +
      `<span class="track" title="Hell: Spanne aller Modelle · Kräftig: gemeinsame Vorhersage">` +
      `<i class="band" style="left:${pct(d.loMin)}%;right:${100 - pct(d.hiMax)}%"></i>` +
      `<i class="core" style="left:${pct(d.lo)}%;right:${100 - pct(d.hi)}%"></i></span>` +
      `<span class="hi">${r(d.hi)}°</span></button>`).join("");
  }

  function renderModels() {
    const d = data.days[sel];
    if (!d) return;
    $("mtitle").textContent = (sel === 0 ? "Heute" : sel === 1 ? "Morgen" : WDL[d.date.getDay()] + ", " + d.date.getDate() + ".") + ": Was die Modelle sagen";
    const mn = Math.min(d.loMin, d.lo) - 1, mx = Math.max(d.hiMax, d.hi) + 1, sp = mx - mn;
    const pct = v => ((v - mn) / sp * 100).toFixed(1);
    const row = (name, org, x, cls, idx) => x.hi == null
      ? `<div class="m none"><span class="mn"><b>${esc(name)}</b><small>${esc(org)}</small></span><span class="nd">Rechnet nicht so weit voraus</span></div>`
      : `<div class="m ${cls}" ${idx != null ? `data-m="${idx}" tabindex="0"` : ""}><span class="mn"><b>${esc(name)}</b><small>${esc(org)}</small></span>` +
        `${icon(kind(x.code), false)}<span class="lo">${r(x.lo)}°</span>` +
        `<span class="track"><i class="core" style="left:${pct(x.lo)}%;right:${100 - pct(x.hi)}%"></i></span>` +
        `<span class="hi">${r(x.hi)}°</span><span class="mm">${(x.rain || 0) >= 0.05 ? num(x.rain) + " mm" : "trocken"}</span></div>`;
    $("models").innerHTML =
      row("Gemeinsame Vorhersage", `Mittelwert aus ${d.n} Modellen`, { lo: d.lo, hi: d.hi, rain: d.rain, code: d.code }, "cons") +
      MODELS.map((m, i) => row(m.name, m.org, d.per[i], "", i)).join("");
    $("verdict").innerHTML = verdict(d);
  }

  // Ein Satz in normalen Worten, was die Modelle sagen
  function verdict(d) {
    const parts = [];
    parts.push(d.agree.n === 3
      ? `Die Modelle sind sich <b>sehr einig</b>: Höchstwerte zwischen ${r(d.hiMin)}° und ${r(d.hiMax)}°. Darauf kannst du dich ziemlich verlassen.`
      : d.agree.n === 2
        ? `Die Modelle sind sich <b>ungefähr einig</b>: Höchstwerte zwischen ${r(d.hiMin)}° und ${r(d.hiMax)}°. Am wahrscheinlichsten sind etwa ${r(d.hi)}°.`
        : `Die Modelle sind sich <b>uneinig</b>: Höchstwerte zwischen ${r(d.hiMin)}° und ${r(d.hiMax)}°. Die ${r(d.hi)}° sind nur eine grobe Schätzung – schau später noch mal rein.`);
    const share = d.wet / d.n;
    parts.push(d.wet === 0 ? "Regen erwartet keins der Modelle."
      : share >= .8 ? `Regen ist <b>sehr wahrscheinlich</b> (${rainText(d.wet, d.n)}, meist um ${num(d.rain)} mm).`
      : share >= .5 ? `Regen ist <b>eher wahrscheinlich</b> (${rainText(d.wet, d.n)}).`
      : `Regen ist <b>eher unwahrscheinlich</b> (nur ${d.wet} von ${d.n} Modellen sagen Regen).`);
    return parts.join(" ");
  }

  // Temperaturkurve der nächsten 48 Stunden: jedes Modell als dünne Linie, die Spanne als Fläche
  function drawChart() {
    const svg = $("chart");
    if (!data) return;
    const W = svg.clientWidth || 600, Hh = 240, pad = { l: 34, r: 10, t: 14, b: 28 };
    const hs = data.hours.slice(data.start, data.start + 48).filter(Boolean);
    if (hs.length < 2) return;
    const all = hs.flatMap(h => h.per.map(p => p.temp).filter(v => v != null));
    const lo = Math.floor(Math.min(...all)) - 1, hi = Math.ceil(Math.max(...all)) + 1;
    const X = i => pad.l + i / (hs.length - 1) * (W - pad.l - pad.r);
    const Y = v => pad.t + (hi - v) / (hi - lo) * (Hh - pad.t - pad.b);
    const step = hi - lo > 12 ? 4 : 2;
    let s = "";
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step)
      s += `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${pad.l - 6}" y="${Y(v) + 4}" text-anchor="end">${v}°</text>`;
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
    const band = hs.map((h, i) => `${X(i)},${Y(h.max)}`).join(" ") + " " + hs.map((h, i) => `${X(i)},${Y(h.min)}`).reverse().join(" ");
    s += `<polygon class="band" points="${band}"/>`;
    MODELS.forEach((m, mi) => {
      const pts = hs.map((h, i) => h.per[mi].temp == null ? null : `${X(i)},${Y(h.per[mi].temp)}`).filter(Boolean);
      if (pts.length > 1) s += `<polyline class="ml${mi === focusModel ? " hot" : ""}" points="${pts.join(" ")}"/>`;
    });
    s += `<polyline class="cons" points="${hs.map((h, i) => `${X(i)},${Y(h.temp)}`).join(" ")}"/>`;
    if (focusModel >= 0) {
      const last = hs.map((h, i) => [i, h.per[focusModel].temp]).filter(x => x[1] != null).pop();
      if (last) s += `<text class="tag" x="${Math.min(X(last[0]), W - pad.r) - 4}" y="${Y(last[1]) - 8}" text-anchor="end">${esc(MODELS[focusModel].name)}</text>`;
    }
    s += `<line id="cursor" class="cursor" y1="${pad.t}" y2="${Hh - pad.b}" x1="-10" x2="-10"/>`;
    svg.setAttribute("viewBox", `0 0 ${W} ${Hh}`);
    svg.innerHTML = s;
    svg.onpointermove = e => {
      const rect = svg.getBoundingClientRect(), x = (e.clientX - rect.left) / rect.width * W;
      const i = Math.max(0, Math.min(hs.length - 1, Math.round((x - pad.l) / (W - pad.l - pad.r) * (hs.length - 1))));
      const h = hs[i], dt = new Date(h.t.slice(0, 10) + "T12:00");
      const c = $("cursor"); c.setAttribute("x1", X(i)); c.setAttribute("x2", X(i));
      $("readout").innerHTML = `<b>${WD[dt.getDay()]}, ${+h.t.slice(11, 13)} Uhr:</b> gemeinsam ${num(h.temp)}° · Modelle ${num(h.min)}° bis ${num(h.max)}°` +
        (focusModel >= 0 && h.per[focusModel].temp != null ? ` · ${esc(MODELS[focusModel].name)} ${num(h.per[focusModel].temp)}°` : "");
    };
  }
  const chartObserver = new ResizeObserver(() => drawChart());
  chartObserver.observe($("chart"));

  function setFocus(i) {
    focusModel = focusModel === i ? -1 : i;
    document.querySelectorAll(".m[data-m]").forEach(el => el.classList.toggle("hot", +el.dataset.m === focusModel));
    drawChart();
  }

  function status(text, err) {
    $("status").textContent = text;
    $("status").className = "status" + (err ? " err" : "");
  }

  let lastLoad = 0, busy = 0, retry;
  async function refresh() {
    const c = cities[cur], ticket = ++busy;
    clearTimeout(retry);
    renderCities();
    status(`Frage ${MODELS.length} Wettermodelle für ${c.name} ab …`);
    try {
      const w = await getWeather(c);
      if (ticket !== busy) return; // inzwischen wurde eine andere Stadt gewählt
      data = w;
      if (sel >= w.days.length) sel = 0;
      renderNow(c); renderHours(); renderDays(); renderModels(); drawChart();
      lastLoad = Date.now();
      status("Stand: " + new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + " Uhr · " + MODELS.length + " Modelle verglichen");
    } catch (e) {
      if (ticket !== busy) return;
      status(e.message === "limit"
        ? "Der Wetterdienst hat für heute zu viele Anfragen von deiner Internetadresse bekommen. Bitte später noch mal versuchen."
        : "Das Wetter konnte gerade nicht geladen werden. Prüf deine Internetverbindung – in einer Minute versuche ich es noch einmal.", true);
      retry = setTimeout(refresh, 60 * 1000);
    }
  }

  function select(i) {
    cur = i; sel = 0;
    save("wetter-auswahl", cur);
    refresh();
  }

  function addCity(c) {
    let i = cities.findIndex(x => Math.abs(x.lat - c.lat) < .01 && Math.abs(x.lon - c.lon) < .01);
    if (i < 0) { cities.push(c); i = cities.length - 1; save("wetter-staedte", cities); }
    select(i);
  }

  // ---------- Bedienung ----------
  $("cities").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.del) {
      cities.splice(+b.dataset.del, 1);
      save("wetter-staedte", cities);
      select(Math.max(0, cur - 1));
    } else select(+b.dataset.i);
  });

  $("days").addEventListener("click", e => {
    const b = e.target.closest("button[data-day]");
    if (!b || !data) return;
    sel = +b.dataset.day;
    renderDays(); renderModels();
    $("modelbox").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
  });

  $("models").addEventListener("click", e => { const m = e.target.closest("[data-m]"); if (m) setFocus(+m.dataset.m); });
  $("models").addEventListener("keydown", e => {
    const m = e.target.closest("[data-m]");
    if (m && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setFocus(+m.dataset.m); }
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
      p => addCity({ name: "Mein Standort", lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3) }),
      () => status("Standort nicht verfügbar – hast du die Erlaubnis abgelehnt?", true),
      { timeout: 10000 }
    );
  });

  // Automatisch aktualisieren
  setInterval(refresh, REFRESH_MIN * 60 * 1000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && Date.now() - lastLoad > 10 * 60 * 1000) refresh();
  });

  refresh();
}
