# BesiCore als Web-App

Die Web-App läuft auf iPhone, Tablet und PC, auch offline. Deine Einträge bleiben im Speicher des jeweiligen Geräts. Der Anbieter liefert nur die leere App aus und bekommt deine Daten nicht.

Erinnerungen erscheinen nur, solange die App geöffnet ist. Ausnahme: An den Kontostand am Monatsende erinnert ein Kalendertermin (`public/kontostand-erinnerung.ics`), den man in den Einstellungen selbst hinzufügt.

## 1. Adresse

Die App liegt auf GitHub Pages: <https://sambesi07.github.io/besicore/>

Die Adresse ist öffentlich. Wer sie öffnet, sieht eine leere App, nicht deine Daten. Suchmaschinen werden gebeten, die Seite nicht aufzunehmen.

**Die Adresse später nicht wechseln**, also auch das Repository nicht umbenennen. Der Speicher hängt an ihr, unter einer neuen Adresse startet die App leer. Vor einem Wechsel eine Sicherung speichern.

## 2. Was öffentlich ist

Der Quellcode ist öffentlich, deine Finanzdaten nicht. `src/data/private/seed.json`, Excel-Dateien, CSV-Exporte, Sicherungen und `dist-privat` sind per `.gitignore` ausgeschlossen. Die Veröffentlichung bricht zusätzlich ab, falls eine solche Datei doch im Repository landet.

## 3. Auf dem iPhone installieren

1. <https://sambesi07.github.io/besicore/> in Safari öffnen.
2. Teilen, dann „Zum Home-Bildschirm“.
3. BesiCore ab jetzt nur über das neue Symbol öffnen.

Zuerst installieren, dann Daten eintragen: Die installierte App und Safari haben getrennte Speicher.

## 4. Daten übernehmen

1. Am PC in der App, in der deine Daten stehen: Einstellungen, „Vollständige Sicherung speichern“.
2. Datei auf das iPhone bringen, am besten per Kabel oder über deine eigene iCloud Drive. Sie ist unverschlüsselt, also nicht per E-Mail oder Messenger verschicken.
3. In BesiCore auf dem iPhone: Einstellungen, „Sicherung wiederherstellen“, dann „Ersetzen“ wählen.
4. Die übertragene Datei danach löschen.

Geräte gleichen sich nicht automatisch ab. Am einfachsten führst du BesiCore nur auf einem Gerät.

## 5. Aktualisieren

Jeder Push auf `main` geht nach bestandenen Tests direkt online (`.github/workflows/veroeffentlichen.yml`). Schlägt eine Prüfung fehl, bleibt die alte Version online. Beim nächsten Öffnen meldet die App „Neue Version verfügbar“. Nach dem Tippen auf „Aktualisieren“ lädt sie neu, deine Daten bleiben erhalten.

## Datenverlust vermeiden

Die Daten gibt es nur auf dem Gerät. Wer das Symbol vom Home-Bildschirm löscht oder das iPhone wechselt, kann sie verlieren. Speichere regelmäßig eine Sicherung. In den Einstellungen steht, wann die letzte war.

## Auf dem iPhone prüfen

- [ ] App startet über das Symbol ohne Safari-Leiste
- [ ] App startet im Flugmodus
- [ ] Eintrag bleibt nach dem Schließen erhalten
- [ ] Sicherung speichern öffnet den Teilen-Dialog, „In Dateien sichern“ klappt
- [ ] Sicherung lässt sich einlesen
