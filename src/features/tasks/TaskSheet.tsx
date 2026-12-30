import { useState } from 'react';
import { DateInput, Field, Segmented, Sheet, TimeInput, useForm } from '../../components/ui';
import type { Priority, Task, TaskRule } from '../../data/schema';
import { WEEKDAYS_LONG, WEEKDAYS_SHORT, weekday, type ISODate } from '../../lib/dates';
import { deleteRule, newTask, saveRule } from '../../state/actions';
import { commit, getData, newId, put, remove } from '../../state/store';

const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 'low', label: 'Niedrig' }, { value: 'normal', label: 'Normal' }, { value: 'high', label: 'Hoch' },
];
type Repeats = 'none' | TaskRule['freq'];

/**
 * Aufgabe anlegen oder bearbeiten. `rule` bearbeitet eine ganze Wiederholung,
 * ein einzelner Termin daraus lässt sich unabhängig ändern.
 */
export function TaskSheet({ task, rule, date, onClose }: { task?: Task; rule?: TaskRule; date?: ISODate; onClose: () => void }) {
  const [editRule, setEditRule] = useState<TaskRule | null>(null);
  const src = task ?? rule;
  const startDate = task?.date ?? rule?.startDate ?? date!;
  const [form, set] = useForm({
    title: src?.title ?? '', date: startDate, time: src?.time ?? '', priority: (src?.priority ?? 'normal') as Priority, note: src?.note ?? '',
    repeats: (rule?.freq ?? 'none') as Repeats, weekdays: rule?.weekdays ?? [weekday(startDate)],
    endDate: (rule?.endDate ?? '') as ISODate | '',
  });
  const [error, setError] = useState('');
  const occurrence = !!task?.ruleId;

  const save = () => {
    const title = form.title.trim();
    if (!title) return setError('Gib der Aufgabe einen Titel.');
    const shared = { title, time: form.time || null, priority: form.priority, note: form.note.trim() };
    if (form.repeats === 'none') {
      commit(put('tasks', { ...(task ?? newTask(title, form.date)), ...shared, date: form.date }));
    } else {
      if (form.repeats === 'weekly' && !form.weekdays.length) return setError('Wähle mindestens einen Wochentag.');
      if (form.endDate && form.endDate < form.date) return setError('Das Enddatum liegt vor dem Beginn.');
      if (task) commit(remove('tasks', task.id));
      saveRule({
        id: rule?.id ?? newId(), ...shared, freq: form.repeats, weekdays: form.weekdays,
        dayOfMonth: rule && rule.startDate === form.date ? rule.dayOfMonth : +form.date.slice(8), startDate: form.date,
        endDate: form.endDate || null, createdAt: rule?.createdAt ?? new Date().toISOString(),
      });
    }
    onClose();
  };

  if (editRule) return <TaskSheet key={editRule.id} rule={editRule} onClose={onClose} />;
  const parent = occurrence ? getData().taskRules[task!.ruleId!] : undefined;
  return (
    <Sheet title={rule ? 'Wiederholung bearbeiten' : task ? 'Aufgabe bearbeiten' : 'Neue Aufgabe'} onClose={onClose} onSubmit={save} footer={<>
      {rule && <button type="button" className="btn danger" onClick={() => { deleteRule(rule); onClose(); }}>Beenden</button>}
      <button className="btn primary">Speichern</button>
    </>}>
      <Field label="Titel" error={error}><input className="input" maxLength={300} value={form.title} onChange={(e) => { set({ title: e.target.value }); setError(''); }} /></Field>
      <div className="grid2">
        <Field label={form.repeats === 'none' ? 'Datum' : 'Beginn'}><DateInput value={form.date} onChange={(d) => set({ date: d })} /></Field>
        <Field label="Uhrzeit (optional)"><TimeInput value={form.time} onChange={(time) => set({ time })} /></Field>
      </div>
      <div className="field"><span>Priorität</span><Segmented label="Priorität" value={form.priority} onChange={(priority) => set({ priority })} options={PRIORITIES} /></div>
      {occurrence ? (
        parent && <button type="button" className="btn" onClick={() => setEditRule(parent)}>Alle Termine dieser Wiederholung bearbeiten</button>
      ) : (
        <div className="field">
          <span>Wiederholung</span>
          <Segmented<Repeats> label="Wiederholung" value={form.repeats} onChange={(repeats) => set({ repeats })} options={[
            ...(rule ? [] : [{ value: 'none' as const, label: 'Keine' }]),
            { value: 'daily', label: 'Täglich' }, { value: 'weekly', label: 'Wöchentlich' }, { value: 'monthly', label: 'Monatlich' },
          ]} />
        </div>
      )}
      {form.repeats === 'weekly' && (
        <div className="segmented" role="group" aria-label="Wochentage">
          {WEEKDAYS_SHORT.map((d, i) => (
            <button key={d} type="button" aria-label={WEEKDAYS_LONG[i]} aria-pressed={form.weekdays.includes(i)}
              onClick={() => set({ weekdays: form.weekdays.includes(i) ? form.weekdays.filter((x) => x !== i) : [...form.weekdays, i].sort() })}>{d}</button>
          ))}
        </div>
      )}
      {form.repeats === 'monthly' && <p className="muted small">Jeweils am {+form.date.slice(8)}. des Monats, in kürzeren Monaten am letzten Tag.</p>}
      {form.repeats !== 'none' && (
        <div className="row">
          <div className="grow"><Field label="Ende (optional)"><DateInput value={form.endDate} empty="Kein Ende" min={form.date} onChange={(endDate) => set({ endDate })} /></Field></div>
          {form.endDate && <button type="button" className="btn" style={{ alignSelf: 'end' }} onClick={() => set({ endDate: '' })}>Ohne Ende</button>}
        </div>
      )}
      {rule && <p className="muted small">Änderungen gelten ab heute. Frühere Termine bleiben unverändert.</p>}
      <Field label="Notiz (optional)"><textarea className="input" maxLength={4000} value={form.note} onChange={(e) => set({ note: e.target.value })} /></Field>
    </Sheet>
  );
}
