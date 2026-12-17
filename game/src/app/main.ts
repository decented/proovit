/**
 * Entry point. `?worldDev` mounts the standalone world harness (development
 * tooling); `?propsDev` (dev builds only) mounts the props gallery; anything
 * else boots the full game.
 */

import { startGame } from './game';

// The page's loading guard (index.html) stops watching once the bundle has run.
document.documentElement.setAttribute('data-la-started', '');

async function boot(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) return;

  if (new URLSearchParams(location.search).has('worldDev')) {
    dropSplash();
    const { mountWorldDevHarness } = await import('@world/devHarness');
    mountWorldDevHarness(app);
    return;
  }

  if (import.meta.env.DEV && new URLSearchParams(location.search).has('propsDev')) {
    dropSplash();
    const { mountPropsDev } = await import('@world/stage/propsDev');
    mountPropsDev(app);
    return;
  }

  await startGame(app);
}

/** The first picture in index.html; the welcome screen takes it down itself (N-75). */
function dropSplash(): void {
  document.getElementById('la-boot')?.remove();
}

// A game that cannot start must not leave a picture that looks as if it is loading.
void boot().catch((err: unknown) => {
  dropSplash();
  throw err;
});
