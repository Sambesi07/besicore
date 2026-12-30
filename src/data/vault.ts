/**
 * Verschlüsselte Startdaten. Die Datei ist öffentlich, lesbar wird sie nur mit dem Code.
 * AES-256-GCM, Schlüssel aus dem Code per PBKDF2. Der Code hat 100 Bit Zufall und ist damit nicht durchprobierbar.
 */
export interface Vault { v: 1; iterations: number; salt: string; iv: string; data: string }
export class WrongCodeError extends Error {}

/** Ohne I, L, O und U, damit sich der Code gut abtippen lässt */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LENGTH = 20;
/** Auf volle Blöcke aufgefüllt, damit die Größe nichts über den Umfang der Daten verrät */
const BLOCK = 8192;

const toBase64 = (b: Uint8Array) => btoa(Array.from(b, (x) => String.fromCharCode(x)).join(''));
const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(LENGTH)), (b) => ALPHABET[b % 32]).join('').replace(/.{5}(?!$)/g, '$&-');
/** Verzeiht Kleinschreibung, fehlende Striche und die üblichen Verwechslungen. */
export const normalizeCode = (code: string) => code.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');

async function deriveKey(code: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(normalizeCode(code)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function lockVault(content: unknown, code: string, iterations = 300_000): Promise<Vault> {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const text = new TextEncoder().encode(JSON.stringify(content));
  const padded = new Uint8Array(Math.ceil(text.length / BLOCK) * BLOCK).fill(32);
  padded.set(text);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await deriveKey(code, salt, iterations), padded);
  return { v: 1, iterations, salt: toBase64(salt), iv: toBase64(iv), data: toBase64(new Uint8Array(data)) };
}

export async function openVault(vault: Vault, code: string): Promise<unknown> {
  if (normalizeCode(code).length !== LENGTH) throw new WrongCodeError();
  const key = await deriveKey(code, fromBase64(vault.salt), vault.iterations);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(vault.iv) }, key, fromBase64(vault.data)).catch(() => { throw new WrongCodeError(); });
  return JSON.parse(new TextDecoder().decode(plain));
}
