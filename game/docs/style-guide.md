# Style guide — Little Acres (a Proovit game)

The living document every contributor is bound by.
Feel values referenced here are sourced from `src/tuning/index.ts` (`feel.*`)
— that file is the runtime truth; this document explains the intent.

## 1. What this game feels like

A small farm on a warm morning. Calm, kind, and quietly funny. The child is
a capable junior keeper whom the animals like — unconditionally. Nothing
rushes them, nothing tests them, nothing on the surface says maths. The
game's job is to make "the farm needs you" true and pleasant; the pedagogy's
job is to be invisible inside it.

Three adjectives to check every screen against: **warm, unhurried, capable.**
If a screen feels busy, urgent, or school-like, it is wrong.

## 2. Visual language

### World
- Storybook sculpture: soft, chunky, rounded models with strong readable
  silhouettes and painted colour, no image textures, no outlines. The goat is
  the reference and `art/ART.md` is the guide (N-44). Charm comes from
  proportion (big heads, round bodies), palette discipline, and calm motion —
  not detail.
- Palette: `feel.palette`. Greens are soft and warm (`meadow`), never neon.
  Buildings use `barnRed`/wood tones. The sky is pale and bright. Nothing in
  the *world* uses a UI action colour.
- Light: one warm sun + hemisphere fill (`feel.lighting`), soft
  sun shadows on Full graphics only (N-45).
- Motion: slow idle bobs, gentle ear/tail twitches, unhurried walks. Nothing
  bounces frantically. Reduced-motion mode keeps meaning, drops animation.

### UI (DOM)
- Warm paper panels (`uiPanel` on `uiPanelEdge` borders, radius 16px,
  soft shadow `0 4px 16px rgb(0 0 0 / 0.10)`), ink text (`uiInk`). A
  dialog is the front door's sign: the paper sits in a wooden frame
  (`woodLight`, with a `woodDark` drop), and its title is a small barn-red
  name board with cream lettering (N-76).
- The *interactive* colour is a deeper barn red (`uiDoorAction`) for
  primary buttons and selected states, with a barn-roof focus ring
  (`uiDoorFocus`). It began on the front door (N-75) and has covered the
  whole game, minigames included, since N-76 and N-77. Never decorative,
  never in the world. Over the meadow or a scene, a focused control stands
  on a paper halo so the ring keeps 3:1. Indigo is no longer used anywhere.
- Confirmation is `uiGood` green; gentle-retry moments use warm amber
  (`uiGentle`) — **red is never used for feedback**. Stars are `uiStar`.
- One primary action per screen. Buttons are pills, min 48px targets
  (64px default), icon + label, generous padding. Primary is the chunky
  barn-red pill with white lettering and a barn-roof drop; secondary is the
  cream pill of the HUD with a wooden edge; quiet has no edge at all.
- Minigame chrome (N-77) is the same family: the words, the answer entry and
  the tray are cream paper in a thin wooden frame; "Check" and the other
  primary actions are the barn-red pill; "Come back later", "Show me",
  "Take it back" and the keypad keys are the cream pill; a selected piece
  or full-pan choice is red, on a paper ring.
- Minigame trays: flat, uncluttered, pieces ≥ 64px, equal things look equal.
  While the child reasons: world dimmed+blurred behind, HUD hidden, no motion.

### Typography
- Font stack: `system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans",
  sans-serif` — highly legible ordinary sans (accessibility brief D6; no
  novelty or "dyslexia" font). The public website uses Fredoka for headings
  and Nunito for body text.
- Base 18px, line-height 1.5, left-aligned, short sentences. Headings are
  the same family, weight 700 (800 for dialog and panel titles, as on the
  front door's sign, N-76), at 1.3–1.6× — never decorative fonts.
- Numerals in maths moments are large (28px+) and high-contrast.

### Iconography
- Simple filled shapes with 2px rounded strokes, drawn as inline SVG,
  single-colour (`currentColor`) so they inherit text colour. Every label
  has an icon (`IconLabel`); every icon has a label — never icon-only for
  actions.

## 3. Tone of voice

The keeper's voice is a friendly adult kneeling to child height: plain,
warm, specific, brief. British English (en-GB).

Rules (bind all strings; enforced by the string lint where lintable):
1. Short sentences. One idea each. Concrete nouns ("the goats", "three
   scoops"), no abstractions.
2. Feedback names the **arrangement or relation**, never the child:
   "These two piles aren't the same yet." Never "wrong", "incorrect", "no!",
   "try again", "oops". Never identity praise ("clever", "genius", "best").
3. Success acknowledgement is calm and specific: "Three each — everyone's
   fed." Not "AMAZING!!!". Celebrations are for rare milestones only.
4. No guilt, urgency, or need: banned lexemes include *missed you, waiting
   for you, hurry, quick, don't go, streak, last chance, expires, sad
   because, lonely*.
5. Returning after a gap: "Welcome back. Everyone's been resting." — never a
   reference to how long it's been.
6. Refusal is fine: "All right. We can do something else."
7. Questions to the child are real questions with real choices, phrased as
   invitations: "The rabbits could use fresh water — want to do that next?"
8. Maths language is correct and consistent (groups, share, each, altogether,
   left over) but never school-test register (no "question", "answer",
   "correct", "test", "score", "level").
9. Every string lives in `src/content/strings/en-GB.ts` under a key
   (`area.moment.slug`), with `iconId` where it labels an action/object.
   No literals in components. All strings pass the voice review.

## 4. Sound

- Cues are soft and woody/warm (marimba-ish synth patches), quiet
  (`feel.sound`), short (<400ms). Gentle-retry is a low, kind "hm" tone —
  quieter than the success cue, never a buzzer.
- Animal cues are characterful little synth phrases (goat bleat ≈ two
  descending notes; chicken ≈ staccato cluck pattern; rabbit ≈ soft pip).
- Music: quiet, slow and generated like the cues (G major, a pad, a soft
  bass and a sparse marimba-ish tune that never repeats exactly). It sits
  well under the cues (`feel.music`), plays in the farm world after the
  first touch, and has its own off button beside the Farm menu button.
  Chores and maths games carry the same button and play a slower, softer
  version of the farm tune that dips under speech; any screen without the
  button fades the music out. Once the day's jobs are done, a radio by the
  farmhouse offers a few generated stations, and at sunset it turns to the
  bedtime one (N-84).
- Everything respects the mute setting and per-channel volumes.

## 5. Naming conventions (code + content)

- TypeScript: camelCase values, PascalCase types, no abbreviations
  ("settlement", not "stlmnt"). Files kebab-case except main entry points.
- Registry ids: kebab-case (`equal-sharing`, `costume-straw-hat`).
- Atom ids: dotted (`mult.fact.6x7`), cue items `atomId#promptForm`.
- String keys: `area.moment.slug` (`settlement.grouped.prompt`).
- Tuning: all constants in `src/tuning/index.ts` — a value used twice is a
  tuning constant, not a literal.
- Banned identifier substrings anywhere in the repo: diagnosis names
  (dyslexia, dyscalculia, adhd, autism), `mathsAge`, `overallLevel`,
  `timer` in any player-facing component name.

## 6. Screen inventory & composition rules

Every screen keeps: one clear purpose, one primary action, ≤ 2 secondary
actions, content max-width 720px for panels, generous whitespace.

- **Lobby**: the farm gate photographed from the farm's own models, with a
  wooden welcome sign in front of it (N-75); keepers as name tags (name,
  avatar, farm), then Play primary. Wardrobe / Settings / Parent Area as
  quiet secondary row.
- **HUD** (sparse): top-left wallet chip; top-centre day-phase indicator
  (sun position icon + label); top-right stars; bottom-right pause, with
  two small round buttons just left of it for music and sounds (slashed
  icon when off; a vertical pair on the right edge on narrow screens). One
  dismissible objective hint chip bottom-centre. Nothing else.
- **Care board**: chores as cards with icon, animal faces, done-tick.
- **Minigames**: full-width tray, prompt bar top (icon+text+replay-audio),
  commit button bottom-right, hint button bottom-left, exit top-left.
- **Settlement**: value box opens; coins/groups laid out on the tray;
  tier-appropriate prompt; yesterday-comparison as a quiet line (stretch).
- **Shop/Wholesaler**: catalogue cards with price chips; wallet visible;
  pay flow uses coin manipulative for the child's tier.
- **Parent area**: plain, adult, quiet — same palette, denser text allowed,
  PIN pad gate. Language per spec §17 ("secure / growing"), no scores.
  Same paper and wood as the game but quieter: a plain wooden header, one
  panel width, left-aligned text, no name board and no chunky shadows. The
  PIN pad's digits are round keys (N-76).

## 7. Accessibility floor (non-negotiable, from the briefs)

48px minimum targets (64px default), 4.5:1 text contrast, icons with every
label, hold-to-hear everywhere (≥400ms), captions for meaningful sounds,
keyboard operability of all DOM UI, reduced-motion mode, no flashing ever,
no colour-only signals, no timers ever.

## 8. How to use this guide

Contributors adding mechanisms: consume `feel.*` tokens, put strings in
the catalogue, and leave `// TODO(feel):` markers where a feel decision is
needed. The voice and feel pass owns final wording, pacing, transitions and the screenshot
review against §1–§6. Contributors adding animals/domains/items/
minigames follow the same rules; the README's extension guide points here.
