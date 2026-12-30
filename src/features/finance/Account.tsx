import { Landmark, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Card, DateInput, Euro, Field, Glass, MoneyInput, moneyText, readMoney, Sheet, TimeInput, useForm } from '../../components/ui';
import { berlinParts, berlinToInstant, formatDate, formatInstant, monthOf } from '../../lib/dates';
import { balanceState, isIncluded, openPayments, overduePayments, paymentId } from '../../lib/finance';
import { formatEuro } from '../../lib/money';
import { addBalance } from '../../state/actions';
import { useToday } from '../../state/app';
import { commit, newId, put, remove, useFinance, useStore } from '../../state/store';
import { toast } from '../../state/toast';
import { CATEGORY_LABEL } from '../labels';
import { ComparisonCard } from './Comparison';
import { PaymentChecklist } from './Fixed';

/** Vorgeschlagener Anfangskontostand aus den Startdaten, gilt erst nach Bestätigung. */
export function BalanceProposal() {
  const proposal = useStore((s) => s.data.proposals.balance);
  const [edit, setEdit] = useState(false);
  if (!proposal) return null;
  return (
    <Glass className="stack" aria-label="Anfangskontostand bestätigen">
      <div><p className="muted small">Vorgeschlagener Anfangskontostand, Stand {formatDate(proposal.date)}</p><p className="big">{formatEuro(proposal.amount)}</p></div>
      <p className="muted small">Bestätige den Wert oder passe ihn an. Danach berechnet BesiCore deinen Kontostand und die Prognose.</p>
      <div className="row wrap">
        <button type="button" className="btn primary grow" onClick={() => addBalance({ id: newId(), amount: proposal.amount, at: berlinToInstant(proposal.date), note: 'Anfangskontostand' }, [], proposal.date)}>Bestätigen</button>
        <button type="button" className="btn grow" onClick={() => setEdit(true)}>Ändern</button>
      </div>
      {edit && <BalanceSheet initial={{ amount: proposal.amount, date: proposal.date, time: '00:00' }} onClose={() => setEdit(false)} />}
    </Glass>
  );
}

export function AccountSection() {
  const data = useFinance();
  const proposal = useStore((s) => s.data.proposals.balance);
  const [edit, setEdit] = useState(false);
  const state = balanceState(data);
  const anchor = state?.anchor;
  const bookings = anchor ? [
    ...data.expenses.filter((e) => !isIncluded({ ...e, recordedAt: e.createdAt }, anchor)).map((e) => ({ id: e.id, label: e.note || CATEGORY_LABEL[e.category], date: e.date, amount: -e.amount })),
    ...data.payments.filter((p) => !isIncluded({ ...p, recordedAt: p.confirmedAt }, anchor)).map((p) => ({ id: p.id, label: p.name, date: p.date, amount: p.kind === 'income' ? p.amount : -p.amount })),
  ].sort((a, b) => b.date.localeCompare(a.date)) : [];
  const history = [...data.balances].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="columns two">
      <div>
        {!state && proposal && <BalanceProposal />}
        <Card title="Aktueller Kontostand" icon={Landmark}>
          {state ? (
            <>
              <p className="big"><Euro value={state.current} /></p>
              <table style={{ margin: '12px 0' }}>
                <tbody>
                  <tr><th scope="row">Bestätigter Stand<small className="muted" style={{ display: 'block' }}>{formatInstant(state.anchor.at)}</small></th><td><Euro value={state.anchor.amount} /></td></tr>
                  <tr><th scope="row">Buchungen seitdem</th><td><Euro sign value={state.delta} /></td></tr>
                  <tr className="sum"><th scope="row">Aktueller Kontostand</th><td><Euro value={state.current} /></td></tr>
                </tbody>
              </table>
            </>
          ) : <p className="muted" style={{ marginBottom: 12 }}>Trage deinen Kontostand ein, damit BesiCore die Prognose berechnen kann.</p>}
          <button type="button" className={`btn block ${state || !proposal ? 'primary' : ''}`} onClick={() => setEdit(true)}><Pencil size={17} />{state ? 'Kontostand aktualisieren' : 'Kontostand eintragen'}</button>
        </Card>
        <ComparisonCard />
      </div>
      <div>
        {state && (
          <Card title="Buchungen seit dem bestätigten Stand">
            {!bookings.length && <p className="empty">Seitdem wurde nichts gebucht.</p>}
            <ul className="list">
              {bookings.map((b) => <li key={b.id}><span className="list-main"><span className="break">{b.label}</span><small>{formatDate(b.date)}</small></span><Euro sign value={b.amount} /></li>)}
            </ul>
          </Card>
        )}
        {history.length > 0 && (
          <Card title="Kontostandhistorie">
            <ul className="list">
              {history.map((b) => (
                <li key={b.id}>
                  <span className="list-main"><b><Euro value={b.amount} /></b><small className="break">Stand {formatInstant(b.at)}{b.note && `, ${b.note}`}</small></span>
                  <button type="button" className="icon-btn" aria-label={`Kontostand vom ${formatInstant(b.at)} löschen`} onClick={() => { commit(remove('balances', b.id)); toast('Kontostand gelöscht', { undo: () => commit(put('balances', b)) }); }}><Trash2 size={17} /></button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
      {edit && <BalanceSheet onClose={() => setEdit(false)} />}
    </div>
  );
}

function BalanceSheet({ initial, onClose }: { initial?: { amount: number; date: string; time: string }; onClose: () => void }) {
  const data = useFinance();
  const today = useToday();
  const [now] = useState(() => berlinParts(new Date()));
  const [form, set] = useForm({ amount: moneyText(initial?.amount), date: initial?.date ?? now.date, time: initial?.time ?? now.time, note: '' });
  const [selected, setSelected] = useState(new Set<string>());
  const [error, setError] = useState('');
  // Offene Zahlungen, die bis zum gewählten Stand fällig waren oder keinen festen Tag haben
  const month = monthOf(form.date);
  const open = [...overduePayments(data, month), ...openPayments(data, month)].filter((o) => (o.due ? o.due <= form.date : o.month <= monthOf(today)));
  const save = () => {
    const amount = readMoney(form.amount);
    if (amount === null) return setError('Gib einen Betrag ein, zum Beispiel 1.250,00.');
    // Unveränderte Uhrzeit: sekundengenau „jetzt“, damit gerade erfasste Buchungen als enthalten gelten.
    const isNow = !initial && form.date === now.date && form.time === now.time;
    const at = isNow ? new Date().toISOString() : berlinToInstant(form.date, form.time);
    addBalance({ id: newId(), amount, at, note: form.note.trim() }, open.filter((o) => selected.has(paymentId(o.item.id, o.month))), form.date);
    toast('Kontostand gespeichert');
    onClose();
  };
  return (
    <Sheet title="Kontostand eintragen" onClose={onClose} onSubmit={save} footer={<button className="btn primary">Kontostand bestätigen</button>}>
      <div className="field"><span aria-hidden="true">Kontostand</span><MoneyInput label="Kontostand" allowNegative value={form.amount} invalid={!!error} onChange={(amount) => { set({ amount }); setError(''); }} />
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      <div className="grid2">
        <Field label="Stand vom"><DateInput value={form.date} onChange={(date) => set({ date })} /></Field>
        <Field label="Uhrzeit"><TimeInput value={form.time} onChange={(time) => set({ time: time || '00:00' })} /></Field>
      </div>
      <Field label="Notiz (optional)"><input className="input" maxLength={500} value={form.note} onChange={(e) => set({ note: e.target.value })} /></Field>
      <p className="muted small">Der neue Wert ist ab dann die Grundlage. Alles, was bis dahin gebucht wurde, gilt als enthalten. Deine Ausgabenhistorie bleibt erhalten.</p>
      {open.length > 0 && (
        <div className="stack">
          <div className="notice"><span><b>Welche offenen Zahlungen stecken schon in diesem Kontostand?</b> Markierte werden als gebucht bestätigt und nicht noch einmal abgezogen.</span></div>
          <PaymentChecklist list={open} selected={selected} onChange={setSelected} />
        </div>
      )}
    </Sheet>
  );
}
