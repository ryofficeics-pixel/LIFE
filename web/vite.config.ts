import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // GitHub Pages serves the project under /LIFE/. Override with LIFE_BASE for another host.
  base: process.env.LIFE_BASE ?? '/LIFE/',
  plugins: [
    react(),
    VitePWA({
      // The user decides when to reload, so an update never interrupts a running world.
      registerType: 'prompt',
      workbox: { globPatterns: ['**/*.{html,js,css,wasm,svg,png}'] },
      manifest: {
        name: 'LIFE: ecosystem simulator',
        short_name: 'LIFE',
        description: 'Build a small ecosystem, disturb it and watch the populations respond.',
        display: 'standalone',
        background_color: '#102a33',
        theme_color: '#102a33',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
    }),
  ],
  worker: { format: 'es' },
  test: { include: ['src/**/*.test.ts'] },
});
