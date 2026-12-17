// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { animalRegistry, duckDef, starterSpecies } from '@content/animals'
import { arrivalQueue, companionCycle } from '@content/arrivals'
import { createWallet } from '@core/economy/wallet'
import { arrivalAnimals } from '@core/economy/arrivals'
import { createAnimalHomes } from '@ui/overlays/animalHomes'

const audio = { speak: vi.fn(), speakText: vi.fn(), cancel: vi.fn(), attachHoldToHear: vi.fn() }
const goat = { animalId: 'goat-0', speciesId: 'goat', name: 'Bramble', trust: 0.4, mood: 'content', fedToday: false, wateredToday: false }
const hen = { animalId: 'chicken-0', speciesId: 'chicken', name: 'Marigold', trust: 0.4, mood: 'content', fedToday: false, wateredToday: false }
/** Slice 2: the ten chicks are the first arrival; a farm that already has them. */
const chicks = Array.from({ length: 10 }, (_, i) => ({ ...goat, animalId: 'chick-' + i, speciesId: 'chick', name: 'Chick ' + i }))
const base = {
  animals: animalRegistry, audio, onBack: vi.fn(), onBuild: vi.fn(),
  arrivals: { queue: arrivalQueue, companions: companionCycle }, starterSpecies,
  formatMoney: (minor: number) => '£' + (minor / 100).toFixed(2),
  save: {
    animals: [goat, hen], unlockedSpecies: [...starterSpecies], totalsHistory: [], wallet: createWallet('GBP'),
    arrivals: { lastArrivalAfterVisits: 0 },
  },
}

it('shows who comes next and how many mornings of care to go, then the rest as later', () => {
  const totalsHistory = [{ day: 1, totalMinor: 130 }]
  const homes = createAnimalHomes({ ...base, save: { ...base.save, totalsHistory } })
  expect(homes.el.textContent).toContain('Ten chicks are coming to the brooder.')
  expect(homes.el.textContent).toContain('Mornings of care to go: 1.')
  expect(homes.el.textContent).toContain('rabbits will move in here on a later morning')
  expect(homes.el.textContent).toContain('sheep will move in here on a later morning')
  // Restores progress from saves that predate the visit counter, and says
  // so when the next one comes tomorrow (the chicks already here).
  const run = createAnimalHomes({ ...base, habitat: 'rabbit-run', save: { ...base.save, animals: [goat, hen, ...chicks],
    unlockedSpecies: [...starterSpecies, 'chick'], daysCompleted: 2 } })
  expect(run.el.textContent).toContain('Hazel the rabbit moves in when you start the next morning')
  expect(run.el.textContent).not.toContain('donkeys')
})

it('names a companion coming to join a pen that already has animals', () => {
  const rabbit = { ...goat, animalId: 'rabbit-0', speciesId: 'rabbit', name: 'Hazel' }
  const pen = createAnimalHomes({ ...base, habitat: 'goat-pen',
    save: { ...base.save, animals: [goat, hen, ...chicks, rabbit], unlockedSpecies: [...starterSpecies, 'chick', 'rabbit'], daysCompleted: 3,
      arrivals: { lastArrivalAfterVisits: 2 } } })
  expect(pen.el.textContent).toContain('Bramble lives here.')
  expect(pen.el.textContent).toContain('Clover the goat is coming to join them.')
  expect(pen.el.textContent).toContain('Mornings of care to go: 1.')
})

it('explains the cost, shows the shortfall and offers the build on savings alone', () => {
  const pond = { ...base, habitat: duckDef.habitat }
  const locked = createAnimalHomes(pond)
  expect(locked.el.textContent).toContain('£25.00')
  // No maths condition is ever shown or applied.
  expect(locked.el.textContent).not.toContain('number bonds')
  expect(locked.el.textContent).not.toContain('times tables')
  const short = createAnimalHomes({ ...pond, save: { ...base.save,
    wallet: { ...base.save.wallet, balanceMinor: 2200 } } })
  expect(short.el.textContent).toContain('Save £3.00 more')
  for (const view of [locked, short]) {
    expect([...view.el.querySelectorAll('button')].some(b => b.textContent === 'Build the pond')).toBe(false)
  }
  const ready = createAnimalHomes({ ...pond, save: { ...base.save,
    wallet: { ...base.save.wallet, balanceMinor: 2500 } } })
  const buy = [...ready.el.querySelectorAll('button')].find(b => b.textContent === 'Build the pond')
  expect(buy).toBeDefined()
  buy!.click()
  expect(base.onBuild).toHaveBeenCalledExactlyOnceWith(duckDef)
})

it('the overview lists the goat and hen pens and the companions coming to them', () => {
  const overview = createAnimalHomes({ ...base,
    save: { ...base.save, animals: [goat, hen], arrivals: { lastArrivalAfterVisits: 0 }, careMornings: { count: 2, lastDate: null } } })
  const text = overview.el.textContent ?? ''
  // The goat pen is the next arrival after the rabbit's run: a second goat.
  expect(text).toContain('Bramble lives here.')
  expect(text).toContain('Marigold lives here.')
  const rabbitDone = createAnimalHomes({ ...base,
    save: { ...base.save, animals: [goat, hen, ...chicks, { ...goat, animalId: 'rabbit-0', speciesId: 'rabbit', name: 'Hazel' }],
      unlockedSpecies: [...starterSpecies, 'chick', 'rabbit'], arrivals: { lastArrivalAfterVisits: 2 }, careMornings: { count: 3, lastDate: null } } })
  expect(rabbitDone.el.textContent).toContain('Clover the goat is coming to join them.')
  expect(rabbitDone.el.textContent).toContain('Bramble lives here.')
  // A starter pen that is not open yet is never listed as "coming".
  const noHen = createAnimalHomes({ ...base, save: { ...base.save, animals: [goat], unlockedSpecies: ['goat'] } })
  expect(noHen.el.textContent).not.toContain('Marigold')
})

it('promises the name that arrives, even when a resident has been renamed', () => {
  const renamed = { ...goat, name: 'Rex' }
  const save = { ...base.save, animals: [renamed, hen, ...chicks, { ...goat, animalId: 'rabbit-0', speciesId: 'rabbit', name: 'Hazel' }],
    unlockedSpecies: [...starterSpecies, 'chick', 'rabbit'], arrivals: { lastArrivalAfterVisits: 2 }, careMornings: { count: 3, lastDate: null } }
  const goatDef = animalRegistry.find(d => d.speciesId === 'goat')!
  const [arriving] = arrivalAnimals(save, { speciesId: 'goat', herd: 2 }, goatDef)
  expect(arriving?.name).toBe('Clover')
  const homes = createAnimalHomes({ ...base, habitat: 'goat-pen', save })
  expect(homes.el.textContent).toContain(`${arriving!.name} the goat is coming to join them.`)
  expect(homes.el.textContent).not.toContain('Bramble the goat')
  // And with a default name taken by the renamed one, the list and the arrival agree again.
  const taken = { ...save, animals: [{ ...goat, name: 'Clover' }, ...save.animals.slice(1)] }
  const [next] = arrivalAnimals(taken, { speciesId: 'goat', herd: 2 }, goatDef)
  expect(next?.name).toBe('Bramble')
  expect(createAnimalHomes({ ...base, habitat: 'goat-pen', save: taken }).el.textContent).toContain('Bramble the goat is coming')
})

it('lists the brooder with its mother hen, and the cockerel as a line under the hens, never a row of his own', () => {
  const cockerel = { ...hen, animalId: 'cockerel-0', speciesId: 'cockerel', name: 'Rusty' }
  const farm = { ...base.save, animals: [goat, hen, ...chicks, cockerel], unlockedSpecies: [...starterSpecies, 'chick', 'cockerel'] }
  const text = createAnimalHomes({ ...base, save: farm }).el.textContent ?? ''
  expect(text).toContain('10 chicks live here.')
  expect(text).toContain('Marigold looks after the chicks.')
  expect(text).toContain('Rusty the cockerel lives here too.')
  expect(text.split('hen house').length - 1).toBe(1)
  // Before he comes, he is a companion coming to join the hens.
  const coming = { ...farm, animals: [goat, hen, ...chicks], unlockedSpecies: [...starterSpecies, 'chick', 'rabbit', 'goat', 'guinea-pig', 'sheep', 'donkey'] }
  const queueDone = [...coming.animals,
    { ...goat, animalId: 'rabbit-0', speciesId: 'rabbit', name: 'Hazel' }, { ...goat, animalId: 'goat-1', name: 'Clover' },
    { ...goat, animalId: 'guinea-pig-0', speciesId: 'guinea-pig', name: 'Pebble' },
    ...['Fern', 'Cloud', 'Thistle'].map((name, i) => ({ ...goat, animalId: 'sheep-' + i, speciesId: 'sheep', name })),
    ...['Bertie', 'Tansy'].map((name, i) => ({ ...goat, animalId: 'donkey-' + i, speciesId: 'donkey', name }))]
  const pen = createAnimalHomes({ ...base, habitat: 'chicken-coop', save: { ...coming, animals: queueDone } }).el.textContent ?? ''
  expect(pen).toContain('Rusty the cockerel is coming to join them.')
})
