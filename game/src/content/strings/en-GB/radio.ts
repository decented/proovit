import type { StringCatalogue } from '../index';

/**
 * The radio (N-84): it appears by the farm office once the day's jobs are
 * done. Voice: style guide §3. It is free and has no timer, so nothing here
 * hints at a limit or a reward. Station names are short enough for a big
 * button; each `.about` line says what it sounds like.
 */
export const radio: StringCatalogue = {
  'radio.interact': { text: 'Play the radio', iconId: 'music' },
  'radio.title': { text: 'The farm radio', iconId: 'music' },
  'radio.intro': { text: 'Jobs all done. Pick some music.' },
  'radio.station.farm': { text: 'Farm tune', iconId: 'music' },
  'radio.station.farm.about': { text: 'The music from the farm.' },
  'radio.station.dance': { text: 'Dance beat', iconId: 'music' },
  'radio.station.dance.about': { text: 'Bouncy, with a beat to dance to.' },
  'radio.station.chill': { text: 'Chill', iconId: 'music' },
  'radio.station.chill.about': { text: 'Slow and calm.' },
  'radio.station.hoedown': { text: 'Hoedown', iconId: 'music' },
  'radio.station.hoedown.about': { text: 'A country tune for stamping your feet.' },
  'radio.station.bedtime': { text: 'Bedtime', iconId: 'moon' },
  'radio.station.bedtime.about': { text: 'A soft music-box song.' },
  'radio.station.off': { text: 'Off', iconId: 'music-off' },
  'radio.station.off.about': { text: 'A quiet farm.' },
  'radio.sunset': { text: 'The sun is going down, so the radio is playing Bedtime.', iconId: 'sunset' },
  'radio.playing': { text: 'Playing: {station}' },
  'radio.close': { text: 'Back to the farm', iconId: 'arrow-left' },
};
