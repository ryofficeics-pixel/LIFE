import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // GitHub Pages serves the project under /LIFE/. Override with LIFE_BASE for another host.
  base: process.env.LIFE_BASE ?? '/LIFE/',
  plugins: [react()],
  worker: { format: 'es' },
  test: { include: ['src/**/*.test.ts'] },
});
