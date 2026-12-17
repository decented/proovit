import type { StringCatalogue } from '../index';

/**
 * Playtime after the jobs (N-78). Voice: style guide §3. The child hears
 * only the farm going to bed: no clock, no minutes, no hurry, and nothing
 * about coming back for anything. The grown-ups' lines (`parent.` keys)
 * say plainly what the setting does.
 */
export const evening: StringCatalogue = {
  // --- The farm, at sunset and at night (child-facing) ----------------------
  'evening.sunset.line': { text: 'The sun is going down over the farm. The animals are getting sleepy.', iconId: 'sunset' },
  'evening.night.title': { text: 'Goodnight, farm', iconId: 'moon' },
  'evening.night.body': { text: 'The animals are settling down for the night. The farm is asleep until tomorrow.' },
  'evening.night.action.home': { text: 'Back to the gate', iconId: 'gate' },
  'evening.night.grownups': { text: 'Grown-ups can change how long the farm stays open, in the grown-ups’ area.', iconId: 'parent-lock' },

  // --- The grown-ups' setting -----------------------------------------------
  'parent.section.evening': { text: 'Playtime after the jobs', iconId: 'sunset' },
  'parent.evening.explain': {
    text:
      'After the jobs are done, the farm stays open for the time you choose here, then the sun sets ' +
      'and the farm goes to sleep until tomorrow. Only time on the farm counts: time at the front door, ' +
      'in this area, or with the game in the background does not. Your child never sees a clock or a countdown; ' +
      'the sky slowly turning to sunset over the last few minutes is the only sign.',
  },
  'parent.evening.note': {
    text: 'If the time runs out in the middle of a job, the farm waits until that job is finished. Before the jobs are done there is no limit.',
  },
  'parent.evening.label': { text: 'The farm stays open for' },
  'parent.evening.unlimited': { text: 'As long as they like (no limit)' },
  'parent.evening.minutes': { text: '{minutes} minutes' },
  'parent.evening.usual': { text: '{minutes} minutes (the usual)' },
  'parent.evening.other': { text: 'Another length…' },
  'parent.evening.otherLabel': { text: 'Minutes, from {min} to {max}' },
  'parent.evening.save': { text: 'Use this length', iconId: 'check' },
  'parent.evening.saved': { text: 'Saved for {name}. It applies the next time the farm opens.' },
  'parent.evening.noKeeper': { text: 'Choose a keeper above to set their playtime.' },
};
