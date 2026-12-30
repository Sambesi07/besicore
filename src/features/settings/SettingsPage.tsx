import { ArrowDown, ArrowUp, Bell, CalendarDays, Download, FileSpreadsheet, LayoutDashboard, RefreshCw, Save, Target, Upload, UserRound, Wallet } from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type ReactNode } from 'react';
import { CARD_META } from '../../components/icons';
import { Card, CheckRow, Field, NumberStepper, Segmented, Sheet, Switch, TimeInput } from '../../components/ui';
import { BackupError, createBackup, parseBackup, type Backup } from '../../data/backup';
import { CSV_EXPORTS, toCSV } from '../../data/csv';
import { EXPENSE_CATEGORIES, LOG_CATEGORIES, type ExpenseCategory, type Settings } from '../../data/schema';
import { formatInstant, monthOf } from '../../lib/dates';
import { monthBudget } from '../../lib/finance';
import { goalFor } from '../../lib/logs';
import { formatEuro } from '../../lib/money';
import { openCalendarSettings, useCalendarAccess, useCalendars } from '../../native/calendar';
import { saveFile } from '../../native/files';
import { isNative } from '../../native/platform';
import { notifyPermission, type NotifyPermission } from '../../native/reminders';
import { setGoal } from '../../state/actions';
import { href, useToday } from '../../state/app';
import { commit, getData, put, restore, useList, useSettings } from '../../state/store';
import { toast } from '../../state/toast';
import { BudgetSheet } from '../finance/Variable';
import { CATEGORY_LABEL, LOG_META } from '../labels';

const update = (patch: Partial<Settings>) => commit(put('settings', { ...getData().settings.settings, ...patch }));

export function SettingsPage() {
  return (
    <>
      <div className="page-head"><h1>Einstellungen</h1></div>
      <div className="columns two">
        <div><Profile /><Goals /><Order /><CalendarSettings /></div>
        <div><Reminders /><Finance /><Backups /><CsvExport /><SyncInfo /></div>
      </div>
    </>
  );
}

function Profile() {
  const stored = useSettings().userName;
  const [name, setName] = useState(stored);
  return (
    <Card title="Profil" icon={UserRound}>
      <Field label="Benutzername"><input className="input" maxLength={60} autoComplete="given-name" value={name} onChange={(e) => { setName(e.target.value); update({ userName: e.target.value.trim() }); }} /></Field>
    </Card>
  );
}

function Goals() {
  const today = useToday();
  const goals = useList('goals');
  return (
    <Card title="Wochenziele" icon={Target}>
      <ul className="list">
        {LOG_CATEGORIES.map((c) => {
          const goal = goalFor(goals, c, today);
          return <li key={c}><span className="grow">{LOG_META[c].label}</span><NumberStepper label={`Wochenziel ${LOG_META[c].label}`} value={goal} min={1} max={7} onChange={(n) => setGoal(c, n, goal)} /></li>;
        })}
      </ul>
    </Card>
  );
}

function Order() {
  const order = useSettings().dashboardOrder;
  const move = (i: number, step: number) => {
    const next = [...order];
    [next[i], next[i + step]] = [next[i + step], next[i]];
    update({ dashboardOrder: next });
  };
  return (
    <Card title="Dashboard-Reihenfolge" icon={LayoutDashboard}>
      <ol className="list">
        {order.map((id, i) => {
          const { label, icon: I } = CARD_META[id];
          return (
            <li key={id}><I size={18} className="muted" style={{ flex: 'none' }} /><span className="grow">{label}</span>
              <button type="button" className="icon-btn" aria-label={`${label} nach oben`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={18} /></button>
              <button type="button" className="icon-btn" aria-label={`${label} nach unten`} disabled={i === order.length - 1} onClick={() => move(i, 1)}><ArrowDown size={18} /></button>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function CalendarSettings() {
  const { calendar } = useSettings();
  const { permission, ask, version } = useCalendarAccess();
  const list = useCalendars(permission === 'granted', version);
  const isOn = (id: string) => !calendar.selectedIds || calendar.selectedIds.includes(id);
  const toggle = (id: string, on: boolean) => {
    const ids = list.map((c) => c.id).filter((x) => (x === id ? on : isOn(x)));
    update({ calendar: { ...calendar, selectedIds: ids.length === list.length ? null : ids } });
  };
  return (
    <Card title="iPhone-Kalender" icon={CalendarDays}>
      {permission === 'unsupported' && <p className="muted">Die Kalenderauswahl gibt es nur in der iPhone-App. Ein Browser hat keinen Zugriff auf den iPhone-Kalender.</p>}
      {permission === 'prompt' && <button type="button" className="btn primary block" onClick={() => void ask()}>Kalenderzugriff erlauben</button>}
      {permission === 'denied' && <div className="stack"><p className="muted">Der Zugriff ist ausgeschaltet. Aktiviere ihn in den iPhone-Einstellungen unter BesiCore, Kalender.</p><button type="button" className="btn" onClick={() => void openCalendarSettings()}>iPhone-Einstellungen öffnen</button></div>}
      {permission === 'granted' && list.map((c) => (
        <CheckRow key={c.id} on={isOn(c.id)} onChange={(on) => toggle(c.id, on)}>
          <span className="row"><i style={{ width: 10, height: 10, borderRadius: 5, background: c.color, flex: 'none' }} /><span className="break">{c.title}</span></span><small className="muted">{c.source}</small>
        </CheckRow>
      ))}
      {permission === 'granted' && (
        <div className="row between" style={{ marginTop: 12 }}><span>Kalendername anzeigen</span><Switch label="Kalendername anzeigen" on={calendar.showCalendarName} onChange={(showCalendarName) => update({ calendar: { ...calendar, showCalendarName } })} /></div>
      )}
    </Card>
  );
}

function Reminders() {
  const { reminders } = useSettings();
  const [permission, setPermission] = useState<NotifyPermission>('prompt');
  useEffect(() => { void notifyPermission().then(setPermission); }, []);
  const change = async (patch: Partial<Settings['reminders']>, turnsOn: boolean) => {
    if (turnsOn && permission !== 'granted') setPermission(await notifyPermission(true));
    update({ reminders: { ...getData().settings.settings.reminders, ...patch } });
  };
  const anyOn = Object.values(reminders).some((r) => r.on);
  const row = (key: 'gym' | 'hip' | 'neck' | 'sugar' | 'taskOverview', label: string): ReactNode => {
    const r = reminders[key];
    return (
      <li key={key} style={{ flexWrap: 'wrap' }}>
        <span className="grow">{label}</span>
        {r.on && <span style={{ width: 142 }}><TimeInput label={`Uhrzeit ${label}`} value={r.time} onChange={(time) => time && void change({ [key]: { ...r, time } }, false)} /></span>}
        <Switch label={`Erinnerung ${label}`} on={r.on} onChange={(on) => void change({ [key]: { ...r, on } }, on)} />
      </li>
    );
  };
  return (
    <Card title="Erinnerungen" icon={Bell}>
      <ul className="list">
        {LOG_CATEGORIES.map((c) => row(c, LOG_META[c].label))}
        {row('taskOverview', 'Tagesüberblick Aufgaben')}
        <li style={{ flexWrap: 'wrap' }}>
          <span className="grow">Aufgaben mit Uhrzeit</span>
          {reminders.tasks.on && (
            <select className="input" style={{ width: 142 }} aria-label="Vorlauf" value={reminders.tasks.minutesBefore} onChange={(e) => void change({ tasks: { on: true, minutesBefore: +e.target.value } }, false)}>
              {[0, 5, 15, 30, 60, 120, 1440].map((m) => <option key={m} value={m}>{m === 0 ? 'Pünktlich' : m < 60 ? `${m} Min. vorher` : m === 1440 ? '1 Tag vorher' : `${m / 60} Std. vorher`}</option>)}
            </select>
          )}
          <Switch label="Erinnerung Aufgaben mit Uhrzeit" on={reminders.tasks.on} onChange={(on) => void change({ tasks: { ...reminders.tasks, on } }, on)} />
        </li>
      </ul>
      {anyOn && permission === 'denied' && <div className="notice warn" style={{ marginTop: 10 }}><Bell size={18} /><span><b>Mitteilungen sind blockiert.</b> Erlaube sie in den {isNative() ? 'iPhone-Einstellungen unter BesiCore' : 'Website-Einstellungen deines Browsers'}.</span></div>}
      {anyOn && permission === 'unsupported' && <div className="notice warn" style={{ marginTop: 10 }}><Bell size={18} /><span>Dieser Browser unterstützt keine Mitteilungen.</span></div>}
      <p className="muted small" style={{ marginTop: 10 }}>
        {isNative() ? 'Erinnerungen kommen auch bei geschlossener App. Geplant wird jeweils für 14 Tage, öffne BesiCore also mindestens alle zwei Wochen.' : 'Im Browser erscheinen Erinnerungen nur, solange BesiCore geöffnet ist. Zuverlässig bei geschlossener App arbeiten sie in der iPhone-App.'}
      </p>
    </Card>
  );
}

function Finance() {
  const month = monthOf(useToday());
  const budgets = useList('budgets');
  const [edit, setEdit] = useState<ExpenseCategory | null>(null);
  return (
    <Card title="Finanzen und Budgets" icon={Wallet}>
      <ul className="list">
        {EXPENSE_CATEGORIES.map((c) => (
          <li key={c}><span className="grow">{CATEGORY_LABEL[c]}</span><b className="num">{formatEuro(monthBudget(budgets, c, month))}</b><button type="button" className="btn small" aria-label={`Monatsbudget ${CATEGORY_LABEL[c]} ändern`} onClick={() => setEdit(c)}>Ändern</button></li>
        ))}
        <li><a className="list-main" href={href('finanzen', 'kontostand')}>Kontostand</a><a className="btn small" href={href('finanzen', 'kontostand')} aria-label="Kontostand öffnen">Öffnen</a></li>
        <li><a className="list-main" href={href('finanzen', 'ausgaben')}>Fixe Ausgaben</a><a className="btn small" href={href('finanzen', 'ausgaben')} aria-label="Fixe Ausgaben öffnen">Öffnen</a></li>
        <li><a className="list-main" href={href('finanzen', 'einnahmen')}>Fixe Einnahmen</a><a className="btn small" href={href('finanzen', 'einnahmen')} aria-label="Fixe Einnahmen öffnen">Öffnen</a></li>
      </ul>
      {edit && <BudgetSheet category={edit} onClose={() => setEdit(null)} />}
    </Card>
  );
}

const failed = () => toast('Die Datei konnte nicht gespeichert werden.', { error: true });

function Backups() {
  const today = useToday();
  const [incoming, setIncoming] = useState<Backup | null>(null);
  const [mode, setMode] = useState<'replace' | 'merge'>('replace');
  const [last, setLast] = useState(() => localStorage.getItem('besicore-letzte-sicherung'));
  const save = async () => {
    const at = new Date().toISOString();
    try {
      if (!(await saveFile(`besicore-sicherung-${today}.json`, JSON.stringify(createBackup(getData(), at)), 'application/json'))) return;
      localStorage.setItem('besicore-letzte-sicherung', at);
      setLast(at);
    } catch { failed(); }
  };
  const read = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setIncoming(parseBackup(await file.text()));
    } catch (err) {
      toast(err instanceof BackupError ? err.message : 'Die Datei konnte nicht gelesen werden.', { error: true });
    }
  };
  const apply = () => {
    const before = structuredClone(getData());
    restore(incoming!.data, mode);
    toast(mode === 'merge' ? 'Sicherung zusammengeführt' : 'Sicherung wiederhergestellt', { undo: () => restore(before, 'replace') });
    setIncoming(null);
  };
  const d = incoming?.data;
  return (
    <Card title="Datensicherung" icon={Save}>
      <div className="stack">
        <p className="muted small">Die Sicherung enthält alle Daten, auch Finanzen, unverschlüsselt. Bewahre sie an einem privaten Ort auf.</p>
        <p className="small">{last ? `Zuletzt gesichert am ${formatInstant(last)}` : 'Auf diesem Gerät noch nie gesichert.'}</p>
        <button type="button" className="btn" onClick={() => void save()}><Download size={18} />Vollständige Sicherung speichern</button>
        <label className="btn" style={{ position: 'relative' }}><Upload size={18} />Sicherung wiederherstellen<input type="file" className="sr" accept="application/json,.json" onChange={(e) => void read(e)} /></label>
      </div>
      {d && (
        <Sheet title="Sicherung wiederherstellen" onClose={() => setIncoming(null)} onSubmit={apply} footer={<>
          <button type="button" className="btn" onClick={() => setIncoming(null)}>Abbrechen</button><button className="btn primary">{mode === 'merge' ? 'Zusammenführen' : 'Daten ersetzen'}</button>
        </>}>
          <p>Gesichert am {formatInstant(incoming!.exportedAt)}. Enthalten sind {Object.keys(d.logs).length} Log-Einträge, {Object.values(d.tasks).filter((t) => !t.skipped).length} Aufgaben, {Object.keys(d.expenses).length} Ausgaben und {Object.keys(d.fixedItems).length} fixe Posten.</p>
          <Segmented label="Art der Wiederherstellung" value={mode} onChange={setMode} options={[{ value: 'replace', label: 'Ersetzen' }, { value: 'merge', label: 'Zusammenführen' }]} />
          <p className="muted small">{mode === 'replace' ? 'Alle Daten auf diesem Gerät werden durch die Sicherung ersetzt.' : 'Beide Stände werden vereint. Wurde ein Eintrag auf beiden Seiten geändert, gewinnt die neuere Änderung.'}</p>
        </Sheet>
      )}
    </Card>
  );
}

function CsvExport() {
  const today = useToday();
  const [id, setId] = useState(CSV_EXPORTS[0].id);
  const save = () => {
    const x = CSV_EXPORTS.find((e) => e.id === id)!;
    return saveFile(`besicore-${x.id}-${today}.csv`, toCSV(x.build(getData(), today)), 'text/csv').catch(failed);
  };
  return (
    <Card title="CSV-Export" icon={FileSpreadsheet}>
      <div className="stack">
        <select className="input" aria-label="Daten für den Export" value={id} onChange={(e) => setId(e.target.value)}>{CSV_EXPORTS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
        <button type="button" className="btn" onClick={() => void save()}><Download size={18} />Als CSV speichern</button>
      </div>
    </Card>
  );
}

const SyncInfo = () => (
  <Card title="Gerätesynchronisation" icon={RefreshCw}>
    <p className="muted small">Nicht eingerichtet. Deine Daten liegen nur auf diesem Gerät. Um sie auf ein zweites Gerät zu übertragen, speichere dort eine Sicherung und wähle hier „Zusammenführen“.</p>
  </Card>
);
