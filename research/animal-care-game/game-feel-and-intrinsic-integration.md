# Little Acres: Making an Educational Maths Game Feel Like a Real Game

**Research and implementation report**  
**Date:** 4 August 2026  
**Product:** *Little Acres* — a browser-based, local-first Three.js maths game for children aged approximately 5–11

---

## How to read this report

This report distinguishes three kinds of claims:

- **Empirical evidence** — supported by a peer-reviewed study, systematic review, or controlled evaluation.
- **Documented practice** — described by a platform owner, game studio, developer talk, or official design document, but not necessarily validated experimentally.
- **Prototype hypothesis** — a concrete starting value or mechanic proposed for *Little Acres* that must be playtested. It is not presented as settled science.

That distinction matters most in the implementation table. Research can support principles such as immediate action feedback, minimum target sizes, and avoiding irrelevant distraction. It does **not** establish a universal scientific rule that every snap should last 180 ms or every picked-up object should scale to exactly 1.06×. Those values are useful engineering defaults, but they remain hypotheses.

The report is based on fresh searches of academic literature, official platform guidance, game-studio documentation, developer talks, and product documentation. Commercial teardowns clearly distinguish documented facts from design inference. The report does not assume that a studio’s marketing claim is equivalent to independent evidence.

---

# 1. Executive summary: ten findings

1. **Remove the mathematical activity from the full-screen worksheet panel:** the strongest design direction is to make the child manipulate the farm’s actual objects and animals, because intrinsic integration works when succeeding at the game requires attending to the mathematical relationships themselves.

2. **Intrinsic integration is promising but not automatic:** Habgood and Ainsworth and a large preregistered replication found learning benefits, but an opposing study found better learning in an extrinsic version, showing that integration can fail when the integrated mechanic is less legible, less efficient, or misaligned with the learning goal.

3. **Replace “Submit” with a natural commitment action, not with continuous live marking:** close the crate, ring the feeding bell, open the visitor gate, pour the final bucket, or hand the order to the customer; log the first committed configuration and subsequent revisions for assessment.

4. **The defensible line between useful juice and harmful decoration is causal and informational:** motion or sound should reveal what the child’s action did, what state changed, or why an outcome occurred; unrelated ambient spectacle should not compete with mathematical reasoning.

5. **“No motion while reasoning” is too blunt:** scoops should lift, follow, settle, stack, divide, and make animals respond during manipulation because these reactions carry information; large celebrations and unrelated ambient motion belong after commitment or away from the focal workspace.

6. **More feedback is not necessarily better:** a preregistered CHI study with 1,699 participants found that success-dependent feedback supported motivation, while amplified feedback unexpectedly reduced it, probably because excessive effects weakened the feeling that the player caused the outcome.

7. **Premium feel begins with responsiveness and coherence, not particle count:** visible response should begin within 100 ms, drag feedback must track the pointer every frame, sound should coincide with the visible impact, and every feedback layer should agree about the same physical event.

8. **For maths-anxious children, failure should remain in the world rather than becoming a judgement of the child:** a lid does not close, bowls remain unequal, or a cart is overloaded; the game then offers an informative next move without a red cross, buzzer, lost currency, damaged streak, or disappointed animal.

9. **The learner model can retain diagnostic value without explicit answer buttons:** record the initial stable arrangement, action sequence, revisions, use of undo, hesitations, hints, representation changes, and final natural commitment, then occasionally verify learning with a differently represented transfer task.

10. **The highest-impact redesign is structural rather than cosmetic:** adding bounce and sound to the existing modal worksheet will improve polish but will not solve the central problem; *Little Acres* needs reusable in-world quantity objects, capacity rules, natural commitments, and world-state outcomes.

---

# 2. Intrinsic integration — how far can it actually go?

## 2.1 What intrinsic integration means

Habgood and Ainsworth use **intrinsic integration** to describe a game in which learning content is bound to the game’s central mechanics and goals rather than placed beside an otherwise unrelated game. In their *Zombie Division* studies with children aged 7–11, children learned more from the intrinsically integrated version under fixed play time and voluntarily played it much longer than the comparison version.[1][2]

Cutting and Iacovides later ran a preregistered experiment with 210 participants. Their intrinsically integrated version produced greater learning, but the effect was not explained by higher reported motivation or lower cognitive load. Their interpretation was attentional: players attend to information required by the game and disregard information that is irrelevant to winning, so educational content benefits when it becomes the information gameplay demands.[3]

This is crucial for *Little Acres*. A farm theme surrounding a detached arithmetic prompt does not make the arithmetic relevant to the player’s action. The prompt may mention crates, but the player is still solving a school question and operating a generic interface. The mathematically relevant information must control the visible farm system.

## 2.2 Has it replicated?

The evidence is encouraging, but mixed.

### Positive evidence

- **Habgood & Ainsworth (2011):** two studies of *Zombie Division* found stronger learning in the intrinsic version and much greater voluntary play.[1][2]
- **Cutting & Iacovides (2022):** a preregistered experiment with 210 participants found higher learning in the intrinsic condition and supported an attentional explanation.[3]
- **Newton’s Race research:** an intrinsically integrated Newtonian mechanics game produced significant learning, with gameplay logs increasingly reflecting scientifically correct configurations.[4] A later classroom case study combining the game with discussion, generalisation and transfer work found substantial pre/post improvement, although the sample was small.[5]

### Counterevidence and boundary conditions

Nidd and Muldner compared intrinsic and extrinsic versions of a Battleship-style complex-number game with 58 participants. Motivation was similar, but the extrinsic version produced significantly greater learning.[6] This is a serious counterexample. “Put the content in the mechanic” is not enough: the mechanic must also make the relevant structure perceptually clear, offer efficient practice, and avoid adding interaction difficulty that obscures the concept.

The Newton’s Race work also found that unaided transfer was mainly limited to situations resembling the game. The authors recommended embedding the game in wider instructional activity to support generalisation.[4] A later small classroom implementation that added debriefing and transfer tasks reported better transfer, supporting the idea that even a strong mechanic may need explicit representational bridging.[5]

### Defensible conclusion

Intrinsic integration should be treated as a **design hypothesis with repeated support, not a law**. It is most likely to work when:

1. the game goal and learning goal coincide;
2. the child must perceive and act on the target mathematical relationship to progress;
3. the physical interaction makes that relationship clearer rather than adding irrelevant motor difficulty;
4. feedback exposes the mathematical consequences of the action;
5. later activities bridge from the game representation to pictorial, verbal and symbolic forms.

## 2.3 Where should the learning content live?

Several frameworks help answer this.

The Learning Mechanics–Game Mechanics model maps pedagogical activities to game actions.[7] Constructive-alignment approaches require coherence between learning objectives, learning mechanics, game mechanics and assessment.[8] The CRESST game-play model makes the strong claim that the learning domain should be a core mechanic: the game should not be winnable without using the target knowledge.[9]

For *Little Acres*, the following **integration-depth ladder** is a useful synthesis. This is a design taxonomy derived from those frameworks, not a previously validated universal scale.

| Depth | Description | Little Acres example | Verdict |
|---|---|---|---|
| 0. Decorative theme | Maths task is unchanged; farm art surrounds it. | “12 ÷ 3 = ?” over a barn image. | Worksheet with decoration. |
| 1. Narrative wrapper | Prompt mentions a farm context, but interaction remains generic. | Drag flat scoop icons into dashed boxes, then submit. | Current design; still school-like. |
| 2. Consequential resource | Maths affects a wider system, but solving still occurs in a panel. | Correct answers earn feed or coins. | Better motivation, still extrinsic. |
| 3. Mechanic integration | Mathematical action is the physical game action. | Divide actual feed among actual animal bowls. | Required minimum. |
| 4. World-rule integration | Mathematical relationships govern how the world behaves. | Crates have visible capacities; gates open only when a delivery physically balances. | Strong. |
| 5. Goal, failure and assessment integration | Success, failure and evidence all emerge from the same world state. | Animals begin eating only when bowls are equal; the game logs the distribution path. | Target architecture. |

Learning can also live in the **economy**, but it should not live there alone. Trading can create meaningful addition, subtraction, comparison and multiplicative reasoning when quantities and exchanges are the actual decisions. It becomes weak when coins merely reward detached exercises.

## 2.4 Concrete precedents where quantity is the mechanic

### Motion Math: fractions as physical landing

*Motion Math* asks the player to interpret a fraction and move a bouncing object so that it lands at the appropriate location on a number line. The relevant quantity is not answered in a separate box: the player controls the relationship between magnitude and position. A crossover study with 122 fourth-grade learners reported more than 15% average improvement after 20 minutes per day for five days relative to a control period.[10]

**Rebuildable pattern:**

1. present a physical object whose hidden or symbolic value determines its behaviour;
2. show a spatial continuum rather than answer choices;
3. let the player guide the object to the corresponding location;
4. express success by the object landing and the world continuing;
5. adjust difficulty through landmark density, representation and motion rather than through a quiz shell.

**What to steal:** quantity-to-space mapping, direct manipulation and automatic world resolution.

**Caution:** the study demonstrates learning from the product, not that this exact mechanic alone caused the outcome.

### Slice Fractions: equivalence and partitioning as physics

Official descriptions of *Slice Fractions* state that the player slices ice and manipulates lava to clear a mammoth’s path through more than 140 physics puzzles, teaching fraction concepts without words.[11][12] A typical puzzle requires the player to create equal pieces and use the resulting physical pieces to alter the path. The world itself reveals whether the partition works.

**Rebuildable pattern:**

1. construct an obstacle from a whole quantity;
2. permit cuts or partitions only through meaningful gestures;
3. let gravity and collision expose whether parts are equal or sufficient;
4. resolve the puzzle when the path becomes physically traversable;
5. avoid a separate “What fraction is this?” step until a later bridging activity.

A UQAM team reported learning and transfer from the game, but the most accessible descriptions of the study are institutional and developer accounts rather than a fully retrievable peer-reviewed paper; the claim should therefore be treated more cautiously than the Motion Math study.[13]

### DragonBox Numbers: numbers as characters with physical properties

DragonBox describes the Nooms as manipulatives representing numbers 1–10, inspired by Cuisenaire and Montessori rods. The app emphasises manipulating the characters, sounds and transformations to build flexible number sense rather than memorising isolated facts.[14]

Secondary descriptions and observable gameplay show Nooms combining and splitting so that addition and subtraction are actions applied to quantity-bearing objects. The official documentation supports the high-level design, but the detailed interaction account is partly observational rather than a peer-reviewed teardown.

**Rebuildable pattern:** give each quantity a persistent physical identity—height, weight, capacity or length—and make composition and decomposition visible transformations rather than textual operations.

### Number Pieces: arrays and regrouping as direct manipulation

The Math Learning Center’s *Number Pieces* is an open-ended virtual manipulative rather than a game. It lets learners join and break groups of ten and build arrays to explore multiplication and division.[15] It proves that arrays and grouping can be directly manipulated without a prompt or submit button.

**What it lacks:** world purpose, authored challenge, emotional response and meaningful success state. It is a useful mathematical substrate, not a complete game design.

## 2.5 Equal groups, sharing, arrays and number bonds without prompts

The literature contains examples of manipulatives and related integrated mechanics, but this review did **not** find robust published evidence for one commercial primary-maths game that has independently validated all four target structures as entirely prompt-free, no-submit world mechanics. That is an open opportunity for *Little Acres*.

The following mechanics are defensible design proposals grounded in the preceding evidence.

### Equal groups: feed scoops into trough sections

- The animal pen contains several physically identical trough sections.
- A feed pile is represented by countable 3D scoops or compact bundles.
- Each trough section has a visible capacity, such as three scoop-shaped depressions.
- The child carries or pours feed into the sections.
- Scoops settle into visible slots; a trough with too many visibly overfills, while one with too few remains visibly incomplete.
- When every used section is equal and the source pile is empty, the animals approach and eat.
- No text question is necessary after onboarding; the arrangement itself is the answer.

The learning model records group size, number of groups, order of distribution, revisions and whether the child counted one-by-one or used bundles.

### Grouping division: pack crates by capacity

- The player has a visible heap of eggs, apples or feed sacks.
- Each crate physically accommodates a set number.
- Full crates can be closed; partially filled crates cannot yet latch.
- Each closed crate moves to the delivery cart.
- The number of filled crates emerges as an observable world outcome.
- A later visitor order can show the symbolic relation, but not necessarily during initial reasoning.

### Sharing division: distribute fairly among animals

- Each animal has its own bowl and remains present in the 3D world.
- The child may distribute one item at a time, drag bundles, or use an accessible tap-to-send alternative.
- Bowl fill levels and animal gaze make inequality legible without moral pressure.
- Ringing the feed bell is the natural commitment action.
- If bowls differ, animals look between bowls or one bowl tilts under the extra weight; no animal becomes distressed or blames the child.

### Arrays: planting beds, egg trays and visitor seating

- A planting bed or egg tray has a snapping grid but no dashed worksheet boxes.
- The child drags a corner or places rows of items, changing two dimensions.
- Physical row and column markers appear on the bed edge.
- A complete rectangle can be watered, harvested or loaded.
- Rotating the array preserves quantity and supports commutativity.
- Splitting the bed exposes distributive structure.

### Number bonds: fill a container to a target capacity

- Feed sacks, water measures or produce baskets have persistent sizes.
- The child combines quantities to fill a visible capacity exactly.
- The container’s level, weight or lid position provides continuous state feedback.
- Different decompositions remain valid and are celebrated as alternate arrangements, not ranked as “the one correct method.”

## 2.6 Binding recommendation

For every Little Acres learning task, apply this test:

> **If the mathematical representation were removed, could a player still succeed by using generic game skill or by following decorative cues?**

If yes, the task is not intrinsically integrated enough. The mathematical relationship must govern the physical affordance, the world consequence, or both.

---

# 3. Removing the submit button

## 3.1 What embedded assessment provides

Evidence-centred design begins with three linked questions: what claim is being made about the learner, what observable evidence would support that claim, and what task will elicit that evidence.[16] Stealth assessment applies this logic to normal gameplay, using actions and outcomes to update a learner model without interrupting play with a conventional test.[17]

In *Physics Playground*, stealth estimates of physics understanding correlated with an external physics test, demonstrating that in-game process data can produce valid evidence when the game and evidence model are deliberately designed together.[18] However, this validity was achieved through a carefully authored evidence model and external validation; telemetry does not become valid assessment merely because it is plentiful.

## 3.2 Why continuous live correctness is not the answer

Removing the submit button can fail if the interface continuously exposes correctness. A child may wiggle objects until the system lights up, learning the interface’s acceptance boundary rather than reasoning about the mathematics.

Risks include:

- brute-force search through configurations;
- no clear record of the child’s intended answer;
- premature success cues that reveal the solution;
- excessive undoing that erases useful evidence;
- motor errors being mistaken for misconceptions;
- less reflection because no commitment is required;
- a learner model trained on noisy exploratory states.

The solution is not to return to a generic Submit button. It is to separate **manipulation**, **commitment**, and **resolution** inside the fiction of the world.

## 3.3 The natural-commitment pattern

A strong Little Acres task should use this sequence:

1. **Manipulate:** the child moves actual farm objects and receives local physical feedback.
2. **Stabilise:** the arrangement remains unchanged briefly or reaches a physically stable condition.
3. **Commit:** the child performs a world action whose meaning is obvious—closes a lid, rings a bell, turns a tap, opens a gate, gives the parcel to a visitor.
4. **Resolve:** the world carries out the consequences.
5. **Recover or continue:** if the arrangement is not workable, the world explains the problem and returns control without punishment.

This preserves a clear intentional response for the learner model. The commitment should not be labelled “Check,” “Submit,” or “Done.” Its purpose must be part of the chore.

Examples:

| Chore | Natural commitment | World resolution |
|---|---|---|
| Share feed | Ring the feeding bell | Animals approach bowls; equality becomes visible. |
| Pack eggs | Close each crate and pull cart lever | Full crates latch and roll onto cart. |
| Water beds | Turn on the pump | Water travels through channels and reveals coverage. |
| Open to visitors | Open the farm gate | The queued group enters if capacity and tickets match. |
| Trade produce | Hand over the basket or tap the till bell | Customer accepts, asks for adjustment, or gives change. |
| Build an array | Turn on the sprinkler or harvesting machine | Rows are processed visibly. |

## 3.4 Capturing evidence without marking every move

For each attempt, store at least:

```ts
interface EmbeddedAttemptEvidence {
  taskId: string;
  templateVersion: string;
  targetConcepts: string[];
  initialState: CompactWorldState;
  actionEvents: ActionEvent[];
  firstStableState?: CompactWorldState;
  firstCommitState: CompactWorldState;
  finalState: CompactWorldState;
  commitmentType: string;
  revisionsBeforeCommit: number;
  revisionsAfterFeedback: number;
  undoCount: number;
  hintEvents: HintEvent[];
  representationChanges: string[];
  activeManipulationMs: number;
  idleMs: number;
  accessibilityMode: string;
  outcome: "success" | "recoverable_mismatch" | "abandoned";
}
```

Do not treat every intermediate pointer position as an answer. The most diagnostically useful evidence is generally:

- the first stable arrangement;
- the first natural commitment;
- the sequence of meaningful quantity operations;
- the response to a neutral consequence;
- whether the child transfers after the representation changes.

## 3.5 Mitigating brute-force fiddling

Use the following patterns:

### Do

- delay global success feedback until natural commitment;
- provide local physical feedback that explains state but does not reveal the target;
- record the first stable and first committed configurations;
- require a meaningful complete arrangement rather than accepting objects one at a time as “correct”;
- vary surface appearance and object order so fixed motor routines do not solve the task;
- occasionally ask for the same concept through a different world mechanic or symbolic bridge;
- distinguish exploratory actions from repeated, rapid acceptance-boundary probing;
- use derived evidence from action sequence, not just final correctness.

### Do not

- charge coins for undo;
- destroy scarce resources after an error;
- make an animal suffer while the child experiments;
- lock the child into an irreversible wrong state;
- reveal “warmer/colder” correctness for every pixel of movement;
- celebrate the moment a partial arrangement happens to pass through a correct state.

“Cost of undo” is common puzzle-design advice, but it is inappropriate as a default here. For young and anxious learners, exploration must remain safe. Commitment can be psychologically meaningful without being punitive.

## 3.6 How commercial puzzles signal success without marking

Commercial puzzle games commonly use a combination of:

- a previously blocked route becoming traversable;
- a machine starting;
- an object reaching a physical destination;
- a character continuing its journey;
- a camera reframe that reveals the consequence;
- a short musical cadence;
- a change of world state that cannot be mistaken for a green tick pasted over the puzzle.

The important design property is **causal closure**: the player sees the chain from their action to the solved state. For Little Acres, the animals eating evenly, the crate lid closing, or the visitor group passing through the gate is stronger than text saying “Correct!”

---
# 4. Game feel and “juice” — concrete, defensible defaults

## 4.1 What the evidence actually supports

The game-feel literature is much stronger on **relationships** than on universal constants. It consistently supports responsiveness, coherent audiovisual feedback, clear causality, and feedback whose intensity matches the event. It does not establish that one easing curve or particle count is correct for every game.

A large preregistered CHI study by Kao and colleagues varied feedback qualities across 1,699 participants. Feedback that was **success-dependent** strengthened motivational experiences, while amplified feedback unexpectedly reduced them in some conditions, possibly because it weakened players’ sense that they—not the effects—caused the result.[19] Earlier work by Hicks and colleagues likewise found that embellishment could improve appeal, but competence effects depended on the form and context of feedback.[20]

A survey of game-feel research identifies several recurring dimensions: physicality and tuning; amplification or “juicing”; and support or streamlining.[21] Work on impact feel points to coherent sound, camera response and short interruptions such as hit-stop as potentially important, although most such evidence comes from action games and should not be transferred uncritically to a children’s maths game.[22]

The practical conclusion is:

> **Premium feel is not maximal animation. It is low latency, continuous control, coherent physical response, and carefully scaled feedback that makes the player’s agency legible.**

## 4.2 Responsiveness and latency budgets

Google’s RAIL guidance recommends that an interface produce a visible response within 100 ms and keep event-handling work under roughly 50 ms so the browser has time to render.[24] At 60 frames per second, each frame has about 16.7 ms. Those figures are useful outer limits, not invitations to consume the whole budget.

For *Little Acres*:

- pointer-down should produce visible pickup feedback on the next rendered frame whenever possible;
- a dragged object should follow every frame rather than through a delayed CSS transition;
- the initial event handler should avoid synchronous generation, network work, asset decoding, or learner-model inference;
- expensive logging should be buffered and committed after the interaction;
- audio should be preloaded and scheduled from the same interaction event as the visual response.

A 60 fps ceiling is appropriate. Do not add 120 fps assumptions to the architecture. On weak devices, stable 30 fps is preferable to oscillation between 30 and 60, but the interaction layer should still sample pointer input promptly and visually interpolate smoothly.

## 4.3 Drag-and-drop feel on touch

### Pickup

A premium pickup communicates three things immediately: **selection, ownership and lift**.

Recommended prototype sequence:

1. On pointer-down, capture the pointer immediately.
2. Within one frame, scale the object to 1.04–1.08× and raise it above neighbours.
3. Add a small shadow or blob-shadow change rather than an expensive real-time shadow.
4. Move the object’s visual centre 12–20 CSS px above the finger on touch devices so it remains visible.
5. Preserve the original grab point horizontally; do not teleport the object’s centre under the finger.

The exact scale and offset are prototype hypotheses. Research on touch interaction supports the existence of finger occlusion and age-related differences in children’s tapping and dragging, but it does not prescribe a universal 16 px offset.[30][31]

### Movement

- Use `setPointerCapture()` so the drag continues if the pointer leaves the object.
- Track in screen space and convert into the relevant 3D plane through raycasting.
- Apply only very light smoothing; excessive interpolation creates a “rubber band” feeling and harms accuracy.
- Use a small movement threshold before classifying a press as a drag so keyboard-like activation and taps remain available.
- Keep the logical object position and its rendered easing separate: the learner model should log meaningful placements, not every display interpolation frame.

### Soft targets

The visible target can remain mathematically precise while the **acceptance region** is forgiving. WCAG 2.2 uses 44×44 CSS px as its target-size criterion, while Android guidance recommends approximately 48 dp and spacing between targets.[26][27] The project’s 48 px floor is therefore sensible.

For drops:

- expand the invisible acceptance region beyond the visible receptacle;
- make the expansion larger for small children and coarse pointers;
- prefer nearest-valid-slot selection when targets are unambiguous;
- never allow overlapping invisible hit regions to make the accepted destination unpredictable;
- expose the same destination through keyboard focus and a tap-select/tap-place alternative.

A useful prototype starting point is visible bounds plus 10–16 CSS px on each side. This is a **playtest value**, not a published threshold.

### Snap and settle

A successful drop should feel like the object becomes part of the world rather than merely changing coordinates.

Recommended sequence:

1. On release, resolve the intended destination.
2. Snap over 140–220 ms using an ease-out curve.
3. Let the object overshoot by no more than about 2–3% of its travel or scale, then settle.
4. Trigger the contact sound at the visible point of impact, not at pointer-up.
5. Update neighbouring objects or capacity indicators as part of the same event.

For CSS, `cubic-bezier(0.2, 0.8, 0.2, 1)` is a good non-bouncy ease-out starting point. For a tiny overshoot, use two keyframes rather than an unconstrained spring. In Three.js, a critically damped or lightly underdamped scripted spring is appropriate if its maximum duration is capped.

These values are implementation hypotheses. The evidence supports timely, coherent response, but not this exact curve.

### Rejection feedback

A rejected placement should explain the physical mismatch without shaming the child.

Good patterns:

- the object gently bumps the rim and returns;
- an overfull crate raises its lid but cannot latch;
- two objects visibly compete for one slot;
- the target briefly outlines the valid capacity;
- a short neutral “wooden knock” replaces a buzzer.

Avoid repeated shaking, red flashes, harsh buzzers and text such as “Wrong”. In reduced-motion mode, replace positional wobble with a static outline, small colour-independent icon, and spoken or textual explanation.

## 4.4 What makes an interaction feel premium

The following checklist is more useful than “add particles”:

1. **Immediate acknowledgment:** every press, drag, key action or switch change produces a visible state change.
2. **Continuity:** objects never jump between coordinate systems or lose the pointer.
3. **Weight consistency:** feed scoops, eggs and crates each have a recognisable motion and sound character.
4. **Contact clarity:** the visual impact and sound occur together.
5. **Forgiving acquisition:** touch targets and drop regions exceed the art bounds.
6. **Precise resolution:** once accepted, objects align perfectly and do not remain a few pixels off.
7. **State legibility:** capacity, equality and remaining quantity are visible without reading prose.
8. **Layered feedback:** object motion, target response, animal response and sound all communicate the same event.
9. **Restraint:** large celebration is reserved for meaningful completion, not every scoop.
10. **Repetition control:** sounds and motions vary subtly without becoming random.
11. **Interruption safety:** a lost pointer, orientation change or tab switch cannot corrupt the task.
12. **Accessibility equivalence:** keyboard, reduced-motion and non-drag routes retain satisfying acknowledgement.
13. **Stable performance:** quality gracefully degrades before frame rate collapses.
14. **No false affordances:** anything that looks draggable either is draggable or clearly behaves otherwise.
15. **No modal rupture:** the world remains spatially and narratively continuous with the chore.

## 4.5 CSS, Web Animations and Three.js on weak hardware

Web performance guidance recommends animating compositor-friendly properties such as `transform` and `opacity` and avoiding repeated layout-triggering properties.[25] That applies to DOM overlays, labels and accessible controls.

Use CSS or Web Animations API for:

- prompt-chip entrances;
- button and focus feedback;
- opacity and transform transitions;
- captions and lightweight status indicators;
- reduced-motion substitutions.

Use Three.js scripted tweening for:

- object pickup and settling;
- animal gaze and short reactions;
- camera reframes;
- capacity changes;
- world-state completion sequences.

Avoid:

- large blurred translucent panels over a continuously rendered 3D world;
- multiple full-screen post-processing passes;
- dynamic shadows on every movable object;
- unbounded particle emitters;
- allocating new geometries, materials or audio nodes during every interaction;
- reading layout and then writing layout repeatedly in the same frame;
- high device-pixel ratios on weak tablets;
- physics simulation merely to produce a predictable 200 ms settle.

### Physics engine or scripted physics?

For the core arithmetic interactions, scripted or constrained physics is preferable.

Reasons:

- deterministic outcomes improve assessment validity;
- scripted slots make equality and capacity legible;
- low-end hardware cost is predictable;
- keyboard and screen-reader alternatives can map to the same state machine;
- replay and debugging are simpler;
- objects cannot accidentally tunnel, jitter or settle ambiguously.

Use actual physics only where physical experimentation is the mathematical mechanic—such as balancing quantities or cutting and dropping pieces—and even then constrain it tightly. A fake ballistic arc, short spring and authored settle usually provide better game feel than a full rigid-body stack.

## 4.6 Sound design

Browser audio should use ordinary Web Audio nodes that work on the target deployment. `AudioWorklet` generally requires a secure context, so it must not be a required part of the plain-HTTP school-LAN build.[29][50]

### Rules

- Unlock audio through the first deliberate user gesture.
- Predecode short effects where memory allows.
- Schedule sound from the same event as the visual impact.
- Give each material family a small set of samples: soft feed, wood crate, ceramic bowl, metal gate, water, animal response.
- Vary sample selection and very slightly vary pitch or playback rate to avoid machine-gun repetition.
- Rate-limit dense repeated events so ten fast scoops do not create an intolerable wall of sound.
- Reserve musical stingers for natural completion.
- Duck music and ambient sound beneath narration rather than raising narration until it becomes harsh.
- Let silence carry reasoning; not every hover or animation needs audio.
- Provide separate controls for voice, effects and music, with captions and visual equivalents.

A same-frame audiovisual trigger is a stronger engineering target than a universal millisecond synchrony number. Laboratory estimates of audiovisual simultaneity vary by stimulus and task; one widely cited study found an asymmetric integration window, not a single application threshold.[41] Therefore, target the same event timestamp and test on real devices rather than claiming that 20 ms is a universal perceptual boundary.

---

# 5. Resolving the cognitive-load versus juice tension

## 5.1 A defensible rule

The line is not “motion versus no motion.” It is:

> **Feedback belongs when it is contingent on the learner’s action, locally attached to the affected object, and informative about the mathematical or physical state. Motion becomes suspect when it is unrelated, spatially competing, semantically redundant, or timed so that it diverts attention from the relationship being reasoned about.**

This rule synthesises intrinsic-integration evidence, multimedia-learning research, seductive-details research and recent feedback studies.[3][19][32]

Ask four questions of every effect:

1. **Causal:** Did this effect occur because of the child’s action?
2. **Informational:** Does it reveal quantity, capacity, equality, grouping, transformation or consequence?
3. **Local:** Is it attached to the object or region the child should inspect?
4. **Proportionate:** Is its intensity no greater than needed to make the event legible?

An effect that fails all four tests is decoration. An effect that passes them is part of the interaction language.

## 5.2 Seductive details do not justify a sterile interface

The seductive-details literature finds that interesting but irrelevant additions can impair learning, although effect sizes and boundary conditions vary. A 2020 meta-analysis found a reliable detrimental effect across multimedia learning studies.[32] A newer meta-analysis reported a smaller overall effect, illustrating that the magnitude is contested and context-dependent.[33]

Neither result means that all visual appeal is harmful. The relevant distinction is between:

- **coherent representational feedback** — the scoop lands, the bowl fills, the row becomes complete;
- **decorative accompaniment** — butterflies cross the counting region, fireworks obscure quantities, unrelated animals perform during a comparison.

The first can reduce cognitive work by externalising state. The second adds selection and inhibition demands.

## 5.3 A phase-based motion policy

The current blanket “no motion while reasoning” rule should be replaced with a **motion-by-phase policy**.

| Phase | Permitted motion | Restricted motion |
|---|---|---|
| Orientation | One brief camera or gaze cue; demonstration only on request or first encounter. | Looping highlights, bouncing targets, simultaneous character performances. |
| Manipulation | Direct object tracking, local target reaction, settling, fill-level change, animal gaze, physically meaningful transformation. | Confetti, camera shake, unrelated ambient crossings, repeated pulsing. |
| Deliberation pause | Subtle breathing or idle motion outside the focal region; static quantity state. | Moving the quantities being compared, animated hints before requested. |
| Commitment | Clear one-off action: latch, bell, gate, delivery handover. | A separate UI submit animation. |
| Resolution | Short causal chain and richer audiovisual closure. | Long reward ceremony that delays the next meaningful choice. |
| Explanation/recovery | Slow, controllable transformation showing the relationship. | Decorative motion or simultaneous narration and competing animation. |

Learner-controlled animation can improve learning when the learner controls the pace and can inspect relevant states.[34] Therefore, explanatory transformations should be pauseable, replayable and stepwise rather than automatic spectacles.

## 5.4 Does action-linked versus ambient motion hold up?

There is not yet a clean body of studies that directly randomises “action-contingent juice” against “ambient juice” in primary mathematics games. The distinction is therefore partly theoretical synthesis.

It is nevertheless supported indirectly by:

- intrinsic-integration research showing that attention follows information needed for the game task;[3]
- seductive-details evidence showing costs from irrelevant additions;[32][33]
- the CHI feedback study showing advantages for success-dependent feedback and possible costs from indiscriminate amplification;[19]
- interface guidance favouring short, precise animation tied to an action’s outcome.[23]

Thus the distinction is strong enough to guide design, but should remain an explicit playtest hypothesis for the target population.

## 5.5 SEN, ADHD, autism, dyscalculia and anxiety

Evidence specific to “juice” in educational games for each profile is limited and heterogeneous. It would be unsafe to claim one optimal motion level for all children with a diagnostic label.

Research on ADHD and visual distraction indicates that irrelevant distractors can create disproportionate costs for some children, but results depend on task and individual characteristics.[35][36] Autism research likewise does not justify a universal low-stimulation mode; sensory preferences vary greatly. Dyscalculia primarily concerns numerical learning rather than a standard visual-motion profile. Maths anxiety can increase threat monitoring and working-memory interference, making punitive or time-pressured feedback particularly risky.[47]

Therefore:

- use a calm universal default;
- make action feedback predictable rather than surprising;
- keep the focal quantity visually stable between actions;
- offer reduced motion without removing state information;
- offer reduced sound, music-off and voice-off independently;
- pause or suppress ambient activity near active maths objects;
- never infer a diagnosis from interaction telemetry;
- permit permanent supports rather than always fading them;
- expose settings to child and adult rather than hiding all adaptation;
- validate variants by mathematical outcome, completion, distress indicators and preference—not engagement alone.

### Reduced motion must preserve feel

Reduced motion should not mean “nothing responds.” Replace displacement and scale effects with:

- immediate outline or surface-state change;
- small opacity transition;
- sound or haptic-equivalent visual cue;
- instant snapping with a short static contact highlight;
- animal expression or pose change without camera movement;
- stepwise explanation under user control.

The goal is to remove vestibular or distracting motion while preserving agency and causal clarity, consistent with WCAG guidance on animation from interactions and users’ reduced-motion preferences.[26][28]

---
# 6. Teardowns: products that solve parts of the problem well

These teardowns distinguish **documented fact** from **design inference**. “What to steal” means a transferable principle, not copying assets, characters, wording or proprietary level designs.

## 6.1 Motion Math

### Documented mechanic

In the original fractions game, a fraction or related representation appears on a bouncing star. The player tilts the device to land it at the corresponding point on a number line. The mathematical magnitude controls a spatial action rather than being answered through a multiple-choice panel. A controlled crossover study with 122 fourth-grade learners reported more than 15% average improvement following five 20-minute sessions.[10]

### Moment-to-moment feel

- The object remains in motion, so the child predicts and adjusts rather than merely selects.
- The number line is a world surface and the landing is the commitment.
- Success is expressed by a physically successful landing and continued play.
- Difficulty can change through fraction form, landmark spacing and number-line range.

### Feedback layers

1. continuous positional movement;
2. relationship between the star and spatial magnitude;
3. landing response;
4. progression into the next challenge.

### Failure

A miss is a physical landing error rather than an evaluation screen. The player immediately sees direction and distance of error. That creates useful information without requiring a red cross.

### What *Little Acres* should steal

- Bind a quantity to continuous world behaviour.
- Use distance, capacity, balance or fit as self-explaining feedback.
- Let the final physical event serve as commitment.
- Preserve an external transfer check, because success with a spatial mapping is not automatically symbolic mastery.

### Limit

This is one mechanic for one domain. Its published effectiveness does not establish that motion itself caused the learning or that the design generalises to all arithmetic.

## 6.2 Slice Fractions

### Documented mechanic

The player slices ice and manipulates lava in wordless physics puzzles to help a mammoth move through the world. Official descriptions explicitly frame the puzzles as teaching fraction concepts through manipulation rather than text questions.[11][12]

### Design inference from observable play

- Partitioning determines the physical size and behaviour of pieces.
- Gravity and collision expose whether a partition is useful.
- The mammoth’s route supplies purpose without interrupting the puzzle with a marking screen.
- Wordless onboarding reduces reading demand but relies heavily on spatial legibility.

### Feedback layers

1. the cut appears exactly where the gesture was made;
2. the resulting pieces visibly separate;
3. gravity tests the partition;
4. the route changes;
5. the character advances.

### Failure

An unhelpful cut creates an unhelpful world state. This is informative, but an unrestricted irreversible cut could be stressful if undo were limited. The lesson for *Little Acres* is to preserve consequence while making reset and undo safe.

### What to steal

- Make the mathematical transformation visible and consequential.
- Avoid prose where physical affordances can teach the rule.
- Use character progress as causal closure, not as a token reward.
- Keep an instant replay/reset route.

### Limit

Public claims of learning outcomes are less independently documented than the Motion Math evidence. Treat effectiveness claims cautiously.[13]

## 6.3 DragonBox Numbers

### Documented mechanic

DragonBox Numbers represents numbers 1–10 as “Nooms,” quantity characters inspired by Cuisenaire and Montessori rods. Official materials describe four activities designed to develop number sense through play with these representations.[14]

### Design inference

Nooms give quantity a stable identity. Their length, appearance and sounds let a child compose and decompose number without first translating everything into abstract notation. The representation is memorable because it behaves as a toy, yet it retains a consistent numerical rule.

### Feedback layers

- quantity character changes when combined or split;
- length and sound reinforce magnitude;
- transformations happen directly to the representation;
- symbolic notation can be introduced after physical meaning exists.

### Failure

The open manipulative quality supports experimentation. This is well suited to anxious learners because many actions are discoveries rather than formally marked answers.

### What to steal

- Create a reusable visual/physical grammar for quantity.
- Give bundles and units consistent size, motion and sound.
- Let children discover composition and decomposition through reversible action.
- Reuse the same representation across chores so knowledge transfers between contexts.

### Limit

A memorable character representation can become its own code. *Little Acres* must test transfer to arrays, number lines, spoken relationships and symbols rather than assuming Noom-like fluency generalises.

## 6.4 Number Pieces

### Documented mechanic

The Math Learning Center’s free Number Pieces app lets learners represent multi-digit numbers, join and break apart groups, and arrange pieces into arrays for multiplication and division.[15]

### Moment-to-moment interaction

The child drags pieces on an open workspace, joins or separates them, annotates and rearranges. It is closer to a flexible digital manipulative than a game.

### Strength

The representation directly exposes base-ten structure, area and grouping. It demonstrates that the mathematical substrate can exist without a sequence of question cards.

### Weakness

There is little intrinsic purpose, character response, authored pacing or causal closure. The learner or teacher must supply the goal.

### What to steal

- Use reusable unit, bundle, row and array components.
- Preserve the ability to break apart and recompose.
- Allow multiple strategies rather than forcing one drag sequence.
- Add a farm consequence around the manipulative rather than putting the manipulative inside a worksheet modal.

## 6.5 DragonBox Algebra

### Documented premise

DragonBox Algebra represents algebraic manipulation through cards and game rules, with the goal of isolating the box. Official product descriptions emphasise discovery of algebraic rules through play before conventional notation is foregrounded.[46]

### Design inference

The strongest move is not visual theming; it is **progressive formalisation**. Actions first make sense in the game’s own concrete rule system. Conventional symbols are then revealed as another representation of operations the player already understands.

### Feedback and failure

Illegal transformations are constrained by the rule system, while valid transformations produce immediate visual changes. This reduces arbitrary error messages: the interface makes the operation’s legality visible.

### What to steal

- Introduce symbols as labels for understood world transformations.
- Keep rules internally consistent across levels.
- Use constraint-based interaction to prevent meaningless actions without telling the child they are wrong.
- Fade representational support gradually and verify transfer outside the game grammar.

### Limit

The product is often cited as proof that children “learn algebra,” but competence inside its representational system is not identical to broad formal algebra achievement. *Little Acres* should avoid the same overclaim.

## 6.6 Pok Pok

### Documented design practice

Pok Pok describes its digital toys as open-ended, child-led play without levels, winning or losing. Official studio material emphasises simple, handcrafted interactions, minimal language, and letting children decide what happens.[42]

### Moment-to-moment feel

- Objects respond immediately and consistently.
- There is no full-screen instruction layer explaining every possibility.
- The child learns by touching, observing and recombining.
- Sound and animation are gentle and materially specific rather than reward-heavy.
- Scenes feel populated but do not constantly demand attention.

### Onboarding

Affordances are revealed through direct response and sparse prompting. The child is trusted to explore.

### Failure

There is generally no formal failure state. This lowers threat but also means there is no built-in educational assessment comparable to *Little Acres*.

### What to steal

- Trust the object to teach its interaction.
- Make exploratory actions safe and interesting.
- Use restrained, handcrafted sound and motion.
- Keep adults’ explanatory text out of the child’s immediate play surface.
- Let an animal chore be playable before every nuance is verbalised.

### Limit

Open-ended toy design does not solve curriculum sequencing, diagnostic inference or transfer. *Little Acres* needs more structured commitments than Pok Pok while preserving its sense of agency.

## 6.7 Sago Mini

### Documented design practice

Sago Mini describes many of its products as open-ended play without time limits, levels or rigid rules, aimed at young children. Official descriptions emphasise character reaction, imaginative scenes and child-directed exploration.[43]

### Design inference

The characters function as responsive play partners. Small interactions often receive immediate facial, physical and audio responses, making the world feel attentive to the child. The interaction vocabulary remains simple enough for young children to infer.

### Feedback layers

- direct object response;
- character anticipation or gaze;
- short reaction animation;
- sound matched to material and emotion;
- scene-level consequence.

### Failure

Most actions produce a playful consequence rather than a wrong state. The child is not repeatedly evaluated.

### What to steal

- Let Little Acres’ named animals remain present during the maths action.
- Use gaze and anticipation to show where an item is going.
- Give each animal a small repertoire of readable, nonjudgemental responses.
- Keep reactions short enough not to interrupt repeated quantity operations.

### Limit

Character reaction can become distracting or emotionally coercive. Animals should express curiosity, readiness and satisfaction—not disappointment, hunger guilt or sadness caused by mathematical errors.

## 6.8 Toca Boca

### Documented design position

Toca Boca’s public design statements emphasise play rather than competition, child agency, humour and avoiding systems that make children feel stuck or manipulated.[44]

### Design inference

Its strongest interactions often treat ordinary objects as toys: taps and drags produce immediate, exaggerated but coherent consequences. Interfaces are visually embedded in the world and avoid explaining every possibility in advance.

### Onboarding

The child discovers affordances through consistency, character gaze, object placement and consequence. Adult-facing settings remain separate from the play surface.

### What to steal

- Design chores as toys with rules, not exercises with skins.
- Use humour and surprise sparingly after meaningful actions.
- Keep the child in control of pace.
- Avoid scores, countdowns and compulsory streaks.
- Allow harmless “wrong” play without corrupting assessment; only treat natural commitments as evidence.

### Limit

Toca Boca’s open play does not provide evidence that its interaction craft improves mathematics learning. Its value here is documented design practice, not educational efficacy.

## 6.9 Khan Academy Kids and Khan Academy’s creative maths work

### Documented practice

Khan Academy Kids combines child-friendly characters, narration, interactive activities and adaptive pathways. Separately, Khan Academy’s published creative-maths design work argues for worlds in which the mathematics is visible in the environment and activity, rather than delivered only as conventional exercises.[45]

### Strengths

- clear narration and visual directions;
- multiple modalities;
- consistent characters and tone;
- broad content architecture;
- accessible conventional controls.

### Weaknesses for this brief

Many educational activities still use recognisable instructional panels and discrete response formats. It is therefore a useful benchmark for clarity and accessibility, but not the strongest model for eliminating the worksheet feel.

### What to steal

- strong multimodal instructions;
- adult trust and clarity;
- predictable accessibility patterns;
- short, well-scaffolded first encounters;
- separation of learning progression from punitive failure.

### What not to steal

Do not interpret polished panels and character narration as intrinsic integration. *Little Acres* should use them as fallback support, not as the main play architecture.

## 6.10 Comparative summary

| Product | Best lesson | Evidence status | Main limitation |
|---|---|---|---|
| Motion Math | Map quantity directly to a physical control problem. | Controlled learning study. | Narrow domain; mechanic-specific transfer. |
| Slice Fractions | Let physical transformation and consequence express correctness. | Product documentation; outcome claims less independently accessible. | Physics can obscure the target if not constrained. |
| DragonBox Numbers | Give quantities stable, manipulable identities. | Documented product practice. | Risk of fluency in a proprietary representation only. |
| Number Pieces | Arrays, grouping and regrouping can be direct-manipulation primitives. | Authoritative manipulative tool. | Not intrinsically motivating by itself. |
| DragonBox Algebra | Progress from intuitive transformations to symbols. | Documented practice; broader claims require caution. | Game-rule mastery may not equal formal transfer. |
| Pok Pok | Trust exploration and use restrained, material response. | Studio documentation and observation. | No curriculum or assessment architecture. |
| Sago Mini | Characters make every action feel socially acknowledged. | Studio documentation and observation. | Reactions could distract or pressure. |
| Toca Boca | Build a toy-like world, not a reward loop. | Studio design position and observation. | Not evidence of maths learning. |
| Khan Academy Kids | Clarity, multimodality and accessible onboarding. | Established educational product; varied activity evidence. | Often retains recognisable lesson-panel structure. |

---

# 7. Voice and tone

## 7.1 The voice should belong to the farm, not to a polite teacher

The current phrases—“Help me,” “Want a hand?”, “No thanks”—are not offensive, but they position the system as an adult instructor politely administering work. The better voice is **situational, concise and worldly**: the gate needs three groups, the crate is nearly full, the hens are ready, or the cart is uneven.

The game should usually state:

- what is happening;
- what the object can do;
- what changed;
- what the player might inspect next.

It should avoid repeatedly judging intelligence, effort, goodness or speed.

## 7.2 Praise and intrinsic motivation

A large meta-analysis found that expected tangible rewards can undermine intrinsic motivation, with stronger negative effects in children, while positive verbal feedback can support competence under some conditions.[38] This does not imply that frequent generic praise is harmless. Person praise can encourage fixed interpretations of ability and avoidance of challenge; longitudinal work has linked person praise with more entity-like beliefs and challenge avoidance.[40]

Use acknowledgement that is:

- specific to the action or observed strategy;
- proportionate;
- optional and varied;
- less frequent than ordinary world feedback;
- free of claims about innate ability.

Avoid:

- “You’re so clever!”
- “Perfect!” after every action;
- “Good boy/girl.”
- “I knew you could do it.”
- reward inflation for routine placements;
- praise that implies compliance is the goal.

Prefer:

- “Three in every crate.”
- “You found another way.”
- “The rows match.”
- “That used every last scoop.”
- “The gate’s balanced now.”

These phrases name the mathematical consequence without sounding like a marking rubric.

## 7.3 Copy rules

1. One idea per sentence.
2. Put the quantity beside the relevant object, not only in narration.
3. Use concrete verbs: fill, split, line up, trade, carry, pour, close.
4. Avoid school verbs where possible: answer, calculate, submit, correct.
5. Do not infantilise vocabulary; simplify syntax, not respect.
6. Do not make animals plead, suffer or express disappointment about errors.
7. Use first-person character speech sparingly; world labels are often clearer.
8. Let a child replay narration and reveal text, rather than forcing both simultaneously.
9. Use neutral recovery language that points to state.
10. Make opt-out wording direct, not apologetic.

## 7.4 Before-and-after farm copy

| Current/worksheet-like | Recommended in-world copy | Why |
|---|---|---|
| “Here are 12 scoops. Put 3 into each crate. How many crates can you fill?” | **“Three scoops fit in a crate.”** Place `12` beside the feed pile and `3` on each crate capacity. | The world carries the quantities; text states the rule only. |
| “Crates packed” | **Latch the crate** / accessible control: **“Close full crate”** | Natural commitment rather than submission. |
| “All shared out” | **Ring the feed bell** | World action with a clear consequence. |
| “Help me” | **“The hens’ bowls are empty.”** | Situation, not an adult request for compliance. |
| “Put one back” | **“That crate is overfull.”** | Names state without issuing a correction. |
| “Try again” | **“The lid still won’t close.”** | Invites inspection through physical consequence. |
| “That’s wrong” | **“Two bowls have more.”** | Identifies the relevant relationship. |
| “Correct!” | **“Every bowl matches.”** | Describes success rather than marks it. |
| “Great job!” | **“You used every scoop.”** | Specific informational acknowledgement. |
| “You’re amazing at division!” | **“You made four equal groups.”** | Avoids person praise and names the concept. |
| “Want a hand?” | **“Show a smaller pile?”** | Offers a concrete support. |
| “Hint” | **“Show the crate spaces”** | Explains exactly what support changes. |
| “No thanks” | **“Keep going”** | Child-centred and direct. |
| “Leave it for now” | **“Back to the farm”** | No implication of failure. |
| “You made a mistake” | **“One egg has nowhere to go.”** | Keeps the mismatch in the world. |
| “Finish the question” | **“The visitors are waiting at the gate.”** | Maintains narrative purpose without pressure. |
| “You took too long” | Do not display. | Speed is evidence for the model, not a judgement. |
| “Level complete” | **“Morning feed is done.”** | Closes a farm event, not a worksheet level. |

### Tone warning

“World voice” can still become coercive if it implies an animal is hungry because the child stopped playing. On returning after an absence, the farm should be fine. Chores can be waiting, but no animal should be harmed, sad or deprived by missed sessions.

---
# 8. Failure, error and maths anxiety

## 8.1 Separate three different moments

A strong system distinguishes:

1. **Action feedback:** what just moved, filled, joined or failed to fit.
2. **Commitment feedback:** whether the completed world state achieves the chore’s purpose.
3. **Instructional feedback:** what relationship to inspect or what representation to try next.

Conflating these moments creates either constant live marking or a late, opaque “wrong” message. *Little Acres* should give immediate physical feedback for each action, evaluate the arrangement at natural commitment, and provide an explanation only when it is useful.

## 8.2 Immediate versus delayed feedback

Evidence does not support one universal timing rule. Immediate feedback is often valuable for young novices and low-prior-knowledge learners because it prevents an erroneous rule from being practised. In a study with second-grade children, immediate feedback was particularly effective for learners with lower prior knowledge.[37]

However, highly explicit verification after every response can also reduce persistence and strategy variation. Merrick and Fyfe found that feedback format affected not only accuracy but subsequent exploration: verification cues could narrow strategy use, whereas less evaluative computer interaction sometimes supported persistence.[48]

The practical rule is:

- **immediately expose physical state and impossible actions;**
- **delay global correctness until natural commitment;**
- **give targeted explanation after a meaningful mismatch, not after every exploratory move.**

## 8.3 Error flagging versus error correction

A red cross only says that the learner model and child disagree. It does not teach.

Corrective feedback is stronger when it answers one of these questions:

- What part of the state does not meet the rule?
- What mathematical relationship should be inspected?
- What transformation would reveal that relationship?
- Which prior representation might make it clearer?

A recent study of adaptive fraction feedback with 288 fourth-grade learners found that corrective-only feedback could reduce motivation, while adaptive explanatory feedback reduced anxiety; knowledge advantages were not unambiguously established.[39] This supports explanatory, responsive feedback but warns against claiming a guaranteed learning effect.

## 8.4 A four-level recovery ladder

### Level 0 — consequence only

The world calmly reveals the mismatch:

- a lid does not latch;
- one bowl remains fuller;
- an egg remains outside the carton;
- the cart tips toward the heavier side;
- a row has a gap.

No speech is required.

### Level 1 — attentional cue

After a pause or repeated commitment:

- outline the two quantities that differ;
- briefly expose capacity slots;
- move an animal’s gaze between unmatched bowls;
- reduce irrelevant background motion;
- narrate a short state description: “This bowl has two more.”

### Level 2 — controllable representation

Offer a concrete transformation:

- spread a pile into countable units;
- align bowls on a baseline;
- turn grouped objects into an array;
- show a number line beneath a trade;
- reveal one-to-one pairing.

The child should trigger and control this support.

### Level 3 — worked micro-example

Temporarily demonstrate a smaller structurally identical case, then return to the original task. Do not complete the child’s actual arrangement unless they explicitly request that level of help.

This ladder keeps the first response inside play and reserves direct instruction for persistent uncertainty.

## 8.5 Productive failure: useful but bounded

Productive-failure research shows that attempting a complex problem before instruction can improve later conceptual learning under carefully designed conditions.[49] Much of that evidence involves older learners, structured classroom support and carefully selected problems. It does not justify leaving a five-year-old confused in an opaque interface.

For *Little Acres*, “productive failure” should mean:

- a safe, reversible attempt;
- enough structure to perceive the consequence;
- short time before support becomes available;
- no public comparison, timer or loss;
- a later explanation that connects the attempt to the general rule.

It should not mean withholding all feedback or making the child repeat a failed task until compliance.

## 8.6 Maths anxiety

A meta-analysis of game-based mathematics interventions found only a small and statistically fragile reduction in maths anxiety overall; digital games alone showed negligible effects, while collaborative and longer interventions appeared more promising.[47] Therefore, a farm theme and friendly animation cannot be assumed to treat anxiety.

Design can nevertheless avoid adding threat:

- no countdown by default;
- no speed rank displayed to the child;
- no red “wrong” screen;
- no loss of possessions, animals or progress;
- no forced public comparison;
- no disappointed characters;
- immediate exit and return;
- support framed as another tool, not remediation;
- quiet start and predictable consequences;
- progress described through concepts explored, not deficits accumulated.

If the learner repeatedly hesitates, abandons, or uses support, the game may offer a lower-demand representation. It must not label the child anxious, dyscalculic or low ability.

## 8.7 Preserving diagnostic evidence without explicit marking

A no-submit architecture can yield richer evidence than a single answer if events are structured.

Record:

- task and representation identifiers;
- source quantity, group count/capacity, target relation and permissible strategies;
- first action latency;
- first stable arrangement;
- first natural commitment;
- final arrangement;
- order and size of moves;
- whether distribution was round-robin, sequential or bundled;
- overfill/underfill patterns;
- reversals and undo;
- time viewing specific relationships;
- hint level and response to support;
- use of alternative controls;
- successful transfer to another representation.

Do not log raw pointer paths indefinitely. Convert interaction into meaningful domain events locally and retain only the minimum necessary history.

### Example diagnostic distinctions

| Observation | Possible explanations | Follow-up probe |
|---|---|---|
| Child fills one crate completely before starting the next and leaves a remainder. | Correct grouping strategy; weak anticipation of divisibility; ordinary exploration. | Same totals with a different crate capacity; ask through array form. |
| Child alternates one item per animal but stops before source is empty. | Understands equal sharing but loses count or working-memory state. | Make remaining quantity more visible; reduce motor demands. |
| Child repeatedly probes target boundaries rapidly. | Guessing, poor target visibility, or motor difficulty. | Enlarge targets and offer tap-to-place before inferring misconception. |
| Child makes equal groups but gives the count of items in each group when the task outcome needs number of groups. | Quotitive/partitive interpretation confusion. | Switch from crates to named animal recipients and compare outcomes. |
| Correct in 3D world but incorrect symbolically. | Representation-bound knowledge or symbol-reading barrier. | Pictorial bridge, narrated symbol mapping, then delayed symbolic retest. |

The system should maintain competing hypotheses rather than assigning a misconception from one episode.

---

# 9. Binding design principles for the project style guide

1. **The farm object is the maths object.** Do not replace a present 3D animal, crate, bowl or gate with a generic card unless the alternate representation is itself the learning purpose. *Evidence:* intrinsic integration and attentional account.[1][3]

2. **A chore is not a story wrapper for a question.** Progress must require acting on the target mathematical relationship in the world. *Evidence:* intrinsic-integration frameworks and counterevidence showing superficial integration is insufficient.[6][7][9]

3. **Every task declares its mathematical construct separately from its interface demands.** This allows alternate controls without lowering the mathematical ceiling. *Evidence:* evidence-centred design and accessibility validity.[16][17]

4. **Use natural commitment, not a generic Submit button.** The child closes, rings, opens, pours or hands over; the engine records that event as the committed state. *Evidence:* embedded-assessment principles; implementation synthesis.[16][18]

5. **Exploration remains reversible and nonpunitive.** Undo never consumes currency, harms animals or destroys progress. *Evidence:* anxiety and motivation research; ethical requirement.[38][47]

6. **Immediate feedback describes the action; commitment feedback evaluates the complete state.** Do not continuously reveal global correctness during manipulation. *Evidence:* feedback-timing research and assessment validity.[37][48]

7. **Feedback must be causal, informational, local and proportionate.** Effects that fail those tests are removed from the reasoning space. *Evidence:* intrinsic integration, seductive details and feedback-quality research.[3][19][32]

8. **Action-linked motion is permitted during reasoning.** Objects may lift, follow, settle, fill and transform; unrelated ambient motion near the focal region pauses. *Evidence:* synthesis of coherent feedback and distraction research.[19][32][35]

9. **Resolution may be richer than manipulation, but it stays brief.** Celebration must show the consequence of the solution and return control promptly. *Evidence:* success-dependent feedback and agency.[19]

10. **Responsiveness outranks spectacle.** No particle system compensates for delayed pickup, lost drags or ambiguous snapping. *Evidence:* RAIL and game-feel literature.[21][24]

11. **Touch art and touch geometry are separate.** Keep a minimum 48 px interactive region and expand drop acceptance invisibly when needed. *Evidence:* Android and WCAG guidance plus child touch research.[26][27][30]

12. **Every drag interaction has a keyboard and tap-select/tap-place equivalent.** The alternate route changes input demand, not the mathematics. *Evidence:* accessibility requirement and construct validity.[26]

13. **Reduced motion preserves agency.** Replace displacement with immediate state, outline, opacity, pose and sound changes rather than stripping all response. *Evidence:* WCAG motion guidance.[26][28]

14. **Use scripted physicality by default.** A maths object should settle deterministically into a mathematically legible state; use a physics engine only when physics is the target mechanic. *Evidence:* assessment validity and performance rationale; prototype rule.

15. **The first feedback layer is material.** Wood, feed, water, ceramic and metal should each look and sound consistent. *Evidence:* game-feel and impact coherence.[21][22]

16. **Never use red, sound or motion alone to communicate mismatch.** State must be understandable through more than one channel. *Evidence:* WCAG and inclusive-design requirement.[26]

17. **Praise the relationship or strategy, not the child’s identity.** Prefer “Every row matches” over “You’re clever.” *Evidence:* motivation and praise research.[38][40]

18. **Animals are companions, not emotional leverage.** They may notice, wait and enjoy outcomes; they do not suffer because of errors, absences or ended sessions. *Evidence:* ethical design requirement; anxiety rationale.

19. **Hints change the representation or expose state.** A hint should not merely repeat the prompt more loudly. *Evidence:* explanatory-feedback research.[39]

20. **Symbols arrive as bridges, not interruptions.** After a world action is understood, briefly map it to an array, equation, number line or spoken relationship. *Evidence:* transfer limits in intrinsically integrated games.[4][5]

21. **The learner model never equates motor difficulty with mathematical difficulty.** Before inferring a misconception, vary target size, input route or language demand. *Evidence:* child touch variability and evidence-centred validity.[17][30]

22. **No hidden variable-ratio rewards, streak pressure or time-debt.** Return is invited through meaningful farm possibilities, not fear of loss. *Evidence:* motivation research and project ethics.[38]

23. **Quality tiers reduce effects before reducing input fidelity.** Disable post-processing, shadows and particles before compromising pointer tracking or legibility. *Evidence:* web-performance guidance.[24][25]

24. **All numeric feel constants are versioned hypotheses.** Store them in one configuration, test by device and learner group, and change them from evidence rather than folklore. *Evidence:* limits of current game-feel literature.

25. **In-game fluency is not proof of learning.** Verify with delayed, differently represented transfer tasks. *Evidence:* transfer limitations and the project’s validation framework.[4][5]

---
# 10. Implementation specification: concrete starting constants

The table below intentionally labels every value. **Evidence/standard** means the number comes from authoritative guidance or a measured engineering constraint. **Prototype hypothesis** means it is a practical initial value to tune through playtesting and device profiling.

| Area | Constant / rule | Initial value | Status | Source or rationale | Reduced-motion / low-end behaviour |
|---|---|---:|---|---|---|
| Touch | Minimum interactive target | **48×48 CSS px** | Project floor supported by guidance | Android recommends 48 dp; WCAG 2.2 uses 44×44 CSS px.[26][27] | Unchanged. |
| Touch | Minimum gap between adjacent primary targets | **8 CSS px** | Documented practice | Android accessibility guidance recommends spacing around touch targets.[27] | Unchanged. |
| Input | Visible acknowledgement after pointer/key activation | **≤100 ms**, aim for next frame | Evidence/engineering target | RAIL response guidance.[24] | Unchanged. |
| Input | Synchronous event-handler work | **<50 ms**, aim <8 ms | Evidence/engineering target | RAIL leaves rendering time within the response budget.[24] | Unchanged. |
| Rendering | Frame budget at 60 fps | **16.7 ms** | Physical/engineering constraint | Web animation guidance.[25] | Effects quality scales down first. |
| Rendering | Acceptable degraded mode | **stable 30 fps** rather than unstable 30–60 | Prototype policy | Consistency and input legibility matter more than nominal peak. | Auto quality tier. |
| Drag | Drag-start movement slop | **6–10 CSS px; default 8** | Prototype hypothesis | Prevents accidental drags while remaining responsive; tune by age/device. | Unchanged. |
| Drag | Touch visual offset above finger | **12–20 px; default 16** | Prototype hypothesis | Mitigates finger occlusion; no universal published constant.[30][31] | Unchanged. |
| Drag | Pickup scale | **1.04–1.08×; default 1.06×** | Prototype hypothesis | Visible ownership without large quantity distortion. | Replace scale with outline/elevation state if preferred. |
| Drag | Pickup transition | **60–90 ms; default 70 ms** | Prototype hypothesis | Fast enough to feel immediate; does not delay tracking. | Instant or 50 ms opacity/outline. |
| Drag | Pointer-follow smoothing | **0–35 ms equivalent; default 0 for precision objects** | Prototype hypothesis | Smoothing can make touch feel heavy; use only to reduce noisy rays. | Unchanged. |
| Drop | Invisible soft-hit expansion | **10–16 px each side; default 12** | Prototype hypothesis | Forgiving target while preserving visual size; validate overlapping zones. | Unchanged. |
| Drop | Snap duration | **140–220 ms; default 180 ms** | Prototype hypothesis | Short causal settle; not a scientific threshold. | 0–100 ms, no overshoot. |
| Drop | Snap curve | **`cubic-bezier(0.2,0.8,0.2,1)`** | Prototype hypothesis | Fast ease-out with clear arrival and no prolonged bounce. | Same or instant. |
| Drop | Maximum overshoot | **2–3%; default 2%** | Prototype hypothesis | Conveys settle without changing perceived quantity/position. | 0%. |
| Rejection | Bump/rebound duration | **120–180 ms; default 150 ms** | Prototype hypothesis | Brief physical mismatch, not punitive shake. | Static outline/state cue for 300–500 ms. |
| Rejection | Rebound distance | **4–8 px; default 6 px** | Prototype hypothesis | Legible but small enough not to become spectacle. | 0 px. |
| Commitment | Stable-arrangement telemetry threshold | **350 ms** | Prototype hypothesis | Distinguishes transitory movement from an inspectable state; not automatic correctness. | Unchanged. |
| Commitment | Undo grace after natural commit | **800–1,200 ms; default 1,000 ms** | Prototype hypothesis | Allows accidental commitments to be reversed without making commitment meaningless. | Unchanged. |
| Resolution | Ordinary chore closure | **450–750 ms; default 600 ms** | Prototype hypothesis | Enough for causal closure without reward ceremony. | **150–350 ms**, pose/state change only. |
| Resolution | Major milestone closure | **1.0–1.8 s**, skippable | Prototype hypothesis | Reserved for new area/animal, not routine arithmetic. | **≤600 ms**, no camera sweep. |
| Camera | Camera movement during manipulation | **0** except user-controlled | Binding design rule | Protects spatial stability and touch accuracy. | 0. |
| Camera | Resolution reframe | **≤4° rotation or ≤4% framing shift**, 300–500 ms | Prototype hypothesis | Small reveal of consequence; avoid disorientation. | Disabled or instant cut. |
| Shake | Screen/camera shake during reasoning | **0 px** | Binding design rule | Not mathematically informative and may harm accessibility. | 0. |
| Shake | Rare resolution impact | **0–2 px, ≤120 ms, single impulse** | Prototype hypothesis | Only for a heavy gate/cart event; never required for information. | 0. |
| Particles | Routine placement burst | **0–6 particles** | Prototype hypothesis | Material crumbs/drops only when informative. | 0–2 or none. |
| Particles | Chore completion burst | **8–16 particles; default 12** | Prototype hypothesis | Restrained closure; no full-screen confetti. | 0–4 or none. |
| Particles | Global active-particle cap | **48** | Prototype performance budget | Starting budget for low-end devices; profile rather than universalise. | 16 or disabled. |
| Animation | Simultaneously moving focal objects | **≤12 during reasoning** | Prototype cognitive/performance budget | Avoids visual competition and excessive updates. | ≤6 or instant state. |
| Ambient | Motion suppression radius around focal task | **screen-space region covering task + ~15% margin** | Prototype policy | Keep unrelated movement away from comparison region. | Pause nearly all nonessential ambient motion. |
| Ambient | Idle-loop frequency near task | **no more than once per 6–10 s per character** | Prototype hypothesis | Prevents repeated attention capture. | Static pose or very slow nontranslational loop. |
| Audio | SFX scheduling | **same interaction/impact event** | Evidence-based engineering principle | AV windows vary; causal synchrony is more defensible than a fixed perceptual threshold.[41] | Unchanged. |
| Audio | Variants per repeated material action | **3–5 samples** | Prototype hypothesis | Reduces repetition fatigue without random sonic identity. | Same, with volume adjustable. |
| Audio | Playback-rate variation | **±2–3%** | Prototype hypothesis | Subtle variation; large variation makes quantity/material inconsistent. | Same or disabled. |
| Audio | Repeated-event cooldown | **80–120 ms; default 100 ms** | Prototype hypothesis | Prevents dense scoop actions from summing into noise. | 120–180 ms. |
| Audio | Routine SFX duration | **40–250 ms** | Prototype hypothesis | Short material transients avoid masking narration. | Same. |
| Audio | Narration ducking | **about −6 dB**, 50 ms attack, 200 ms release | Prototype hypothesis | Preserves speech intelligibility without abrupt silence. | User-adjustable; captions always available. |
| Audio | Required browser API | **ordinary Web Audio graph; no required AudioWorklet** | Platform constraint | AudioWorklet normally requires secure context, incompatible with required plain-HTTP deployment.[29][50] | Same. |
| DOM animation | Permitted properties | **transform, opacity** | Documented performance practice | Avoid layout/paint churn.[25] | Prefer opacity/state changes. |
| Three.js | Device pixel ratio cap | **1.5 default; 1.0 low tier; 2.0 high tier** | Prototype performance budget | Large GPU-fill saving on cheap tablets; profile visual quality. | Low tier selected automatically if needed. |
| Three.js | Dynamic shadow strategy | **one 1024² map maximum; blob shadows for movable task objects** | Prototype performance budget | Predictable cost and clarity; not a universal limit. | Disable shadow map; retain static/blob contact cues. |
| Three.js | Chore-scene draw-call target | **≤75**, warn at 100 | Prototype performance budget | Starting point for weak integrated GPUs; verify with device tests. | Merge/instance objects; disable decorative layers. |
| Three.js | Whole-farm draw-call target | **≤120 visible**, warn at 160 | Prototype performance budget | Starting point, not a published hardware guarantee. | Lower LOD and ambient population. |
| Three.js | Geometry/material allocation during drag | **zero per frame** | Engineering rule | Avoid garbage collection and stutter. | Unchanged. |
| Accessibility | Text contrast | **≥4.5:1** | Hard requirement / WCAG AA | Project constraint and WCAG.[26] | Unchanged. |
| Accessibility | Non-text UI contrast | **≥3:1** | Hard requirement / WCAG | Project constraint and WCAG.[26] | Unchanged. |
| Accessibility | Flashing | **none** | Hard requirement | Project constraint; also avoids seizure risk. | Unchanged. |
| Accessibility | Keyboard focus indication | **persistent visible ring, ≥2 CSS px plus contrast separation** | Implementation default | Must remain distinguishable over 3D and DOM backgrounds. | Unchanged. |
| Accessibility | Narrated instruction replay | **always available, no auto-repeat loop** | Design rule | Supports language access without repeated interruption. | Unchanged. |
| Accessibility | Timeout | **none by default** | Ethical/accessibility rule | Speed can be measured privately without limiting the child. | Unchanged. |
| Telemetry | Raw pointer-path retention | **none after event summarisation** | Privacy rule | Store domain events, not high-volume behavioural traces. | Unchanged. |
| Telemetry | First committed state | **always retained in learner event** | Assessment rule | Preserves diagnostic commitment even after revisions. | Unchanged. |

## 10.1 Suggested easing implementation

For ordinary DOM and deterministic Three.js movement:

```ts
export const FEEL = {
  pickupMs: 70,
  snapMs: 180,
  rejectMs: 150,
  resolveMs: 600,
  pickupScale: 1.06,
  dropHitExpansionPx: 12,
  touchLiftPx: 16,
  dragSlopPx: 8,
  easeOut: [0.2, 0.8, 0.2, 1] as const,
};
```

For a short overshoot, use explicit phases rather than an endlessly oscillating spring:

```ts
const settleKeyframes = [
  { t: 0.00, position: releasePosition, scale: 1.06 },
  { t: 0.82, position: destination,     scale: 0.98 },
  { t: 1.00, position: destination,     scale: 1.00 },
];
```

In reduced-motion mode, jump directly to `destination`, retain the contact sound if enabled, and show a 300 ms static target-state change.

## 10.2 Quality tiers

Use measured frame time rather than user-agent guessing.

### Tier A — standard

- DPR 1.5;
- limited dynamic shadow map;
- ordinary ambient characters;
- completion particles;
- full material audio variation.

### Tier B — reduced GPU

- DPR 1.0;
- blob shadows only;
- lower animal animation rate outside focal scene;
- half particle count;
- no post-processing;
- simplified water and transparency.

### Tier C — accessibility/minimal motion

- immediate or short fades instead of positional effects;
- no camera motion or shake;
- no particles;
- static ambient scene during chores;
- all causal state changes preserved;
- audio independently configurable.

Do not reduce target size, pointer sampling, state legibility or mathematical representation quality in lower tiers.

---
# 11. Prioritised recommendations

Impact and effort are relative to the current architecture. **Structural redesign** changes the interaction or evidence architecture. **Polish pass** improves an existing structure without changing its educational model.

| Rank | Recommendation | Type | Impact | Effort | Why it comes here |
|---:|---|---|---|---|---|
| 1 | Replace the full-screen chore modal with an **in-world chore mode** that keeps the relevant animal, pen, crate or gate visible and interactive. | Structural redesign | Very high | High | This removes the largest source of worksheet identity and enables intrinsic integration. |
| 2 | Build a reusable **quantity-object system**: units, bundles, capacities, rows, arrays, containers, balances and source piles, all sharing a common mathematical state model. | Structural redesign | Very high | High | It creates the substrate for equal groups, division, arrays and number bonds across many chores. |
| 3 | Replace generic Submit with **natural commitment components**: latch, bell, gate, pour, handover and delivery dispatch. Log first commitment and revisions. | Structural redesign | Very high | Medium | It preserves assessment while removing explicit marking. |
| 4 | Keep the actual 3D animals present and add a restrained **attention-and-response layer**: gaze, anticipation, approach, eating, resting and short completion reactions. | Structural redesign / polish | High | Medium | Restores the game’s relational fantasy and makes consequences readable. |
| 5 | Implement a shared **interaction feel controller** using central constants, pointer capture, soft targets, deterministic snapping, material sounds and reduced-motion substitutions. | Polish pass with architectural support | High | Medium | Benefits every activity and makes play feel coherent. |
| 6 | Rewrite task copy so quantities live in labels, capacities and objects while prose gives only the rule or situation. Remove “correct,” “wrong,” “submit,” and generic praise. | Polish pass | High | Low | Cheap, visible improvement; also lowers reading and teacher-tone burden. |
| 7 | Add **world-state failure and recovery ladders**: physical mismatch, attentional cue, representation change, smaller worked example. | Structural redesign | High | Medium | Essential for anxiety, diagnosis and no-submit play. |
| 8 | Add **tap-select/tap-place and keyboard routes** to the same task state machine before expanding content. | Structural redesign | High | Medium | Prevents drag mechanics from becoming the hidden construct and protects accessibility. |
| 9 | Introduce **short representation bridges** after selected chores: world state → array/picture → equation, then delayed transfer probes. | Structural redesign | High | Medium | Prevents children becoming proficient only in the farm representation. |
| 10 | Build a small **material sound palette** with 3–5 variants per repeated action, voice/music/SFX controls and same-event scheduling. | Polish pass | Medium | Low–medium | High perceived quality per unit effort; must remain restrained. |
| 11 | Add measured **quality tiers** for low-end hardware, beginning with DPR, shadows, particles and ambient animation. | Structural performance work | Medium–high | Medium | Smooth interaction is more important than visual richness for reach. |
| 12 | Create an **effect audit overlay** showing action source, feedback layers, frame time and reduced-motion equivalent for each interaction. | Development tooling | Medium | Medium | Makes the style guide enforceable and speeds iteration. |
| 13 | Run comparative playtests of modal versus in-world prototypes with children, including SEN participants, measuring comprehension, transfer, distress, voluntary continuation and interaction errors. | Validation | Very high | Medium–high | The exact feel and cognitive-load balance cannot be settled from literature alone. |
| 14 | Only after the structural changes, add authored ambient detail, milestone scenes and farm personality. | Polish pass | Medium | Medium | Prevents expensive decoration from being built on the wrong interaction model. |

## 11.1 The first production slice

Do not migrate every minigame at once. Build one complete vertical slice:

### Chore: pack feed into equal-capacity crates

- actual 3D feed pile and crates beside the pen;
- no full-screen panel;
- capacity marked through visible scoop-shaped spaces and optional spoken rule;
- drag, keyboard and tap-place controls;
- deterministic snap and settle;
- crate latch as commitment;
- neutral overfill and underfill states;
- sheep or goats watch and approach after completion;
- short array/equation bridge on selected encounters;
- full learner-event capture;
- reduced-motion and low-GPU modes;
- offline operation on target Chromebook and Android tablet.

This slice should be tested before converting sharing, arrays and trading. It will reveal whether the custom engine’s foundational interaction language is viable.

## 11.2 Suggested prototype comparisons

Run within-child or matched prototype tests where practical:

1. **Current modal versus in-world task.** Measure comprehension, completion, transfer, voluntary replay and self-reported school-like feeling.
2. **Action-linked motion versus static manipulation.** Keep all else identical; compare errors, time, recall and preference.
3. **Natural commit versus explicit button.** Compare first-state diagnostic quality, revisions and brute-force behaviour.
4. **Quiet versus standard feedback.** Include reduced-motion and low-sound variants; measure preference and performance rather than assuming diagnosis-based settings.
5. **World-only versus world-plus-symbol bridge.** Test delayed symbolic transfer.
6. **Drag versus tap-place.** Confirm equivalent mathematical outcomes and identify motor confounds.

Do not optimise solely for session length or replay. A variant that increases play while reducing transfer or increasing compulsive repetition is not better.

---

# 12. Risks and open questions

## 12.1 Evidence gaps

### Exact feel constants

There is no authoritative body of research establishing universal pickup scales, snap durations, particle counts or pitch variation for children’s educational games. The values in this report are deliberately labelled prototype hypotheses.

### Intrinsic integration by arithmetic structure

Evidence supports intrinsic integration in several domains, but there is limited independent research specifically comparing prompt-free equal-group, sharing, array and number-bond mechanics with high-quality conventional practice.

### Action-linked versus ambient motion

The proposed distinction is well grounded in attention, coherence and feedback theory, but direct primary-maths experiments isolating these motion categories are scarce.

### SEN subgroup effects

Diagnostic labels do not specify one preferred sensory profile. Samples in game-feel and multimedia studies rarely support confident subgroup prescriptions for autism, ADHD, dyscalculia or motor impairment.

### No-submit diagnostic validity

Stealth assessment can be valid, but every Little Acres evidence model still requires external validation. A beautiful event log is not automatically a measure of mathematical understanding.

## 12.2 Product risks

### The world mechanic may become harder than the maths

Raycasting, perspective, occlusion or object manipulation may increase motor and spatial demands. Mitigate with camera constraints, forgiving targets, alternate controls and crossed-variant validation.

### Physical feedback may leak the answer

Capacity slots, snapping and target reactions can turn reasoning into boundary probing. Avoid partial correctness gradients; delay global closure until commitment and test transfer away from the affordance.

### Character response may become pressure

Animals can restore warmth, but pleading, sadness or visible hunger can make errors and absences morally loaded. Use curiosity and satisfaction, never deprivation or disappointment.

### “Real game” may become excessive spectacle

Aiming at commercial polish can produce particles, camera motion, rewards and noise unrelated to the maths. Enforce the causal/informational/local/proportionate test.

### Open-ended play may weaken curriculum evidence

Toca- or Pok Pok-like freedom is valuable, but the adaptive system still needs interpretable episodes. Separate free farm play from authored evidence opportunities without making the latter feel like tests.

### Symbolic transfer may remain weak

World mechanics can become highly fluent while symbols remain unfamiliar. Plan representation bridges and delayed independent measures from the outset.

### Low-end performance may fragment the experience

Three.js effects that appear modest on a development laptop may fail on school tablets. Maintain a device lab, automated performance traces and low-tier assets.

### Audio differences across browsers

Autoplay policies, decoding, latency reporting and resumption differ. Test ChromeOS, Android Chrome, desktop Chromium and the school-LAN deployment; never make audio necessary to infer state.

### Accessibility alternatives may become second-class

A keyboard or tap-place path added late may lack the tactile quality and diagnostic richness of drag. Both routes should drive the same domain commands and receive equally satisfying feedback.

## 12.3 Questions that require playtesting

1. Does 3D in-world manipulation improve transfer or merely preference?
2. How much quantity motion can occur while children compare groups without impairing accuracy?
3. Which natural commitments feel obvious across ages 5–11?
4. Does the first committed arrangement remain a useful misconception signal when undo is easy?
5. What target expansion is needed on the cheapest tablets?
6. Do capacity affordances create conceptual insight or answer leakage?
7. Which animal reactions feel supportive rather than evaluative?
8. How often should symbolic bridges appear before they feel like lesson interruptions?
9. Do children understand the same task through drag, tap-place and keyboard routes?
10. Which effects should be permanently user-controlled rather than automatically adapted?
11. Does the quiet default retain enough charm for mainstream users?
12. What is the minimum visual fidelity at which the farm fantasy remains convincing on low-end hardware?

## 12.4 Decision threshold

The redesign should be considered successful only if it improves the subjective sense of play **without reducing**:

- conceptual accuracy;
- delayed retention;
- transfer to pictorial and symbolic tasks;
- accessibility completion rates;
- learner-model calibration;
- emotional safety;
- stable performance on target devices.

A useful release criterion for the first vertical slice is therefore not “children liked it more.” It is:

> Children recognise it as play, can explain or demonstrate the mathematical relationship outside the immediate affordance, and can complete it through more than one accessible interaction route without increased error or distress.

---
# 13. Source list

## Intrinsic integration, learning mechanics and transfer

1. Habgood, M. P. J., & Ainsworth, S. E. (2011). **Motivating children to learn effectively: Exploring the value of intrinsic integration in educational games.** *Journal of the Learning Sciences, 20*(2), 169–206. [https://doi.org/10.1080/10508406.2010.508029](https://doi.org/10.1080/10508406.2010.508029)

2. ERIC record for Habgood & Ainsworth, including abstract and indexing information. [https://eric.ed.gov/?id=EJ934166](https://eric.ed.gov/?id=EJ934166)

3. Cutting, J., & Iacovides, I. (2022). **Learning by doing: Intrinsic integration directs attention to increase learning in games.** *Proceedings of the ACM on Human-Computer Interaction.* [https://doi.org/10.1145/3549503](https://doi.org/10.1145/3549503)

4. van der Linden, A. et al. (2024). **Learning Newtonian mechanics with an intrinsically integrated educational game.** *Journal of Computer Assisted Learning, 40*(4), 1500–1510. [https://doi.org/10.1111/jcal.12966](https://doi.org/10.1111/jcal.12966)

5. van der Linden, A. et al. **Implementing an intrinsically integrated game on Newtonian mechanics in the classroom: outcomes in terms of conceptual understanding and transfer.** [https://doi.org/10.51724/ijpce.v17i2.364](https://doi.org/10.51724/ijpce.v17i2.364)

6. Nidd, G., & Muldner, K. (2019). **Investigating the intrinsic integration hypothesis for the design of game-based learning activities.** *Proceedings of the 41st Annual Meeting of the Cognitive Science Society*, 2461–2467. [Publication record](https://researchr.org/publication/NiddM19)

7. Arnab, S., Lim, T., Carvalho, M. B., et al. (2015). **Mapping learning and game mechanics for serious games analysis.** *British Journal of Educational Technology, 46*(2), 391–411. [https://doi.org/10.1111/bjet.12113](https://doi.org/10.1111/bjet.12113)

8. Biggs, J. (1996). **Enhancing teaching through constructive alignment.** *Higher Education, 32*, 347–364. [https://doi.org/10.1007/BF00138871](https://doi.org/10.1007/BF00138871)

9. Baker, E. L., & Delacruz, G. C. **The assessment of learning in games.** CRESST research report. [CRESST/UCLA publication search](https://cresst.org/publications/)

10. Riconscente, M. M. (2013). **Results from a controlled study of the iPad fractions game Motion Math.** *Games and Culture, 8*(4), 186–214. [https://doi.org/10.1177/1555412013496894](https://doi.org/10.1177/1555412013496894)

11. Ululab. **Slice Fractions — official product description.** [https://ululab.com/slice-fractions/](https://ululab.com/slice-fractions/)

12. Apple App Store / Ululab product documentation for *Slice Fractions*, describing wordless physics puzzles and content scope. [https://apps.apple.com/app/slice-fractions/id794730213](https://apps.apple.com/app/slice-fractions/id794730213)

13. Université du Québec à Montréal (2015). **UQAM researchers demonstrate effectiveness of educational video game Slice Fractions.** Institutional report; useful but not a substitute for a peer-reviewed paper. [https://salledepresse.uqam.ca/communiques-de-presse/uqam-researchers-demonstrate-effectiveness-of-educational-video-game-slice-fractions-2/](https://salledepresse.uqam.ca/communiques-de-presse/uqam-researchers-demonstrate-effectiveness-of-educational-video-game-slice-fractions-2/)

14. Kahoot!/DragonBox. **DragonBox Numbers — official product description.** [https://dragonbox.com/products/numbers](https://dragonbox.com/products/numbers)

15. The Math Learning Center. **Number Pieces.** [https://www.mathlearningcenter.org/apps/number-pieces](https://www.mathlearningcenter.org/apps/number-pieces)

## Embedded and stealth assessment

16. Mislevy, R. J., & Haertel, G. D. (2006). **Implications of evidence-centered design for educational testing.** *Educational Measurement: Issues and Practice, 25*(4), 6–20. [https://doi.org/10.1111/j.1745-3992.2006.00075.x](https://doi.org/10.1111/j.1745-3992.2006.00075.x)

17. Kim, Y. J., Almond, R. G., & Shute, V. J. (2016). **Applying evidence-centered design for the development of game-based assessments in Physics Playground.** *International Journal of Testing, 16*(2). [https://doi.org/10.1080/15305058.2015.1108322](https://doi.org/10.1080/15305058.2015.1108322)

18. Shute, V. J. et al. (2021). **Maximizing learning without sacrificing the fun: Stealth assessment, adaptivity and learning supports in educational games.** *Journal of Computer Assisted Learning.* [https://doi.org/10.1111/jcal.12473](https://doi.org/10.1111/jcal.12473)

## Game feel, feedback and interaction engineering

19. Kao, D., Ballou, N., Gerling, K., Breitsohl, H., & Deterding, S. (2024). **How does juicy game feedback motivate? Testing curiosity, competence, and effectance.** *CHI 2024.* [https://doi.org/10.1145/3613904.3642656](https://doi.org/10.1145/3613904.3642656)

20. Hicks, K., Gerling, K., Dickinson, P., & Vanden Abeele, V. (2019). **Juicy Game Design: Understanding the impact of visual embellishments on player experience.** *CHI PLAY 2019*, 185–197. [https://doi.org/10.1145/3311350.3347171](https://doi.org/10.1145/3311350.3347171)

21. Pichlmair, M., & Johansen, M. (2022). **Designing Game Feel: A Survey.** *IEEE Transactions on Games, 14*(2), 138–152. [https://doi.org/10.1109/TG.2021.3072241](https://doi.org/10.1109/TG.2021.3072241)

22. Lin, Z., Duan, H., Wen, Z. A., & Cai, W. (2022). **What features influence impact feel? A study of impact feedback in action games.** *IEEE GEM 2022.* [https://doi.org/10.1109/GEM56474.2022.10017782](https://doi.org/10.1109/GEM56474.2022.10017782)

23. Apple. **Human Interface Guidelines: Motion.** Documented platform practice, not experimental evidence. [https://developer.apple.com/design/human-interface-guidelines/motion](https://developer.apple.com/design/human-interface-guidelines/motion)

24. Google/web.dev. **RAIL: a user-centric model for performance.** [https://web.dev/articles/rail](https://web.dev/articles/rail)

25. Google/web.dev. **How to create high-performance CSS animations.** [https://web.dev/articles/animations-guide](https://web.dev/articles/animations-guide)

26. W3C. **Web Content Accessibility Guidelines (WCAG) 2.2.** [https://www.w3.org/TR/WCAG22/](https://www.w3.org/TR/WCAG22/)

27. Google. **Android accessibility: touch target size.** [https://support.google.com/accessibility/android/answer/7101858](https://support.google.com/accessibility/android/answer/7101858)

28. MDN. **`prefers-reduced-motion`.** [https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)

29. MDN. **AudioWorklet.** Note the secure-context requirement. [https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet)

30. Nacher, V., Jaen, J., Navarro, E., Catala, A., & González, P. (2015). **Touch interaction for children aged 3 to 6 years: Experimental findings and relationship to motor skills.** *International Journal of Human-Computer Studies, 74*, 54–69. [ScienceDirect record](https://www.sciencedirect.com/science/article/abs/pii/S1071581914001426)

31. Vogel, D., & Baudisch, P. (2007). **Shift: A technique for operating pen-based interfaces using touch.** *CHI 2007.* [https://doi.org/10.1145/1240624.1240727](https://doi.org/10.1145/1240624.1240727)

## Cognitive load, animation and distraction

32. Sundararajan, N., & Adesope, O. O. (2020). **Keep it coherent: A meta-analysis of the seductive details effect.** *Educational Psychology Review.* [https://doi.org/10.1007/s10648-020-09522-4](https://doi.org/10.1007/s10648-020-09522-4)

33. Cheng, C., Wu, Y., Wang, R., & Wang, Z. (2026). **Seductive Details, Cognitive Load, and Learning Outcomes: A Multi-level Meta-analysis and MASEM.** *Educational Psychology Review, 38*, article 28. [https://doi.org/10.1007/s10648-025-10099-z](https://doi.org/10.1007/s10648-025-10099-z)

34. Hasler, B. S., Kersten, B., & Sweller, J. (2007). **Learner control, cognitive load and instructional animation.** *Applied Cognitive Psychology, 21*, 713–729. [https://doi.org/10.1002/acp.1345](https://doi.org/10.1002/acp.1345)

35. Rivella, C., Bazzurro, A., Olla, V., et al. (2024). **Impact of distractors on sustained attention and inhibition in children with ADHD.** [https://doi.org/10.1177/10870547231218932](https://doi.org/10.1177/10870547231218932)

36. **Visual distraction and experience-based suppression in attention-deficit/hyperactivity disorder: A registered report.** (2026). The paper reports mixed findings and is useful chiefly as a warning against simple universal claims. [https://doi.org/10.1037/abn0001119](https://doi.org/10.1037/abn0001119)

## Feedback, motivation, anxiety and praise

37. Fyfe, E. R., & Rittle-Johnson, B. (2016). **The benefits of computer-generated feedback for mathematics problem solving.** *Journal of Experimental Child Psychology, 147*, 140–151. [https://doi.org/10.1016/j.jecp.2016.03.009](https://doi.org/10.1016/j.jecp.2016.03.009)

38. Deci, E. L., Koestner, R., & Ryan, R. M. (1999). **A meta-analytic review of experiments examining the effects of extrinsic rewards on intrinsic motivation.** *Psychological Bulletin, 125*(6), 627–668. [https://doi.org/10.1037/0033-2909.125.6.627](https://doi.org/10.1037/0033-2909.125.6.627)

39. Demedts, F., Kiili, K., Ninaus, M., et al. (2024). **The effectiveness of explanatory adaptive feedback within a digital educational game to enhance fraction understanding.** *Learning and Instruction, 94*, 101976. [https://doi.org/10.1016/j.learninstruc.2024.101976](https://doi.org/10.1016/j.learninstruc.2024.101976)

40. Pomerantz, E. M., & Kempner, S. G. (2013). **Mothers’ daily person and process praise: implications for children’s theory of intelligence and motivation.** [https://doi.org/10.1037/a0031840](https://doi.org/10.1037/a0031840)

41. van Eijk, R. L. J., Kohlrausch, A., Juola, J. F., & van de Par, S. (2009). **Temporal interval discrimination thresholds depend on perceived synchrony for audio-visual stimulus pairs.** *Journal of Experimental Psychology: Human Perception and Performance, 35*(4), 1254–1263. [https://doi.org/10.1037/a0014254](https://doi.org/10.1037/a0014254)

## Commercial and studio documentation

42. Pok Pok. **Studio philosophy and digital-toy approach.** [https://playpokpok.com/](https://playpokpok.com/)

43. Sago Mini. **Official product and play-design descriptions.** [https://sagomini.com/](https://sagomini.com/)

44. Toca Boca. **About Toca Boca / child-first play philosophy.** [https://tocaboca.com/about/](https://tocaboca.com/about/)

45. Khan Academy. **Creative mathematics and game-design work.** [https://blog.khanacademy.org/](https://blog.khanacademy.org/)

46. Kahoot!/DragonBox. **DragonBox Algebra 5+ — official product description.** [https://dragonbox.com/products/algebra-5](https://dragonbox.com/products/algebra-5)

## Additional failure and anxiety evidence

47. Dondio, P., Gusev, V., & Rocha, M. (2023). **Do games reduce maths anxiety? A meta-analysis.** *Computers & Education, 194*, 104650. [https://doi.org/10.1016/j.compedu.2022.104650](https://doi.org/10.1016/j.compedu.2022.104650)

48. Merrick, M., & Fyfe, E. R. (2024). **Right or wrong? How feedback content and source influence children’s mathematics performance and persistence.** *Journal of Experimental Child Psychology, 241*, 105865. [https://doi.org/10.1016/j.jecp.2024.105865](https://doi.org/10.1016/j.jecp.2024.105865)

49. Kapur, M. (2014). **Productive failure in learning math.** *Journal of the Learning Sciences, 23*(4), 651–677. [https://doi.org/10.1080/10508406.2013.819000](https://doi.org/10.1080/10508406.2013.819000)

50. MDN. **AudioContext.** [https://developer.mozilla.org/en-US/docs/Web/API/AudioContext](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext)

---

# Final design judgement

The current Little Acres presentation is not mainly suffering from insufficient polish. It is suffering from a mismatch between the product fantasy and the interaction architecture. The child is invited to run a farm, but when mathematics begins, the farm disappears and a lesson interface takes over.

The appropriate redesign is therefore:

> **Keep the child inside the farm. Make quantities into objects with persistent physical rules. Let the child solve chores by changing those world states. Use a natural farm action as commitment. Make feedback immediate, local and causal. Reserve richer celebration for the world consequence. Preserve safe undo, multiple input routes, reduced-motion equivalents and external transfer checks.**

Adding sound and animation to the existing modal is worth doing only as a temporary polish pass. It cannot deliver the central goal. A convincing commercial-quality result requires the structural in-world quantity and commitment systems described in this report.
