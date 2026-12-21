import { freightStrings } from './en-GB/freight';
import { railwayJourneysStrings } from './en-GB/railwayJourneys';
import { lightStrings } from './en-GB/lightTrail';
import { signalStrings } from "./en-GB/signalBox";
import { orderPiecesStrings } from './en-GB/orderPieces';
import { workStrings } from './en-GB/workOrders';
import { playWorld } from './en-GB/playWorld';
import { railwayPlayStrings } from './en-GB/railwayPlay';
import { villageStrings } from './en-GB/village';
import { factory } from './en-GB/factory';
/**
 * String catalogue — every player-facing string lives here as a keyed entry.
 * No literals in components (style guide §3.9). Keys: `area.moment.slug`.
 *
 * Split per area into separate files; this index merges
 * them. A voice review reads these files as one corpus, and the
 * string lint (core/session/stringLint) runs over the merged catalogue.
 */

export interface StringEntry {
  /** en-GB text; `{slot}` placeholders are filled at render time. */
  text: string;
  /** Icon id (required when the string labels an action or object). */
  iconId?: string;
  /** Override text for TTS (defaults to `text`). */
  audioText?: string;
}

export type StringCatalogue = Record<string, StringEntry>;

import { common } from './en-GB/common';
import { shell } from './en-GB/shell';
import { farmEditor } from './en-GB/farmEditor';
import { layoutProblems } from './en-GB/layoutProblems';
import { look } from './en-GB/look';
import { chores } from './en-GB/chores';
import { robotProgram } from './en-GB/robotProgram';
import { minigames } from './en-GB/minigames';
import { feedbackStrings } from './en-GB/feedback';
import { economy } from './en-GB/economy';
import { parent } from './en-GB/parent';
import { tasks } from './en-GB/tasks';
import { appServicesStrings } from './en-GB/appServices';
import { onboarding } from './en-GB/onboarding';
import { ai } from './en-GB/ai';
import { mgMuckClearing } from './en-GB/mg-muck-clearing';
import { mgBasketPlanner } from './en-GB/mg-basket-planner';
import { mgTensFrame } from './en-GB/mg-tens-frame';
import { mgTrayTens } from './en-GB/mg-tray-tens';
import { mgSteppingStones } from './en-GB/mg-stepping-stones';
import { mgFactTriangle } from './en-GB/mg-fact-triangle';
import { mgBalanceScale } from './en-GB/mg-balance-scale';
import { mgPacks } from './en-GB/mg-packs';
import { brooder } from './en-GB/brooder';
import { evening } from './en-GB/evening';
import { worlds } from './en-GB/worlds';
import { dragonAcademy } from './en-GB/dragon-academy';
import { railwayIsland } from './en-GB/railway-island';
import { dinosaurExpedition } from './en-GB/dinosaur-expedition';
import { monsterHotel } from './en-GB/monster-hotel';
import { curriculum } from './en-GB/curriculum';
import { practiceGroups } from './en-GB/practiceGroups';
import { derivation } from './en-GB/derivation';
import { everyday } from './en-GB/everyday';
import { everydayDesk } from './en-GB/everydayDesk';
import { backup } from './en-GB/backup';
import { starbase } from './en-GB/starbase';
import { picnic } from './en-GB/picnic';
import { border } from './en-GB/border';
import { garden } from './en-GB/garden';
import { lunch } from './en-GB/lunch';
import { radio } from './en-GB/radio';

export const catalogue: StringCatalogue = {
  ...common,
  ...shell,
  ...farmEditor,
  ...layoutProblems,
  ...look,
  ...chores,
  ...robotProgram,
  ...factory,
  ...villageStrings,
  ...freightStrings, ...railwayJourneysStrings, ...lightStrings, ...playWorld, ...signalStrings, ...workStrings, ...orderPiecesStrings,
  ...minigames,
  ...feedbackStrings,
  ...economy,
  ...parent,
  ...tasks,
  ...appServicesStrings,
  ...onboarding,
  ...ai,
  ...mgMuckClearing,
  ...mgBasketPlanner,
  ...mgTensFrame,
  ...mgTrayTens,
  ...mgSteppingStones,
  ...mgFactTriangle,
  ...mgBalanceScale,
  ...mgPacks,
  ...brooder,
  ...evening,
  ...radio,
  ...picnic,
  ...border,
  ...garden,
  ...lunch,
  ...starbase,
  ...everyday,
  ...everydayDesk,
  ...backup,
  ...curriculum,
  ...practiceGroups,
  ...derivation,
  ...monsterHotel,
  ...dinosaurExpedition,
  ...railwayIsland,
  ...railwayPlayStrings,
  ...dragonAcademy,
  ...worlds,
};

/**
 * A prompt may carry a `.one` version for a farm with a single animal, so
 * nobody reads "each of the 1 goats". Every new farm starts that way.
 */
function entryFor(key: string, slots?: Record<string, string | number>): StringCatalogue[string] | undefined {
  return (slots?.herd === 'one' ? catalogue[`${key}.one`] : undefined) ?? catalogue[key];
}

/**
 * Words that follow a count and can land on "1" (or "0"): "1 scoops" must
 * read "1 scoop". Only real count nouns go here, so a name or a price is
 * never touched.
 */
const COUNT_NOUNS = [
  'bolt', 'cog', 'part', 'ticket', 'neighbour', 'seed packet', 'bean seed',
  'fossil', 'bone', 'track', 'print', 'slab', 'cast', 'dinosaur', 'spike', 'mark', 'tile', 'display', 'case', 'peg', 'step',
  'job', 'strip', 'light', 'parcel', 'van', 'passenger', 'carriage', 'girder', 'wagon', 'lamp', 'train', 'stop', 'space', 'item',
  'guest', 'pancake', 'towel', 'balloon', 'room', 'table',
  'set', 'apple', 'dome', 'flower', 'bean', 'lettuce', 'litre', 'bouquet', 'plate', 'roll',
  'cell', 'pod', 'valve', 'panel', 'bank', 'tank', 'ember', 'drop', 'plum', 'petal', 'pack', 'rock',
  'bottle', 'ball', 'scoop', 'bag', 'day', 'egg', 'bundle', 'bucket', 'handful', 'nest', 'tray', 'carrot', 'coin', 'piece', 'poo',
  'cup', 'crate', 'stack', 'hole', 'jug', 'group', 'trip', 'pail', 'stall', 'row', 'week', 'order', 'post', 'stone',
  'pace', 'block', 'chick', 'armful', 'basket', 'barrow', 'bowl', 'bin', 'pen', 'trough', 'visitor', 'minute', 'hop', 'jump',
  'stride', 'pair', 'one', 'star', 'lot', 'count', 'goat', 'rabbit', 'chicken', 'duck', 'hen', 'animal', 'box', 'bunch',
] as const;
const NOUN = `(?:${COUNT_NOUNS.join('|')})`;
/** An adjective that may sit between the count and the noun: "1 full trays". */
const ADJECTIVE = '(?:full |loose |more |equal |farm |other |extra |new )?';
const NOT_PART_OF_A_NUMBER = '(?<![£\\d.,:])';
const ONE_NOUN = new RegExp(`${NOT_PART_OF_A_NUMBER}\\b1 (${ADJECTIVE})(${NOUN})(?:es|s)\\b`, 'g');
/** "1 holes have feed": the count begins the sentence, so its verb agrees with it. */
const ONE_NOUN_SUBJECT = new RegExp(`(^|[.!?] )1 (${ADJECTIVE})(${NOUN})(?:es|s) (are|have|were)\\b`, 'g');
const ONE_VERB = new RegExp(`${NOT_PART_OF_A_NUMBER}\\b1 (are|have|were)\\b`, 'g');
/** "0 loose eggs" is "no loose eggs": only where an adjective says what kind of thing is missing. */
const ZERO_KIND_AT_START = new RegExp(`(^|[.!?] )0 ((?:full |loose |more )${NOUN}(?:es|s))\\b`, 'g');
const ZERO_KIND = new RegExp(`${NOT_PART_OF_A_NUMBER}\\b0 ((?:full |loose |more )${NOUN}(?:es|s))\\b`, 'g');
/** "0 holes have feed" is "No holes have feed". */
const ZERO_SUBJECT = new RegExp(`(^|[.!?] )0 (${NOUN}(?:es|s) (?:are|have|were))\\b`, 'g');
const SINGULAR_VERB: Record<string, string> = { are: 'is', have: 'has', were: 'was' };
const PLURAL_TO_SINGULAR_VERB: Record<string, string> = { need: 'needs', get: 'gets', use: 'uses', lay: 'lays', have: 'has', are: 'is' };
/** A saved question from before a herd of one had its own wording: "The 1 goat need ...". */
const THE_ONE_THING_VERB = new RegExp(`\\b(the|The) 1 (${NOUN}) (need|get|use|lay|have|are)\\b`, 'g');

/**
 * Makes a rendered line agree with the numbers in it: "1 scoops" to "1 scoop",
 * "1 holes have" to "1 hole has", "1 are" to "1 is", "the 1 sheep" to "the
 * sheep", and nothing at all to "no loose eggs" or "It's empty". Prices such
 * as "£1 coins" are left alone.
 */
export function agree(text: string): string {
  return text
    // Irregular plurals need their own forms.
    .replace(new RegExp(`${NOT_PART_OF_A_NUMBER}\\b1 strawberries\\b`, 'g'), '1 strawberry')
    .replace(new RegExp(`${NOT_PART_OF_A_NUMBER}\\b1 halves\\b`, 'g'), '1 half')
    .replace(new RegExp(`${NOT_PART_OF_A_NUMBER}\\b1 goes\\b`, 'g'), '1 go')
    .replace(ONE_NOUN_SUBJECT, (_m, lead: string, adjective: string, noun: string, verb: string) =>
      `${lead}1 ${adjective}${noun} ${SINGULAR_VERB[verb]}`)
    .replace(ONE_NOUN, '1 $1$2')
    .replace(ONE_VERB, (_m, verb: string) => `1 ${SINGULAR_VERB[verb]}`)
    // "The 1 goat need" is "The goat needs"; "each of the 1 goat" is "the goat";
    // and "the 1 sheep" is just "the sheep".
    .replace(THE_ONE_THING_VERB, (_m, the: string, noun: string, verb: string) => `${the} ${noun} ${PLURAL_TO_SINGULAR_VERB[verb]}`)
    .replace(/\bEach of the 1 (?=[a-z])/g, 'The ')
    .replace(/\beach of the 1 (?=[a-z])/g, 'the ')
    .replace(/\b(the|The) 1 (?=[a-z])/g, '$1 ')
    // "There are 1 block" is "There is 1 block".
    .replace(/\b(There|Here|there|here) are 1 (?=[a-z])/g, '$1 is 1 ')
    // Nothing yet: an empty vessel, nothing of a kind, or a count that is not there.
    .replace(new RegExp(`(^|[.!?] )0 (?:${ADJECTIVE}${NOUN}(?:es|s) )?(?:are|is) already (?:in|on it|up)\\b[^.!?]*\\.`, 'g'), "$1It's empty.")
    .replace(/(^|[.!?] )It has 0 in it(?: now| already)?\./g, "$1It's empty.")
    .replace(/(^|[.!?] )0 (are|have|were)\b/g, '$1None $2')
    .replace(ZERO_SUBJECT, '$1No $2')
    .replace(ZERO_KIND_AT_START, '$1No $2')
    .replace(ZERO_KIND, 'no $1');
}

export function t(key: string, slots?: Record<string, string | number>): string {
  const entry = entryFor(key, slots);
  // Missing keys render visibly in dev so they cannot ship silently.
  let text = entry ? entry.text : `⟦${key}⟧`;
  if (slots) {
    for (const [k, v] of Object.entries(slots)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return agree(text);
}

export function audioTextFor(key: string, slots?: Record<string, string | number>): string {
  const entry = entryFor(key, slots);
  let text = entry?.audioText ?? entry?.text ?? '';
  if (slots) {
    for (const [k, v] of Object.entries(slots)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return agree(text);
}
