import { AlertCircle, CalendarClock, Check, CheckCheck, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Card, CheckRow, Chip, Confirm, DateInput, Euro, Field, MoneyInput, moneyText, MonthStepper, readMoney, Sheet, Tile, useForm } from '../../components/ui';
import type { FixedItem } from '../../data/schema';
import { addMonths, formatDate, formatDateShort, formatMonth, formatWeekdayDate, monthEnd, monthOf, monthStart, type ISODate, type MonthKey } from '../../lib/dates';
import {
  bookingDate, dueDate, isActive, isIncluded, itemAmount, latestBalance, openPayments, overduePayments, paymentId, plannedFixed, planMonth, withAmountFrom, type OpenPayment,
} from '../../lib/finance';
import { formatEuro } from '../../lib/money';
import { confirmPayments } from '../../state/actions';
import { useToday } from '../../state/app';
import { commit, newId, put, remove, useFinance, useStore } from '../../state/store';
import { toast } from '../../state/toast';
import { IncludedField, type Override } from './IncludedField';

const TEXT = {
  expense: { title: 'Fixe Ausgaben', add: 'Ausgabe anlegen', day: 'Abbuchungstag', due: 'Abbuchung am', paid: 'Abgebucht', one: 'Fixe Ausgabe' },
  income: { title: 'Fixe Einnahmen', add: 'Einnahme anlegen', day: 'Zahlungstag', due: 'Eingang am', paid: 'Erhalten', one: 'Fixe Einnahme' },
} as const;

const RULE = 'Gebucht wird automatisch an diesem Tag. Fällt er auf ein Wochenende oder einen Feiertag in NRW, gilt der nächste Werktag.';

export function FixedSection({ kind }: { kind: FixedItem['kind'] }) {
  const t = TEXT[kind];
  const today = useToday();
  const data = useFinance();
  const payments = new Map(data.payments.map((p) => [p.id, p]));
  const held = useStore((s) => s.data.payments);
  const items = data.fixedItems.filter((i) => i.kind === kind).sort((a, b) => a.order - b.order);
  const [month, setMonth] = useState<MonthKey>(() => planMonth(data.fixedItems, monthOf(today)));
  const [edit, setEdit] = useState<FixedItem | 'new' | null>(null);
  const [pay, setPay] = useState<FixedItem | null>(null);
  const [bulk, setBulk] = useState(false);
  const [days, setDays] = useState(false);
  const missing = items.filter((i) => i.day === null && (!i.endDate || i.endDate >= today));
  const active = items.filter((i) => isActive(i, month));
  const inactive = items.filter((i) => !isActive(i, month));
  const open = openPayments(data, month).filter((o) => o.item.kind === kind);
  const openTotal = open.reduce((s, o) => s + o.amount, 0);
  const planned = plannedFixed(data.fixedItems, kind, month);
  const overdue = overduePayments(data, monthOf(today)).filter((o) => o.item.kind === kind);
  // Ohne festen Tag oder bewusst offen gelassen, alles andere bucht die App selbst
  const due = [...overdue.filter((o) => o.month !== month), ...open.filter((o) => month <= monthOf(today) && (!o.due || o.due <= today))];

  return (
    <div className="columns two">
      <div>
        <Card title={t.title}>
          <MonthStepper value={month} onChange={setMonth} />
          <ul className="list" style={{ marginTop: 8 }}>
            {active.map((i) => {
              const p = payments.get(paymentId(i.id, month));
              const d = bookingDate(i, month), day = dueDate(i, month);
              const status = p ? `${p.auto ? 'Automatisch gebucht' : 'Gebucht'} am ${formatDate(p.date)}${p.amount !== itemAmount(i, month) ? ` mit ${formatEuro(p.amount)}` : ''}`
                : held[paymentId(i.id, month)]?.status === 'open' ? 'Auf offen gesetzt, wird nicht automatisch gebucht'
                  : d ? `${t.due} ${formatWeekdayDate(d)}${d !== day ? ` statt ${formatDateShort(day!)}` : ''}` : `${t.day} fehlt`;
              return (
                <li key={i.id}>
                  <button type="button" className="list-main" onClick={() => setEdit(i)}>
                    <span className="row between"><span className="title break">{i.name}</span><b className="num">{formatEuro(itemAmount(i, month))}</b></span>
                    <small>{status}{!i.endConfirmed && ', Ende bestätigen'}</small>
                  </button>
                  <button type="button" className="chip" style={{ minWidth: 96, padding: '0 10px' }} aria-pressed={!!p} aria-label={`${i.name}: ${p ? t.paid : 'Offen'}, Status ändern`} onClick={() => setPay(i)}>
                    {p && <Check size={15} strokeWidth={2.6} />}{p ? t.paid : 'Offen'}
                  </button>
                </li>
              );
            })}
          </ul>
          {!active.length && <p className="empty">Im {formatMonth(month)} sind keine Posten aktiv.</p>}
          <button type="button" className="btn block" style={{ marginTop: 8 }} onClick={() => setEdit('new')}><Plus size={18} />{t.add}</button>
        </Card>
      </div>
      <div>
        <div className="tiles">
          <Tile label={`${t.title} ${formatMonth(month)}`} value={<Euro value={planned} />} />
          <Tile label="Davon noch offen" value={<Euro value={openTotal} />} />
        </div>
        {missing.length > 0 && (
          <Card title={`${t.day} einstellen`} icon={CalendarClock}>
            <p className="muted small" style={{ marginBottom: 12 }}>Bei {missing.length} Posten fehlt der Tag. Trage alle in einem Schritt ein.</p>
            <button type="button" className="btn block" onClick={() => setDays(true)}>Tage eintragen</button>
          </Card>
        )}
        {due.length > 0 && (
          <Card title="Bestätigung nötig" icon={AlertCircle}>
            <p className="muted small" style={{ marginBottom: 12 }}>
              {due.length === 1 ? 'Eine Zahlung ist' : `${due.length} Zahlungen sind`} noch offen, weil der {t.day} fehlt oder du sie auf offen gesetzt hast. Offene Zahlungen bleiben in der Prognose eingeplant, bis du sie bestätigst.
            </p>
            <button type="button" className="btn block" onClick={() => setBulk(true)}><CheckCheck size={18} />Zahlungen bestätigen</button>
          </Card>
        )}
        {inactive.length > 0 && (
          <Card title={`Nicht aktiv im ${formatMonth(month)}`}>
            <ul className="list">
              {inactive.map((i) => (
                <li key={i.id}>
                  <button type="button" className="list-main" onClick={() => setEdit(i)}>
                    <span className="title break">{i.name}</span>
                    <small>{i.endDate && i.endDate < monthStart(month) ? `Beendet am ${formatDate(i.endDate)}` : `Ab ${formatDate(i.startDate)}`}</small>
                  </button>
                  <span className="muted num">{formatEuro(itemAmount(i, month))}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
      {edit && <ItemSheet kind={kind} item={edit === 'new' ? null : edit} order={(items.at(-1)?.order ?? 0) + 1} onClose={() => setEdit(null)} />}
      {pay && <PaymentSheet item={pay} month={month} onClose={() => setPay(null)} />}
      {days && <DaysSheet items={missing} title={t.day} onClose={() => setDays(false)} />}
      {bulk && <BulkSheet list={due} onClose={() => setBulk(false)} />}
    </div>
  );
}

/** Fehlende Buchungstage gesammelt eintragen. Leere Felder bleiben offen. */
function DaysSheet({ items, title, onClose }: { items: FixedItem[]; title: string; onClose: () => void }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const valid = (v: string) => +v >= 1 && +v <= 31;
  const filled = items.filter((i) => values[i.id]);
  const wrong = filled.some((i) => !valid(values[i.id]));
  const save = () => {
    if (wrong) return;
    commit(...filled.map((i) => put('fixedItems', { ...i, day: +values[i.id] })));
    toast(`${filled.length} ${filled.length === 1 ? 'Tag' : 'Tage'} gespeichert`);
    onClose();
  };
  return (
    <Sheet title={`${title} eintragen`} onClose={onClose} onSubmit={save} footer={<button className="btn primary" disabled={!filled.length || wrong}>Speichern</button>}>
      <p className="muted small">Tag im Monat von 1 bis 31. In kürzeren Monaten gilt der letzte Kalendertag. {RULE} Leere Felder kannst du später ergänzen.</p>
      {wrong && <p className="error" role="alert">Der Tag liegt zwischen 1 und 31.</p>}
      <ul className="list">
        {items.map((i) => (
          <li key={i.id}>
            <span className="grow break">{i.name}</span>
            <input className="input" style={{ width: 72, textAlign: 'center' }} inputMode="numeric" aria-label={`${title} ${i.name}`} placeholder="Tag" value={values[i.id] ?? ''}
              aria-invalid={(!!values[i.id] && !valid(values[i.id])) || undefined} onChange={(e) => setValues({ ...values, [i.id]: e.target.value.replace(/\D/g, '').slice(0, 2) })} />
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/** Monatszahlung bestätigen, anpassen, auf offen setzen oder wieder der automatischen Buchung überlassen. */
function PaymentSheet({ item, month, onClose }: { item: FixedItem; month: MonthKey; onClose: () => void }) {
  const today = useToday();
  const { balances, payments } = useFinance();
  const id = paymentId(item.id, month);
  const existing = payments.find((p) => p.id === id);
  const stored = useStore((s) => s.data.payments[id]);
  const due = bookingDate(item, month);
  const [form, set] = useForm({
    amount: moneyText(existing?.amount ?? itemAmount(item, month)),
    date: existing?.date ?? (due && due <= today ? due : today),
    override: (existing?.balanceOverride ?? null) as Override,
  });
  const [recordedAt] = useState(existing?.confirmedAt ?? new Date().toISOString());
  const [error, setError] = useState('');
  const record = (amount: number, status: 'booked' | 'open') => put('payments', {
    id, itemId: item.id, month, kind: item.kind, name: item.name, amount, date: form.date,
    confirmedAt: existing?.confirmedAt ?? new Date().toISOString(), balanceOverride: status === 'open' ? null : form.override, status,
  });
  const save = () => {
    const amount = readMoney(form.amount);
    if (amount === null || amount < 0) return setError('Gib einen Betrag ein, zum Beispiel 12,50.');
    commit(record(amount, 'booked'));
    onClose();
  };
  // Ist der Buchungstag schon erreicht, muss „offen“ gespeichert werden, sonst bucht die App sofort wieder
  const reopen = () => { commit(due && due <= today ? record(itemAmount(item, month), 'open') : remove('payments', id)); onClose(); };
  const automatic = () => { commit(remove('payments', id)); onClose(); };
  return (
    <Sheet title={`${item.name}, ${formatMonth(month)}`} onClose={onClose} onSubmit={save} footer={<>
      {existing && <button type="button" className="btn" onClick={reopen}>Auf offen setzen</button>}
      {stored?.status === 'open' && due && <button type="button" className="btn" onClick={automatic}>Automatisch buchen</button>}
      <button className="btn primary">{existing ? 'Speichern' : `Als ${TEXT[item.kind].paid.toLowerCase()} bestätigen`}</button>
    </>}>
      {existing?.auto && <p className="muted small">Automatisch gebucht. Weicht dein Konto ab, passe Betrag oder Tag an.</p>}
      <div className="grid2">
        <Field label="Betrag" error={error}><MoneyInput value={form.amount} invalid={!!error} onChange={(amount) => { set({ amount }); setError(''); }} /></Field>
        <Field label="Gebucht am"><DateInput value={form.date} max={today} onChange={(date) => set({ date, override: null })} /></Field>
      </div>
      <IncludedField anchor={latestBalance(balances)} date={form.date} recordedAt={recordedAt} value={form.override} onChange={(override) => set({ override })} />
    </Sheet>
  );
}

export function PaymentChecklist({ list, selected, onChange }: { list: OpenPayment[]; selected: Set<string>; onChange: (s: Set<string>) => void }) {
  const key = (o: OpenPayment) => paymentId(o.item.id, o.month);
  const all = list.every((o) => selected.has(key(o)));
  return (
    <div>
      <div className="row between"><span className="label">{selected.size} von {list.length} ausgewählt</span>
        <button type="button" className="btn small" onClick={() => onChange(all ? new Set() : new Set(list.map(key)))}>{all ? 'Keine' : 'Alle auswählen'}</button>
      </div>
      {list.map((o) => (
        <CheckRow key={key(o)} on={selected.has(key(o))} onChange={(on) => { const s = new Set(selected); if (on) s.add(key(o)); else s.delete(key(o)); onChange(s); }}>
          <span className="row between"><span className="break">{o.item.name}</span><Euro value={o.item.kind === 'income' ? o.amount : -o.amount} /></span>
          <small className="muted">{formatMonth(o.month)}{o.due ? `, Buchungstag ${formatDate(o.due)}` : ''}</small>
        </CheckRow>
      ))}
    </div>
  );
}

function BulkSheet({ list, onClose }: { list: OpenPayment[]; onClose: () => void }) {
  const today = useToday();
  const [selected, setSelected] = useState(new Set<string>());
  const chosen = list.filter((o) => selected.has(paymentId(o.item.id, o.month)));
  const save = () => {
    commit(...confirmPayments(chosen, (o) => (o.due && o.due <= today ? o.due : o.month < monthOf(today) ? monthEnd(o.month) : today)));
    toast(`${chosen.length} ${chosen.length === 1 ? 'Zahlung' : 'Zahlungen'} bestätigt`);
    onClose();
  };
  return (
    <Sheet title="Zahlungen bestätigen" onClose={onClose} onSubmit={save} footer={<button className="btn primary" disabled={!chosen.length}>Ausgewählte bestätigen</button>}>
      <p className="muted small">Gebucht wird zum Buchungstag, ohne festen Tag zum heutigen Datum oder zum Ende des jeweiligen Monats. Liegt das vor deinem bestätigten Kontostand, ändert sich dieser nicht.</p>
      <PaymentChecklist list={list} selected={selected} onChange={setSelected} />
    </Sheet>
  );
}

function ItemSheet({ kind, item, order, onClose }: { kind: FixedItem['kind']; item: FixedItem | null; order: number; onClose: () => void }) {
  const t = TEXT[kind];
  const today = useToday();
  const { payments, balances } = useFinance();
  const current = monthOf(today);
  const firstMonth = item && monthOf(item.startDate) > current ? monthOf(item.startDate) : current;
  const [form, set] = useForm({
    name: item?.name ?? '', amount: item ? moneyText(itemAmount(item, firstMonth)) : '', from: firstMonth,
    day: item?.day ? String(item.day) : '', startDate: item?.startDate ?? monthStart(current), endDate: (item?.endDate ?? '') as ISODate | '', note: item?.note ?? '',
  });
  const [errors, setErrors] = useState<{ name?: string; amount?: string; day?: string; end?: string }>({});
  const [asking, setAsking] = useState(false);
  const amount = readMoney(form.amount);
  const changed = !!item && amount !== null && amount !== itemAmount(item, firstMonth);
  const later = item?.amounts.filter((a) => a.from > current && a !== item.amounts[0]) ?? [];

  const save = () => {
    const day = form.day ? Number(form.day) : null;
    const e: typeof errors = {};
    if (!form.name.trim()) e.name = 'Gib eine Bezeichnung ein.';
    if (amount === null || amount < 0) e.amount = 'Gib einen Betrag ein, zum Beispiel 12,50.';
    if (day !== null && (day < 1 || day > 31)) e.day = 'Der Tag liegt zwischen 1 und 31.';
    if (form.endDate && form.endDate < form.startDate) e.end = 'Das Ende liegt vor dem Beginn.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const amounts = !item ? [{ from: monthOf(form.startDate), amount: amount! }] : changed ? withAmountFrom(item.amounts, form.from, amount!) : item.amounts;
    commit(put('fixedItems', {
      id: item?.id ?? newId(), kind, name: form.name.trim(), day, startDate: form.startDate, endDate: form.endDate || null, endConfirmed: true,
      amounts, note: form.note.trim(), order: item?.order ?? order,
    }));
    onClose();
  };

  // Automatische Buchungen hängen am Posten. Was den Kontostand schon verändert hat, wird vor dem Löschen festgehalten.
  const del = (i: FixedItem) => {
    const anchor = latestBalance(balances);
    const keep = payments.filter((p) => p.auto && p.itemId === i.id && anchor && !isIncluded({ ...p, recordedAt: p.confirmedAt }, anchor))
      .map(({ auto: _, ...p }) => ({ ...p, status: 'booked' as const }));
    commit(remove('fixedItems', i.id), ...keep.map((p) => put('payments', p)));
    toast(`${t.one} gelöscht`, { undo: () => commit(put('fixedItems', i), ...keep.map((p) => remove('payments', p.id))) });
    onClose();
  };

  if (asking && item) {
    return (
      <Confirm title={`„${item.name}“ löschen?`} action="Löschen" onClose={() => setAsking(false)}
        text="Der Posten verschwindet aus allen Monaten. Bereits gebuchte Zahlungen bleiben im Kontostand. Läuft die Zahlung nur aus, trage stattdessen ein Enddatum ein."
        onConfirm={() => del(item)} />
    );
  }
  return (
    <Sheet title={item ? item.name : t.add} onClose={onClose} onSubmit={save} footer={<>
      {item && <button type="button" className="btn danger" onClick={() => setAsking(true)}><Trash2 size={17} />Löschen</button>}
      <button className="btn primary">{item && !item.endConfirmed ? 'Bestätigen und speichern' : 'Speichern'}</button>
    </>}>
      <Field label="Bezeichnung" error={errors.name}><input className="input" maxLength={100} value={form.name} onChange={(e) => set({ name: e.target.value })} /></Field>
      <div className="grid2">
        <Field label="Betrag pro Monat" error={errors.amount}><MoneyInput value={form.amount} invalid={!!errors.amount} onChange={(v) => set({ amount: v })} /></Field>
        <Field label={t.day} error={errors.day}>
          <input className="input" inputMode="numeric" placeholder="1 bis 31" value={form.day} aria-invalid={!!errors.day || undefined} onChange={(e) => set({ day: e.target.value.replace(/\D/g, '').slice(0, 2) })} />
        </Field>
      </div>
      <p className="muted small">{form.day ? RULE : `Ohne ${t.day} bestätigst du die Zahlung jeden Monat selbst.`}</p>
      {changed && (
        <Field label="Neuer Betrag gilt ab">
          <select className="input" value={form.from} onChange={(e) => set({ from: e.target.value })}>
            {Array.from({ length: 19 }, (_, i) => addMonths(firstMonth, i - (firstMonth === current ? 6 : 0))).filter((m) => m >= monthOf(form.startDate)).map((m) => <option key={m} value={m}>{formatMonth(m)}</option>)}
          </select>
        </Field>
      )}
      {later.length > 0 && (
        <div className="notice"><span>Geplante Änderungen: {later.map((a) => `${formatEuro(a.amount)} ab ${formatMonth(a.from)}`).join(', ')}</span></div>
      )}
      <div className="grid2">
        <Field label="Beginn"><DateInput value={form.startDate} onChange={(startDate) => set({ startDate })} /></Field>
        <Field label="Ende (optional)" error={errors.end}><DateInput value={form.endDate} empty="Kein Ende" min={form.startDate} onChange={(endDate) => set({ endDate })} /></Field>
      </div>
      {form.endDate && <div className="chips"><Chip on={false} onClick={() => set({ endDate: '' })}>Ohne Enddatum</Chip>
        {[-1, 1].map((n) => { const m = addMonths(monthOf(form.endDate as ISODate), n); return monthEnd(m) >= form.startDate && <Chip key={n} on={false} onClick={() => set({ endDate: monthEnd(m) })}>Ende {formatMonth(m)}</Chip>; })}
      </div>}
      {item && !item.endConfirmed && <div className="notice"><AlertCircle size={18} /><span><b>Letzte Zahlung prüfen.</b> Vorgeschlagen ist {formatMonth(monthOf(item.endDate!))}. Passe das Ende an oder speichere, um es zu bestätigen.</span></div>}
      <Field label="Notiz (optional)"><textarea className="input" maxLength={2000} value={form.note} onChange={(e) => set({ note: e.target.value })} /></Field>
    </Sheet>
  );
}
