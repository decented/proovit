// Keep browser playthroughs silent, including when Firefox needs a display.
// These settings belong to the disposable browser, never to a keeper.
import { chromium, firefox } from 'playwright-core';

export function chromeOptions(args = []) {
  return {
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: ['--mute-audio', '--disable-speech-synthesis-api', ...args],
  };
}

export function launchPlaytest(useFirefox, gpu) {
  if (useFirefox) return firefox.launch({
    headless: !process.env.DISPLAY,
    firefoxUserPrefs: { 'webgl.force-enabled': true, 'media.volume_scale': '0.0', 'media.webspeech.synth.enabled': false },
  });
  return chromium.launch(chromeOptions(gpu ? ['--enable-gpu'] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']));
}
