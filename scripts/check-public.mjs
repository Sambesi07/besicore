// Bricht den Web-Build ab, falls persönliche Startdaten im Paket gelandet sind.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const SEED = 'src/data/private/seed.json', CODE = 'src/data/private/code.txt';
if (existsSync(SEED)) {
  const seed = JSON.parse(readFileSync(SEED, 'utf8'));
  const cents = (n) => String(Math.round(n * 100));
  const items = [...seed.income, ...seed.expenses];
  // Bezeichnungen und Kontostand. Kurze Allerweltswörter wären keine aussagekräftigen Treffer.
  const code = existsSync(CODE) ? readFileSync(CODE, 'utf8').trim() : '';
  const secrets = [code, code.replaceAll('-', ''), ...items.map((i) => i.name).filter((n) => n.length > 4 && n !== 'Miete'), ...items.map((i) => i.note), String(seed.balance?.amount), cents(seed.balance?.amount ?? 0)]
    .filter(Boolean);
  const found = readdirSync('dist', { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && /\.(js|html|css|json|webmanifest|map|txt)$/.test(f.name))
    .flatMap((f) => { const text = readFileSync(join(f.parentPath, f.name), 'utf8'); return secrets.filter((s) => text.includes(s)).map((s) => `${f.name}: ${s}`); });
  if (found.length) {
    console.error(`\nSTOPP: dist enthält private Daten und darf nicht hochgeladen werden.\n${found.join('\n')}`);
    process.exit(1);
  }
}
console.log('dist enthält private Startdaten höchstens verschlüsselt und kann hochgeladen werden.');
