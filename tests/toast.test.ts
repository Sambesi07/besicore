import { expect, it } from 'vitest';
import { toast, useToasts } from '../src/state/toast';

it('zeigt eine bleibende Meldung nur einmal und behält sie neben anderen', () => {
  toast('Neue Version verfügbar', { sticky: true });
  toast('Neue Version verfügbar', { sticky: true });
  toast('Ausgabe hinzugefügt');
  expect(useToasts.getState().list.map((t) => t.text)).toEqual(['Neue Version verfügbar', 'Ausgabe hinzugefügt']);
});
