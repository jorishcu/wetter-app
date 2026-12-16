// Design-Einstellungen sofort beim Laden anwenden (vor dem Zeichnen der Seite, damit nichts flackert)
window.DESIGN_DEFAULT = { accent: "#2f7fd0", theme: "auto", r: 1, cards: "solid", border: "on", bg: "plain", fs: 1, font: "modern", motion: "on" };
window.FONTS = {
  modern: "Outfit, system-ui, sans-serif",
  rund: "ui-rounded, 'SF Pro Rounded', 'Arial Rounded MT Bold', 'Nunito', system-ui, sans-serif",
  klassisch: "Georgia, 'Iowan Old Style', 'Times New Roman', serif",
  schlicht: "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
};
window.applyDesign = function (d) {
  d = Object.assign({}, window.DESIGN_DEFAULT, d || {});
  var h = document.documentElement;
  h.style.setProperty("--blue", d.accent);
  h.style.setProperty("--r", d.r);
  h.style.setProperty("--fs", d.fs);
  h.style.setProperty("--font", window.FONTS[d.font] || window.FONTS.modern);
  h.dataset.theme = d.theme; h.dataset.cards = d.cards; h.dataset.border = d.border; h.dataset.bg = d.bg; h.dataset.motion = d.motion;
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute("content", d.accent);
  return d;
};
try { window.applyDesign(JSON.parse(localStorage.getItem("wetter-design") || "null")); } catch (e) { window.applyDesign(null); }
