import { factory } from './robot-factory';
import type { Adventure } from './contract';
import { dragonAcademy } from './dragon-academy';
import { railwayIsland } from './railway-island';
import { dinosaurExpedition } from './dinosaur-expedition';
import { monsterHotel } from './monster-hotel';
import { starbase } from './starbase';

/** Only live, playable destinations belong in the chooser. */
export const adventures: readonly Adventure[] = [starbase, dragonAcademy, railwayIsland, dinosaurExpedition, monsterHotel, factory];
