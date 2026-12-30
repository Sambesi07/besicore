import type { LogCategory } from '../../data/schema';
import { Chip, Field, Segmented, Sheet, useForm } from '../../components/ui';
import { formatWeekdayDate, type ISODate } from '../../lib/dates';
import { logId } from '../../lib/logs';
import { emptyLog } from '../../state/actions';
import { commit, put, remove, useList, useStore } from '../../state/store';
import { LOG_META } from '../labels';

type Status = 'done' | 'missed' | 'none';

/** Einen Tag im Detail erfassen oder nachträglich ändern. */
export function DaySheet({ category, date, onClose, preset }: { category: LogCategory; date: ISODate; onClose: () => void; preset?: Status }) {
  const existing = useStore((s) => s.data.logs[logId(category, date)]);
  const types = [...useList('workoutTypes')].sort((a, b) => a.order - b.order);
  const routines = useList('routines').filter((r) => r.area === category).sort((a, b) => a.order - b.order);
  const [form, set] = useForm({
    status: (preset ?? existing?.status ?? 'none') as Status,
    workoutTypeId: existing?.workoutTypeId ?? null, routineId: existing?.routineId ?? null, note: existing?.note ?? '',
  });
  const save = () => {
    const { status, ...rest } = form;
    if (status === 'none') {
      if (existing) commit(remove('logs', existing.id));
    } else {
      commit(put('logs', { ...emptyLog(category, date), ...rest, note: rest.note.trim(), status }));
    }
    onClose();
  };
  return (
    <Sheet title={formatWeekdayDate(date)} onClose={onClose} onSubmit={save} footer={<button className="btn primary">Speichern</button>}>
      <Segmented<Status> label="Status" value={form.status} onChange={(status) => set({ status })} options={[
        { value: 'done', label: LOG_META[category].doneLabel },
        ...(category === 'sugar' ? [{ value: 'missed' as const, label: 'Süßigkeiten gegessen' }] : []),
        { value: 'none', label: 'Nicht erfasst' },
      ]} />
      {category === 'gym' && form.status === 'done' && types.length > 0 && (
        <div className="field">
          <span>Trainingsart (optional)</span>
          <div className="chips">
            {types.map((t) => (
              <Chip key={t.id} on={form.workoutTypeId === t.id} onClick={() => set({ workoutTypeId: form.workoutTypeId === t.id ? null : t.id })}>{t.name}</Chip>
            ))}
          </div>
        </div>
      )}
      {routines.length > 0 && form.status === 'done' && (
        <div className="field">
          <span>Routine (optional)</span>
          <div className="chips">
            {routines.map((r) => (
              <Chip key={r.id} on={form.routineId === r.id} onClick={() => set({ routineId: form.routineId === r.id ? null : r.id })}>{r.name}</Chip>
            ))}
          </div>
        </div>
      )}
      {form.status !== 'none' && (
        <Field label="Notiz (optional)"><textarea className="input" maxLength={2000} value={form.note} onChange={(e) => set({ note: e.target.value })} /></Field>
      )}
    </Sheet>
  );
}
