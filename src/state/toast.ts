import { create } from 'zustand';

export interface Toast { id: number; text: string; error?: boolean; undo?: () => void; actionLabel?: string; sticky?: boolean }
export const useToasts = create<{ list: Toast[] }>(() => ({ list: [] }));

let next = 1;
export const dismissToast = (id: number) => useToasts.setState((s) => ({ list: s.list.filter((t) => t.id !== id) }));
/** Bleibende Meldungen stehen nie doppelt da, auch wenn der Browser ein Update mehrmals meldet. */
export function toast(text: string, options: Omit<Toast, 'id' | 'text'> = {}) {
  const id = next++;
  useToasts.setState((s) => ({ list: [...s.list.filter((t) => t.sticky && t.text !== text), ...s.list.filter((t) => !t.sticky).slice(-1), { id, text, ...options }] }));
  if (!options.sticky) setTimeout(() => dismissToast(id), options.error || options.undo ? 6000 : 3000);
}
