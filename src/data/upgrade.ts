import type { ISODate } from '../lib/dates';
import { DASHBOARD_CARDS, upgradeLog, type Data, type DashboardCard, type Log, type Settings, type WorkoutType } from './schema';
import { defaultName, gymAreas, SEED_TIME, seedTypeId } from './seed';

/**
 * Bringt Datenstände früherer Versionen auf den aktuellen Stand. Mehrfaches Ausführen ändert nichts.
 * `updatedAt` bleibt überall, damit die Umstellung beim Zusammenführen keine echten Änderungen verdrängt.
 */
export function upgradeData(data: Data, autoFrom: ISODate): Data {
  const old = data.settings.settings;
  if (!old) return data;
  const logs = Object.values(data.logs).some((l) => 'workoutTypeId' in l)
    ? Object.fromEntries(Object.entries(data.logs).map(([id, l]) => [id, upgradeLog(l) as Log])) : data.logs;
  const settings = upgradeSettings(old, autoFrom), workoutTypes = upgradeTypes({ ...data, logs });
  if (settings === old && logs === data.logs && workoutTypes === data.workoutTypes) return data;
  return { ...data, logs, workoutTypes, settings: { ...data.settings, settings } };
}

/** Ohne Kalenderkarte; `autoFrom` hält fest, seit wann Tage automatisch gewertet werden. */
function upgradeSettings(old: Settings, autoFrom: ISODate): Settings {
  const known = old.dashboardOrder.filter((c) => (DASHBOARD_CARDS as readonly string[]).includes(c));
  const dashboardOrder: DashboardCard[] = [...known, ...DASHBOARD_CARDS.filter((c) => !known.includes(c))];
  if (old.autoFrom && dashboardOrder.join() === old.dashboardOrder.join() && !('calendar' in old)) return old;
  const { calendar: _, ...rest } = old as Settings & { calendar?: unknown };
  // Nie geänderte Einstellungen der ersten Version bekommen die heutige Begrüßung, eigene Namen bleiben.
  const userName = !old.autoFrom && old.updatedAt === SEED_TIME ? defaultName() : old.userName;
  return { ...rest, userName, dashboardOrder, autoFrom: old.autoFrom ?? autoFrom };
}

/** Frühere Vorgaben, die nie benutzt oder geändert wurden, weichen den heutigen. Selbst Gelöschtes kommt nicht zurück. */
function upgradeTypes({ workoutTypes, logs, tombstones }: Data): Data['workoutTypes'] {
  const used = new Set(Object.values(logs).flatMap((l) => l.workoutTypeIds));
  const outdated = new Set(['Push', 'Pull', 'Ganzkörper'].map(seedTypeId));
  const kept = Object.values(workoutTypes).filter((t) => !outdated.has(t.id) || t.updatedAt !== SEED_TIME || used.has(t.id));
  const names = new Set(kept.map((t) => t.name.toLowerCase()));
  const areas = gymAreas();
  const missing = areas.filter((a) => !workoutTypes[a.id] && !tombstones[`workoutTypes/${a.id}`] && !names.has(a.name.toLowerCase()));
  if (!missing.length && kept.length === Object.keys(workoutTypes).length) return workoutTypes;
  // Vorgaben zuerst in fester Reihenfolge, danach eigene Bereiche
  const position = new Map(areas.map((a) => [a.id, a.order]));
  const rank = (t: WorkoutType) => position.get(t.id) ?? areas.length + t.order;
  const all = [...kept, ...missing].sort((a, b) => rank(a) - rank(b));
  return Object.fromEntries(all.map((t, order) => [t.id, { ...t, order }]));
}
