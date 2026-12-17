/**
 * Habitat naming for player-facing prose.
 *
 * Chore invitations are written with {habitat} and {animals} slots so the
 * keeper names the actual pen the child is being invited to. Habitat ids
 * ('chicken-coop') are engine vocabulary and must never reach the screen.
 */

import { animalRegistry } from './animals'
import { catalogue, t } from './strings/index'

/** Slot values for a `chore.<id>.invite` string, from the chore's habitat. */
export function choreInviteSlots(habitatId: string): { habitat: string; animals: string } {
  const species = animalRegistry.find((d) => d.habitat === habitatId)
  const nameKey = `habitat.${habitatId}`
  return {
    // An unnamed habitat says "pen" rather than leaking its id to the child.
    habitat: catalogue[nameKey] ? t(nameKey) : t('habitat.any'),
    animals: species
      ? t(`animal.species.${species.speciesId}.plural`)
      : t('animal.species.any.plural'),
  }
}
