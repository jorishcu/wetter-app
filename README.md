# Mein Wetter

Eine Wetter-App für den Browser, die **sechs Wettermodelle vergleicht** und daraus eine gemeinsame Vorhersage macht – für jede Stadt der Welt.

## So funktioniert die Vorhersage

- **Modelle:** ICON (Deutscher Wetterdienst), ECMWF (Europa), GFS (USA), ARPEGE/AROME (Météo-France), UKMO (Met Office) und GEM (Kanada).
- **Gemeinsame Vorhersage:** der Median aller Modelle, also der Wert in der Mitte. Ausreißer verfälschen ihn kaum.
- **Einigkeit:** Wie weit die Modelle auseinanderliegen – bis 1,5° hoch, bis 3° mittel, darüber gering.
- **Regen:** gezählt wird, wie viele Modelle Regen erwarten (z. B. „5/6 Regen“).

- **Daten:** [Open-Meteo](https://open-meteo.com/) – kostenlos, ohne Anmeldung und ohne Schlüssel (Lizenz CC BY 4.0).
- **Aktualisierung:** Die Seite holt die Daten beim Öffnen und danach alle 15 Minuten neu.
- **Städte:** Über die Suche hinzufügen, mit × entfernen. Die Liste merkt sich der Browser.

## Dateien

| Datei        | Was drin steht                                   |
|--------------|--------------------------------------------------|
| `index.html` | Aufbau der Seite                                 |
| `style.css`  | Aussehen (Farben, Schriften, Abstände)           |
| `app.js`     | Logik: Wetter laden, Suche, Zeichnungen          |

## Online stellen

Die Seite wird über **GitHub Pages** veröffentlicht: *Settings → Pages → Branch `main`, Ordner `/ (root)` → Save*.
