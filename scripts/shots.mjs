// Bildschirmfotos aller Seiten in mehreren Größen, meldet seitliches Überlaufen: node scripts/shots.mjs [url]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const url = process.argv[2] ?? 'http://localhost:4173';
const out = 'test-results/shots';
mkdirSync(out, { recursive: true });
const pages = ['dashboard', 'gym', 'huefte', 'nacken', 'zucker', 'todo', 'finanzen/uebersicht', 'finanzen/ausgaben', 'finanzen/einnahmen', 'finanzen/variabel', 'finanzen/historie', 'finanzen/kontostand', 'finanzen/prognose', 'einstellungen'];
const sizes = [[320, 640], [390, 844], [820, 1180], [1440, 900]];
const browser = await chromium.launch({ channel: 'chrome' });
let bad = 0;
await Promise.all(sizes.map(async ([width, height]) => {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: 'de-DE', timezoneId: 'Europe/Berlin', hasTouch: width < 1000 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { bad++; console.log('FEHLER', width, e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { bad++; console.log('KONSOLE', width, m.text()); } });
  for (const p of pages) {
    await page.goto(`${url}/#/${p}`);
    await page.locator('h1').waitFor();
    await page.evaluate(() => document.fonts.ready);
    const over = await page.evaluate(() => {
      const w = document.documentElement.clientWidth;
      return [...document.querySelectorAll('.page *, .topbar *, .bottom-nav *')].filter((e) => !e.closest('.sr') && e.getBoundingClientRect().width && (e.getBoundingClientRect().right > w + 0.5 || e.getBoundingClientRect().left < -0.5)).map((e) => `${e.tagName}.${e.className}`).slice(0, 3);
    });
    if (over.length) { bad++; console.log('ÜBERLAUF', width, p, over.join(' ')); }
    await page.screenshot({ path: `${out}/${width}-${p.replace('/', '-')}.png`, fullPage: true });
  }
}));
await browser.close();
console.log(bad ? `${bad} Auffälligkeiten` : 'Alle Seiten in Ordnung');
