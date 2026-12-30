# BesiCore auf dem iPhone

## Was nötig ist

Apple erlaubt den Bau von iPhone-Apps nur mit Xcode auf macOS. Auf einem Windows-Rechner allein lässt sich die App nicht erzeugen.

- Mac mit aktuellem Xcode (oder ein Cloud-Dienst mit macOS, siehe unten)
- Node.js 24 oder neuer
- iPhone mit iOS 16 oder neuer
- Apple-ID. Kostenlos: Die App läuft 7 Tage und muss dann neu installiert werden. Apple Developer Program (kostenpflichtig): ein Jahr Laufzeit und Verteilung über TestFlight

## Auf dem Mac bauen

1. Projektordner auf den Mac kopieren, einschließlich `src/data/private/seed.json`, ohne `node_modules`.
2. Im Projektordner:

   ```bash
   npm install
   npm run ios:sync
   npm run ios:open
   ```

3. In Xcode das Ziel **App** wählen, unter **Signing & Capabilities** das eigene Team eintragen. Ist die Bundle-ID `de.besicore.app` vergeben, eine eigene wählen.
4. iPhone per Kabel verbinden, auf dem iPhone den Entwicklermodus einschalten (Einstellungen, Datenschutz & Sicherheit), dann in Xcode auf Ausführen klicken.
5. Mit kostenloser Apple-ID beim ersten Start dem Entwickler vertrauen: Einstellungen, Allgemein, VPN & Geräteverwaltung.

`npx cap sync ios` bricht unter Windows mit „EPERM … symlink“ ab, weil Windows das Anlegen symbolischer Links nur im Entwicklermodus erlaubt. Der Schritt gehört auf den Mac.

## Ohne eigenen Mac

`.github/workflows/ios-pruefen.yml` übersetzt die App auf einem macOS-Rechner von GitHub, von Hand gestartet unter „Actions“. Das prüft, ob der Swift-Code übersetzt. Eine App mit deinen Startdaten darf dort nicht entstehen, das Repository ist öffentlich. Für die Installation auf dem iPhone kommen Signatur und TestFlight hinzu, dafür ist das Apple Developer Program nötig.

## Als Web-App auf dem Startbildschirm

Der Weg ohne Xcode, dafür ohne iPhone-Kalender: siehe [Web-App.md](Web-App.md).

## Berechtigungen

| Schlüssel in `Info.plist` | Wofür |
|---|---|
| `NSCalendarsFullAccessUsageDescription` | Termine lesen ab iOS 17. Apple bietet kein reines Leserecht, das Plugin enthält aber keine Schreibfunktion |
| `NSCalendarsUsageDescription` | Dasselbe für iOS 16 |
| `NSCameraUsageDescription` | Übungsfotos direkt aufnehmen |

Mitteilungen fragt die App erst ab, wenn die erste Erinnerung eingeschaltet wird. Die Auswahl vorhandener Fotos braucht keine Berechtigung.

## Auf dem Gerät prüfen

Diese Punkte lassen sich nur auf einem echten iPhone testen:

- [ ] Kalenderzugriff erlauben, Termine von heute vergleichen, ganztägige und mehrtägige Termine
- [ ] Zugriff in den iPhone-Einstellungen entziehen, der Hinweis erscheint
- [ ] Termin im Kalender ändern, zu BesiCore zurückkehren, die Änderung ist da
- [ ] Erinnerung bei geschlossener App
- [ ] Sicherung über „In Dateien sichern“ speichern und wieder einlesen
- [ ] App beenden und neu starten, alle Daten sind da
- [ ] Abstände an Notch und Home-Anzeige, Verhalten der Tastatur in Dialogen
