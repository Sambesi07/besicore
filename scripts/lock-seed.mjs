// Verschlüsselt die privaten Startdaten für die Web-App: npm run startdaten
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { lockVault, newCode, openVault } from '../src/data/vault.ts';

const SEED = 'src/data/private/seed.json', CODE = 'src/data/private/code.txt', OUT = 'src/data/startdaten.verschluesselt.json';
const seed = JSON.parse(readFileSync(SEED, 'utf8'));
if (!existsSync(CODE)) writeFileSync(CODE, `${newCode()}\n`);
const code = readFileSync(CODE, 'utf8').trim();
const vault = await lockVault(seed, code);
if (JSON.stringify(await openVault(vault, code)) !== JSON.stringify(seed)) throw new Error('Gegenprobe fehlgeschlagen');
writeFileSync(OUT, `${JSON.stringify(vault)}\n`);
console.log(`${OUT} geschrieben. Der Code steht in ${CODE} und darf nicht veröffentlicht werden.`);
