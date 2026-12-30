import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'de.besicore.app',
  appName: 'BesiCore',
  // Enthält die privaten Startdaten, deshalb getrennt vom Web-Paket `dist`
  webDir: 'dist-privat',
  backgroundColor: '#080A09',
  ios: { contentInset: 'never' },
};

export default config;
