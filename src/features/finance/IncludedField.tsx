import type { Balance, Expense } from '../../data/schema';
import { CheckRow } from '../../components/ui';
import { formatInstant, type ISODate } from '../../lib/dates';
import { isIncluded } from '../../lib/finance';
import { formatEuro } from '../../lib/money';

export type Override = Expense['balanceOverride'];

/** Transparente Angabe, ob eine Buchung im bestätigten Kontostand schon steckt. Verhindert Doppelbuchungen. */
export function IncludedField({ anchor, date, recordedAt, value, onChange }: {
  anchor: Balance | null; date: ISODate; recordedAt: string; value: Override; onChange: (o: Override) => void;
}) {
  if (!anchor) return null;
  const auto = isIncluded({ date, recordedAt, balanceOverride: null }, anchor);
  const on = isIncluded({ date, recordedAt, balanceOverride: value }, anchor);
  return (
    <CheckRow on={on} onChange={(v) => onChange(v === auto ? null : { balanceId: anchor.id, included: v })}>
      Im Kontostand schon enthalten
      <small className="muted" style={{ display: 'block' }}>{formatEuro(anchor.amount)}, Stand {formatInstant(anchor.at)}</small>
    </CheckRow>
  );
}
