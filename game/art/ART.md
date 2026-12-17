# Sculpted models: how the farm looks and how to make more of it

The reference is the goat (`animals.py`, `goat`), the model that set the look. Everything else on the farm should look as if the same person made it on the same afternoon.

## The look

- **Soft, chunky, storybook.** Big heads, round bodies, short thick legs, generous curves. A toy you would want to pick up, never a realistic animal or a smooth plastic blob.
- **Every model has one thing to love.** The goat has its horns and its beard. Find the hen's, the barn's, the trough's.
- **Forms flow into each other.** Use `un`/`smin` so a neck grows out of a body. Parts stuck on top of each other look cheap.
- **Wood is hand-made.** Bevelled edges, boards that differ slightly in shade and width, a little wobble, visible pegs and joints. Nothing is a bare box. Nothing is rotten or sinister.
- **Colour comes from the palette** (`P.name`, read from `feel.palette`). Mix and shade palette colours freely. Strong base colour, a second colour in patches or trim, a pale accent. If a new colour is truly needed, add it to the palette as a token rather than hard-coding it.
- **Contact shading is baked** by the kit. Do not paint your own shadows.
- **Faces** come from `faces.py`: big dark pupil, coloured iris, two lights, a blinking lid, a small smile. Eyes open and friendly. Never half-closed, because that reads as cross.
- **No text, letters or digits on any model**, and no more than a plain mark on a sign, unless the old model had one.

It must read at the play camera's distance, where an animal is about 90 px tall. Check there first and up close second. A strong silhouette beats detail.

## The space

The game's own: x right, y up, **z forward** (animals and people face +z), metres, ground at y = 0. Match the old model's footprint and height within about 10 %, because obstacles, camera framing and feeding places depend on them.

## Making a model

`def thing(m)` adds parts to `m`. The kit runs it twice, full and light. Read `kit.py`; the main tools are:

| For | Use |
|---|---|
| bodies, faces, rocks, hair, foliage, sacks | `m.sdf(volume, lo, hi, vox, tris, paint, skin)` with `ell cone rbox un cut tufts chain` |
| boards, posts, crates | `m.box`, `m.beam(a, b, w, h)` with `wood(colour, axis, seed)` |
| pots, wheels, poles, hats | `m.lathe(profile)`, `m.cyl(a, b, ra, rb)` |
| balls, ropes, handles, smiles | `m.ball`, `m.tube(path, r)` |
| roofs, cloth, leaves, water | `m.sheet(grid, paint, thick)` |
| gables, signs, hearts | `m.prism(outline, z0, z1)` |

- `m.coats = [...]` with a list of paints gives whole-model colourings. `zone='shirt'` marks a region the game recolours; paint it white or near-white.
- `m.bones([...])` lists pivots. Every bone rests unrotated. Only give bones to things that bend. Things that swing or appear as a whole (gates, lids, doors, eggs, water) are separate models with their own origin at the hinge.
- Use `m.n(full, lite)` for counts. Drop tiny detail from the light version.

Build: `bash art/build.sh <file>.py [names]`. It prints triangles and file size.

## Budgets

| | full triangles | lite | file |
|---|---|---|---|
| animal or person | 5–7.5k | ≤ 2k | ≤ 260 KB |
| building | ≤ 6k | ≤ 1.8k | ≤ 200 KB |
| pen furniture, decoration | ≤ 2.5k | ≤ 700 | ≤ 90 KB |
| fence post, small prop, hat | ≤ 600 | ≤ 180 | ≤ 25 KB |
| tree | ≤ 2.5k | ≤ 600 | ≤ 90 KB |
| thing handled in a job | ≤ 900 | ≤ 300 | ≤ 30 KB |

Repeated things (fence posts, grass, flowers, trees) must be merged or instanced by the game code. One still model is one draw call. The whole farm must use fewer draw calls than before.

## In the game

```ts
import data from '../sculpt/data/barn.json'
sculptMesh(data as unknown as SculptData)                     // one still mesh
sculptMesh(hat as unknown as SculptData, { tint: { felt: P.barnRed } })
sculptRig(data as unknown as SculptData, { coat: 2 })         // { root, mesh, bone }
mergeSculpts([{ data, at: matrix, options }, …])              // many still models, one draw call
sculptInstances(data as unknown as SculptData, 400)           // one model many times, one draw call
```

Builders stay synchronous and keep their exported names, signatures and returned fields. Geometry is shared and cached: never dispose or edit it. Movement subclasses `AnimalMotion` in `sculpt/motion.ts`. Reduced motion (`still`) holds the same pose without cycles. Any number a designer might tune goes in `src/tuning/index.ts`.

## Looking at it

`node art/shot.mjs <port> out.png 1600 500 'show=animals.buildAnimal("goat",0)&view=turn'` photographs any builder; the options are listed at the top of `src/world/sculpt/gallery.ts`. `mode=walk&strip=10&step=0.08` films a motion. `node art/farm.mjs <port> prefix 1024 640 goat,barn` takes pictures in the real farm and prints draw calls and triangles.

**Look at every picture before calling a model done**, from the front, side, back and at farm distance. Ask: would a seven-year-old want to pick this up? If it looks like a lump, a blob or a box, change it.

## Rules that outrank the art

- A countable picture shows exactly the number in the question. Decoration must never look like the thing being counted: no loose eggs on a nest box, no spare carrots by a crate.
- Pieces, containers and their resting poses in the job rooms are held by tests (size, visibility, spacing, handling). Those tests are not edited to fit the art.
- Player-facing words follow `docs/style-guide.md`. No model needs new words.

## The flat games' pictures

The flat games (the bench, the tens frame, the trays, the balance, the stones
and the rest) are photographs of these same models, so they look like the
same farm. With a dev server running (`npx vite`), one command takes them all:

    node art/photo.mjs <port>            # or: node art/photo.mjs <port> egg,basket,barn

It builds `art/flat.py` first when its models are missing or older than it
(they go to `art/flat/` and are never shipped), opens `art/photo.html` in
headless Chromium, and writes small WebPs to `src/ui/minigames/art/`.
`src/ui/minigames/art/pictures.ts` is how the game finds them.

- Every picture is taken with no perspective, under the farm's own light, at
  twice the page size, on a transparent ground. Items fill a 24-unit square,
  standing on its floor. Lying-flat things (trays, boards, slates) are lit
  from the top of the picture, as the page is.
- A vessel is one long model with round corners. It is photographed twice:
  whole, then its near wall alone. The game keeps the corners, repeats or
  draws out the straight between them, and stretches the inside to the depth
  the load needs, so the pieces sit inside at every size.
- Trays, boards, slates and signs are photographs used as CSS `border-image`:
  corners kept, sides and middle drawn out.
- Backdrops are the farm itself with nobody in it (no animals, no eggs, no
  sacks), softened and washed with light so the pieces stand out.
- Every item picture sits over a plain shape in palette colours, a little
  smaller, so something countable shows before the photograph has loaded.
- Weight: about 430 KB for all seventy pictures. Keep each item under 10 KB
  and each backdrop under 30 KB.

## The front door's picture

The welcome screen stands in front of a photograph of the farm gate on a
golden morning, with Bramble and Marigold outside it (N-75). It is taken
with the same photographer, not with Blender, because the look of the place
(the light, the sky, the ground, the fences) only exists in the game's own
scene:

    node art/hero.mjs <port>            # or: node art/hero.mjs <port> phone

It opens `art/hero.html`, builds the farm with `buildFarmScene()` in the
morning light, made warmer with a honey haze, with the gate open,
sets the goat and the hen outside it, and writes `hero-wide.webp` (1600 ×
900) and `hero-phone.webp` (780 × 640) to `src/app/shell/art/`. The wide
picture keeps its animals and the gate in the left half, because the sign
stands on the right; the phone picture is centred, because the sign sits
below it. A soft golden wash is added from the sun's corner. Keep the two
together under about 150 KB (they are about 70 KB now). Framing is in
`SHOTS` at the top of `art/hero.ts`; a JSON argument tries a change without
editing it.

## Provenance and licence

Every model, texture and picture here is generated from the scripts in this folder: the Blender scripts (`build.sh`, `kit.py`, `animals.py` and the rest) build the sculpted meshes, which are exported as the JSON data in `src/world/sculpt/data/`, and `hero.mjs` and `photo.mjs` render the images headlessly. No outside artwork, photograph, font or sample is used. The scripts are MIT licensed; the art they produce is CC BY 4.0 (see `LICENSE-CONTENT` at the repository root).
