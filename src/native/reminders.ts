import { LocalNotifications } from '@capacitor/local-notifications';
import { planReminders, type PlannedReminder } from '../lib/reminders';
import { useStore } from '../state/store';
import { isNative } from './platform';

export type NotifyPermission = 'granted' | 'denied' | 'prompt' | 'unsupported';

export async function notifyPermission(ask = false): Promise<NotifyPermission> {
  if (isNative()) {
    const { display } = ask ? await LocalNotifications.requestPermissions() : await LocalNotifications.checkPermissions();
    return display === 'granted' || display === 'denied' ? display : 'prompt';
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  const p = ask ? await Notification.requestPermission() : Notification.permission;
  return p === 'default' ? 'prompt' : p;
}

async function scheduleNative(list: PlannedReminder[]) {
  if ((await notifyPermission()) !== 'granted') return;
  const pending = await LocalNotifications.getPending();
  if (pending.notifications.length) {
    await LocalNotifications.cancel({ notifications: pending.notifications.map(({ id }) => ({ id })) });
  }
  if (list.length) {
    await LocalNotifications.schedule({
      notifications: list.map((r, i) => ({ id: i + 1, title: r.title, body: r.body, schedule: { at: new Date(r.at) } })),
    });
  }
}

async function showWeb(r: PlannedReminder) {
  const registration = await navigator.serviceWorker?.getRegistration();
  const options = { body: r.body, tag: r.key, icon: './icons/icon-192.png' };
  if (registration) await registration.showNotification(r.title, options);
  else new Notification(r.title, options);
}

/** Native: vom System geplante Mitteilungen. Browser: Zeitgeber, solange die App geöffnet ist. */
export function startReminders(): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> = Promise.resolve();
  const plan = () => {
    const { status, data } = useStore.getState();
    if (status !== 'ready') return;
    const list = planReminders(data, new Date());
    if (isNative()) {
      running = running.then(() => scheduleNative(list)).catch((e) => console.error(e));
      return;
    }
    clearTimeout(timer);
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !list.length) return;
    const wait = Date.parse(list[0].at) - Date.now();
    if (wait > 2 ** 31 - 1) return;
    timer = setTimeout(() => {
      const due = list.filter((r) => r.at === list[0].at);
      void Promise.all(due.map(showWeb)).finally(plan);
    }, wait + 50);
  };
  let debounce: ReturnType<typeof setTimeout> | undefined;
  const later = () => { clearTimeout(debounce); debounce = setTimeout(plan, 1000); };
  useStore.subscribe(later);
  document.addEventListener('visibilitychange', later);
  later();
}
