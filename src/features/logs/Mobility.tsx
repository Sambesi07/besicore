import { ArrowDown, ArrowUp, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { LOG_ICON } from '../../components/icons';
import { Card, CheckRow, Field, Segmented, Sheet, useForm } from '../../components/ui';
import type { Exercise, MobilityArea, Routine } from '../../data/schema';
import { fileToDataUrl } from '../../lib/image';
import { commit, getData, newId, put, remove, useList, useStore, type Change } from '../../state/store';
import { toast } from '../../state/toast';

function exerciseSpec(e: Exercise): string {
  const sec = e.durationSec;
  const duration = sec && (sec >= 60 && sec % 60 === 0 ? `${sec / 60} Min.` : `${sec} Sek.`);
  return [e.sets && `${e.sets} ${e.sets === 1 ? 'Satz' : 'Sätze'}`, e.reps && `${e.reps} Wdh.`, duration].filter(Boolean).join(', ');
}

export function ExerciseLibrary({ area }: { area: MobilityArea }) {
  const exercises = useList('exercises').filter((e) => e.area === area).sort((a, b) => a.order - b.order);
  const routines = useList('routines').filter((r) => r.area === area).sort((a, b) => a.order - b.order);
  const images = useStore((s) => s.data.images);
  const [tab, setTab] = useState<'exercises' | 'routines'>('exercises');
  const [exercise, setExercise] = useState<Exercise | 'new' | null>(null);
  const [routine, setRoutine] = useState<Routine | 'new' | null>(null);
  const I = LOG_ICON[area];
  return (
    <Card title="Übungen und Routinen">
      <Segmented label="Ansicht" value={tab} onChange={setTab} options={[{ value: 'exercises', label: 'Übungen' }, { value: 'routines', label: 'Routinen' }]} />
      {tab === 'exercises' ? (
        <>
          <ul className="list" style={{ marginTop: 8 }}>
            {exercises.map((e) => {
              const src = e.imageId && images[e.imageId]?.dataUrl;
              return (
                <li key={e.id}>
                  {src ? <img className="thumb" src={src} alt="" /> : <span className="thumb"><I size={22} /></span>}
                  <button type="button" className="list-main" onClick={() => setExercise(e)}>
                    <span className="title break">{e.name}</span><small className="clip">{exerciseSpec(e) || e.description}</small>
                  </button>
                </li>
              );
            })}
          </ul>
          {!exercises.length && <p className="empty">Lege deine erste Übung mit Bild, Beschreibung und Dauer an.</p>}
          <button type="button" className="btn block" onClick={() => setExercise('new')}><Plus size={18} />Übung anlegen</button>
        </>
      ) : (
        <>
          <ul className="list" style={{ marginTop: 8 }}>
            {routines.map((r) => {
              const n = r.exerciseIds.filter((id) => exercises.some((e) => e.id === id)).length;
              return (
                <li key={r.id}>
                  <button type="button" className="list-main" onClick={() => setRoutine(r)}>
                    <span className="title break">{r.name}</span><small>{n} {n === 1 ? 'Übung' : 'Übungen'}</small>
                  </button>
                </li>
              );
            })}
          </ul>
          {!routines.length && <p className="empty">Fasse mehrere Übungen zu einer Routine zusammen.</p>}
          <button type="button" className="btn block" onClick={() => setRoutine('new')}><Plus size={18} />Routine anlegen</button>
        </>
      )}
      {exercise && <ExerciseSheet area={area} exercise={exercise === 'new' ? null : exercise} order={(exercises.at(-1)?.order ?? 0) + 1} onClose={() => setExercise(null)} />}
      {routine && <RoutineSheet area={area} routine={routine === 'new' ? null : routine} exercises={exercises} order={(routines.at(-1)?.order ?? 0) + 1} onClose={() => setRoutine(null)} />}
    </Card>
  );
}

const toNumber = (s: string): number | null => { const n = parseInt(s, 10); return n > 0 ? n : null; };
const digits = (s: string) => s.replace(/\D/g, '').slice(0, 4);

function ExerciseSheet({ area, exercise, order, onClose }: { area: MobilityArea; exercise: Exercise | null; order: number; onClose: () => void }) {
  const stored = (exercise?.imageId && getData().images[exercise.imageId]?.dataUrl) || null;
  const [form, set] = useForm({
    name: exercise?.name ?? '', description: exercise?.description ?? '', image: stored,
    duration: String(exercise?.durationSec ?? ''), reps: String(exercise?.reps ?? ''), sets: String(exercise?.sets ?? ''),
  });
  const [error, setError] = useState('');
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      set({ image: await fileToDataUrl(file) });
    } catch {
      setError('Dieses Bild lässt sich nicht lesen. Verwende JPG, PNG oder WebP.');
    }
  };
  const save = () => {
    if (!form.name.trim()) return setError('Gib der Übung einen Namen.');
    const changes: Change[] = [];
    let imageId = exercise?.imageId ?? null;
    if (form.image !== stored) {
      if (imageId) changes.push(remove('images', imageId));
      imageId = form.image ? newId() : null;
      if (imageId) changes.push(put('images', { id: imageId, dataUrl: form.image! }));
    }
    commit(...changes, put('exercises', {
      id: exercise?.id ?? newId(), area, name: form.name.trim(), description: form.description.trim(), imageId,
      durationSec: toNumber(form.duration), reps: toNumber(form.reps), sets: toNumber(form.sets), order: exercise?.order ?? order,
    }));
    onClose();
  };
  const del = () => {
    const e = exercise!;
    const image = e.imageId ? getData().images[e.imageId] : undefined;
    commit(remove('exercises', e.id), ...(image ? [remove('images', image.id)] : []));
    toast('Übung gelöscht', { undo: () => commit(put('exercises', e), ...(image ? [put('images', image)] : [])) });
    onClose();
  };
  return (
    <Sheet title={exercise ? 'Übung bearbeiten' : 'Neue Übung'} onClose={onClose} onSubmit={save} footer={<>
      {exercise && <button type="button" className="btn danger" onClick={del}><Trash2 size={17} />Löschen</button>}
      <button className="btn primary">Speichern</button>
    </>}>
      <Field label="Name" error={error}><input className="input" maxLength={100} value={form.name} onChange={(e) => { set({ name: e.target.value }); setError(''); }} /></Field>
      {form.image && <img className="photo" src={form.image} alt={`Bild zu ${form.name || 'dieser Übung'}`} />}
      <div className="row">
        <label className="btn grow" style={{ position: 'relative' }}>
          <ImagePlus size={18} />{form.image ? 'Bild ersetzen' : 'Bild hinzufügen'}
          <input type="file" className="sr" accept="image/*" onChange={(e) => void pick(e)} />
        </label>
        {form.image && <button type="button" className="btn" onClick={() => set({ image: null })}><X size={17} />Entfernen</button>}
      </div>
      <Field label="Beschreibung"><textarea className="input" maxLength={4000} value={form.description} onChange={(e) => set({ description: e.target.value })} /></Field>
      <div className="grid2" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <Field label="Sätze"><input className="input" inputMode="numeric" value={form.sets} onChange={(e) => set({ sets: digits(e.target.value) })} /></Field>
        <Field label="Wdh."><input className="input" inputMode="numeric" value={form.reps} onChange={(e) => set({ reps: digits(e.target.value) })} /></Field>
        <Field label="Dauer (Sek.)"><input className="input" inputMode="numeric" value={form.duration} onChange={(e) => set({ duration: digits(e.target.value) })} /></Field>
      </div>
    </Sheet>
  );
}

function RoutineSheet({ area, routine, exercises, order, onClose }: {
  area: MobilityArea; routine: Routine | null; exercises: Exercise[]; order: number; onClose: () => void;
}) {
  const [form, set] = useForm({
    name: routine?.name ?? '', note: routine?.note ?? '',
    ids: (routine?.exerciseIds ?? []).filter((id) => exercises.some((e) => e.id === id)),
  });
  const [error, setError] = useState('');
  const save = () => {
    if (!form.name.trim()) return setError('Gib der Routine einen Namen.');
    commit(put('routines', { id: routine?.id ?? newId(), area, name: form.name.trim(), note: form.note.trim(), exerciseIds: form.ids, order: routine?.order ?? order }));
    onClose();
  };
  const del = () => {
    const r = routine!;
    commit(remove('routines', r.id));
    toast('Routine gelöscht', { undo: () => commit(put('routines', r)) });
    onClose();
  };
  const move = (i: number, step: number) => {
    const ids = [...form.ids];
    [ids[i], ids[i + step]] = [ids[i + step], ids[i]];
    set({ ids });
  };
  return (
    <Sheet title={routine ? 'Routine bearbeiten' : 'Neue Routine'} onClose={onClose} onSubmit={save} footer={<>
      {routine && <button type="button" className="btn danger" onClick={del}><Trash2 size={17} />Löschen</button>}
      <button className="btn primary">Speichern</button>
    </>}>
      <Field label="Name" error={error}><input className="input" maxLength={100} value={form.name} onChange={(e) => { set({ name: e.target.value }); setError(''); }} /></Field>
      {form.ids.length > 0 && (
        <div className="field">
          <span>Ablauf</span>
          <ol className="list">
            {form.ids.map((id, i) => {
              const e = exercises.find((x) => x.id === id)!;
              return (
                <li key={id}>
                  <span className="grow break">{i + 1}. {e.name}<small className="muted" style={{ display: 'block' }}>{exerciseSpec(e)}</small></span>
                  <button type="button" className="icon-btn" aria-label={`${e.name} nach oben`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={18} /></button>
                  <button type="button" className="icon-btn" aria-label={`${e.name} nach unten`} disabled={i === form.ids.length - 1} onClick={() => move(i, 1)}><ArrowDown size={18} /></button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
      <div className="field">
        <span>Übungen auswählen</span>
        {exercises.length === 0 && <p className="muted small">Lege zuerst Übungen an, dann kannst du sie hier zusammenstellen.</p>}
        {exercises.map((e) => (
          <CheckRow key={e.id} on={form.ids.includes(e.id)} onChange={(on) => set({ ids: on ? [...form.ids, e.id] : form.ids.filter((x) => x !== e.id) })}>{e.name}</CheckRow>
        ))}
      </div>
      <Field label="Notiz (optional)"><textarea className="input" maxLength={2000} value={form.note} onChange={(e) => set({ note: e.target.value })} /></Field>
    </Sheet>
  );
}
