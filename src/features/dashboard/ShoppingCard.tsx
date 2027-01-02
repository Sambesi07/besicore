import { Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Card, CheckRow } from '../../components/ui';
import type { ShoppingItem } from '../../data/schema';
import { commit, newId, put, remove, useList } from '../../state/store';
import { toast } from '../../state/toast';

const same = (a: string, b: string) => a.toLocaleLowerCase('de') === b.toLocaleLowerCase('de');

function removeItems(items: ShoppingItem[], text: string) {
  commit(...items.map((i) => remove('shopping', i.id)));
  toast(text, { undo: () => commit(...items.map((i) => put('shopping', i))) });
}

/** Gilt unabhängig vom gewählten Tag. Was im Wagen liegt, rutscht nach unten, bis es entfernt wird. */
export function ShoppingCard() {
  const items = [...useList('shopping')].sort((a, b) => Number(a.done) - Number(b.done) || a.createdAt.localeCompare(b.createdAt));
  const done = items.filter((i) => i.done);
  const [title, setTitle] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const add = (e: FormEvent) => {
    e.preventDefault();
    const text = title.trim();
    input.current?.focus();
    if (!text) return;
    const known = items.find((i) => same(i.title, text));
    if (known && !known.done) toast(`„${known.title}“ steht schon auf der Liste`);
    else if (known) commit(put('shopping', { ...known, done: false, createdAt: new Date().toISOString() }));
    else commit(put('shopping', { id: newId(), title: text, done: false, createdAt: new Date().toISOString() }));
    setTitle('');
  };
  return (
    <Card icon={ShoppingCart} title="Einkaufsliste" meta={items.length > 0 && <span className="card-meta"><b>{items.length - done.length}</b> offen</span>}>
      {!items.length && <p className="empty">Was fehlt beim nächsten Einkauf?</p>}
      <ul className="list">
        {items.map((i) => (
          <li key={i.id}>
            <div className="grow">
              <CheckRow on={i.done} onChange={(on) => commit(put('shopping', { ...i, done: on }))}><span className={`break ${i.done ? 'done-text' : ''}`}>{i.title}</span></CheckRow>
            </div>
            <button type="button" className="icon-btn" aria-label={`${i.title} von der Einkaufsliste löschen`} onClick={() => removeItems([i], 'Eintrag gelöscht')}><Trash2 size={17} /></button>
          </li>
        ))}
      </ul>
      <form className="row" onSubmit={add} style={{ marginTop: 8 }}>
        <input ref={input} className="input" aria-label="Neuer Eintrag für die Einkaufsliste" placeholder="Zum Beispiel Milch" maxLength={200} enterKeyHint="done" value={title} onChange={(e) => setTitle(e.target.value)} />
        <button className="btn" aria-label="Zur Einkaufsliste hinzufügen"><Plus size={18} /></button>
      </form>
      {done.length > 0 && (
        <button type="button" className="btn block small" style={{ marginTop: 10 }} onClick={() => removeItems(done, done.length === 1 ? '1 Eintrag entfernt' : `${done.length} Einträge entfernt`)}>
          <Trash2 size={16} />Erledigte entfernen ({done.length})
        </button>
      )}
    </Card>
  );
}
