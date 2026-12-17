/**
 * The keeper, the visitors and Pip: people put together from sculpted parts
 * (`art/people.py`).
 *
 * A person is a skinned body, a head on the body's `head` bone, and hair,
 * hats, glasses and whiskers on the head. Every head has the same skull, so
 * any hair or hat fits anyone. An outfit is a whole body model of its own,
 * swapped in, so no shirt ever pokes through a raincoat. Colours are tints on
 * the zones `skin`, `shirt`, `trousers`, `boots`, `hair`, `iris`, and a few
 * that only one garment has.
 */

import * as THREE from 'three'
import { createRng } from '@core/rng'
import { keeperLookColours, resolveKeeperLook, type ResolvedKeeperLook } from '@core/keeperLook'
import type { Rng } from '@core/types'
import { feel } from '@tuning/index'
import { P, shade } from '../palette'
import { PersonMotion, type Lid, type PersonBones } from '../personMotion'
import { retint, sculptMesh, sculptRig, type SculptData, type SculptRig } from '../sculpt'
import bodyBee from '../sculpt/data/body_bee.json'
import bodyDungarees from '../sculpt/data/body_dungarees.json'
import bodyFrock from '../sculpt/data/body_frock.json'
import bodyGrown from '../sculpt/data/body_grown.json'
import bodyJumper from '../sculpt/data/body_jumper.json'
import bodyKid from '../sculpt/data/body_kid.json'
import bodyPip from '../sculpt/data/body_pip.json'
import bodyRaincoat from '../sculpt/data/body_raincoat.json'
import beardData from '../sculpt/data/beard.json'
import glassesData from '../sculpt/data/glasses.json'
import moustacheData from '../sculpt/data/moustache.json'
import hairAfro from '../sculpt/data/hair_afro.json'
import hairAfroHat from '../sculpt/data/hair_afro_hat.json'
import hairBob from '../sculpt/data/hair_bob.json'
import hairBobHat from '../sculpt/data/hair_bob_hat.json'
import hairBun from '../sculpt/data/hair_bun.json'
import hairBunHat from '../sculpt/data/hair_bun_hat.json'
import hairCrop from '../sculpt/data/hair_crop.json'
import hairCropHat from '../sculpt/data/hair_crop_hat.json'
import hairCurls from '../sculpt/data/hair_curls.json'
import hairCurlsHat from '../sculpt/data/hair_curls_hat.json'
import hairHeadscarf from '../sculpt/data/hair_headscarf.json'
import hairLocs from '../sculpt/data/hair_locs.json'
import hairLocsHat from '../sculpt/data/hair_locs_hat.json'
import hairLong from '../sculpt/data/hair_long.json'
import hairLongHat from '../sculpt/data/hair_long_hat.json'
import hairMop from '../sculpt/data/hair_mop.json'
import hairMopHat from '../sculpt/data/hair_mop_hat.json'
import hairPlaits from '../sculpt/data/hair_plaits.json'
import hairPlaitsHat from '../sculpt/data/hair_plaits_hat.json'
import hairPony from '../sculpt/data/hair_pony.json'
import hairPonyHat from '../sculpt/data/hair_pony_hat.json'
import hairPuffs from '../sculpt/data/hair_puffs.json'
import hairPuffsHat from '../sculpt/data/hair_puffs_hat.json'
import hairThin from '../sculpt/data/hair_thin.json'
import hairThinHat from '../sculpt/data/hair_thin_hat.json'
import hatAntennae from '../sculpt/data/hat_antennae.json'
import hatBobble from '../sculpt/data/hat_bobble.json'
import hatCap from '../sculpt/data/hat_cap.json'
import hatStraw from '../sculpt/data/hat_straw.json'
import hatSun from '../sculpt/data/hat_sun.json'
import headGrown from '../sculpt/data/head_grown.json'
import headKid from '../sculpt/data/head_kid.json'
import scarfData from '../sculpt/data/scarf.json'

const data = (json: unknown): SculptData => json as SculptData

/** Each style worn free, and pressed under a hat. A headscarf takes no hat. */
const HAIR = {
  mop: [hairMop, hairMopHat],
  crop: [hairCrop, hairCropHat],
  curls: [hairCurls, hairCurlsHat],
  afro: [hairAfro, hairAfroHat],
  puffs: [hairPuffs, hairPuffsHat],
  bob: [hairBob, hairBobHat],
  pony: [hairPony, hairPonyHat],
  bun: [hairBun, hairBunHat],
  plaits: [hairPlaits, hairPlaitsHat],
  long: [hairLong, hairLongHat],
  locs: [hairLocs, hairLocsHat],
  thin: [hairThin, hairThinHat],
  headscarf: [hairHeadscarf, hairHeadscarf],
} as const
type HairStyle = keyof typeof HAIR

/** Every style the keeper can wear (the wardrobe's list in tuning must match). */
export const HAIR_STYLE_IDS = Object.keys(HAIR) as readonly string[]

type Tint = Readonly<Record<string, string>>

export interface CharacterRig extends PersonBones {
  root: THREE.Group
  head: THREE.Group
  armL: THREE.Group
  armR: THREE.Group
  legL: THREE.Group
  legR: THREE.Group
  body: THREE.Group
  /** People move themselves: call `update` once a frame. */
  motion: PersonMotion
  /** The right palm, measured from the elbow (the left is its mirror image). */
  hand: readonly [number, number, number]
  /** The skinned parts, for anything that must draw a person without bones. */
  sculpts: { body: SculptRig; face: SculptRig }
}

export interface KeeperRig extends CharacterRig {
  hatAnchor: THREE.Group
  neckAnchor: THREE.Group
  /** Anything else a costume adds, standing in the keeper's own space. */
  costumeGroup: THREE.Group
  /** Holds the hair, which changes shape under a hat. */
  hairAnchor: THREE.Group
  /** How the child chose the keeper to look (every part decided). */
  look: ResolvedKeeperLook
  /** What the keeper is wearing now, so a change of look can dress again. */
  outfit: KeeperOutfit
}

interface PersonLook {
  body: SculptData
  head: SculptData
  /** Every zone this person's clothes and face may use. */
  tint: Tint
  scale: number
  /** Width and depth against height: people come in all builds. */
  girth?: number
  phase?: number
}

function buildPerson(look: PersonLook): CharacterRig {
  const body = sculptRig(look.body, { tint: look.tint })
  const face = sculptRig(look.head, { tint: look.tint })
  const bone = (name: string): THREE.Group => body.bone[name] as unknown as THREE.Group
  const bones = {
    body: bone('body'), head: bone('head'),
    armL: bone('armL'), armR: bone('armR'), foreL: bone('foreL'), foreR: bone('foreR'),
    legL: bone('legL'), legR: bone('legR'), shinL: bone('shinL'), shinR: bone('shinR'),
  }
  bones.head.add(face.root)
  const girth = look.girth ?? 1
  body.root.scale.set(look.scale * girth, look.scale, look.scale * girth)
  bones.head.scale.set(1 / girth, 1, 1 / girth) // a broad back does not widen the face
  const lids = (look.head.extra.lids as [string, [number, number, number]][]).map(
    ([name, axis]): Lid => ({ bone: face.bone[name]!, axis: new THREE.Vector3(...axis) }),
  )
  // One stride is two steps, each a leg's length swung fore and aft.
  const strideM = bones.body.position.y * look.scale * 2.3
  return { root: body.root, ...bones, motion: new PersonMotion(bones, lids, strideM, look.phase), hand: look.body.extra.hand as [number, number, number], sculpts: { body, face } }
}

/** Put a different body model on the same bones: a change of clothes. */
function changeClothes(rig: CharacterRig, clothes: SculptData, tint: Tint): void {
  const made = sculptMesh(clothes, { tint })
  const mesh = rig.sculpts.body.mesh
  mesh.geometry = made.geometry
  mesh.userData = made.userData
  mesh.boundingSphere = made.geometry.boundingSphere!.clone()
  mesh.boundingSphere.radius *= 1.6
}

/** Everything on the head hangs from the neck joint, which is the head's origin. */
function wear(on: THREE.Object3D, json: unknown, tint: Tint = {}, coat = 0): THREE.Mesh {
  const mesh = sculptMesh(data(json), { tint, coat })
  on.add(mesh)
  return mesh
}

// ---------------------------------------------------------------------------
// Keeper
// ---------------------------------------------------------------------------

/** The wellies under the everyday clothes: costume wellies replace them, so they are not part of the look. */
const KEEPER_BOOTS = feel.keeperLook.bootsHex

/** The tinted zones a look gives the keeper: the child's own choices over the everyday wellies. */
function keeperTint(look: ResolvedKeeperLook): Tint {
  const c = keeperLookColours(look)
  return { skin: c.skin, hair: c.hair, iris: c.iris, shirt: c.shirt, trousers: c.trousers, boots: KEEPER_BOOTS }
}

/** The tint of the keeper every farm began with (the default look). */
export const KEEPER_LOOK: Tint = keeperTint(resolveKeeperLook(undefined))

/**
 * @param look What the child chose (ids; see `core/keeperLook`). Missing or
 * unknown parts are the usual keeper: a warm middle skin tone and a tousled
 * brown mop.
 */
export function buildKeeper(look?: unknown): KeeperRig {
  const resolved = resolveKeeperLook(look)
  const base = buildPerson({ body: data(bodyKid), head: data(headKid), tint: keeperTint(resolved), scale: 0.95 })
  const hairAnchor = new THREE.Group()
  const hatAnchor = new THREE.Group()
  base.head.add(hairAnchor, hatAnchor)
  const neckAnchor = new THREE.Group()
  neckAnchor.position.copy(base.head.position)
  base.body.add(neckAnchor)
  const costumeGroup = new THREE.Group()
  base.root.add(costumeGroup)
  const rig: KeeperRig = { ...base, hairAnchor, hatAnchor, neckAnchor, costumeGroup, look: resolved, outfit: {} }
  applyKeeperOutfit(rig, {})
  return rig
}

/** Change how an already-standing keeper looks: skin, hair, eyes, clothes and glasses, keeping what they wear. */
export function applyKeeperLook(rig: KeeperRig, look: unknown): void {
  rig.look = resolveKeeperLook(look)
  applyKeeperOutfit(rig, rig.outfit)
}

/**
 * The keeper's dressable slots (matches `CostumeSlot` in core/types — kept as
 * plain strings here so the world layer stays type-light).
 */
export type KeeperSlot = 'hat' | 'boots' | 'neck' | 'outfit'

/** What the wardrobe can put on the keeper, per costume slot. */
export type KeeperOutfit = Partial<Record<KeeperSlot, string | null | undefined>>

/** Costumes are data: a model, and the colours of its zones. */
type CostumeRecipe =
  | { slot: 'hat'; model: unknown; tint?: Tint }
  | { slot: 'boots'; colour: string }
  | { slot: 'neck'; coat: number }
  | { slot: 'outfit'; model: unknown; tint?: Tint; headwear?: unknown }

const COSTUME_RECIPES: Record<string, CostumeRecipe> = {
  // Hats
  'costume-farmer-cap': { slot: 'hat', model: hatCap, tint: { felt: P.soil } },
  'costume-red-cap': { slot: 'hat', model: hatCap, tint: { felt: P.barnRed } },
  'costume-blue-cap': { slot: 'hat', model: hatCap, tint: { felt: P.waterDeep } },
  'costume-straw-hat': { slot: 'hat', model: hatStraw },
  'costume-sun-hat': { slot: 'hat', model: hatSun },
  'costume-bobble-hat': { slot: 'hat', model: hatBobble, tint: { felt: P.barnRed, cuff: shade(P.barnRed, 0.82) } },
  // Wellies
  'costume-yellow-wellies': { slot: 'boots', colour: P.uiStar },
  'costume-red-wellies': { slot: 'boots', colour: P.chickenComb },
  'costume-green-wellies': { slot: 'boots', colour: P.carrotLeafDark },
  'costume-blue-wellies': { slot: 'boots', colour: P.waterDeep },
  // Scarves: the model carries its stripes as coats
  'costume-rainbow-scarf': { slot: 'neck', coat: 0 },
  'costume-red-scarf': { slot: 'neck', coat: 1 },
  'costume-blue-scarf': { slot: 'neck', coat: 2 },
  // Outfits
  'costume-bee-suit': { slot: 'outfit', model: bodyBee, headwear: hatAntennae },
  'costume-blue-dungarees': { slot: 'outfit', model: bodyDungarees, tint: { trousers: P.enamelTrim } },
  'costume-red-raincoat': { slot: 'outfit', model: bodyRaincoat, tint: { coat: P.chickenComb } },
}

/**
 * Dress the keeper for a full outfit — one item per slot, slots compose (a
 * hat AND wellies AND a scarf together). Unknown ids and empty slots fall
 * back to the keeper's everyday look for that slot.
 */
export function applyKeeperOutfit(rig: KeeperRig, outfit: KeeperOutfit): void {
  const worn = <S extends KeeperSlot>(slot: S): Extract<CostumeRecipe, { slot: S }> | null => {
    const recipe = COSTUME_RECIPES[outfit[slot] ?? '']
    return recipe?.slot === slot ? (recipe as Extract<CostumeRecipe, { slot: S }>) : null
  }
  const suit = worn('outfit')
  const hat = worn('hat')
  const boots = worn('boots')
  const scarf = worn('neck')

  const tint = keeperTint(rig.look)
  rig.outfit = { ...outfit }
  for (const anchor of [rig.costumeGroup, rig.hairAnchor, rig.hatAnchor, rig.neckAnchor]) anchor.clear()
  retint(rig.sculpts.face.mesh, { tint }) // the face takes the skin, eyes and brows of the look
  changeClothes(rig, data(suit?.model ?? bodyKid), { ...tint, ...suit?.tint, ...(boots && { boots: boots.colour }) })
  // Hair is the child's own, pressed flat under a hat; the glasses sit on the face either way.
  const style = rig.look.hairStyle as HairStyle
  wear(rig.hairAnchor, HAIR[style][hat ? 1 : 0], tint)
  const frame = keeperLookColours(rig.look).frame
  if (frame) wear(rig.hairAnchor, glassesData, { ...tint, frame })
  if (hat) wear(rig.hatAnchor, hat.model, hat.tint)
  if (suit?.headwear) wear(rig.hatAnchor, suit.headwear)
  if (scarf) {
    const mesh = wear(rig.neckAnchor, scarfData, {}, scarf.coat)
    if (suit?.model === bodyBee) mesh.rotation.x = -0.12 // over a rounder tummy
  }
}

/** Put a long-handled tool in the right hand: handle behind the arm, blade low and ahead. Returns what to remove. */
export function holdTool(rig: CharacterRig, tool: THREE.Object3D): THREE.Object3D {
  const grip = new THREE.Group()
  grip.position.fromArray(rig.hand)
  grip.rotation.set(0.72, 0, 0.36) // upright, though the arm itself hangs inwards
  grip.add(tool)
  tool.scale.setScalar(0.76)
  tool.position.set(0, -0.6 * 0.76, 0) // the hand closes round the middle of the handle
  rig.foreR.add(grip)
  return grip
}

/** The slot a costume model dresses (world-side lookup for legacy saves). */
export function costumeSlotOf(costumeId: string): KeeperSlot | null {
  return COSTUME_RECIPES[costumeId]?.slot ?? null
}

/**
 * Apply a single wardrobe costume (legacy single-slot saves; null restores
 * the everyday outfit). Kept as a thin wrapper over `applyKeeperOutfit`.
 */
export function applyKeeperCostume(rig: KeeperRig, costumeId: string | null): void {
  const slot = costumeId ? costumeSlotOf(costumeId) : null
  applyKeeperOutfit(rig, slot && costumeId ? { [slot]: costumeId } : {})
}

// ---------------------------------------------------------------------------
// Visitors — parameterised variants
// ---------------------------------------------------------------------------

export interface VisitorRig extends CharacterRig {
  /** True when this variant is a child (smaller, quicker idle bounce). */
  child: boolean
}

const HAIR_BLACK = '#2e2623'
const HAIR_DARK = '#493024'
const HAIR_BROWN = '#6f4a30'
const HAIR_CHESTNUT = '#8e5230'
const HAIR_GINGER = '#c66d34'
const HAIR_FAIR = '#d9b56c'
const HAIR_GREY = ['#b9b3ad', '#8f8984', '#e6e1d8'] as const
const EYES_BROWN = '#8a5a30'
const EYES_DARK = '#6d4527'
const EYES_HAZEL = '#93763a'
const EYES_GREEN = '#6f9460'
const EYES_BLUE = '#6b9ab8'

const ANY_STYLE: readonly HairStyle[] = ['mop', 'crop', 'curls', 'bob', 'pony', 'bun', 'plaits', 'long']
const CURLY_STYLE: readonly HairStyle[] = ['afro', 'puffs', 'locs', 'curls', 'crop', 'bun', 'plaits', 'headscarf']

/** Skin tones, each with the hair and eyes that go with it, light to deep. */
const PEOPLE: readonly { skin: string; hair: readonly string[]; iris: readonly string[]; styles: readonly HairStyle[] }[] = [
  { skin: '#f4d3b8', hair: [HAIR_GINGER, HAIR_FAIR, HAIR_BROWN, HAIR_CHESTNUT], iris: [EYES_BLUE, EYES_GREEN, EYES_HAZEL], styles: ANY_STYLE },
  { skin: '#ecbd97', hair: [HAIR_BROWN, HAIR_FAIR, HAIR_DARK, HAIR_BLACK], iris: [EYES_HAZEL, EYES_BLUE, EYES_BROWN], styles: ANY_STYLE },
  { skin: '#dba67a', hair: [HAIR_BLACK, HAIR_DARK, HAIR_BROWN], iris: [EYES_BROWN, EYES_DARK, EYES_HAZEL], styles: [...ANY_STYLE, 'headscarf'] },
  { skin: '#bf8757', hair: [HAIR_BLACK, HAIR_DARK], iris: [EYES_BROWN, EYES_DARK], styles: [...ANY_STYLE, 'headscarf'] },
  { skin: '#9c683f', hair: [HAIR_BLACK, HAIR_DARK], iris: [EYES_BROWN, EYES_DARK], styles: CURLY_STYLE },
  { skin: '#744a2f', hair: [HAIR_BLACK, HAIR_DARK], iris: [EYES_DARK, EYES_BROWN], styles: CURLY_STYLE },
]

const CLOTHES = [P.barnRed, P.waterDeep, P.uiStar, shade(P.meadowDark, 1.15), P.carrot, P.bowlEnamelDark, shade(P.barnRed, 1.3), P.enamelTrim, P.goatCream] as const
const TROUSERS = [P.woodDark, P.soil, shade(P.enamelTrim, 0.8), shade(P.woodDark, 0.65), P.goatBrown, shade(P.meadowDark, 0.75)] as const
const BOOTS = [shade(P.woodDark, 0.75), P.carrotLeafDark, P.barnRoof, P.goatBrown, P.enamelTrim] as const
const FRAMES = [P.uiInk, P.barnRoof, P.enamelTrim, P.twine] as const

const GROWN_BODIES = [bodyGrown, bodyJumper, bodyFrock, bodyGrown, bodyJumper] as const
const CHILD_BODIES = [bodyKid, bodyDungarees, bodyKid, bodyRaincoat, bodyDungarees] as const

/**
 * @param forceChild Families arrive with at least one grown-up and at least
 * one child, so party spawning pins this rather than leaving it to the draw.
 * Undefined keeps the old behaviour (chance), which is right for singles and
 * couples. Every draw is made whatever the answer, in a fixed order, so a
 * visitor's look never shifts with the party they happen to be in.
 */
export function buildVisitor(seed: number, forceChild?: boolean): VisitorRig {
  const rng: Rng = createRng(seed, 'visitor')
  const rolled = rng.next() < 0.4
  const child = forceChild ?? rolled
  const person = rng.pick(PEOPLE)
  const ownHair = rng.pick(person.hair)
  const iris = rng.pick(person.iris)
  const drawnStyle = rng.pick(person.styles)
  const shirt = rng.pick(CLOTHES)
  const trousers = rng.pick(TROUSERS)
  const boots = rng.pick(BOOTS)
  const accent = rng.pick(CLOTHES)
  const clothes = rng.int(0, 4)
  const size = rng.next()
  const girth = rng.next()
  const hatDraw = rng.int(0, 6)
  const glasses = rng.next() < 0.28
  const frame = rng.pick(FRAMES)
  const age = rng.next()
  const whiskers = rng.next()
  const grey = rng.pick(HAIR_GREY)

  const elder = !child && age < 0.26
  const hair = elder ? grey : ownHair
  // Frocks and beards are drawn apart: nobody's clothes say who they must be,
  // but whiskers only ever come with a short cut, where they can be seen.
  const style: HairStyle = elder && whiskers < 0.5 && drawnStyle !== 'headscarf' ? 'thin' : drawnStyle
  const body = child ? CHILD_BODIES[clothes]! : GROWN_BODIES[clothes]!
  const hasWhiskers = !child && (style === 'thin' || style === 'crop' || style === 'afro' || style === 'locs') && whiskers < 0.6 && body !== bodyFrock

  const tint: Tint = { skin: person.skin, hair, iris, shirt, trousers, boots, skirt: accent, coat: accent, frame }
  const rig = buildPerson({
    body: data(body),
    head: data(child ? headKid : headGrown),
    tint,
    scale: child ? 0.76 + size * 0.08 : 0.84 + size * 0.08,
    girth: child ? 1 : 0.96 + girth * 0.14,
    phase: (seed % 97) * 0.37,
  })
  const hatted = style !== 'headscarf' && hatDraw <= 3
  wear(rig.head, HAIR[style][hatted ? 1 : 0], style === 'headscarf' ? { hair: accent } : tint)
  if (hatted) {
    if (hatDraw === 0) wear(rig.head, hatStraw)
    else if (hatDraw === 1) wear(rig.head, hatBobble, { felt: accent, cuff: shade(accent, 0.82) })
    else if (hatDraw === 2) wear(rig.head, hatCap, { felt: accent })
    else wear(rig.head, hatSun)
  }
  if (glasses) wear(rig.head, glassesData, tint)
  if (hasWhiskers) wear(rig.head, whiskers < 0.25 ? moustacheData : beardData, tint)
  return { ...rig, child }
}

// ---------------------------------------------------------------------------
// Pip — the guide
// ---------------------------------------------------------------------------

/** Pip is one particular person, so her look is written down rather than drawn. */
const PIP_LOOK: Tint = {
  skin: '#a8713f',
  hair: HAIR_BLACK,
  iris: EYES_BROWN,
  shirt: P.barnRed,
  coat: P.woodDark,
  trousers: shade(P.enamelTrim, 0.72),
  boots: P.carrotLeafDark,
}

/**
 * The farm hand. She shares the visitors' bones and walk, but her long canvas
 * waistcoat, neckerchief, plaits and straw hat belong to nobody else, so she
 * never reads as one of the people who arrive when the gates open.
 */
export function buildGuide(): VisitorRig {
  const rig = buildPerson({ body: data(bodyPip), head: data(headGrown), tint: PIP_LOOK, scale: 0.94, phase: 3.1 })
  rig.root.name = 'guide'
  wear(rig.head, HAIR.plaits[1], PIP_LOOK)
  wear(rig.head, hatStraw)
  return { ...rig, child: false }
}
