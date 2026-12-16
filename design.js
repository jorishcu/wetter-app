// Design-Einstellungen sofort beim Laden anwenden (vor dem Zeichnen der Seite, damit nichts flackert)
window.DESIGN_DEFAULT = { accent: "#2f7fd0", theme: "auto", r: 1, cards: "solid", bg: "plain", fs: 1, font: "modern", motion: "on", look: "ruhig", tips: "on" };
window.FONTS = {
  modern: "Outfit, system-ui, sans-serif",
  klassisch: "Georgia, 'Iowan Old Style', 'Times New Roman', serif"
};
window.applyDesign = function (d) {
  d = Object.assign({}, window.DESIGN_DEFAULT, d || {});
  // ältere, feinere Stufen auf die heutigen umstellen
  d.r = +d.r >= 0.5 ? 1 : 0;
  d.fs = +d.fs < 0.95 ? 0.9 : +d.fs > 1.05 ? 1.15 : 1;
  if (!window.FONTS[d.font]) d.font = "modern";
  delete d.border;
  var h = document.documentElement;
  h.style.setProperty("--blue", d.accent);
  h.style.setProperty("--r", d.r);
  h.style.setProperty("--fs", d.fs);
  h.style.setProperty("--font", window.FONTS[d.font] || window.FONTS.modern);
  h.dataset.theme = d.theme; h.dataset.cards = d.cards; h.dataset.bg = d.bg; h.dataset.motion = d.motion; h.dataset.tips = d.tips === "off" ? "off" : "on";
  h.dataset.look = d.look === "bunt" ? "bunt" : "ruhig";
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute("content", d.accent);
  return d;
};
try { window.applyDesign(JSON.parse(localStorage.getItem("wetter-design") || "null")); } catch (e) { window.applyDesign(null); }
