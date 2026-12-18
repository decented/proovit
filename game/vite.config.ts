import { defineConfig } from 'vitest/config';
import { familyPrintables } from './scripts/family-printables.ts';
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
        // Keep the renderer and mesh data cacheable across code changes.
        // Previews and thumbnails load on the look or wardrobe screen. The
        // service worker precaches both model chunks for offline play.
        manualChunks(id, { getModuleInfo }) {
          if (id.includes('node_modules/three/')) return 'three';
          if (!id.includes('/world/sculpt/data/')) return;
          const usedByPreview = getModuleInfo(id)?.importers.some(importer =>
            importer.endsWith('/world/models/characters.ts') ||
            importer.endsWith('/world/models/decorations.ts'),
          );
          return usedByPreview ? 'keeper-models' : 'farm-models';
        },
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts', 'src/world/**/*.test.ts'],
    environment: 'node',
  },
});
