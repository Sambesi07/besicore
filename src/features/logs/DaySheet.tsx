import type { LogCategory } from '../../data/schema';
import { Chip, Field, Segmented, Sheet, useForm } from '../../components/ui';
import { formatWeekdayDate, type ISODate } from '../../lib/dates';
import { AUTO_STATUS, isAutoDay, logId } from '../../lib/logs';
import { emptyLog } from '../../state/actions';
import { useToday } from '../../state/app';
import { commit, put, remove, useList, useSettings, useStore } from '../../state/store';
import { LOG_META } from '../labels';

type Status = 'done' | 'missed' | 'none';

/** Einen Tag im Detail erfassen oder nachträglich ändern. */
export function DaySheet({ category, date, onClose, preset }: { category: LogCategory; date: ISODate; onClose: () => void; preset?: Status }) {
  const existing = useStore((s) => s.data.logs[logId(category, date)]);
  const types = [...useList('workoutTypes')].sort((a, b) => a.order - b.order);
  const routines = useList('routines').filter((r) => r.area === category).sort((a, b) => a.order - b.order);
  const [form, set] = useForm({
    status: (preset ?? existing?.status ?? 'none') as Status,
    workoutTypeIds: existing?.workoutTypeIds ?? [], routineId: existing?.routineId ?? null, note: existing?.note ?? '',
  });
  const today = useToday();
  const auto = isAutoDay(date, today, useSettings().autoFrom);
  const meta = LOG_META[category];
  const autoLabel = AUTO_STATUS[category] === 'done' ? meta.doneLabel : meta.missedLabel;
  const toggleArea = (id: string) =>
    set({ workoutTypeIds: form.workoutTypeIds.includes(id) ? form.workoutTypeIds.filter((x) => x !== id) : [...form.workoutTypeIds, id] });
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
        { value: 'done', label: meta.doneLabel },
        ...(category === 'sugar' ? [{ value: 'missed' as const, label: meta.missedLabel }] : []),
        { value: 'none', label: 'Kein Eintrag' },
      ]} />
      {form.status === 'none' && (auto || date === today) && (
        <p className="muted small">{auto ? 'Ohne Eintrag zählt dieser Tag' : 'Ohne Eintrag zählt der Tag ab Mitternacht'} automatisch als „{autoLabel}“.</p>
      )}
      {category === 'gym' && form.status === 'done' && types.length > 0 && (
        <div className="field">
          <span>Bereiche (optional, mehrere möglich)</span>
          <div className="chips">
            {types.map((t) => (
              <Chip key={t.id} on={form.workoutTypeIds.includes(t.id)} onClick={() => toggleArea(t.id)}>{t.name}</Chip>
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
