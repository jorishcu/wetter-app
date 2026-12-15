// Mein Wetter – holt Live-Wetterdaten von Open-Meteo (kostenlos, ohne Schlüssel).
{
  const API = "https://api.open-meteo.com/v1/forecast";
  const GEO = "https://geocoding-api.open-meteo.com/v1/search";
  const REFRESH_MIN = 15;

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

  const SKY = {
    sun:   { day: ["#3f9be8", "#a9d7ff"], night: ["#0d2447", "#24497a"] },
    part:  { day: ["#4f97d6", "#b8d9f5"], night: ["#11284a", "#2c4a72"] },
    cloud: { day: ["#7a90a8", "#c4d0dc"], night: ["#1a2738", "#36475c"] },
    rain:  { day: ["#55687e", "#9aaabb"], night: ["#141e2b", "#2d3b4c"] },
    storm: { day: ["#3b4656", "#7a8696"], night: ["#0f141c", "#262f3b"] },
    snow:  { day: ["#8fa6bd", "#e1e9f1"], night: ["#1c2a3b", "#3d5068"] }
  };
  const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const r = n => Math.round(n);

  // ---------- gespeicherte Einstellungen ----------
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  let cities = load("wetter-staedte", START);
  let cur = Math.min(load("wetter-auswahl", 0), cities.length - 1);
  if (!cities.length) { cities = START.slice(); cur = 0; }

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

  // ---------- Daten holen ----------
  async function getWeather(c) {
    const p = new URLSearchParams({
      latitude: c.lat, longitude: c.lon, timezone: "auto", forecast_days: 7,
      current: "temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,relative_humidity_2m",
      hourly: "temperature_2m,weather_code,is_day,precipitation_probability",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max"
    });
    const res = await fetch(API + "?" + p);
    if (!res.ok) throw new Error("Wetterdienst antwortet nicht (" + res.status + ")");
    return res.json();
  }

  // ---------- Anzeige ----------
  function renderCities() {
    $("cities").innerHTML = cities.map((c, i) =>
      `<div class="chip${i === cur ? " on" : ""}"><button type="button" class="n" data-i="${i}" aria-pressed="${i === cur}">${esc(c.name)}</button>` +
      (i === cur && cities.length > 1 ? `<button type="button" class="x" data-del="${i}" aria-label="${esc(c.name)} entfernen">×</button>` : "") +
      `</div>`).join("");
  }

  function render(c, w) {
    const now = w.current, k = kind(now.weather_code), night = !now.is_day;
    $("sky").innerHTML = scene(k, night);
    $("city").textContent = c.name;
    $("temp").textContent = r(now.temperature_2m) + "°";
    $("cond").textContent = label(now.weather_code, now.is_day) + " · gefühlt " + r(now.apparent_temperature) + "°";
    const d = w.daily;
    $("meta").innerHTML = [
      `Höchst ${r(d.temperature_2m_max[0])}° / Tiefst ${r(d.temperature_2m_min[0])}°`,
      `Regen ${d.precipitation_probability_max[0] ?? 0} %`,
      `Wind ${r(now.wind_speed_10m)} km/h`,
      `Luftfeuchte ${r(now.relative_humidity_2m)} %`
    ].map(s => `<span>${esc(s)}</span>`).join("");

    // Stunden: ab der aktuellen Stunde 24 Stück
    const h = w.hourly, start = Math.max(0, h.time.findIndex(t => t >= now.time.slice(0, 13)));
    $("hours").innerHTML = h.time.slice(start, start + 24).map((t, j) => {
      const i = start + j, p = h.precipitation_probability[i];
      return `<div class="h"><small>${j ? +t.slice(11, 13) + " Uhr" : "Jetzt"}</small>${icon(kind(h.weather_code[i]), !h.is_day[i])}<b>${r(h.temperature_2m[i])}°</b>${p >= 30 ? `<span class="p">${p} %</span>` : ""}</div>`;
    }).join("");

    // Tage: Balken zeigt Tiefst- bis Höchstwert auf gemeinsamer Skala
    const mn = Math.min(...d.temperature_2m_min), mx = Math.max(...d.temperature_2m_max), sp = Math.max(1, mx - mn);
    $("days").innerHTML = d.time.map((t, i) => {
      const [y, m, dd] = t.split("-").map(Number), date = new Date(y, m - 1, dd);
      const lo = d.temperature_2m_min[i], hi = d.temperature_2m_max[i], p = d.precipitation_probability_max[i] ?? 0;
      return `<div class="d"><span>${i ? WD[date.getDay()] + ", " + dd + "." : "Heute"}${p >= 40 ? `<span class="rain">${p} % Regen</span>` : ""}</span>` +
        `${icon(kind(d.weather_code[i]), false)}<span class="lo">${r(lo)}°</span>` +
        `<div class="track" title="${esc(LABEL[d.weather_code[i]] || "")}"><i style="left:${(lo - mn) / sp * 100}%;right:${(mx - hi) / sp * 100}%"></i></div>` +
        `<span class="hi">${r(hi)}°</span></div>`;
    }).join("");
  }

  function status(text, err) {
    $("status").textContent = text;
    $("status").className = "status" + (err ? " err" : "");
  }

  let lastLoad = 0, busy = 0;
  async function refresh() {
    const c = cities[cur], ticket = ++busy;
    renderCities();
    status("Lade Wetter für " + c.name + " …");
    try {
      const w = await getWeather(c);
      if (ticket !== busy) return; // inzwischen wurde eine andere Stadt gewählt
      render(c, w);
      lastLoad = Date.now();
      status("Stand: " + new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + " Uhr");
    } catch (e) {
      if (ticket !== busy) return;
      status("Das Wetter konnte gerade nicht geladen werden. Prüf deine Internetverbindung – in einer Minute versuche ich es noch einmal.", true);
      setTimeout(() => { if (ticket === busy) refresh(); }, 60 * 1000);
    }
  }

  function select(i) {
    cur = i;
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
