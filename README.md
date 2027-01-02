# BesiCore

Your Life. Your Control. App: <https://sambesi07.github.io/besicore/>

Persönlicher Life-Organizer für Training, Mobility, Zucker-Log, Aufgaben und Finanzen.

React, TypeScript, Capacitor. Alle Daten bleiben auf dem Gerät, es gibt keinen Server und kein Tracking.

## Starten (Windows, Mac, Linux)

Voraussetzung: Node.js 24 oder neuer.

```powershell
npm install
npm run dev
```

Danach <http://localhost:5173> öffnen. Liegt `src/data/private/seed.json` auf dem Rechner, sind diese Startdaten beim ersten Start schon geladen.

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklung, nur auf diesem Rechner erreichbar |
| `npm run dev:wlan` | Wie `dev`, zusätzlich im WLAN erreichbar. Jeder im selben Netz kann die Startdaten dann sehen |
| `npm test` | Tests für Finanzen, Datum, Logs, Aufgaben, Sicherung |
| `npm run e2e` | Bedienabläufe in Chrome gegen den fertigen Build mit erfundenen Beispieldaten |
| `npm run build` | Web-Version **ohne** private Finanzdaten in `dist`, bricht ab, falls doch welche enthalten sind |
| `npm run build:privat` | Version **mit** privaten Startdaten, in `dist-privat`, nur für die eigene iPhone-App. Nie veröffentlichen |
| `npm run ios:sync` | Privater Build und Übernahme ins iOS-Projekt (auf dem Mac) |

## Auf dem iPhone

Als Web-App: [docs/Web-App.md](docs/Web-App.md). Als native App: [docs/iOS.md](docs/iOS.md).

## Private Daten

- `src/data/private/seed.json` enthält die Finanz-Startdaten und ist per `.gitignore` ausgeschlossen, ebenso Excel-Dateien, Sicherungen und CSV-Exporte.
- `npm run build` bindet diese Datei nicht ein. Enthalten ist nur `src/data/startdaten.verschluesselt.json` (AES-256-GCM). Unter Finanzen werden die Daten einmal mit dem Code freigeschaltet.
- `npm run startdaten` verschlüsselt `seed.json` neu. Der Code steht in `src/data/private/code.txt`, wird beim ersten Mal zufällig erzeugt und darf nicht veröffentlicht werden.
- Sicherungen sind unverschlüsselt.
- Die fertige Web-Version verbietet per Content-Security-Policy jede Verbindung zu fremden Servern.

## Aufbau

| Ort | Inhalt |
|---|---|
| `src/design/tokens.css` | Zentrale Designkonfiguration: Farben, Glas, Radien, Bewegung |
| `src/components` | Wiederverwendbare Bausteine. `WeekLog` ist die eine Karte für alle vier Logs |
| `src/lib/finance.ts` | Finanzberechnung, reine Funktionen in Cent |
| `src/lib/dates.ts` | Datumslogik für Europe/Berlin |
| `src/data/schema.ts` | Datenmodell mit Prüfung aller Felder |
| `src/data/storage.ts` | Austauschbare Speicherschicht (IndexedDB) |
| `src/data/backup.ts` | Sicherung und Zusammenführen zweier Datenstände |
| `src/native` | Mitteilungen, Dateien, Zweitkopie auf dem iPhone |

## Automatische Tageswertung

Ein vergangener Tag ohne Eintrag zählt bei Hüfte und Schulter & Nacken als „Nicht gemacht“ (rotes X), beim Training als Restday (RD) und beim Zucker-Log als süßigkeitenfrei (Haken). Das wird berechnet und nicht gespeichert (`dayStatus` in `src/lib/logs.ts`), eigene Einträge haben immer Vorrang. Gewertet wird ab `autoFrom`, dem Tag der ersten Nutzung.

## Rechenregeln

- **Tagesbudget:** `floor(Budget × Tag / Tage) − floor(Budget × (Tag − 1) / Tage)`. Die Summe ergibt immer exakt das Monatsbudget.
- **Wochenbudget:** Summe der Tagesbudgets von Montag bis Sonntag. Am Monatsende wird die Woche geteilt, ab dem 1. gilt das neue Monatsbudget. Rest oder Überzug wird nicht übertragen. Alle Abschnitte eines Monats ergeben genau das Monatsbudget.
- **Kontostand:** zuletzt bestätigter Stand plus Buchungen danach. Eine Buchung gilt als enthalten, wenn sie vor dem Tag des Stands liegt oder am selben Tag vorher erfasst wurde. In jeder Buchung lässt sich das ändern.
- **Fixe Posten:** werden am eingestellten Tag automatisch gebucht, am Wochenende und an gesetzlichen Feiertagen in NRW am nächsten Werktag. Angaben von Hand haben Vorrang. Ohne Tag bestätigt man jede Zahlung selbst.
- **Offene Zahlungen:** ohne Tag oder auf offen gesetzt, bleiben eingeplant, bis sie bestätigt sind, auch aus Vormonaten. Monate vor dem ersten bestätigten Kontostand zählen nicht.
- **Prognose:** Kontostand plus offene Einnahmen minus offene fixe Ausgaben minus Restbudgets (je Kategorie mindestens 0 €), danach zwölf Monate aufeinander aufbauend.
- **Kontostand mit Datum in einem späteren Monat:** bleibt bis dahin unverändert, gerechnet wird ab diesem Monat.

## Vorbereitung einer Synchronisation

Jeder Datensatz hat eine ID und einen Änderungszeitpunkt, Löschungen hinterlassen einen Vermerk. `mergeData` in `src/data/backup.ts` vereint zwei Stände, die neuere Änderung gewinnt. Bis ein Dienst angebunden ist, geht die Übertragung per Sicherung und „Zusammenführen“ in den Einstellungen.
