# Proovit — Vision and Roadmap

**Product direction, 7 December 2026.** Proovit is the open-source maths platform. Little Acres is its first game. Our primary market is home-educating families, initially with children aged roughly 7–9, including children who understand more when they can move and see the quantities. Schools are the secondary market, starting with small groups in Years 3–4 in England.

**The vision.** Give children a farm they want to come back to and the mathematical confidence to run it. A child can work something out with their hands, recognise the relationship, and eventually reach for it from memory. The real payoff comes when they use that idea away from the farm. Play and learning stay free for families and schools.

**The first product decision.** Make one week on the same farm worth playing before investing in another world. Start with number bonds, equal groups, multiplication and the division facts that go with them. The product earns a place in a family’s week when a child chooses to return, uses an idea later and their grown-up can see what helped. A teacher should be able to use that same evidence with a small group.

[Competitive comparison](#what-children-and-schools-can-already-choose) · [Little Acres game vision, action plan and release decisions](animal-care-game/farm-park-game-design.md) · [Current build](#3-where-things-stand) · [Longer-term platform plan](#6-the-roadmap)

**Precedence.** This document governs *direction*. It does not override the
build instructions for work in flight:

1. **This document** — vision, decisions of principle, sequencing.
2. [`animal-care-game/game-specification.md`](animal-care-game/game-specification.md) — authoritative for the current build's requirements.
3. [`animal-care-game/little_acres_six_world_roadmap.md`](animal-care-game/little_acres_six_world_roadmap.md) — authoritative for multi-world expansion.
4. [`animal-care-game/farm-park-game-design.md`](animal-care-game/farm-park-game-design.md) and [`platform-and-reach-strategy.md`](animal-care-game/platform-and-reach-strategy.md).
5. The research summaries in section 2 — rationale and detail.

Where a lower document contradicts this one, this one is wrong until it is
updated, or the lower one is. Say which, in writing, and move on.

---

## 1. The vision

### A morning on the farm

The child wants to open their farm to visitors. At the hen house there are six cartons with four places each. “How many eggs will fill them?” A child who knows can enter 24 and watch the eggs move into place. Another can fill the cartons one egg at a time, notice 4, 8, 12, and finish the very same job. A first miss gets a clear invitation to try again. After a second miss Pip can fill one carton and leave the next move to the child. Both children see what changed for the hens and can choose their next job.

Later in the week the farm shop has 24 eggs and room for four in each box. Finding six boxes uses the same relationship in reverse. A week later, six tables with four seats each at a picnic give us a better test of what travelled with the child. A grown-up should be able to say, “You worked it out with eggs on Monday. Today you could work it out with chairs.” That is the progress the game should make visible.

### What children and schools can already choose

| Product | Why someone would choose it today | What Little Acres should do with that lesson |
|---|---|---|
| Times Tables Rock Stars | Adaptive multiplication and division practice, class fluency heatmaps and Soundcheck give teachers a routine and a way to track it. [School programme](https://ttrockstars.com/schools/) · [Teacher workflow](https://intercom.help/times-tables-rock-stars/en/articles/4476305-using-the-online-version-of-ttrs-with-your-pupils) | Make a short visit useful. Let a fluent child enter an answer straight away. Give teachers a fact-level view of independent recall, inverse facts and the next teaching opportunity. |
| NumBots | Story Mode builds from recognising small quantities through addition and subtraction. Challenge Mode revisits number facts. Schools can set up pupils together. [NumBots for schools](https://numbots.com/schools/) | Give a child working on 8 + 2 the same worthwhile farm jobs as a peer working on 8 × 2. Use ten spaces in a tray to make the bond visible, then revisit it in a new job. |
| Khan Academy Kids | Families get a free early-learning programme for ages 2–8. A teacher can create a class, share a code, assign a lesson and read a class report. It is a relevant benchmark at the younger end of our audience. [Teacher tools and age range](https://www.khanacademy.org/kids/teachers) | Make the first visit possible with audio, touch and one clear invitation. Give the teacher a similarly short path from opening the game to knowing that each pupil has started. Free access is already an expectation. |
| Synthesis Tutor | The self-paced elementary maths tutor grew from a class at the experimental school on the SpaceX campus. It offers guidance in response to a learner’s work. [Origins](https://www.synthesis.com/about) · [Tutor](https://www.synthesis.com/tutor) | Make Pip’s help depend on the arrangement. If a child counts the six cartons and enters 6, Pip can highlight the four eggs *inside one carton*. The child should be able to use the hint on another example. Author and test the core hints for offline play. |
| Prodigy Math | A persistent fantasy world, pets and quests give children things to anticipate. Teachers can assign skills and read progress reports. [Prodigy Math](https://www.prodigygame.com/main-en/prodigy-math) | Give the keeper an unfinished project they care about. Let them choose a pond improvement, plan what it needs and come back to see the ducks using it. Ask what they want to come back for. |

**The first place to compete is the home-education week.** One family tablet may serve a child making ten and a sibling ready for inverse division. Each needs a farm they recognise, a job they can finish today and an invitation worth returning for. One plain-language observation for their grown-up can carry the maths into cooking, shopping or setting the table. Class administration can follow once families use the game independently.

England’s Year 4 curriculum includes multiplication and division facts up to 12 × 12. Its Multiplication Tables Check samples multiplication recall with 25 timed questions. The farm should map coverage for the adult and keep ordinary play untimed. Record access method and assistance when interpreting responses. A claim about check performance would need a separate assessment. [National curriculum](https://www.gov.uk/government/publications/national-curriculum-in-england-mathematics-programmes-of-study/national-curriculum-in-england-mathematics-programmes-of-study) · [Check framework](https://www.gov.uk/government/publications/multiplication-tables-check-validity-framework/multiplication-tables-check-validity-framework)

### Home education first, schools second

The packaged home edition now includes a one-job visit, a child-chosen stall project, verified multiplication and division coverage, and a printable family note. The home-education page opens the game directly and includes a co-op demonstration and a kitchen-table activity. The primary release decision turns on whether children choose to return, can use the maths later, and their grown-ups understand the evidence. One family field trial covers all three questions. [Game delivery milestones](animal-care-game/farm-park-game-design.md#delivery-roadmap) · [Decision rules](animal-care-game/farm-park-game-design.md#two-decisions-that-need-people)

Schools get the same farm and learning record. After the Phase 0 criteria are met, a teacher partner can pilot class setup, a weekly focus and a one-page report. A decision to expand school provision requires evidence that teachers can run it unaided and want another block. Home release proceeds on its own timetable.

### Founding commitments

Ten decisions made when the project was founded are load-bearing. They are not
preferences; they are the thing itself.

1. **Mastery over memorisation.** Understanding *why*, not drilling *what*.
   "Times tables is more than a memorisation table. It's like having a slide
   rule — there's a physical, inherent understanding of what it does, where a
   calculator is just a magic box."
2. **Not just times tables.** Full primary maths, and adults too.
3. **Architecture first, skin later.** Build the engine; theme it afterwards.
4. **Theme-neutral skins.** Whatever the learner actually cares about.
5. **No broccoli blending.** Don't trick children into learning. "A kid should
   just like broccoli, or if they don't, that's absolutely fine — there are
   lots of other vegetables with equal nutrition."
6. **SEN-first.** People who think in different ways need their own way in.
   Built for them, not bolted on.
7. **Tracked mastery.** The system knows where you are; you know where you
   are; it doesn't matter where you start.
8. **Number bonds are fundamental.** Not an afterthought.
9. **Healthy gamification.** Autonomy and mastery, not anxiety and
   leaderboards.
10. **Open source.** No school pays £102 a year for something that could be
    free.

And one commitment the founding decisions imply but the project has since
made explicit: **community ownership, never government dependency.** Government
data is context. It is not the answer, and it is not the funder.

---

## 2. What the research settled

The design rests on a set of research questions. Each one closed a question that
would otherwise have been guessed at, and the conclusions below are treated as
binding, not background. The long-form research reports behind most of these
rows are held back for now: they were written with an AI research tool and carry
no source links, so they are not published as evidence. The sourced evidence
base is [UK numeracy crisis](uk-numeracy-crisis.md) and the game's own
[decision log](../game/docs/decisions.md); the design briefs derived from the
reports are in [`game/docs/briefs/`](../game/docs/briefs/). Treat each row as a
design decision with its reasoning, not as a citation.

| Topic | What it settled |
|---|---|
| The wedge | Mastery learning (rated as an effective approach in the [EEF teaching and learning toolkit](https://educationendowmentfoundation.org.uk/education-evidence/teaching-learning-toolkit/mastery-learning)), spaced practice, gamification only where the game hinges on genuine maths, self-determination needs (autonomy, competence, relatedness), and the anxiety costs of the incumbents. |
| [UK numeracy crisis](uk-numeracy-crisis.md) | The size and shape of the problem: 8.1m working-age adults at Entry Level 2 or below; KS2 still 5 points under pre-pandemic; where the pressure actually falls. Sourced. |
| Adaptive retrieval and fact retention | A response-time-aware exponential stability scheduler; reviews at ~0.86 predicted recall; accuracy dominant, latency only scales a *successful* update. ([Brief](../game/docs/briefs/adaptive-retrieval-and-fact-retention.md)) |
| Adaptive learner discovery, lightweight hybrid | The v1 learner model: weighted Bayesian evidence accumulators, no age placement, no single "level", access difficulty treated as a competing explanation for error. ([Brief](../game/docs/briefs/adaptive-learner-discovery-lightweight-hybrid.md)) |
| Adaptive learner discovery, full hybrid | Deliberately **roadmap only**. Keep the evidence rich enough to train on later; ship none of the MIRT/BKT machinery now. ([Brief](../game/docs/briefs/adaptive-learner-discovery-full-hybrid.md)) |
| Developmental progression | A dependency graph, not an age ladder. Mastery gates and readiness signals decide what may be introduced. ([Brief](../game/docs/briefs/developmental-progression.md)) |
| Digital manipulatives and transfer | Manipulatives that transfer: action–concept alignment, large uncluttered pieces, concreteness fading, never symbol-first at first contact. ([Brief](../game/docs/briefs/digital-manipulatives-and-transfer.md)) |
| Misconceptions and corrective feedback | Name what the child was *thinking*, not that they were wrong. Errors informative and reversible. ([Brief](../game/docs/briefs/misconceptions-and-corrective-feedback.md)) |
| Motivation and session structure | Intrinsic integration (the maths **is** the work), the 10–15 minute arc, and hard bans: no timers, no streaks, no random rewards, no coercive re-engagement. ([Brief](../game/docs/briefs/motivation-and-session-structure.md)) |
| Accessibility and equitable adaptation | A floor, not a feature — and equity: the engine must never systematically under-serve slower or atypical responders, and support must not read as low ability. ([Brief](../game/docs/briefs/accessibility-and-equitable-adaptation.md)) |
| Automated item generation and QA | Constrained template generation with validity rules and automated QA before anything reaches a child. No LLM in the loop. ([Brief](../game/docs/briefs/automated-item-generation-and-qa.md)) |
| Measuring durable learning and transfer | Evidence *shape* that makes retention and transfer measurable later, on-device, with no analytics. ([Brief](../game/docs/briefs/measuring-durable-learning-and-transfer.md)) |
| [Teacher-custodied profiles](teacher-custodied-profiles.md) | How a class starts using this with **one** adult identity and no child sign-ups. |

**The research agrees with the founding decisions.** That is worth stating
plainly, because it was not guaranteed. Every founding instinct — mastery over
drill, no tricking children, SEN-first, no leaderboard anxiety, no age
placement — landed on the same side as the evidence.

**Where the research went further than the instinct:** it converted "healthy
gamification" from a vibe into a rule set (deterministic rewards, capped
grinding, no random schedules, stop-always-wins), and it replaced "the system
knows where you are" with a specific, defensible model rather than a score.

---

## 3. Where things stand

**Proovit** is the project: the platform, the principles, the website that
serves as its evolving spec.

**Little Acres** is the first game — and, right now, the entire product
surface. A web-native, installable, offline-first 3D farm park for children
roughly 7–9, with the adaptive engine invisible inside every chore, sale and
settlement. It lives in [`../game/`](../game/); its own docs are
`game/docs/{architecture,style-guide,decisions}.md`.

The playable day includes animal care, visitors, produce sales and settlement. All 13 activity types offer a question first, direct entry or hands-on work, a retry, help after a second miss and visible completion. The visitor gate opens after morning care. Local saves and the PIN-gated parent view are in place. The fact registry connects multiplication through 12 × 12 to inverse division. The first home-edition audit found that a scheduled fact can produce different quantities in the presented chore. The local release checks generated questions and resumed tasks against the credited operation and operands. Its generator audit covers every registered multiplication pair through 12 × 12 and its inverses in four chore contexts. [Seeded examples](animal-care-game/farm-park-game-design.md#delivery-roadmap) [Activity registry](../game/src/ui/minigames/index.ts) · [Fact families](../game/src/content/atoms.ts) · [Decision N-35](../game/docs/decisions.md#n-35-answering-a-chore-and-opening-the-visitor-gate)

On 7 December the production build and 1,214 automated tests passed. A browser playthrough completed all ten morning jobs, opened the gate, settled the value box and retained the reminder preference after a reload. Child-initiated return, delayed learning, real classroom use and sustained performance on the target Chromebook and Android tablet remain open questions. The current school prototype offers a local roster, seven-day focus and printable per-device group note. [School deployment and current limitations](../site/schools/index.html)


---

## 4. Alignment audit

| Founding commitment | Status | Where it lives |
|---|---|---|
| Mastery over memorisation | **Held** | Concept and strategy atoms are prerequisites of fact atoms; the scheduler cannot introduce a fact whose concepts are not secure. `game/src/content/atoms.ts`, `core/curriculum/graph.ts` |
| Not just times tables | **Partial primary coverage** | Counting, bonds, addition and subtraction, multiplication and division, money, and place value through two-digit partitioning and comparison are in the [atom registry](../game/src/content/atoms.ts). Fractions and measures remain open. |
| …and adults too | **Not started** | Deliberately out of v1. See §5.4 and Track C. |
| Architecture first, skin later | **Mostly held** | The learning core is headless and world-agnostic; the *content* still speaks farm. See gap G-1. |
| Theme-neutral skins | **Designed, unbuilt** | The six-world roadmap is the plan; Starbase is the proof. |
| No broccoli blending | **Held** | Intrinsic integration: the maths *is* the farm work. The chore is not a gate in front of the fun; it is the fun. |
| SEN-first | **Held** | Accessibility as a floor: audio on every label, large targets, reduced motion, control modes, low-stress mode; access difficulty never scored as maths failure. |
| Tracked mastery | **Held, deliberately not shown to the child** | Parent summary in plain language; growth shown to the child as world change. See §5.2. |
| Number bonds fundamental | **Held** | Their own cluster, prerequisite to the add/sub strategies. |
| Healthy gamification | **Held, and enforced** | `EthicsGuard` + string lint make the bans mechanical: no timers, streaks, random rewards, guilt or coercive re-engagement. |
| Open source, free forever | **Held** | MIT, no accounts, no ads, no analytics, no paywall. Funded value-for-value — the same model the farm runs on in fiction. |
| Community-owned, never government-dependent | **Held** | Nothing in the stack needs a grant, a contract or a server. |

---

## 5. Tensions, resolved

These are the places where two things we believe pull apart. Each is a
decision, not an oversight.

### 5.1 "Bet you can't" and a farm that never dares anyone

Proovit's outward framing is a playground dare. Little Acres never dares
anybody: it is a nurturing world for 7–9 year olds, and the research is
explicit that pressure and competition are exactly what harms this audience in
the incumbents.

**Decision:** the dare is Proovit's *outward* voice — how the platform
introduces itself to a child who is choosing, to a mate, to a teacher. It is
not a mechanic, and it never appears inside a world aimed at younger children.
When a world exists for older learners or adults, the dare is available to it
as a first-class framing. **A world's tone follows its audience; the brand
does not override the pedagogy.**

### 5.2 "You know where you are" and "no scores"

The founding vision says the learner will know where they are. The motivation
research says competence must be shown as **world change and strategy
feedback**, never as scores, and that badges must be rare and interpretable.

**Decision:** both are right, and the research wins on *form*. The child knows
where they are because the farm says so — more animals, a restored plot, a
thing they can now do that they couldn't. Never a percentage, never a level.
The explicit picture goes to the grown-up, in words. If a child-facing record
is ever added, it is a **farm journal of things done**, not a skills scorecard.

### 5.3 Value for value, twice over

The farm runs on visitors paying what a day was worth. So does the project.
This is not a metaphor bolted on afterwards; it is the same arrangement,
taught in farm terms to the child and in plain money terms to the adult.

**Decision:** value-for-value is a *principle*, not a monetisation experiment.
It must stay: free at the point of use, no locked content, no in-app purchases
on top, nothing taken automatically, and zero always a real answer.
(`game/docs/decisions.md` E-1…E-4.)

**Revised 5 Aug 2026 (E-9, E-10).** The first build asked the grown-up to set
what *they* would give us, which read as an invoice with a blank total, and
reported the child's shop spending as a share of it — quietly turning a
child's play into our income. The arrangement now separates cleanly:

- **The amount field belongs to the child.** It is pocket money the household
  may give its own child, and it never comes near us.
- **It is earned from the guests, not from turning up.** What the visitors
  actually left, measured against what a full period is worth, scaled to the
  household's figure and capped there. So it wobbles like a tip jar, and a day
  when nobody leaves anything is worth nothing.
- **Our ask carries no figure at all.** No target, no suggestion, no accrual;
  the box opens empty, sits second and smaller than the child's handover, and
  names time and talent alongside money.
- **The handover is in coins**, broken down so it can be counted across a
  kitchen table.

The website's revenue page still describes an institutional premium model that
predates all of this. Both satisfy "no child or teacher ever pays", so nothing
forces a choice yet — but one is built and the other is not, and the two should
be reconciled deliberately rather than by whichever gets built next. Recorded
as an open question on that page.

### 5.4 All ages, one farm

The vision is for every age. The build is for 7–9.

**Decision:** correct sequencing, not a retreat. Prove durable learning with
the hardest, most safety-critical audience first — a design that satisfies
SEN-first, seven-year-olds and no-anxiety constraints will bend upward far
more easily than an adult product bends down. Adult numeracy is **Track C**,
and it starts *after* the engine has been proven portable by a second world,
because that is the same proof it needs.

### 5.5 Six worlds, not infinite skins

"Skin it for Harry Potter, or EastEnders" became six deliberate worlds.

**Decision:** the six-world set is the mature product, and each must be a
different *game*, not a re-textured farm. A skin is cheap and reads as cheap;
children spot it instantly. Six covers the six broad motivations (nurturing,
exploring, collecting, constructing, discovering, comedy) and stays
maintainable. Further worlds need a real reason, per the roadmap's scope
controls.

### 5.6 Optional extras by your own key (2026-08-05)

The founding vision says free for everyone, for ever. The BYOK AI layer
(better voice, Ask Pip, spoken hints, talk back) needs a household's own API
key and, eventually, a verified-adult credential to sync it — both look like
the start of a paywall.

**Decision:** they are not. The play is free, for everyone, for ever — and
stays free. The optional extras (a better voice, a guide who answers,
answering aloud) cost a household its own API key and the effort of setting
up a verified-adult credential: time, attention and a little technical understanding,
never money to Proovit. Security comes with friction, and where children's
data is concerned that friction is the feature rather than the cost. Nothing
behind that friction is needed to learn any maths.

---

## 6. The roadmap

The [Little Acres delivery plan](animal-care-game/farm-park-game-design.md#delivery-roadmap) sets the immediate order for home release. The three tracks below describe the dependencies for expanding the platform. Classroom deployment follows the Phase 0 exit criteria.

### Track A — the product (sequential, gated)

**Phase 0 — Prove the formula with Little Acres.** *Current phase.*

The exit criteria are the six-world roadmap's, and they are not negotiable:

- [ ] children voluntarily re-enter the farm *(playtest — open)*
- [ ] the maths feels like part of the game, not a gate *(playtest — open)*
- [x] the learner model receives clean evidence *(assistance is recorded and the home-edition fact-attribution regression is covered)*
- [ ] it runs acceptably on low-end Chromebooks and Android tablets *(device — open)*
- [ ] task content generates from **world-independent** templates *(gap G-1 — deliberately sequenced last; see the G-1 row)*
- [x] core accessibility alternatives work
- [x] retention and transfer are measurable independently of in-game success

The checked items describe capabilities in the build. Whether a child can use
their preferred controls comfortably, recall a fact later, or apply it in a
different setting still needs observation. Phase numbers here start at 0.
The [six-world plan](animal-care-game/little_acres_six_world_roadmap.md)
numbers the same Little Acres and Starbase milestones 1 and 2.

#### Phase 0 delivery sequence

| Order | Work | Evidence to record and decision it supports |
|---|---|---|
| Now · G-4 | Run a full day on a low-end Chromebook and an Android tablet. Record the model, browser, graphics setting and build. Try the normal controls, zoom, a busy visitor scene and an offline relaunch into the saved farm. Exercise touch plus keyboard on a hybrid. | For each device, record whether taps or keystrokes reach their targets, whether stalls interrupt play, and whether the day resumes. Recheck any failing scene on the same hardware after tuning. Close G-4 when the day is playable on both classes. |
| Now · G-5 | Use the family field trial for the first visit and two opportunities to play again. A visit can be part of a farm day. Let the child choose whether to return or stop. Record how long a complete day takes against the intended 10–15 minutes. | Record voluntary returns, jobs chosen or set aside, help needed, and what the child thought a particular action would do for the farm. A prompted return leaves the voluntary-return question open. Use repeated friction to choose the next fix and observe that moment again. |
| After observation · G-2, G-11, G-17 | Use the notes to choose the smallest change. A child who runs out of things to do points to farm goals. A child who understands the job but repeatedly meets unsuitable maths points to progression. Defer optional AI setup research until families have a concrete need for it. | Link each selected change to an observation and a repeat visit. Keep fractions first in the planned curriculum expansion. The trial build includes repeat customer orders at the keeper’s stall and keeper-specific number-bond or times-table practice. Use observed returns to choose the next farm project. |
| At exit · G-1 | Once the playtest gates close, use the surviving content to choose between refactoring stable templates and rebuilding substantially changed tasks as shared mathematical constructs. | Generate valid tasks from the same constructs with a farm adapter and a second-world test fixture. Check solver agreement, deterministic generation and existing save/evidence compatibility. Keep context changes distinguishable from artwork changes in the evidence. [Construct design notes](animal-care-game/construct-layer-design-notes.md) |

Record the build, observations, remaining failures and decision in §7 for
each open gate. A device check and a child session can run together, but
each answers its own question. Start Starbase production when all seven
Little Acres criteria above are met and the supporting observations are recorded.

#### Local verification run, 6 December 2026

| Track | What the local run verified |
|---|---|
| Playability | On the production build, a keyboard user requested a hint, counted the second scoop, left the rabbit water job and resumed offline. The same scoop, hint and rabbit card survived. A separate 1024 × 768 Chromium touch run reloaded offline mid-count and finished the correct card. A development-browser run completed all ten care cards, counted the day’s takings and started day two with fresh cards and empty troughs. |
| Art and animation | All 4 goats, 5 rabbits, 6 hens and 3 ducks reached separate feeding places in their own habitat. Each species also reached its places with reduced motion. [Four-habitat comparison](../game/docs/art-review/feeding/four-habitats.webp) · [Goat walking and feeding](../game/docs/art-review/feeding/goat-feeding.webp) |
| Learning progression | A repeated sharing error across different contexts led from a retry to a diagnostic question and guided practice. The guided task can revisit a prerequisite and stays unscored. One clean run can trigger a stretch probe. A further clean run can bring planned transfer practice forward. The grown-up sees a message once the current curriculum is secure. |
| Verification | All 1,202 tests passed, including 24 long-run checks covering three simulated 365-day farm histories. Typechecking and the production build passed. [Implementation and verification notes](../game/docs/decisions.md#n-32-resuming-a-chore-preserves-the-keepers-work) |

The remaining external Phase 0 checks are physical Chromebook and Android play (G-4) and first and repeat child visits (G-5). Work on the home-edition milestones continues while these are being arranged.

#### Choosing where things go

The starter farm works from the first morning. A child who loves the animals can do the jobs, open the gate, count the value box and finish. A child who wants to build can choose **Stay on the farm**, open **Farm menu → Arrange the farm**, and place or move benches, picnic tables and planting. Both keep the same visitor takings for the day.

New farms start with one goat, one rabbit and one hen. The first two days invite the child back on Day 3 to build a free hutch for Pebble, their fourth animal. Later visits bring companions, sheep and donkeys. The pond gives the child a reason to save farm coins for a bigger project. Each empty home explains its residents and what it takes to welcome them.

For the next habitat expansion, offer two suitable plots beside existing paths. Show the footprint, entrance and price before the child spends any coins. Give a child who wants help a suggested plot. Before release, verify that both entrances work for keepers and visitors, the new jobs start from either plot, and the choice survives saving and reloading. Freehand path building can follow if the farm grows enough to make route design meaningful.

#### Graphics and art polish for Little Acres

Begin alongside the device checks and child playtests. Start with the goat
pen at watering time. In one scene we can judge the animal's character,
the trough's silhouette and the way the water level reads from the normal
play camera. Use the farm's warm palette, flat colours and calm movement
throughout. [Visual style guide](../game/docs/style-guide.md)

1. **Capture the current scene.** Save matching tablet and laptop views of
   the goat beside the trough, before and after watering. Watch where a
   first-time player looks, which object they approach and whether they
   notice what changed.
2. **Try one art pass.** Use the SVG & 3D Design plugin and Blender to
   explore the goat's proportions and silhouette from the play camera and
   a second angle. Refine the trough rim, water contrast and surrounding
   clutter in the existing Three.js model builders. If the Blender model
   is the better fit, keep its editable source and trial a GLB export in
   the game. Check scale, ground contact, materials and movement after
   import. [Current model builders](../game/src/world/models/)
3. **Decide what to extend.** Compare the same shots and observe another
   watering job. Can a player recognise the goat, find the trough and see
   it fill in both Full and Simple graphics? On the G-4 devices, compare
   frame times and check offline reload. For an imported asset, also record
   its download size. If the scene reads better and runs comfortably, carry
   the successful changes to the next animal, tool or landmark that players
   struggle to recognise.

**Phase 1 — Starbase: prove portability.** The engine is either a learning
platform or a farm game with swappable art, and only a second, genuinely
different world settles it. Deliberately different in tone, movement, objects
and motivation. Ships shared learner progress, cross-world task equivalence
metadata, the first cross-context transfer probes, and a world picker. To exit, follow one learner from the farm into a
space-specific task and back. Check that progress and scheduling carry across,
that the second mechanic exercises the intended relationship, and that a
change of context can be identified in the local evidence. Use child play to
judge whether running the colony feels like a different game.

**Phases 2–5 — Dragon Academy, Railway Island, Dinosaur Expedition, Monster
Hotel.** Breadth, systems play, discovery play, and comedy — in that order,
sequentially, per the six-world roadmap's scope controls.

**Gate rule:** a world begins only when the previous one has met its exit
criteria with real children. Six shallow prototypes would be worse than one
good farm.

### Track B — reach (starts when Phase 0 exits)

- **Home education first.** Release the family guide, verified coverage, device results and a co-op demonstration through the existing home-education page. Measure voluntary return and the usefulness of the family note as detailed in the game plan.
- **Schools:** teacher-custodied profiles — a class starts with *one* adult
  identity and no child sign-ups ([teacher-custodied-profiles.md](teacher-custodied-profiles.md)).
- **Curriculum alignment:** Grown-ups can browse the farm’s year-tagged number topics and print a keeper’s table-by-table observations. The individual map and group note link each available focus to specific Department for Education addition, subtraction, multiplication or division objectives. An audit of the remaining topics and evidence about MTC performance remain open.
- **Identity and sync, optional forever:** a verified-adult credential,
  encrypted progress sync and encrypted backups, built on open decentralised-identity
  libraries. Local-first stays the default and anonymous play never stops working.
  Before implementation, settle the open design questions (which credential,
  what a failed check does, what the gate costs offline) and verify the
  library version and offline-cache cost against the build selected for the pilot.
- **The parent dashboard:** a signed-in adult sees their children's
  progress, time on the farm, value-for-value balance and spending, across
  devices. The local PIN-gated parent area already carries all of this data —
  time spent and days played, the value-for-value balance and settle-up
  history, purchase history, and the secure/growing progress panel (Track A,
  Phase 0) — so the dashboard is a *view* over an existing model, not a new
  one. It integrates at the `AdultGate` seam (`src/app/shell/ports.ts`):
  the parent area already uses the PIN implementation. Track B still needs
  same-device identity binding, encrypted sync and the cross-device view.
- **Distribution.** Validate the LAN, static-host or USB delivery route the
  first school will actually use, from installation through offline relaunch.
  [Site deployment instructions](../site/README.md)

### Track C — every age (starts after Phase 1 proves portability)

Adult numeracy is the second half of the founding vision and the larger half
of the problem (8.1 million people). It needs: an adult-appropriate world
(where "bet you can't" finally belongs), content beyond primary (percentages,
proportion, rates, real bills and payslips), and an entry point that carries
no shame. It does **not** need a different engine — and proving that is
exactly what Phase 1 is for.

---

## 7. Gap register

Live list. Add to it honestly; close it with evidence.

### Open gaps in delivery order

| # | Gap | Severity | Resolution |
|---|---|---|---|
| G-4 | Real-device performance unverified on low-end Chromebooks and Android tablets. | Medium — Phase 0 exit | Direct-feedback cycle. **Buildable half closed 6 Aug 2026 (decision N-23):** effects already degraded before gameplay (tiers, fps auto-drop); now the learned drop persists in device meta so no session re-pays the probe window, and settings gained "How the farm looks" (Decide for me / Full / Simple — explicit choice wins). What remains is what only real hardware can answer: whether the low tier is enough on the actual devices. |
| G-5 | Child return and pacing are unverified. The recorded hands-on sessions found interaction faults. They do not establish voluntary return across days. | **The big one** | Record first and later visits as described in §6, including a choice to stop. |
| G-18 | The goat and trough have a watering comparison in both graphics modes. Feeding approaches and poses have also been reviewed for all four habitats. | Phase 0 polish alongside G-4 and G-5 | [Laptop watering](../game/docs/art-review/goat-pen/laptop.webp) · [Tablet watering](../game/docs/art-review/goat-pen/tablet.webp) · [Four-habitat feeding](../game/docs/art-review/feeding/four-habitats.webp). Check recognition with a child and frame times on target devices. **15 Dec 2026:** the whole game is now sculpted (N-44 to N-50). The first visit downloads about 3.0 MB, of which the models are 2.1 MB; after that it plays offline. Full graphics draws about 230,000 triangles in a busy view and Simple about 60,000 to 70,000, measured only in a software renderer, so the frame-time check on real devices matters more than before. |
| G-2 | The egg stall now offers further customer orders, alongside the duck, the shop and the plot. Whether these sustain voluntary return is still open. | Medium — hurts "voluntarily re-enter" | More expansions and milestone celebrations are content work in existing registries. Size it from playtest, not from a guess. |
| G-11 | AI extras are unproven with real households. Whether a parent will actually obtain an API key is an assumption. | Medium — sizes the whole optional-extras-by-own-key bet | Ask during the same playtest that closes G-5. |
| G-17 | The current curriculum ends at Year 4 arithmetic. Separate strategy-derivation tasks and fractions are still to be authored. | Medium · progression and content depth | N-25, N-28 and N-29 cover evidence, review load and strategy hints. N-33 covers repeated-error repair, planned transfer after independent work and the current-content message. The shipping session mix follows the retrieval brief. Use the playtest to size the next content wave, with fractions first among new curriculum domains after the existing arithmetic sequences have been validated. |
| **G-1** | **Task content still speaks farm.** The learning core is world-agnostic, but templates carry `scenarioTags`, species pools and farm-worded prompts. A second world cannot reuse them as-is. | **Blocks Phase 1** | Introduce an abstract construct layer ("distribute 18 among 6") plus a per-world adapter that binds it to objects, actions and consequences. **Scheduling decided 6 Aug 2026:** the work waits until the playtest gates close, because it abstracts exactly the content a playtest is most likely to change — and the playtest outcome picks the approach (big content rework → rebuild as constructs; content survives → factor-and-seam under stable template ids). The full design input — the farm-coupling map, the ~11-construct factoring of all 95 templates, the seams, and the constraint that construct identity must be a separate axis from `contextFamily` so a re-skin can never masquerade as transfer — is banked in [`animal-care-game/construct-layer-design-notes.md`](animal-care-game/construct-layer-design-notes.md). This resolves §6/§7's former contradiction ("Phase 0 exit" vs "first task of Phase 1"): the criterion is checked at Phase 0 *exit*, after the playtest cycles, and the earlier "not a retrofit" clause meant "build it as a first-class layer, not a cheap patch" — not "build it before the formula is proven". |
| G-3 | The individual maths map now reads the authored England year tags and separates observed multiplication and division. The selectable number bonds and tables link to the relevant statutory objectives in the printed reports. Statement-level coverage for other topics and MTC validation are outstanding. | Medium · school evidence | Ask a pilot teacher to use a keeper’s map for their next teaching decision. Record any specific statement mapping they need. |
| G-10 | `AdultGate` has only a PIN implementation. Proving an adult is present is device-local, so nothing syncs and nothing is portable. | Low — by design until Track B | A verified-adult gate implementing the same `AdultGate` interface, wired at the single seam in `src/app/shell/ports.ts`. Six design decisions and the offline-cache cost are still to be settled. N-30 brought parent-area entry behind `AdultGate.prove('data')`. The PIN gate also serves AI settings. The proposed composite gate would use a bound, reachable adult identity with PIN fallback. |
| G-6 | Payment rails are placeholders. Nobody can actually settle up. | Low — by design | Deliberate. Placeholders state plainly that nothing is taken. |

### Closed gaps and supporting evidence

| # | Gap | Severity | Resolution |
|---|---|---|---|
| ~~G-7~~ | ~~Egg collection had no consequence — the one chore that produced nothing.~~ | — | **Closed 4 Aug 2026:** eggs fill a basket sized by care, sold at the stall at today's price board; the sale's multiplication is pinned to the real basket. `game/src/core/economy/produce.ts`. |
| ~~G-8~~ | ~~A new farm dropped a child straight into the care board with no introduction — no one who welcomes them, explains the board, or hands the place over.~~ | — | **Closed 5 Aug 2026:** a first-run guided tour (Pip, the farm hand) runs from `beginDay()` on a fresh farm — hello, the animals, the care board, the first chore, the gate's value-for-value talk (delegates to the existing `gateWelcome.ts`), handover. Skip is available at every beat and unlocks everything at once (style guide §3.6); progress persists on `WorldSave.onboarding` and resumes after a reload; pre-feature saves are backfilled as `skipped` so established farms are never introduced to themselves. Walking up to Pip afterwards offers the tour again. `game/src/core/session/onboarding.ts`, `game/src/content/onboarding.ts`, `game/src/app/onboardingRunner.ts`, `game/src/ui/overlays/guideBubble.ts`, `game/src/world/guide.ts`. Decision record: `game/docs/decisions.md` O-1. |
| ~~G-9~~ | ~~Browser verification of G-8 (5 Aug 2026) found two defects in the happy-path build: (1) tapping the barn door directly opens the full care board without checking whether Pip's `care-board` beat has been read, so a child who reaches the barn ahead of her skips her introduction entirely; (2) the HUD's own contextual interaction button shares Pip's screen anchor with `guideBubble`'s controls and renders on top of them, making "I can manage" unreachable by mouse at a standard 1280×800 viewport and fully hidden behind the HUD button at the 768×1024 portrait-tablet viewport.~~ | — | **Closed 5 Aug 2026, commit `d85f72d`:** the HUD's contextual button now stands down whenever the guide bubble is showing a beat (`guideBubble.isShowing()`); the barn door's direct-interact path is gated on `onboardingRunner.choresUnlocked()`, matching `beginDay()`'s own entry gate; beat 1's "Show me round"/"I'll look round myself" labels were wired up; and tapping Pip mid-tour no longer opens the post-tour replay ask. Re-verified with Playwright at both viewports, real mouse clicks. |
| ~~G-12~~ | ~~Two persisted arrays grow without bound.~~ | — | **Closed 6 Aug 2026:** `WorldSave.daysCompleted` is its own counter and `playAggregates` banks trimmed sessions, so `totalsHistory` keeps a 30-entry window and `playHistory` a 60-day/400-session window (`feel.parentDetail`) while every figure a grown-up reads stays identical across trims — pinned by the "bounded history (G-12)" tests in `game/tests/play-history.test.ts`. `game/src/core/session/playHistory.ts` (trimPlayHistory/daysPlayedTotal), wiring in `game/src/app/game.ts`. |
| ~~G-13~~ | ~~No skip, no signal — a child could not decline a maths task, and quitting was silently absorbed as a pause.~~ | — | **Closed 6 Aug 2026:** "Not today" in every minigame's chrome; a real evidence record (`completionState: 'declined'`, never scored); interpreted from context as not-confident / not-ready / not-interested and accumulated per atom; the scheduler rests a same-day-declined atom; declines-after-struggle feed the frustration proxy; the grown-up's summary lists "set aside for now". Decisions N-12; tests across minigame-decline / session / learner / scheduler / parent-panels. |
| ~~G-14~~ | ~~Money difficulty uncorrelated with mastery: a counting-level child could meet 5 × 50 in the settlement; wholesaler/purchase fallbacks picked atoms by day-parity; money atoms never re-entered the scheduler.~~ | — | **Closed 6 Aug 2026:** grouped/stretch settlement additionally requires secure multiplication (`multReadyFor` — else the same real takings present as counting); ad-hoc fallbacks are readiness-gated to foundation concepts; and money moments now draw matching due/new slots from the real session plan (`nextTaskIntentWhere`) so spacing and recall targets govern money too. Decisions N-13/N-14. |
| ~~G-15~~ | **The fiction and the numbers drifted from the farm.** Second playtest (6 Aug 2026 evening): a water task showed neutral discs in bench/basket chrome; the audit behind it found views rendering wrong-themed pieces (literal eggs for straw bundles), 76 of 95 templates free-sampling quantities, a dozen contradicting the registry outright, and two views boxing their scenes as worksheets. | **Was the core promise — intrinsic integration** | **Substantially closed same day:** decisions N-16 (chrome), N-17 (grounding + the equipment rule), plus the view-theming pass (props follow the words in every view). **Tail closed 6 Aug 2026.** Representation fading: neutral-stamped tasks render plain counters with a spoken/printed bridge line ("These plain pieces stand for {pieces}."), the art derives from the task's own representation so record and screen agree, and no template stamps neutral-first into a view that renders a themed scene (decision N-20, `game/tests/representation-fading.test.ts`). Container art: the vessel the prompt names is authored per template (`containerKind`) and every view draws it — the fill scene's bowl/trough/barrow/basket filling with the stuff itself, the planner's per-chore equipment with nouns that changed with the art, the stage's per-chore source vessels, buckets and the long-promised egg tray (decision N-21, `game/tests/container-art.test.ts`, `game/src/world/stage/stage-vessels.test.ts`). Browser-verified 6 Aug 2026 (decision N-22): the pass caught and fixed five words-vs-props defects the structural tests could not see. |
| ~~G-16~~ | ~~The morning was a hard gate: ten maths tasks between session start and everything else, and the built escape hatch (`shouldDeferMaths`) was never called.~~ | — | **Historical resolution, 6 Aug 2026. Superseded on 7 December by N-35 and the question-first flow described in §3.** One card a day was handwork — pure doing, no task mounts (mucking's shovel + straw, rotating across pens; `handworkChoreFor`); `shouldDeferMaths` is wired so a frustrated or saturated morning turns the next chore hands-only, with `settleAfterHandwork` keeping the deferral to one chore's breathing room; and a stood care error now gets a later, vessel-not-animal mention plus mucking's cleanliness differential (tiered like the wholesaler loop — nothing while learning). Decisions N-26/N-27; browser-verified g16-01/02. What remains of the audit's §3 — worksheet-cadence prompts, the fact-triangle family — is content work, folded into G-2's playtest sizing. |

---

## 8. Using this document

- **Starting a session?** Read the home-education release sequence in §1 and the open gaps in §7. That is the *why* and the *what's
  broken* in two minutes.
- **Making something?** Check §5 first — most "should we…" questions are
  already decided there, and re-litigating them costs more than reading them.
- **Finished something?** Close its row in §7 with a date and a path. An
  unclosed row that is actually done is as bad as a missing one.
- **Disagreeing with it?** Good. Change it, date it, and say what changed your
  mind. This document is meant to be argued with — it is not meant to be
  stale.
