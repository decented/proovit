/** Refresh the website's six illustrations from the same authored,
 * motionless views shown in the game. No browser or saved profile needed. */
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = new URL('../../site/assets/worlds/', import.meta.url);
const vite = await createServer({ root, server: { middlewareMode: true, hmr: false }, appType: 'custom',
  optimizeDeps: { noDiscovery: true }, logLevel: 'error' });
try {
  const { adventures } = await vite.ssrLoadModule('/src/worlds/index.ts');
  await mkdir(output, { recursive: true });
  await copyFile(new URL('../src/app/shell/art/hero-wide.webp', import.meta.url), new URL('little-acres.webp', output));
  for (const world of adventures) {
    const svg = world.postcard(0, false, {}).trim().replace(/[ \t]+$/gm, '');
    if (!svg.startsWith('<svg') || !svg.endsWith('</svg>') || /<script|<foreignObject|<animate/i.test(svg)) {
      throw new Error('Expected a static postcard for ' + world.id);
    }
    const xml = svg.includes('xmlns=') ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    await writeFile(new URL(world.id + '.svg', output), xml + '\n');
  }
} finally { await vite.close(); }
