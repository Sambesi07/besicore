import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { existsSync, readFileSync } from 'node:fs';
import { lockVault } from './src/data/vault';

/** Verbietet im fertigen Build jede Verbindung zu fremden Servern (kein Tracking möglich). */
const csp: Plugin = {
  name: 'besicore-csp',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      injectTo: 'head-prepend',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content:
          // capacitor://localhost ist die lokale Adresse der iPhone-App
          "default-src 'self' capacitor://localhost; script-src 'self' capacitor://localhost; style-src 'self' capacitor://localhost 'unsafe-inline'; img-src 'self' capacitor://localhost data: blob:; font-src 'self' capacitor://localhost data:; connect-src 'self' capacitor://localhost; object-src 'none'; base-uri 'self'; form-action 'none'",
      },
    },
  ],
};

/**
 * Private Startdaten (src/data/private/seed.json) gelangen nur in Entwicklung, Tests und
 * `build:privat`. Der normale Web-Build enthält sie nie; e2e nutzt erfundene Beispieldaten.
 */
const seed = (mode: string): Plugin => ({
  name: 'besicore-seed',
  resolveId: (id) => (id === 'virtual:seed' ? '\0virtual:seed' : undefined),
  load(id) {
    if (id !== '\0virtual:seed') return;
    const file = mode === 'e2e' ? 'src/data/seed.example.json' : 'src/data/private/seed.json';
    const allowed = mode !== 'production' && existsSync(file);
    return `export default ${allowed ? JSON.stringify(JSON.parse(readFileSync(file, 'utf8'))) : 'null'};`;
  },
});

/** Verschlüsselte Startdaten für die Web-App. e2e bekommt erfundene Beispieldaten mit öffentlichem Testcode. */
const vault = (mode: string): Plugin => ({
  name: 'besicore-vault',
  resolveId: (id) => (id === 'virtual:vault' ? '\0virtual:vault' : undefined),
  async load(id) {
    if (id !== '\0virtual:vault') return;
    const file = 'src/data/startdaten.verschluesselt.json';
    if (mode === 'e2e') return `export default ${JSON.stringify(await lockVault(JSON.parse(readFileSync('src/data/seed.example.json', 'utf8')), 'TEST0-TEST0-TEST0-TEST0', 1000))};`;
    return `export default ${existsSync(file) ? readFileSync(file, 'utf8').trim() : 'null'};`;
  },
});

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    react(),
    seed(mode),
    vault(mode),
    csp,
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'favicon.svg'],
      // Die Termindatei muss der Server liefern, sonst bekäme Safari stattdessen die App
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], navigateFallbackDenylist: [/\.ics$/] },
      manifest: {
        name: 'BesiCore',
        short_name: 'BesiCore',
        description: 'Your Life. Your Control.',
        lang: 'de',
        display: 'standalone',
        start_url: './',
        scope: './',
        background_color: '#080A09',
        theme_color: '#080A09',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
}));
