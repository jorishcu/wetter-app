# Mein Wetter

Eine Wetter-App für den Browser, die **sechs Wettermodelle vergleicht** und daraus eine gemeinsame Vorhersage macht – für jede Stadt der Welt.

## So funktioniert die Vorhersage

- **Modelle:** ICON (Deutscher Wetterdienst), ECMWF (Europa), GFS (USA), ARPEGE/AROME (Météo-France), UKMO (Met Office) und GEM (Kanada).
- **Gemeinsame Vorhersage:** der gewichtete Median aller Modelle, also der Wert in der Mitte. Ausreißer verfälschen ihn kaum. ECMWF und (in Europa) ICON zählen 1,5-fach.
- **Ensembles:** ICON, ECMWF und GFS rechnen je 31–51-mal mit leicht veränderten Startwerten (zusammen 122 Läufe). Daraus kommt die Regenwahrscheinlichkeit in Prozent.
- **14 Tage:** Wo nur noch 1–2 Modelle rechnen, fließen die Ensembles in Temperatur und Regen mit ein.
- **Einigkeit:** Wie weit die Modelle auseinanderliegen – bis 1,5° hoch, bis 3° mittel, darüber gering.
- **Regenradar:** Radarbilder des Deutschen Wetterdienstes alle 5 Minuten – die letzte Stunde gemessen, 2 Stunden Vorhersage – als animierte Karte, dazu „Regen in X Minuten“ für den gewählten Ort (nur Deutschland und Grenzgebiete).
- **Check:** Wie genau waren die Modelle? Alte Vorhersagen (vom Vortag, Open-Meteo „Previous Runs“, für den Ort der Station) werden mit den Messwerten der nächsten Wetterstation (DWD über Bright Sky) der letzten 1, 3, 7 oder 14 Tage verglichen – mittlerer Temperaturfehler, Tendenz zu warm/kalt und Regen-Trefferquote pro Tag. Dazu **Regen nach Uhrzeit**: eine Zeitleiste (gemessener gegen vorhergesagten Regen, Stunde für Stunde) und je Modell der Anteil Treffer, knapp daneben (±2 Std.), verpasst und Fehlalarm.
- **Selbstlernend:** Einmal am Tag vergleicht die App die Vorhersagen der letzten 30 Tage mit der nächsten Wetterstation. Daraus lernt sie je Modell ein Gewicht für Temperatur und eines für Regen (wer genauer war, zählt mehr; ×0,5 bis ×3) und eine Korrektur für Höchst- und Tiefstwert (wenn ein Modell hier meist zu warm oder zu kalt liegt). Die gemeinsame Vorhersage nutzt diese Werte. Im Check zeigt die Zeile „Gelernt“ ehrlich, wie gut das geklappt hätte: Jeder geprüfte Tag nutzt nur, was vor diesem Tag bekannt war. Gespeichert wird das nur im Browser (`wetter-gelernt`), abschaltbar im Check (An/Aus). Ohne Station in der Nähe gelten die festen Gewichte.
- **Ansichten:** 48-Stunden-Kurven für Temperatur und Regen mit allen Modellen, 7- oder 14-Tage-Liste, Modellvergleich pro Tag und eine Einzelansicht pro Modell mit Wettertexten.

- **Daten:** [Open-Meteo](https://open-meteo.com/) – kostenlos, ohne Anmeldung und ohne Schlüssel (Lizenz CC BY 4.0).
- **Aktualisierung:** Die Seite holt die Daten beim Öffnen und wenn man sie nach mehr als 5 Minuten wieder öffnet.
- **Städte:** Über die Suche hinzufügen, mit × entfernen. Die Liste merkt sich der Browser.

## Dateien

| Datei        | Was drin steht                                   |
|--------------|--------------------------------------------------|
| `index.html` | Aufbau der Seite                                 |
| `style.css`  | Aussehen (Farben, Schriften, Abstände)           |
| `app.js`     | Logik: Wetter laden, Suche, Zeichnungen, Radar   |
| `sky.js`     | Ruhiger, animierter Himmel (WebGL-Shader) hinter der Startseite |
| `vendor/leaflet/` | Kartenbibliothek [Leaflet](https://leafletjs.com/) 1.9.4 (BSD-Lizenz) |

## Online stellen

Die Seite wird über **GitHub Pages** veröffentlicht: *Settings → Pages → Branch `main`, Ordner `/ (root)` → Save*.

## Als App installieren

Die Seite lässt sich wie eine App auf den Startbildschirm legen (iPhone: Safari → Teilen → „Zum Home-Bildschirm“; Android: Chrome → Menü → „App installieren“). Das Symbol liegt in `icons/`, Name und Farben stehen in `manifest.webmanifest`. `sw.js` lädt immer zuerst aus dem Internet und zeigt nur ohne Verbindung die zuletzt gespeicherte Seite.

## Design

Der Stil „Ruhig“ (Standard) ist in Figma entworfen: Datei „Wetter-App – Minimal-Design“ mit den Himmel-Stimmungen (Klar, Dämmerung, Bewölkt, Regen, Schnee, Gewitter, Nacht) und der Startseite für Tag und Nacht. Der Himmel ist ein WebGL-Shader in `sky.js`, der die Farben aus Figma nutzt: weiche Lichtflecken treiben langsam, dazu je nach Wetter Sterne, feiner Regen, Schnee oder Wetterleuchten. In den Einstellungen unter Design → Stil bringt „Verspielt“ das gezeichnete Wetterbild zurück; „Bewegung: Aus“ hält den Himmel an.

## Bedienung

- Untere Leiste im „Liquid Glass“-Stil (wie iOS 26): eine schwebende, durchscheinende Glas-Pille mit vier Reitern – **Startseite**, **Vorschau** (Stunden-Verlauf, Tage und Radar), **Check** und **Einstellungen**. Beim Runterscrollen schrumpft sie auf die Symbole, beim Hochscrollen kommt sie zurück. Auf dem Handy wechselt Wischen nach links/rechts den Reiter.
- Einstellungen: **Ort** (Stadt suchen, Mein Standort, Orte entfernen), **Startseite**, **Design** und **Info** (so entsteht die Vorhersage, die Modelle).
- „Mein Standort“ zeigt den Namen des Ortsteils (OpenStreetMap/Nominatim), z. B. „HafenCity, Hamburg“.
- Temperaturbalken sind nach Temperatur eingefärbt (blau kalt, fast weiß um 0°, gelb mild, orange um 20°, rot ab 30°).
- Startseite selbst bauen: Einstellungen → Startseite – Bausteine an/aus (+/−) und Reihenfolge (↑/↓): Regen-Kurzmeldung, Kurz gesagt, 24 Stunden, kleines Regenradar, Temperatur- und Regen-Kurve, 7 Tage, UV-Index, genauestes Modell. Gespeichert nur auf dem eigenen Gerät.
- Design selbst wählen (Einstellungen → Design): Akzentfarbe, hell/dunkel, Hintergrund, durchsichtige Kästen, Rahmen, Ecken, Schriftgröße, Schriftart, Bewegung und Erklärtexte (an/aus: blendet Hinweise wie „Tipp einen Tag an …“ oder „Fahr mit dem Finger über die Kurve“ aus; Legenden, Messwerte und Quellen bleiben). `design.js` wendet die gespeicherte Wahl schon vor dem Zeichnen an.
