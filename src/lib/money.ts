/** Geldbeträge sind immer ganzzahlige Cent. */
export type Cents = number;

const eur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

export const formatEuro = (c: Cents): string => eur.format((c === 0 ? 0 : c) / 100);

/** Betrag für Eingabefelder und CSV: „1234,56“ */
export const centsToInput = (c: Cents): string => {
  const abs = Math.abs(c);
  return `${c < 0 ? '-' : ''}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
};

/** Liest deutsche Eingaben wie „12“, „12,5“, „1.234,56“ oder „12.50“. Ungültig → null. */
export function parseEuro(input: string): Cents | null {
  let s = input.replace(/[\s€]/g, '').replace('−', '-');
  const negative = s.startsWith('-');
  if (negative) s = s.slice(1);
  if (s.includes(',')) {
    if (!/^(\d+|\d{1,3}(\.\d{3})+)?,\d{0,2}$/.test(s) || s === ',') return null;
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  } else if (!/^\d+(\.\d{0,2})?$/.test(s)) {
    return null;
  }
  const [euros, frac = ''] = s.split('.');
  const cents = Number(euros || '0') * 100 + Number(frac.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents > 99_999_999_99) return null;
  return negative && cents !== 0 ? -cents : cents;
}

export const eurosToCents = (euros: number): Cents => Math.round(euros * 100);
