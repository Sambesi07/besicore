import { Share, X } from 'lucide-react';
import { useState } from 'react';
import { iosStandalone } from '../native/files';
import { isNative } from '../native/platform';

const KEY = 'besicore-installhinweis-aus';

/**
 * Nur in Safari auf iPhone und iPad, solange BesiCore nicht installiert ist.
 * Die installierte App hat einen eigenen Speicher, deshalb zuerst installieren und dann eintragen.
 */
export function InstallHint() {
  const [hidden, setHidden] = useState(() => isNative() || iosStandalone() !== false || localStorage.getItem(KEY) === '1');
  if (hidden) return null;
  return (
    <aside className="notice" style={{ marginBottom: 14 }} aria-label="Installation">
      <Share size={18} aria-hidden="true" />
      <span className="grow"><b>Zuerst installieren.</b> Tippe auf Teilen und dann auf „Zum Home-Bildschirm“. Die installierte App hat einen eigenen Speicher: Was du hier im Browser einträgst, erscheint dort nicht.</span>
      <button type="button" className="icon-btn" style={{ margin: '-8px -8px 0 0' }} aria-label="Hinweis schließen" onClick={() => { localStorage.setItem(KEY, '1'); setHidden(true); }}><X size={18} /></button>
    </aside>
  );
}
