import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Card, Field, Sheet } from '../../components/ui';
import type { Log, WorkoutType } from '../../data/schema';
import { WEEKDAYS_LONG, WEEKDAYS_SHORT } from '../../lib/dates';
import { commit, newId, put, remove, useList, useSettings } from '../../state/store';
import { toast } from '../../state/toast';

export function WorkoutTypes({ history }: { history: Log[] }) {
  const types = [...useList('workoutTypes')].sort((a, b) => a.order - b.order);
  const [name, setName] = useState('');
  const [edit, setEdit] = useState<WorkoutType | null>(null);
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    commit(put('workoutTypes', { id: newId(), name: name.trim(), order: (types.at(-1)?.order ?? 0) + 1 }));
    setName('');
  };
  return (
    <Card title="Trainingsarten">
      <ul className="list">
        {types.map((t) => {
          const n = history.filter((l) => l.workoutTypeId === t.id && l.status === 'done').length;
          return (
            <li key={t.id}>
              <span className="grow break">{t.name}</span>
              <span className="muted small num">{n} {n === 1 ? 'Einheit' : 'Einheiten'}</span>
              <button type="button" className="icon-btn" aria-label={`${t.name} bearbeiten`} onClick={() => setEdit(t)}><Pencil size={17} /></button>
            </li>
          );
        })}
      </ul>
      <form className="row" onSubmit={add} style={{ marginTop: 8 }}>
        <input className="input" aria-label="Neue Trainingsart" placeholder="Neue Trainingsart" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn" aria-label="Trainingsart hinzufügen"><Plus size={18} /></button>
      </form>
      {edit && <TypeSheet type={edit} onClose={() => setEdit(null)} />}
    </Card>
  );
}

function TypeSheet({ type, onClose }: { type: WorkoutType; onClose: () => void }) {
  const [name, setName] = useState(type.name);
  const save = () => {
    if (!name.trim()) return;
    commit(put('workoutTypes', { ...type, name: name.trim() }));
    onClose();
  };
  const del = () => {
    commit(remove('workoutTypes', type.id));
    toast('Trainingsart gelöscht. Trainingstage bleiben erhalten.', { undo: () => commit(put('workoutTypes', type)) });
    onClose();
  };
  return (
    <Sheet title="Trainingsart bearbeiten" onClose={onClose} onSubmit={save} footer={<>
      <button type="button" className="btn danger" onClick={del}><Trash2 size={17} />Löschen</button>
      <button className="btn primary" disabled={!name.trim()}>Speichern</button>
    </>}>
      <Field label="Name"><input className="input" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></Field>
    </Sheet>
  );
}

export function RestDays() {
  const settings = useSettings();
  const rest = settings.gymRestWeekdays;
  const toggle = (i: number) =>
    commit(put('settings', { ...settings, gymRestWeekdays: rest.includes(i) ? rest.filter((x) => x !== i) : [...rest, i].sort() }));
  return (
    <Card title="Geplante Ruhetage">
      <div className="segmented" role="group" aria-label="Ruhetage">
        {WEEKDAYS_SHORT.map((d, i) => (
          <button key={d} type="button" aria-pressed={rest.includes(i)} aria-label={WEEKDAYS_LONG[i]} onClick={() => toggle(i)}>{d}</button>
        ))}
      </div>
      <p className="muted small" style={{ marginTop: 10 }}>Optional. An Ruhetagen gibt es keine Trainingserinnerung, eintragen kannst du trotzdem.</p>
    </Card>
  );
}
