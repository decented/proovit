/**
 * How the keeper looks (N-79): the wardrobe's first section and the new-keeper
 * step on the front door. Every choice is named plainly, in the words a child
 * would use for the thing itself; there is nothing to buy, so no price appears.
 */

import type { StringCatalogue } from '../index';

export const look: StringCatalogue = {
  'shell.look.title': { text: 'How I look', iconId: 'wardrobe' },
  'shell.look.note': { text: 'Pick whatever looks like you, or someone you like.' },
  'shell.look.group.skin': { text: 'Skin' },
  'shell.look.group.hairStyle': { text: 'Hair' },
  'shell.look.group.hairColour': { text: 'Hair colour' },
  'shell.look.group.eyes': { text: 'Eyes' },
  'shell.look.group.jumper': { text: 'Jumper' },
  'shell.look.group.trousers': { text: 'Trousers' },
  'shell.look.group.glasses': { text: 'Glasses' },
  // skin
  'shell.look.skin.pale': { text: 'Pale' },
  'shell.look.skin.light': { text: 'Light' },
  'shell.look.skin.rosy': { text: 'Rosy' },
  'shell.look.skin.golden': { text: 'Golden' },
  'shell.look.skin.olive': { text: 'Olive' },
  'shell.look.skin.brown': { text: 'Brown' },
  'shell.look.skin.deep': { text: 'Deep brown' },
  'shell.look.skin.deepest': { text: 'Darkest brown' },
  // hairStyle
  'shell.look.hairStyle.mop': { text: 'Tousled' },
  'shell.look.hairStyle.crop': { text: 'Short crop' },
  'shell.look.hairStyle.curls': { text: 'Curls' },
  'shell.look.hairStyle.afro': { text: 'Afro' },
  'shell.look.hairStyle.puffs': { text: 'Puffs' },
  'shell.look.hairStyle.bob': { text: 'Bob' },
  'shell.look.hairStyle.pony': { text: 'Ponytail' },
  'shell.look.hairStyle.bun': { text: 'Bun' },
  'shell.look.hairStyle.plaits': { text: 'Plaits' },
  'shell.look.hairStyle.long': { text: 'Long' },
  'shell.look.hairStyle.locs': { text: 'Locs' },
  'shell.look.hairStyle.thin': { text: 'Short and thin' },
  'shell.look.hairStyle.headscarf': { text: 'Headscarf' },
  // hairColour
  'shell.look.hairColour.black': { text: 'Black' },
  'shell.look.hairColour.darkBrown': { text: 'Dark brown' },
  'shell.look.hairColour.brown': { text: 'Brown' },
  'shell.look.hairColour.chestnut': { text: 'Chestnut' },
  'shell.look.hairColour.ginger': { text: 'Ginger' },
  'shell.look.hairColour.blonde': { text: 'Blonde' },
  'shell.look.hairColour.lightBlonde': { text: 'Light blonde' },
  'shell.look.hairColour.grey': { text: 'Grey' },
  'shell.look.hairColour.white': { text: 'White' },
  'shell.look.hairColour.blue': { text: 'Blue' },
  // eyes
  'shell.look.eyes.brown': { text: 'Brown' },
  'shell.look.eyes.darkBrown': { text: 'Dark brown' },
  'shell.look.eyes.hazel': { text: 'Hazel' },
  'shell.look.eyes.green': { text: 'Green' },
  'shell.look.eyes.blue': { text: 'Blue' },
  // jumper
  'shell.look.jumper.meadow': { text: 'Green' },
  'shell.look.jumper.red': { text: 'Red' },
  'shell.look.jumper.blue': { text: 'Blue' },
  'shell.look.jumper.yellow': { text: 'Yellow' },
  'shell.look.jumper.orange': { text: 'Orange' },
  'shell.look.jumper.pink': { text: 'Pink' },
  'shell.look.jumper.purple': { text: 'Purple' },
  'shell.look.jumper.grey': { text: 'Grey' },
  'shell.look.jumper.cream': { text: 'Cream' },
  // trousers
  'shell.look.trousers.brown': { text: 'Brown' },
  'shell.look.trousers.denim': { text: 'Denim' },
  'shell.look.trousers.darkGrey': { text: 'Dark grey' },
  'shell.look.trousers.black': { text: 'Black' },
  'shell.look.trousers.green': { text: 'Green' },
  'shell.look.trousers.navy': { text: 'Navy' },
  // glasses
  'shell.look.glasses.none': { text: 'No glasses' },
  'shell.look.glasses.dark': { text: 'Dark glasses' },
  'shell.look.glasses.light': { text: 'Light glasses' },

  // The new-keeper step on the front door.
  'shell.create.look': { text: 'Make your keeper look like you', iconId: 'wardrobe' },
  'shell.create.lookNote': { text: 'You can change all of this any time in the Wardrobe.' },
  'shell.create.lookDone': { text: 'That’s me', iconId: 'check' },
  'shell.create.lookSkip': { text: 'Not now', iconId: 'arrow-left' },
};
