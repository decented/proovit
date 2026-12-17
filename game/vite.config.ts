import { defineConfig } from 'vitest/config';
import { familyPrintables } from './scripts/family-printables';
import { fileURLToPath } from 'node:url';

// Static, hostable bundle. No server-side component. Relative base so the
// bundle works from any sub-path (school portals, GitHub Pages, USB stick).
export default defineConfig({
  base: './',
  plugins: [familyPrintables()],
  resolve: {
    alias: {
      '@core': fileURLToPath(new URL('./src/core', import.meta.url)),
      '@content': fileURLToPath(new URL('./src/content', import.meta.url)),
      '@world': fileURLToPath(new URL('./src/world', import.meta.url)),
      '@ui': fileURLToPath(new URL('./src/ui', import.meta.url)),
      '@app': fileURLToPath(new URL('./src/app', import.meta.url)),
      '@tuning': fileURLToPath(new URL('./src/tuning', import.meta.url)),
    },
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    rollupOptions: {
      output: {
        // three.js is the one heavyweight dependency: give it its own chunk
        // so the app's own code updates don't re-download the renderer, and
        // no single chunk trips the size warning on school Chromebooks.
        // The sculpted models are data that rarely changes: their own chunk too.
        manualChunks: (id: string) =>
          id.includes('node_modules/three/') ? 'three'
          : id.includes('/world/sculpt/data/') ? 'models'
          : undefined,
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts', 'src/world/**/*.test.ts'],
    environment: 'node',
  },
});
