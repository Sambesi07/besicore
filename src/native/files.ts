import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { isNative } from './platform';

/** iPhone und iPad im Browser: `standalone` gibt es nur dort. true = vom Home-Bildschirm gestartet. */
export const iosStandalone = (): boolean | undefined => (navigator as { standalone?: boolean }).standalone;

/** Browser: Download, auf iPhone und iPad der Teilen-Dialog. iPhone-App: Teilen-Dialog (z. B. „In Dateien sichern“). false = abgebrochen. */
export async function saveFile(name: string, content: string, mime: string): Promise<boolean> {
  if (isNative()) {
    const { uri } = await Filesystem.writeFile({ path: name, directory: Directory.Cache, data: content, encoding: Encoding.UTF8 });
    try {
      await Share.share({ title: name, files: [uri] });
    } catch (e) {
      if (!/cancel/i.test(String((e as Error).message))) throw e;
      return false;
    }
    return true;
  }
  const file = new File([content], name, { type: mime });
  if (iosStandalone() !== undefined && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false;
      // Teilen nicht möglich: weiter mit dem Download
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
