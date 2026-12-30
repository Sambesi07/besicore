import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import example from '../src/data/seed.example.json';
import { lockVault, newCode, normalizeCode, openVault, WrongCodeError } from '../src/data/vault';

const lock = (code: string) => lockVault(example, code, 1000);

describe('Verschlüsselte Startdaten', () => {
  it('öffnen sich nur mit dem richtigen Code', async () => {
    const code = newCode(), vault = await lock(code);
    expect(await openVault(vault, code)).toEqual(example);
    for (const wrong of [newCode(), code.slice(0, -1), `${code}0`, '']) await expect(openVault(vault, wrong)).rejects.toBeInstanceOf(WrongCodeError);
  });
  it('verzeihen Tippvarianten beim Code', async () => {
    const vault = await lock('01234-56789-ABCDE-FGHJK');
    expect(await openVault(vault, ' ol234 56789 abcdefghjk ')).toEqual(example);
  });
  it('erzeugen lange, verschiedene Codes', () => {
    const codes = new Set(Array.from({ length: 200 }, newCode));
    expect(codes.size).toBe(200);
    for (const c of codes) { expect(c).toMatch(/^([0-9A-HJKMNP-TV-Z]{5}-){3}[0-9A-HJKMNP-TV-Z]{5}$/); expect(normalizeCode(c)).toHaveLength(20); }
  });
  it('verraten weder Inhalt noch Umfang und bemerken Änderungen', async () => {
    const code = newCode(), a = await lock(code), b = await lock(code), short = await lockVault({}, code, 1000);
    expect(a.data).not.toBe(b.data);
    expect(a.data).toHaveLength(short.data.length);
    expect(atob(a.data)).not.toContain('Gehalt');
    const flipped = (a.data[0] === 'A' ? 'B' : 'A') + a.data.slice(1);
    await expect(openVault({ ...a, data: flipped }, code)).rejects.toBeInstanceOf(WrongCodeError);
  });
  // Nur auf dem eigenen Rechner: Die veröffentlichte Datei passt zu den privaten Startdaten.
  const CODE = 'src/data/private/code.txt', SEED = 'src/data/private/seed.json';
  it.skipIf(!existsSync(CODE) || !existsSync(SEED))('entsprechen den privaten Startdaten', async () => {
    const vault = JSON.parse(readFileSync('src/data/startdaten.verschluesselt.json', 'utf8'));
    expect(vault.iterations).toBeGreaterThanOrEqual(300_000);
    // Bewusst nur wahr/falsch, damit ein Fehlschlag keine Beträge ausgibt
    const same = JSON.stringify(await openVault(vault, readFileSync(CODE, 'utf8'))) === JSON.stringify(JSON.parse(readFileSync(SEED, 'utf8')));
    expect(same).toBe(true);
  });
});
