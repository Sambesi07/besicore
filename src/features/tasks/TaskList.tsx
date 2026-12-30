import { Flag, Plus, Repeat, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { CheckCircle } from '../../components/ui';
import type { Task } from '../../data/schema';
import { formatDateLong, type ISODate } from '../../lib/dates';
import { deleteTask, newTask, toggleTask } from '../../state/actions';
import { commit, put } from '../../state/store';
import { TaskSheet } from './TaskSheet';

/** Aufgabenliste eines Tages: abhaken, bearbeiten, löschen. */
export function TaskList({ tasks, empty }: { tasks: Task[]; empty?: string }) {
  const [edit, setEdit] = useState<Task | null>(null);
  return (
    <>
      {tasks.length === 0 && empty && <p className="empty">{empty}</p>}
      <ul className="list">
        {tasks.map((t) => (
          <li key={t.id}>
            <CheckCircle on={t.done} onClick={() => toggleTask(t)} label={`${t.title} ${t.done ? 'wieder öffnen' : 'erledigen'}`} />
            <button type="button" className="list-main" onClick={() => setEdit(t)} aria-label={`${t.title} bearbeiten`}>
              <span className={`title break ${t.done ? 'done-text' : ''}`}>{t.title}</span>
              {(t.time || t.ruleId || t.priority !== 'normal') && (
                <small className="row" style={{ gap: 8, display: 'flex' }}>
                  {t.time && <span>{t.time} Uhr</span>}
                  {t.priority === 'high' && <span className="row" style={{ gap: 4, color: 'var(--text)' }}><Flag size={12} fill="currentColor" />Hohe Priorität</span>}
                  {t.priority === 'low' && <span>Niedrige Priorität</span>}
                  {t.ruleId && <Repeat size={12} aria-label="Wiederkehrend" />}
                </small>
              )}
            </button>
            <button type="button" className="icon-btn" aria-label={`${t.title} löschen`} onClick={() => deleteTask(t)}><Trash2 size={17} /></button>
          </li>
        ))}
      </ul>
      {edit && <TaskSheet task={edit} onClose={() => setEdit(null)} />}
    </>
  );
}

export function QuickAdd({ date }: { date: ISODate }) {
  const [title, setTitle] = useState('');
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    commit(put('tasks', newTask(title.trim(), date)));
    setTitle('');
  };
  return (
    <form className="row" onSubmit={add} style={{ marginTop: 8 }}>
      <input className="input" aria-label={`Neue Aufgabe für ${formatDateLong(date)}`} placeholder="Neue Aufgabe" maxLength={300} enterKeyHint="done"
        value={title} onChange={(e) => setTitle(e.target.value)} />
      <button className="btn" aria-label="Aufgabe hinzufügen"><Plus size={18} /></button>
    </form>
  );
}
