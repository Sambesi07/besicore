import vault from 'virtual:vault';
import { AlertCircle, FileUp, Info, LockOpen } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Euro, Field, Glass, Tile } from '../../components/ui';
import { financeSeed, seedFile } from '../../data/seed';
import { openVault, WrongCodeError, type Vault } from '../../data/vault';
import { formatInstant, formatMonth, monthOf, type ISODate } from '../../lib/dates';
import { balanceState, forecast, monthComparisons, monthPlan, planMonth } from '../../lib/finance';
import { formatEuro } from '../../lib/money';
import { href, useToday } from '../../state/app';
import { commit, getData, put, useFinance, useList } from '../../state/store';
import { toast } from '../../state/toast';
import { BalanceProposal } from './Account';
import { comparisonText } from './Comparison';

/** Was für eine verlässliche Prognose noch fehlt */
export function OpenPoints() {
  const { fixedItems } = useFinance();
  const today = useToday();
  const active = fixedItems.filter((i) => !i.endDate || i.endDate >= today);
  const points: { text: string; link: string }[] = [];
  for (const kind of ['expense', 'income'] as const) {
    const n = active.filter((i) => i.kind === kind && i.day === null).length;
    const label = kind === 'expense' ? (n === 1 ? 'fixer Ausgabe' : 'fixen Ausgaben') : (n === 1 ? 'fixer Einnahme' : 'fixen Einnahmen');
    if (n) points.push({ text: `Bei ${n} ${label} fehlt der ${kind === 'expense' ? 'Abbuchungstag' : 'Zahlungstag'}`, link: href('finanzen', kind === 'expense' ? 'ausgaben' : 'einnahmen') });
  }
  for (const i of active.filter((x) => !x.endConfirmed)) points.push({ text: `Letzte Zahlung von „${i.name}“ bestätigen`, link: href('finanzen', i.kind === 'expense' ? 'ausgaben' : 'einnahmen') });
  if (!points.length) return null;
  return (
    <Glass aria-label="Offene Punkte">
      <h2 className="row" style={{ marginBottom: 6 }}><AlertCircle size={18} className="muted" />Noch einzustellen</h2>
      <ul className="list">{points.map((p) => <li key={p.text}><a className="list-main small break" href={p.link}>{p.text}</a><a className="btn small" href={p.link} aria-label={`${p.text}: öffnen`}>Öffnen</a></li>)}</ul>
    </Glass>
  );
}

/** Übernimmt Startdaten. Was auf diesem Gerät schon eingetragen ist, bleibt unverändert. */
function applySeed(raw: unknown, today: ISODate) {
  const seed = seedFile.parse(raw);
  const s = financeSeed(seed, today);
  const now = getData(), { settings } = now.settings;
  commit(
    ...Object.values(s.fixedItems).filter((r) => !now.fixedItems[r.id]).map((r) => put('fixedItems', r)),
    ...Object.values(s.budgets).filter((r) => !Object.values(now.budgets).some((b) => b.category === r.category)).map((r) => put('budgets', r)),
    ...Object.values(s.proposals).map((r) => put('proposals', r)),
    ...(seed.userName && !settings.userName ? [put('settings', { ...settings, userName: seed.userName })] : []),
  );
  toast('Finanzdaten geladen');
}

function UnlockSeed({ vault }: { vault: Vault }) {
  const today = useToday();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const unlock = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      applySeed(await openVault(vault, code), today);
    } catch (e) {
      setError(e instanceof WrongCodeError ? 'Der Code stimmt nicht. Er hat 20 Zeichen, Striche und Kleinschreibung sind egal.' : 'Die Finanzdaten konnten nicht geöffnet werden. Lade die App neu und versuche es noch einmal.');
      setBusy(false);
    }
  };
  return (
    <form className="stack" noValidate onSubmit={(e) => void unlock(e)}>
      <Field label="Code">
        <input className="input" value={code} aria-invalid={!!error} autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="done" maxLength={40}
          onChange={(e) => { setCode(e.target.value); setError(''); }} />
      </Field>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary" disabled={busy || !code.trim()}><LockOpen size={18} />{busy ? 'Wird geöffnet …' : 'Finanzdaten freischalten'}</button>
    </form>
  );
}

function ImportSeed() {
  const today = useToday();
  const load = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      applySeed(JSON.parse(await file.text()), today);
    } catch {
      toast('Das ist keine gültige Startdaten-Datei.', { error: true });
    }
  };
  return (
    <Glass className="stack">
      <h2>Finanzplan einrichten</h2>
      <p className="muted">{vault ? 'Deine Finanzdaten sind verschlüsselt in der App enthalten. Gib einmal deinen Code ein, danach liegen sie auf diesem Gerät.' : 'Lade deine Startdaten-Datei (seed.json) oder lege Einnahmen, Ausgaben und Budgets selbst an.'}</p>
      {vault && <UnlockSeed vault={vault} />}
      {vault && <p className="muted small">Du kannst stattdessen eine Startdaten-Datei laden oder alles selbst anlegen.</p>}
      <label className={`btn ${vault ? 'small' : ''}`} style={{ position: 'relative' }}><FileUp size={18} />Startdaten laden<input type="file" className="sr" accept="application/json,.json" onChange={(e) => void load(e)} /></label>
    </Glass>
  );
}

export function Overview() {
  const today = useToday();
  const data = useFinance();
  const proposals = useList('proposals');
  const month = planMonth(data.fixedItems, monthOf(today));
  const plan = monthPlan(data, month);
  const state = balanceState(data);
  const end = forecast(data, today)?.months[0].end;
  const [last] = monthComparisons(data, today).done;
  const link = <a className="neon small" href={href('finanzen', 'kontostand')}>Kontostand eintragen</a>;
  return (
    <div className="stack" style={{ gap: 'var(--gap)' }}>
      {!data.fixedItems.length && <ImportSeed />}
      {!state && proposals.length > 0 && <BalanceProposal />}
      <p className="muted small row"><Info size={16} aria-hidden="true" />{month === monthOf(today) ? `Planwerte für ${formatMonth(month)}` : `Dein Plan beginnt im ${formatMonth(month)}. Gezeigt werden die Planwerte dieses Monats.`}</p>
      <div className="tiles many">
        <Tile label="Fixe Einnahmen" value={<Euro value={plan.income} />} />
        <Tile label="Fixe Ausgaben" value={<Euro value={plan.fixed} />} />
        <Tile label="Variables Budget" value={<Euro value={plan.variable} />} />
        <Tile label="Geplante Ausgaben gesamt" value={<Euro value={plan.total} />} />
        <Tile wide label={plan.surplus < 0 ? 'Geplantes Minus pro Monat' : 'Geplanter Überschuss pro Monat'} value={<Euro value={plan.surplus} />} tone={plan.surplus > 0 ? 'neon' : ''} />
        <Tile label="Aktueller Kontostand" value={state ? <Euro value={state.current} /> : link} />
        <Tile label={`Prognose Ende ${formatMonth(monthOf(today))}`} value={end === undefined ? link : <Euro value={end} />} />
        {last && <Tile wide label={`${formatMonth(last.month)}: ${comparisonText(last.difference)}`} value={<a href={href('finanzen', 'kontostand')} className={last.difference < 0 ? 'danger' : ''}>{formatEuro(Math.abs(last.difference))}</a>} />}
      </div>
      {state && <p className="muted small">Kontostand bestätigt mit Stand {formatInstant(state.anchor.at)}{state.notIncluded ? `, seitdem ${state.notIncluded} ${state.notIncluded === 1 ? 'Buchung' : 'Buchungen'} erfasst` : ''}.</p>}
      <OpenPoints />
    </div>
  );
}
