import '@fontsource-variable/manrope';
import './design/tokens.css';
import './design/app.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { isNative } from './native/platform';
import { startReminders } from './native/reminders';
import { refreshToday } from './state/app';
import { flushMirror, init } from './state/store';
import { toast } from './state/toast';

createRoot(document.getElementById('root')!).render(<App />);
void init().then(startReminders);

setInterval(refreshToday, 20_000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshToday();
  else flushMirror();
});

// Offline-Nutzung im Browser. Die iPhone-App bringt alle Dateien selbst mit.
if (import.meta.env.PROD && !isNative()) {
  void import('virtual:pwa-register').then(({ registerSW }) => {
    let registration: ServiceWorkerRegistration | undefined;
    let reloading = false;
    const reload = () => { if (!reloading) { reloading = true; location.reload(); } };
    const activate = () => {
      const waiting = registration?.waiting;
      if (!waiting) { reload(); return; }
      // Selbst neu laden: In der ersten Sitzung nach der Installation meldet die Bibliothek den Wechsel nicht.
      waiting.addEventListener('statechange', () => { if (waiting.state === 'activated') reload(); });
      void update(true);
    };
    // Neue Versionen werden angeboten statt erzwungen, damit keine Eingabe verloren geht.
    const update = registerSW({
      immediate: true,
      onNeedReload: reload,
      onNeedRefresh: () => toast('Neue Version verfügbar', { sticky: true, actionLabel: 'Aktualisieren', undo: activate }),
      onRegisteredSW: (_url, r) => {
        registration = r;
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && navigator.onLine) void r?.update().catch(() => {});
        });
      },
    });
  });
}
