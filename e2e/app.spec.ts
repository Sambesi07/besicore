import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const iphone = { width: 390, height: 844 };
/** Donnerstag, 14. Januar 2027, 11:00 Uhr in Berlin */
const NOW = '2027-01-14T10:00:00Z';

async function open(page: Page, path = 'dashboard', time = NOW) {
  await page.clock.install({ time: new Date(time) });
  await page.goto(`/#/${path}`);
  await expect(page.locator('h1')).toBeVisible();
}
const go = async (page: Page, path: string) => { await page.evaluate((p) => { location.hash = `#/${p}`; }, path); };
const card = (page: Page, title: string) => page.locator('section.glass').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
const day = (page: Page, category: string, name: string) => page.getByRole('button', { name: new RegExp(`^${category}, ${name},`) });
const text = (s: string) => s.replace(/ /g, '\u00a0');
/** Wartet, bis der Datensatz wirklich in der Datenbank liegt. */
const settle = (page: Page) => page.waitForTimeout(150);

test.use({ viewport: iphone });

test('Wochen-Logs: abhaken, zählen, speichern, wieder entfernen', async ({ page }) => {
  await open(page);
  for (const [name, unit] of [['Gym Workout', '4 Einheiten'], ['Hüftmobility', '7 Tage'], ['Schulter & Nacken Mobility', '7 Tage']]) {
    await day(page, name, 'Montag').click();
    await day(page, name, 'Donnerstag').click();
    await expect(card(page, name)).toContainText(`2 / ${unit}`);
    await expect(day(page, name, 'Freitag')).toBeDisabled();
    await expect(day(page, name, 'Montag').locator('.dot')).toHaveCSS('background-color', 'rgb(198, 244, 50)');
  }
  await settle(page);
  await page.reload();
  await expect(card(page, 'Gym Workout')).toContainText('2 / 4');
  await day(page, 'Gym Workout', 'Montag').click();
  await expect(card(page, 'Gym Workout')).toContainText('1 / 4');
  await expect(day(page, 'Gym Workout', 'Montag')).toHaveAttribute('aria-pressed', 'false');
});

test('Alle sieben Tage und Karten passen auf das kleinste iPhone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page);
  await expect(page.locator('.week')).toHaveCount(4);
  await expect(page.locator('main section.glass')).toHaveCount(7);
  const boxes = await page.locator('.day').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.right, r.width]));
  expect(boxes).toHaveLength(28);
  for (const [l, r, w] of boxes) { expect(l).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(320); expect(w).toBeGreaterThanOrEqual(34); }
  // Kein Kartentitel ragt in die Kennzahl daneben
  for (const p of ['dashboard', 'gym', 'huefte', 'nacken', 'zucker', 'todo', 'finanzen/uebersicht', 'finanzen/kontostand', 'einstellungen']) {
    await go(page, p);
    await page.waitForTimeout(100);
    expect(await page.locator('main .card-head h2').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent)), p).toEqual([]);
  }
});

test('Wochenwechsel passiert von selbst, alte Woche bleibt bearbeitbar', async ({ page }) => {
  await open(page, 'dashboard', '2027-01-03T22:59:00Z'); // Sonntag 23:59
  await day(page, 'Gym Workout', 'Sonntag').click();
  await expect(card(page, 'Gym Workout')).toContainText('1 / 4');
  await page.clock.runFor(90_000);
  await expect(page.locator('.page-head')).toContainText('Montag, 4. Januar 2027');
  await expect(card(page, 'Gym Workout')).toContainText('0 / 4');
  await go(page, 'gym');
  await page.getByRole('button', { name: 'Woche zurück' }).click();
  await expect(card(page, 'Wochenübersicht')).toContainText('KW 53');
  await expect(card(page, 'Wochenübersicht')).toContainText('1 / 4');
  await day(page, 'Gym Workout', 'Dienstag').click();
  await expect(card(page, 'Wochenübersicht')).toContainText('2 / 4');
});

test('Wochenziel ändern lässt frühere Wochen unverändert', async ({ page }) => {
  await open(page, 'gym');
  await page.getByRole('button', { name: 'Woche zurück' }).click();
  await day(page, 'Gym Workout', 'Montag').click();
  await page.getByRole('button', { name: 'Wochenziel verringern' }).click();
  await expect(card(page, 'Wochenübersicht')).toContainText('1 / 4');
  await page.getByRole('button', { name: 'Woche vor' }).click();
  await expect(card(page, 'Wochenübersicht')).toContainText('0 / 3');
});

test('Gym: mehrere Bereiche eintragen und eigenen anlegen', async ({ page }) => {
  await open(page, 'gym');
  await expect(card(page, 'Bereiche').locator('li .grow')).toHaveText(['Bizeps', 'Trizeps', 'Rücken', 'Bauch', 'Beine', 'Ausdauer', 'Hyrox']);
  await page.getByLabel('Neuer Bereich').fill('Schultern');
  await page.getByRole('button', { name: 'Bereich hinzufügen' }).click();
  await page.getByRole('button', { name: 'Eintragen' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Schultern' })).toBeVisible();
  const area = (name: string) => page.getByRole('dialog').getByRole('button', { name });
  for (const n of ['Hyrox', 'Rücken', 'Bizeps']) await area(n).click();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(card(page, 'Trainingshistorie')).toContainText('Bizeps, Rücken, Hyrox');
  await expect(card(page, 'Wochenübersicht')).toContainText('1 / 4');
  await expect(card(page, 'Bereiche').getByText('1 Einheit', { exact: true })).toHaveCount(3);
  // Nach dem Neuladen einen Bereich wieder abwählen
  await settle(page);
  await page.reload();
  await card(page, 'Trainingshistorie').getByRole('button').click();
  for (const n of ['Hyrox', 'Rücken', 'Bizeps']) await expect(area(n)).toHaveAttribute('aria-pressed', 'true');
  await expect(area('Beine')).toHaveAttribute('aria-pressed', 'false');
  await area('Rücken').click();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(card(page, 'Trainingshistorie')).toContainText('Bizeps, Hyrox');
});

test('Automatische Wertung am Tagesende: X, RD und Haken', async ({ page }) => {
  await open(page, 'dashboard', '2027-01-12T22:59:00Z'); // Dienstag 23:59
  const all = ['Gym Workout', 'Hüftmobility', 'Schulter & Nacken Mobility', 'Zucker Log'];
  for (const n of all) await expect(day(page, n, 'Dienstag')).toHaveAccessibleName(/2027$/); // heute noch offen
  await page.clock.runFor(90_000);
  await expect(page.locator('.page-head')).toContainText('Mittwoch, 13. Januar 2027');
  await expect(day(page, 'Gym Workout', 'Dienstag').locator('.dot')).toHaveText('RD');
  for (const n of ['Hüftmobility', 'Schulter & Nacken Mobility']) {
    await expect(day(page, n, 'Dienstag')).toHaveAccessibleName(/Nicht gemacht$/);
    await expect(day(page, n, 'Dienstag').locator('.dot')).toHaveCSS('color', 'rgb(255, 85, 85)');
    await expect(card(page, n)).toContainText('0 / 7');
  }
  await expect(day(page, 'Zucker Log', 'Dienstag')).toHaveAttribute('aria-pressed', 'true');
  await expect(card(page, 'Zucker Log')).toContainText('1 / 7');
  for (const n of all) { // Tage vor der ersten Nutzung und heute bleiben offen
    await expect(day(page, n, 'Montag')).toHaveAccessibleName(/2027$/);
    await expect(day(page, n, 'Mittwoch')).toHaveAccessibleName(/2027$/);
  }
  // Nachtragen geht weiterhin, Entfernen führt zurück zur automatischen Wertung
  await day(page, 'Hüftmobility', 'Dienstag').click();
  await day(page, 'Gym Workout', 'Dienstag').click();
  await expect(card(page, 'Hüftmobility')).toContainText('1 / 7');
  await expect(card(page, 'Gym Workout')).toContainText('1 / 4');
  await day(page, 'Gym Workout', 'Dienstag').click();
  await expect(day(page, 'Gym Workout', 'Dienstag').locator('.dot')).toHaveText('RD');
  await settle(page);
  await page.reload();
  await expect(card(page, 'Hüftmobility')).toContainText('1 / 7');
  await expect(card(page, 'Zucker Log')).toContainText('1 / 7');
});

test('Zucker: X mit einem Tipp setzen und zurücknehmen', async ({ page }) => {
  await open(page);
  const today = day(page, 'Zucker Log', 'Donnerstag');
  await today.click();
  await expect(today).toHaveAccessibleName(/Süßigkeiten gegessen$/);
  await expect(today.locator('.dot')).toHaveCSS('color', 'rgb(255, 85, 85)');
  await expect(card(page, 'Zucker Log')).toContainText('0 / 7');
  await today.click();
  await expect(today).toHaveAccessibleName(/2027$/);
  await today.click();
  await settle(page);
  await page.clock.setFixedTime(new Date('2027-01-16T10:00:00Z'));
  await page.reload();
  await expect(today).toHaveAccessibleName(/Süßigkeiten gegessen$/);
  await expect(day(page, 'Zucker Log', 'Freitag')).toHaveAttribute('aria-pressed', 'true');
  await expect(card(page, 'Zucker Log')).toContainText('1 / 7');
  await day(page, 'Zucker Log', 'Freitag').click();
  await expect(card(page, 'Zucker Log')).toContainText('0 / 7');
  await day(page, 'Zucker Log', 'Freitag').click();
  await go(page, 'zucker');
  await expect(page.locator('.tile', { hasText: 'Aktuelle Serie' })).toContainText('1 Tag');
  await page.getByRole('button', { name: 'Eintragen' }).click();
  await expect(page.getByRole('radio', { name: 'Süßigkeiten gegessen' })).toBeChecked();
  await page.getByRole('radio', { name: 'Kein Eintrag' }).click();
  await expect(page.getByRole('dialog')).toContainText('ab Mitternacht automatisch als „Süßigkeitenfrei“');
  await page.getByRole('radio', { name: 'Süßigkeitenfrei' }).click();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.locator('.tile', { hasText: 'Aktuelle Serie' })).toContainText('2 Tage');
});

test('Mobility: Übung mit Bild und Routine, Bereiche getrennt', async ({ page }) => {
  await open(page, 'huefte');
  await page.getByRole('button', { name: 'Übung anlegen' }).click();
  await page.getByLabel('Name').fill('90/90 Stretch');
  await page.getByLabel('Sätze').fill('3');
  await page.getByLabel('Dauer (Sek.)').fill('60');
  await page.locator('input[type=file]').setInputFiles('public/icons/icon-192.png');
  await expect(page.locator('.photo')).toBeVisible();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(card(page, 'Übungen und Routinen')).toContainText('3 Sätze, 1 Min.');
  await page.getByRole('radio', { name: 'Routinen' }).click();
  await page.getByRole('button', { name: 'Routine anlegen' }).click();
  await page.getByLabel('Name').fill('Morgens');
  await page.getByRole('checkbox', { name: '90/90 Stretch' }).click();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(card(page, 'Übungen und Routinen')).toContainText('1 Übung');
  await settle(page);
  await page.reload();
  await expect(page.locator('img.thumb')).toBeVisible();
  await go(page, 'nacken');
  await expect(card(page, 'Übungen und Routinen')).toContainText('Lege deine erste Übung');
});

test('Aufgaben: anlegen, abhaken, bearbeiten, löschen, rückgängig', async ({ page }) => {
  await open(page);
  const todo = card(page, 'To-do-Liste');
  await todo.getByPlaceholder('Neue Aufgabe').fill('Reifen wechseln');
  await page.keyboard.press('Enter');
  await todo.getByPlaceholder('Neue Aufgabe').fill('Einkaufen');
  await page.keyboard.press('Enter');
  await expect(todo).toContainText('0 / 2 erledigt');
  await page.getByRole('checkbox', { name: 'Einkaufen erledigen' }).click();
  await expect(todo).toContainText('1 / 2 erledigt');
  await expect(page.locator('.done-text')).toHaveCSS('text-decoration-line', 'line-through');
  await page.getByRole('checkbox', { name: 'Einkaufen wieder öffnen' }).click();
  await expect(todo).toContainText('0 / 2 erledigt');
  await page.getByRole('button', { name: 'Reifen wechseln bearbeiten' }).click();
  await page.getByLabel('Titel').fill('Winterreifen wechseln');
  await page.getByRole('radio', { name: 'Hoch' }).click();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(todo).toContainText('Hohe Priorität');
  await page.getByRole('button', { name: 'Einkaufen löschen' }).click();
  await expect(todo).toContainText('0 / 1 erledigt');
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(todo).toContainText('0 / 2 erledigt');
  await settle(page);
  await page.reload();
  await expect(card(page, 'To-do-Liste')).toContainText('Winterreifen wechseln');
});

test('Aufgaben: Wiederholung, Übertrag und Historie', async ({ page }) => {
  await open(page, 'todo');
  await page.getByRole('button', { name: 'Aufgabe anlegen' }).click();
  await page.getByLabel('Titel').fill('Müll rausbringen');
  await page.getByRole('radio', { name: 'Wöchentlich' }).click();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(card(page, 'Wiederkehrende Aufgaben')).toContainText('Do');
  await page.getByPlaceholder('Neue Aufgabe').fill('Steuer');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: /Unerledigte auf/ }).click();
  await expect(card(page, 'Heute')).toContainText('Keine Aufgaben');
  await page.getByRole('radio', { name: 'Woche', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Steuer erledigen' }).click();
  await page.getByRole('button', { name: 'Woche vor' }).click();
  await expect(card(page, 'Woche')).toContainText('Müll rausbringen');
  await page.getByRole('radio', { name: 'Erledigt' }).click();
  await expect(card(page, 'Erledigte Aufgaben')).toContainText('Steuer');
});

test('Budget: Monat groß, Wochenrichtwert klein, Überschreitung, ändern und löschen', async ({ page }) => {
  await open(page);
  const budget = card(page, 'Monatsbudget');
  const guide = budget.locator('.week-guide');
  // Beispieldaten: 500 € im Januar, davon 112,90 € für die Woche 11.–17.1.
  await expect(budget.locator('.card-meta')).toHaveText('Januar 2027');
  await expect(budget.locator('.big')).toHaveText(text('500,00 €'));
  await expect(guide.first()).toHaveText(/^Woche 11\.01\. – 17\.01\.noch 112,90\s€ von 112,90\s€$/);
  await expect(budget.locator('input[type=range]')).toHaveCount(0);
  await budget.getByLabel('Betrag').fill('30');
  await budget.getByLabel('Notiz (optional)').fill('Tanken');
  await budget.getByRole('button', { name: 'Hinzufügen' }).click();
  await expect(budget.locator('.big')).toHaveText(text('470,00 €'));
  await expect(guide.first()).toContainText(/noch 82,90\s€/);
  const fuel = budget.locator('.budget-row').first();
  await expect(fuel.locator('.left')).toHaveText(text('70,00 €'));
  await expect(fuel).toContainText(/Budget 100,00\s€/);
  // Wochenrichtwert pro Kategorie nur bei Essen & Trinken
  await expect(fuel.locator('.week-guide')).toHaveCount(0);
  await expect(budget.locator('.budget-row').nth(1).locator('.week-guide')).toHaveText(/^Diese Wochenoch 56,45\s€ von 56,45\s€$/);
  await expect(budget.locator('.budget-row').nth(2).locator('.week-guide')).toHaveCount(0);
  await expect(fuel.locator('.bar')).not.toHaveClass(/over/);
  await budget.getByLabel('Betrag').fill('80');
  await budget.getByRole('button', { name: 'Hinzufügen' }).click();
  await expect(fuel.locator('.left')).toHaveText(text('-10,00 €'));
  await expect(fuel.locator('.bar')).toHaveClass(/over/);
  await page.getByRole('button', { name: 'Rückgängig' }).last().click();
  await expect(budget.locator('.big')).toHaveText(text('470,00 €'));
  await budget.getByLabel('Betrag').fill('abc');
  await budget.getByRole('button', { name: 'Hinzufügen' }).click();
  await expect(budget.getByRole('alert')).toBeVisible();
  await settle(page);
  await page.reload();
  await expect(budget.locator('.big')).toHaveText(text('470,00 €'));

  await go(page, 'finanzen/historie');
  const list = card(page, 'Ausgaben');
  await page.getByLabel('Ausgaben durchsuchen').fill('gibtsnicht');
  await expect(list).toContainText('Keine Ausgabe passt');
  await page.getByLabel('Ausgaben durchsuchen').fill('tank');
  await list.getByRole('button', { name: /bearbeiten/ }).click();
  await page.getByRole('dialog').getByLabel('Betrag').fill('12,50');
  await page.getByRole('radio', { name: 'Essen' }).last().click();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(list).toContainText(text('12,50 €'));
  await page.getByLabel('Kategorie').first().selectOption('fuel');
  await expect(list).toContainText('Keine Ausgabe passt');
  await page.getByLabel('Kategorie').first().selectOption('all');
  await list.getByRole('button', { name: /bearbeiten/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
  await go(page, 'dashboard');
  await expect(card(page, 'Monatsbudget').locator('.big')).toHaveText(text('500,00 €'));
});

test('Budget startet am Monatswechsel frisch, die Woche endet am Monatsende', async ({ page }) => {
  await open(page, 'dashboard', '2027-03-31T10:00:00Z'); // Mittwoch, 31. März
  const budget = card(page, 'Monatsbudget'), guide = budget.locator('.week-guide').first();
  await expect(guide).toHaveText(/^Woche 29\.03\. – 31\.03\.noch 48,40\s€/); // 500 € × 3 / 31, je Kategorie auf Cent
  await budget.getByLabel('Betrag').fill('80');
  await budget.getByRole('button', { name: 'Hinzufügen' }).click();
  await expect(budget.locator('.big')).toHaveText(text('420,00 €'));
  await expect(guide).toContainText(/31,60\s€ über/);
  await expect(guide.locator('.danger')).toHaveCSS('color', 'rgb(255, 85, 85)');
  await page.getByRole('button', { name: 'Nächster Tag' }).click();
  await expect(budget.locator('.card-meta')).toHaveText('April 2027');
  await expect(budget.locator('.big')).toHaveText(text('500,00 €'));
  await expect(guide).toHaveText(/^Woche 01\.04\. – 04\.04\.noch 66,66\s€/); // 500 € × 4 / 30
  await go(page, 'finanzen/variabel');
  await expect(card(page, 'Wochenbudgets')).toContainText('29.03. – 31.03.2027');
  await expect(card(page, 'Wochenbudgets')).not.toContainText('04.2027');
});

test('Kontostand und Prognose: keine Doppelbuchungen', async ({ page }) => {
  await open(page, 'finanzen/uebersicht');
  const tile = (name: string) => page.locator('.tile', { hasText: name }).locator('strong');
  await expect(tile('Geplanter Überschuss')).toHaveText(text('775,00 €'));
  await page.getByRole('button', { name: 'Bestätigen', exact: true }).click();
  await expect(tile('Aktueller Kontostand')).toHaveText(text('1.000,00 €'));
  await expect(tile('Prognose Ende Januar')).toHaveText(text('1.775,00 €'));

  // Miete bestätigen: Kontostand sinkt, Prognose bleibt gleich
  await go(page, 'finanzen/ausgaben');
  await page.getByRole('button', { name: /Miete: Offen/ }).click();
  await page.getByRole('button', { name: 'Als abgebucht bestätigen' }).click();
  await expect(page.getByRole('button', { name: /Miete: Abgebucht/ })).toBeVisible();
  await go(page, 'finanzen/uebersicht');
  await expect(tile('Aktueller Kontostand')).toHaveText(text('300,00 €'));
  await expect(tile('Prognose Ende Januar')).toHaveText(text('1.775,00 €'));

  // Neuer Kontostand enthält alles bis jetzt
  await go(page, 'finanzen/kontostand');
  await page.getByRole('button', { name: 'Kontostand aktualisieren' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Kontostand' }).fill('250,00');
  await page.getByRole('checkbox', { name: /Ratenzahlung/ }).click();
  await page.getByRole('button', { name: 'Kontostand bestätigen' }).click();
  await expect(card(page, 'Aktueller Kontostand').locator('.big')).toHaveText(text('250,00 €'));
  await expect(card(page, 'Kontostandhistorie').locator('li')).toHaveCount(2);
  await go(page, 'finanzen/prognose');
  // 250 + 2000 Gehalt − 500 Budgets, Miete und Rate stecken im Kontostand
  await expect(card(page, 'Ende Januar 2027').locator('.big')).toHaveText(text('1.750,00 €'));
  const rows = card(page, 'Die nächsten zwölf Monate').locator('tbody tr');
  await expect(rows).toHaveCount(12);
  await expect(rows.first()).toContainText(text('2.525,00 €')); // Februar mit letzter Rate
  await expect(rows.nth(1)).toContainText(text('3.325,00 €')); // März ohne Rate
  await expect(rows.last()).toContainText('Januar 2028');
  await expect(page.locator('main canvas, main svg.chart')).toHaveCount(0);
});

test('Fixe Posten: Tag 31 im Februar, Betrag ab Monat, löschen', async ({ page }) => {
  await open(page, 'finanzen/ausgaben');
  await page.getByRole('button', { name: 'Ausgabe anlegen' }).click();
  await page.getByLabel('Bezeichnung').fill('Versicherung');
  await page.getByLabel('Betrag pro Monat').fill('10');
  await page.getByRole('textbox', { name: 'Abbuchungstag' }).fill('31');
  await page.getByRole('button', { name: 'Speichern' }).click();
  const list = card(page, 'Fixe Ausgaben');
  await expect(list).toContainText('Abbuchung am Mo, 01.02.2027 statt 31.01.');
  await page.getByRole('button', { name: 'Monat vor' }).click();
  await expect(list).toContainText('Abbuchung am Mo, 01.03.2027 statt 28.02.');
  await page.getByRole('button', { name: 'Monat vor' }).click();
  await expect(list).not.toContainText('Ratenzahlung');
  await expect(card(page, 'Nicht aktiv im März 2027')).toContainText('Ratenzahlung');
  await list.getByRole('button', { name: /^Versicherung/ }).first().click();
  await page.getByLabel('Betrag pro Monat').fill('15');
  await page.getByLabel('Neuer Betrag gilt ab').selectOption('2027-03');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(list).toContainText(text('15,00 €'));
  await page.getByRole('button', { name: 'Monat zurück' }).click();
  await expect(list).toContainText(text('10,00 €'));
  await list.getByRole('button', { name: /^Versicherung/ }).first().click();
  await page.getByRole('button', { name: 'Löschen' }).click();
  await page.getByRole('button', { name: 'Löschen' }).click();
  await expect(list).not.toContainText('Versicherung');
});

test('Fehlende Buchungstage gesammelt eintragen', async ({ page }) => {
  await open(page, 'finanzen/ausgaben');
  await page.getByRole('button', { name: 'Tage eintragen' }).click();
  await page.getByLabel('Abbuchungstag Miete').fill('45');
  await expect(page.getByRole('button', { name: 'Speichern' })).toBeDisabled();
  await page.getByLabel('Abbuchungstag Miete').fill('3');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(card(page, 'Fixe Ausgaben')).toContainText('Automatisch gebucht am 04.01.2027'); // der 3. ist ein Sonntag
  await expect(page.getByRole('button', { name: /Miete: Abgebucht/ })).toBeVisible();
  await expect(card(page, 'Abbuchungstag einstellen')).toContainText('Bei 1 Posten');
});

test('Budgetänderung gilt ab gewähltem Monat', async ({ page }) => {
  await open(page, 'finanzen/variabel');
  await page.getByRole('button', { name: 'Budget für Sprit ändern' }).click();
  await page.getByRole('textbox', { name: 'Monatsbudget' }).fill('200');
  await page.getByLabel('Gilt ab').selectOption('2027-02');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(card(page, 'Monatsbudgets')).toContainText(text('500,00 €'));
  await page.getByRole('button', { name: 'Monat vor' }).click();
  await expect(card(page, 'Monatsbudgets')).toContainText(text('600,00 €'));
});

test('Sicherung, Wiederherstellung und CSV', async ({ page }) => {
  await open(page);
  await day(page, 'Gym Workout', 'Montag').click();
  await go(page, 'einstellungen');
  const [backup] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Vollständige Sicherung speichern' }).click()]);
  expect(backup.suggestedFilename()).toBe('besicore-sicherung-2027-01-14.json');
  const file = await backup.path();
  await page.getByLabel('Benutzername').fill('Test');
  await go(page, 'dashboard');
  await expect(page.locator('h1')).toHaveText('Hallo, Test!');
  await day(page, 'Gym Workout', 'Montag').click();
  await go(page, 'einstellungen');
  const upload = page.locator('input[type=file]');
  await upload.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"x":1}') });
  await expect(page.locator('.toast')).toContainText('keine BesiCore-Sicherung');
  await upload.setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: await readFile(file) });
  await page.getByRole('button', { name: 'Daten ersetzen' }).click();
  await settle(page);
  await page.goto('/#/dashboard');
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Hallo, Alex!');
  await expect(card(page, 'Gym Workout')).toContainText('1 / 4');
  await go(page, 'einstellungen');
  await page.getByLabel('Daten für den Export').selectOption('logs');
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Als CSV speichern' }).click()]);
  expect(await readFile(await csv.path(), 'utf8')).toContain('11.01.2027;Gym Workout;Trainiert;Eingetragen');
});

test('Dashboard-Reihenfolge lässt sich ändern', async ({ page }) => {
  await open(page, 'einstellungen');
  await page.getByRole('button', { name: 'Hüftmobility nach oben' }).click();
  await go(page, 'dashboard');
  await expect(page.locator('main h2').first()).toHaveText('Hüftmobility');
});

test('Alle Karten nutzen dasselbe Glasdesign', async ({ page }) => {
  await open(page);
  const styles = new Set<string>();
  for (const p of ['dashboard', 'gym', 'huefte', 'zucker', 'todo', 'finanzen/uebersicht', 'finanzen/prognose', 'einstellungen']) {
    await go(page, p);
    await expect(page.locator('main .glass').first()).toBeVisible();
    for (const s of await page.locator('main .glass').evaluateAll((els) => els.map((e) => { const c = getComputedStyle(e); return [c.backgroundImage, c.backgroundColor, c.borderColor, c.borderRadius, c.boxShadow, c.backdropFilter].join('|'); }))) styles.add(s);
  }
  expect(styles.size).toBe(1);
  expect([...styles][0]).toContain('blur(16px)');
  expect([...styles][0]).toContain('16px');
});

/** Stellt die Brücke der iPhone-App nach, um die Zweitkopie der Daten zu prüfen. */
async function fakeIPhone(page: Page) {
  await page.addInitScript(() => {
    const files = JSON.parse(localStorage.getItem('files') ?? '{}');
    const methods = (names: string[]) => names.map((name) => ({ name, rtype: name === 'addListener' ? 'callback' : 'promise' }));
    const handlers: Record<string, (o: Record<string, never>) => unknown> = {
      readFile: (o) => { if (!files[o.path]) throw new Error('fehlt'); return { data: files[o.path] }; },
      writeFile: (o) => { files[o.path] = o.data; localStorage.setItem('files', JSON.stringify(files)); return { uri: '' }; },
      checkPermissions: () => ({ display: 'denied' }),
    };
    Object.assign(window, {
      webkit: { messageHandlers: { bridge: { postMessage() {} } } },
      Capacitor: {
        PluginHeaders: [
          { name: 'Filesystem', methods: methods(['readFile', 'writeFile']) },
          { name: 'LocalNotifications', methods: methods(['checkPermissions']) },
        ],
        nativePromise: async (_p: string, m: string, o: Record<string, never>) => handlers[m](o),
        nativeCallback: () => 'cb',
      },
    });
  });
}

test('Gespeicherte Daten der Version mit Kalender laufen weiter', async ({ page }) => {
  await open(page);
  await day(page, 'Gym Workout', 'Montag').click();
  await settle(page);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('besicore'); r.onsuccess = () => ok(r.result); });
    const tx = db.transaction(['settings', 'logs'], 'readwrite');
    const store = tx.objectStore('settings'), logs = tx.objectStore('logs');
    const old = await new Promise<Record<string, unknown>>((ok) => { const r = store.get('settings'); r.onsuccess = () => ok(r.result); });
    const log = await new Promise<Record<string, unknown>>((ok) => { const r = logs.get('gym:2027-01-11'); r.onsuccess = () => ok(r.result); });
    delete log.workoutTypeIds;
    log.workoutTypeId = 'seed-type-beine';
    await new Promise((ok) => { logs.put(log).onsuccess = ok; });
    delete old.autoFrom;
    old.dashboardOrder = ['calendar', 'sugar', 'gym', 'hip', 'neck', 'tasks', 'budget'];
    old.calendar = { selectedIds: null, showCalendarName: true };
    await new Promise((ok) => { store.put(old).onsuccess = ok; });
    db.close();
  });
  await page.reload();
  await expect(page.locator('main h2').first()).toHaveText('Zucker Log');
  await expect(page.locator('main section.glass')).toHaveCount(7);
  await expect(page.getByText('Kalendertermine')).toHaveCount(0);
  await expect(card(page, 'Gym Workout')).toContainText('1 / 4');
  await go(page, 'einstellungen');
  await expect(card(page, 'Dashboard-Reihenfolge').getByRole('listitem')).toHaveCount(7);
  await expect(page.getByText('iPhone-Kalender')).toHaveCount(0);
  await go(page, 'gym');
  await expect(card(page, 'Trainingshistorie')).toContainText('Beine');
});

test('iPhone-App stellt Daten aus der Zweitkopie wieder her', async ({ page }) => {
  await fakeIPhone(page);
  await open(page);
  await day(page, 'Gym Workout', 'Montag').click();
  await page.clock.runFor(1500);
  await expect.poll(() => page.evaluate(() => (localStorage.getItem('files') ?? '').includes('gym:2027-01-11'))).toBe(true);
  // iOS leert den WebView-Speicher
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('besicore'); r.onsuccess = () => ok(r.result); });
    const names = [...db.objectStoreNames];
    const tx = db.transaction(names, 'readwrite');
    names.forEach((n) => tx.objectStore(n).clear());
    await new Promise((ok) => { tx.oncomplete = ok; });
    db.close();
  });
  await page.reload();
  await expect(card(page, 'Gym Workout')).toContainText('1 / 4');
});

test('Web-App auf dem iPhone: Installationshinweis und Sicherung über Teilen', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { shared: [] });
    Object.defineProperty(navigator, 'standalone', { value: false, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (d: ShareData) => {
        const w = window as unknown as { shared: string[]; cancel?: boolean };
        if (w.cancel) throw new DOMException('x', 'AbortError');
        w.shared.push(d.files![0]!.name);
      },
    });
  });
  await open(page, 'einstellungen');
  const hint = page.getByRole('complementary', { name: 'Installation' });
  await expect(hint).toContainText('Zum Home-Bildschirm');
  await expect(page.getByText('Auf diesem Gerät noch nie gesichert.')).toBeVisible();

  const save = page.getByRole('button', { name: 'Vollständige Sicherung speichern' });
  await page.evaluate(() => Object.assign(window, { cancel: true }));
  await save.click();
  await expect(page.getByText('Auf diesem Gerät noch nie gesichert.')).toBeVisible();
  await page.evaluate(() => Object.assign(window, { cancel: false }));
  await save.click();
  await expect(page.getByText('Zuletzt gesichert am')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { shared: string[] }).shared)).toEqual(['besicore-sicherung-2027-01-14.json']);

  await hint.getByRole('button', { name: 'Hinweis schließen' }).click();
  await expect(hint).toHaveCount(0);
  await page.reload();
  await expect(page.locator('h1')).toBeVisible();
  await expect(hint).toHaveCount(0);
});

test('Installationshinweis fehlt auf dem PC und in der installierten App', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('complementary', { name: 'Installation' })).toHaveCount(0);
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await page.reload();
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Installation' })).toHaveCount(0);
});

test('Kopfbereich: Logo liegt unter dem weichgezeichneten iPhone-Rand', async ({ page }) => {
  await open(page);
  const bar = page.locator('.topbar'), logo = bar.locator('.logo svg');
  const box = async (l: typeof bar) => (await l.boundingBox())!;
  // Neue Symbole: Die App beginnt unter der Statusleiste, das Logo bleibt beim Scrollen stehen
  expect((await box(logo)).y).toBe(12);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(300);
  expect((await box(bar)).y).toBe(0);
  // Ältere Symbole: Die App liegt unter der Statusleiste (59 px), iOS zeichnet dort rund 105 px weich
  await (await page.context().newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: 59, bottom: 34 } } as never);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(async () => (await box(logo)).y).toBeGreaterThanOrEqual(105);
  await page.evaluate(() => window.scrollTo(0, 600));
  await expect.poll(async () => { const b = await box(logo); return b.y + b.height; }).toBeLessThanOrEqual(0);
  expect(await page.locator('.shell').evaluate((e) => { const s = getComputedStyle(e, '::before'); return [s.position, s.height, s.backgroundColor]; })).toEqual(['fixed', '59px', 'rgb(8, 10, 9)']);
  await expect(bar).toHaveCSS('background-color', 'rgb(8, 10, 9)');
});

test('Verschlüsselte Finanzdaten: falscher Code, freischalten, eigene Budgets bleiben', async ({ page }) => {
  await open(page);
  await settle(page);
  // Zustand der veröffentlichten App: noch keine Finanzdaten, aber ein selbst gesetztes Essensbudget
  await page.evaluate(() => new Promise<void>((ok, fail) => {
    const r = indexedDB.open('besicore');
    r.onsuccess = () => {
      const tx = r.result.transaction(['fixedItems', 'budgets', 'proposals'], 'readwrite');
      tx.objectStore('fixedItems').clear();
      tx.objectStore('proposals').clear();
      const budgets = tx.objectStore('budgets'), all = budgets.getAll();
      all.onsuccess = () => { for (const b of all.result) if (b.category === 'food') budgets.put({ ...b, amount: 33300 }); else budgets.delete(b.id); };
      tx.oncomplete = () => { r.result.close(); ok(); };
      tx.onerror = () => fail(tx.error);
    };
  }));
  await page.goto('/#/finanzen/uebersicht');
  await page.reload();
  const box = card(page, 'Finanzplan einrichten'), code = box.getByLabel('Code'), unlock = box.getByRole('button', { name: 'Finanzdaten freischalten' });
  await expect(unlock).toBeDisabled();
  for (const wrong of ['1234', 'TEST0-TEST0-TEST0-TEST1']) {
    await code.fill(wrong);
    await unlock.click();
    await expect(box.getByRole('alert')).toContainText('Der Code stimmt nicht');
  }
  await expect(page.locator('main')).not.toContainText(text('2.000,00 €'));
  await code.fill('test0 test0 testo test0');
  await expect(box.getByRole('alert')).toHaveCount(0);
  await code.press('Enter');
  await expect(box).toHaveCount(0);
  await expect(page.locator('main')).toContainText(text('2.000,00 €'));
  await settle(page);
  await page.reload();
  await expect(page.locator('main')).toContainText(text('2.000,00 €'));
  await expect(page.locator('main')).toContainText(text('583,00 €')); // 100 + 333 + 150: eigenes Budget bleibt
  await expect(card(page, 'Finanzplan einrichten')).toHaveCount(0);
});

test('Variable Kosten: direkt an der Eingabe, unter Variable Kosten und in der Historie löschen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  const budget = card(page, 'Monatsbudget');
  for (const [amount, note] of [['30', 'Tanken'], ['12,50', 'Pizza'], ['8', '']]) {
    await budget.getByLabel('Betrag').fill(amount);
    await budget.getByLabel('Notiz (optional)').fill(note);
    await budget.getByRole('button', { name: 'Hinzufügen' }).click();
  }
  await expect(budget.locator('.big')).toHaveText(text('449,50 €'));
  const trash = budget.getByRole('button', { name: /löschen$/ });
  await expect(trash).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await budget.getByRole('button', { name: /^Tanken, .* löschen$/ }).click();
  await expect(budget.locator('.big')).toHaveText(text('479,50 €'));
  await page.getByRole('button', { name: 'Rückgängig' }).last().click();
  await expect(budget.locator('.big')).toHaveText(text('449,50 €'));
  await budget.getByRole('button', { name: /^Tanken, .* löschen$/ }).click();

  await go(page, 'finanzen/variabel');
  const month = card(page, 'Ausgaben im Januar 2027');
  await expect(month.locator('.card-meta')).toHaveText(text('20,50 €'));
  await month.getByRole('button', { name: /^Pizza, .* löschen$/ }).click();
  await expect(month.locator('.card-meta')).toHaveText(text('8,00 €'));

  await go(page, 'finanzen/historie');
  await card(page, 'Ausgaben').getByRole('button', { name: /^Sprit.* löschen$/ }).click();
  await expect(card(page, 'Ausgaben')).toContainText('Noch keine Ausgaben erfasst');
  await settle(page);
  await page.reload();
  await expect(card(page, 'Ausgaben')).toContainText('Noch keine Ausgaben erfasst');
});

test('Monatsvergleich: Kontostand am Monatsende gegen geplanten Überschuss', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const enter = async (amount: string) => {
    await page.getByRole('button', { name: /^Kontostand (aktualisieren|eintragen)$/ }).click();
    await page.getByRole('dialog').getByRole('textbox', { name: 'Kontostand' }).fill(amount);
    await page.getByRole('button', { name: 'Kontostand bestätigen' }).click();
  };
  const at = async (time: string) => { await settle(page); await page.clock.setSystemTime(new Date(time)); await page.reload(); };
  await open(page, 'finanzen/kontostand', '2026-12-31T19:00:00Z');
  const box = card(page, 'Monatsvergleich');
  await expect(box).toContainText('Der Vergleich beginnt im Januar 2027. Trag am 31.12.2026 deinen Kontostand ein');
  await enter('1000');
  await expect(box).toContainText('Trag am 31.01.2027 deinen Kontostand ein');
  await expect(box).toContainText(text('1.775,00 €'));

  await at('2027-01-31T19:00:00Z');
  await enter('1690');
  await expect(box.locator('.big')).toHaveText(text('85,00 €'));
  await expect(box.locator('.big')).toHaveCSS('color', 'rgb(255, 85, 85)');
  await expect(box).toContainText('mehr ausgegeben als geplant');
  await expect(box.locator('tr.sum')).toContainText(text('-85,00 €'));

  await at('2027-02-28T19:00:00Z');
  await enter('2500');
  await expect(box.locator('.big')).toHaveText(text('35,00 €'));
  await expect(box).toContainText('weniger ausgegeben als geplant');
  await expect(box.locator('table').last().locator('tbody tr')).toHaveCount(3);
  await expect(box.locator('tr.sum').last()).toContainText(text('-50,00 €'));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await go(page, 'finanzen/uebersicht');
  await expect(page.locator('.tile', { hasText: 'Februar 2027: weniger ausgegeben als geplant' }).locator('strong')).toHaveText(text('35,00 €'));
});

test('Erinnerung an den Kontostand am Monatsletzten', async ({ page, request }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true, configurable: true }));
  await open(page, 'dashboard', '2027-01-30T19:00:00Z');
  const hint = page.getByRole('region', { name: 'Erinnerung Kontostand' });
  await expect(hint).toHaveCount(0);
  await settle(page);
  await page.clock.setSystemTime(new Date('2027-01-31T08:00:00Z'));
  await page.reload();
  await expect(hint).toContainText('Heute ist Monatsende');
  await hint.getByRole('link', { name: 'Zum Kontostand' }).click();
  await page.getByRole('button', { name: /^Kontostand (aktualisieren|eintragen)$/ }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Kontostand' }).fill('1690');
  await page.getByRole('button', { name: 'Kontostand bestätigen' }).click();
  await go(page, 'dashboard');
  await expect(page.locator('h1')).toContainText('Hallo');
  await expect(hint).toHaveCount(0);

  // Mitteilung bei geschlossener App: wiederkehrender Termin, auf dem Home-Bildschirm über Safari
  await go(page, 'einstellungen');
  const link = await page.getByRole('link', { name: 'Termin zum Kalender hinzufügen' }).getAttribute('href');
  expect(link).toBe('x-safari-http://localhost:4274/kontostand-erinnerung.ics');
  const ics = await (await request.get('/kontostand-erinnerung.ics')).text();
  expect(ics).toContain('\r\nRRULE:FREQ=MONTHLY;BYMONTHDAY=-1\r\n');
  expect(ics).toContain('\r\nBEGIN:VALARM\r\n');
});

test('Fixe Posten buchen sich selbst, nach Feiertag und Wochenende am nächsten Werktag', async ({ page }) => {
  await open(page, 'finanzen/uebersicht', '2027-01-02T10:00:00Z'); // Samstag nach Neujahr
  const tile = (name: string) => page.locator('.tile', { hasText: name }).locator('strong');
  const at = async (time: string) => { await settle(page); await page.clock.setSystemTime(new Date(time)); await page.reload(); };
  await page.getByRole('button', { name: 'Bestätigen', exact: true }).click();
  await go(page, 'finanzen/ausgaben');
  await page.getByRole('button', { name: 'Tage eintragen' }).click();
  await page.getByLabel('Abbuchungstag Miete').fill('1');
  await page.getByRole('button', { name: 'Speichern' }).click();
  const list = card(page, 'Fixe Ausgaben');
  await expect(list).toContainText('Abbuchung am Mo, 04.01.2027 statt 01.01.');
  await go(page, 'finanzen/uebersicht');
  await expect(tile('Aktueller Kontostand')).toHaveText(text('1.000,00 €'));

  await at('2027-01-04T07:00:00Z');
  await expect(tile('Aktueller Kontostand')).toHaveText(text('300,00 €'));
  await expect(tile('Prognose Ende Januar')).toHaveText(text('1.775,00 €'));
  await go(page, 'finanzen/ausgaben');
  await expect(list).toContainText('Automatisch gebucht am 04.01.2027');

  // Doch nicht abgebucht: offen halten und wieder der Automatik überlassen
  await page.getByRole('button', { name: /Miete: Abgebucht/ }).click();
  await page.getByRole('button', { name: 'Auf offen setzen' }).click();
  await expect(list).toContainText('Auf offen gesetzt');
  await settle(page);
  await page.reload();
  await expect(list).toContainText('Auf offen gesetzt');
  await expect(card(page, 'Bestätigung nötig')).toBeVisible();
  await page.getByRole('button', { name: /Miete: Offen/ }).click();
  await page.getByRole('button', { name: 'Automatisch buchen' }).click();
  await expect(list).toContainText('Automatisch gebucht am 04.01.2027');

  // Gelöschter Posten: Die gebuchte Zahlung bleibt im Kontostand
  await list.getByRole('button', { name: /^Miete/ }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
  await go(page, 'finanzen/uebersicht');
  await expect(tile('Aktueller Kontostand')).toHaveText(text('300,00 €'));
});

test('Einkaufsliste: unten im Dashboard eintragen, abhaken, entfernen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  await expect(page.locator('main h2').last()).toHaveText('Einkaufsliste');
  const list = card(page, 'Einkaufsliste'), input = list.getByRole('textbox'), rows = list.getByRole('listitem');
  for (const t of ['Milch', 'Eier', '  ', 'Spülmaschinentabletten_ohne_Duftstoffe_im_Vorratspack']) { await input.fill(t); await input.press('Enter'); }
  await expect(rows).toHaveCount(3);
  await expect(input).toBeFocused();
  await expect(list.locator('.card-meta')).toHaveText('3 offen');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await input.fill('milch');
  await list.getByRole('button', { name: 'Zur Einkaufsliste hinzufügen' }).click();
  await expect(rows).toHaveCount(3);
  await expect(page.getByText('„Milch“ steht schon auf der Liste')).toBeVisible();

  await list.getByRole('checkbox', { name: 'Milch' }).click();
  await expect(rows.last()).toContainText('Milch');
  await expect(list.locator('.card-meta')).toHaveText('2 offen');
  await settle(page);
  await page.reload();
  await expect(list.getByRole('checkbox', { name: 'Milch' })).toBeChecked();
  await list.getByRole('button', { name: 'Erledigte entfernen (1)' }).click();
  await expect(rows).toHaveCount(2);
  await page.getByRole('button', { name: 'Rückgängig' }).last().click();
  await expect(rows).toHaveCount(3);
  // Abgehaktes erneut eintragen setzt es wieder auf offen
  await input.fill('Milch');
  await input.press('Enter');
  await expect(list.locator('.card-meta')).toHaveText('3 offen');
  await list.getByRole('button', { name: 'Eier von der Einkaufsliste löschen' }).click();
  await expect(rows).toHaveCount(2);
  // Die Liste gilt unabhängig vom gewählten Tag
  await page.getByRole('button', { name: 'Nächster Tag' }).click();
  await expect(rows).toHaveCount(2);
});
