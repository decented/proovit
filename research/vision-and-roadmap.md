# Proovit — Vision and Roadmap

**Product direction, 19 December 2026.** Proovit is the open-source maths platform. Little Acres is its first game. Our primary market is home-educating families, initially with children aged roughly 7–9, including children who understand more when they can move and see the quantities. Schools are the secondary market, starting with small groups in Years 3–4 in England.

**The vision.** Give children a farm they want to come back to and the mathematical confidence to run it. A child can work something out with their hands, recognise the relationship, and eventually reach for it from memory. The real payoff comes when they use that idea away from the farm. Play and learning stay free for families and schools.

**Delivery decision, 18 December 2026.** Develop the worlds with repeatable engineering checks. The proposed eight-household exercise and physical-device trials are optional research. Neither is a prerequisite for implementation. Voluntary return, learning away from the game and real Chromebook and Android tablet performance remain unknown. We will make claims about those outcomes only when there is direct evidence.

[Proovit moonshot](#the-proovit-moonshot) · [Competitive comparison](#what-children-and-schools-can-already-choose) · [Little Acres game vision, action plan and release decisions](animal-care-game/farm-park-game-design.md) · [Current build](#3-where-things-stand) · [Longer-term platform plan](#6-the-roadmap)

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

### The Proovit moonshot

**19 December 2026 · Direction.** A child who once needed to move every bean can one day organise a real community lunch, estimate what will be enough, explain their reasoning and change the plan when another family arrives. We want every learner to have that kind of mathematical agency, at any age, on a device they already have.

**Nurturing an abundance mindset.** Give learners opportunities to discover how care, knowledge and cooperation can create more possibilities for everyone. Quantities still matter. Twelve beans packed for market cannot also go into a soup. A keeper can choose to save, use or share what remains, and see where it goes. Essentials stay available. Never grade generosity, rank wealth, guarantee a financial return for kindness or imply that people with fewer resources simply made poor choices.

| Horizon | What to build | How we will recognise progress |
|---|---|---|
| Start with one living example | [Little Acres market garden](animal-care-game/farm-park-game-design.md#a-companion-planted-market-garden). Let children plan, observe, make an order and decide what happens to a surplus. | Reconcile every item from bed to basket to destination after an offline return. Show what a different planting plan changes. |
| Carry the idea between worlds | Revisit equal groups in a railway delivery or a Starbase supply run. Later reverse the question, asking how many loads will fit. Let an adult take a related example to the kitchen table. | Check the quantities, unknown and actions. Distinguish a quick repeat, independent work after a gap and an adult’s observation away from the game. |
| Grow into a community | Let keepers see neighbours turn produce into meals, share tools and teach skills. Extend Everyday maths with portions, costs and waste when planning a community meal. | Two different plans can meet the same need. Learners can explain the trade-offs. No account, multiplayer service or donation is required. |
| Make it possible for others to contribute | Publish an authoring example with its maths, artwork, accessibility checks, translations and saved example. Invite families and teachers to adapt it to local foods and practices. | A contributor can add a locally meaningful activity and verify it offline without forking the learner model. |

**What would convince us.** Alongside the existing return and delayed-learning questions, invite a child to describe what changed, try another plan and explain who benefits. Accept saving everything as a legitimate choice. Keep observations voluntary and local. A completed game, a large harvest or a gift count cannot establish a change in mindset. The first garden is [live](https://decented.github.io/proovit/play/). The later horizons are ambitions.

#### A shared idea in six worlds

A project should give the learner a choice about how to use what they have made possible. These examples are directions for future play. Only the first is in the current garden build.

| World | A choice with a visible consequence | Mathematics |
|---|---|---|
| Little Acres | Use a surplus bean to start another bed or pass it on to a neighbour. | Equal groups, totals and remainders |
| Starbase | Decide how to distribute surplus solar power between a greenhouse and a rover. | Arrays, rates and capacity |
| Dragon Academy | Grow a sanctuary where two species can share a habitat. | Area, partitions and proportions |
| Railway Island | Pool spare freight space so another village can send a delivery. | Inverse division and timetables |
| Dinosaur Expedition | Make a scale copy of a find so two museums can exhibit it. | Measurement and scale |
| Monster Hotel | Adapt a shared supper when another family joins. | Fractions and equivalent quantities |

Preserve the distinction between things that get used up and things that can be shared repeatedly. A basket leaves the stall once. A neighbour can teach a planting method to every keeper and still know it themselves.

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

Families can [start with a single job](../site/home-education/first-visits/index.html), change worlds, print a note or keep an encrypted copy. The [home guide](../site/home-education/index.html) includes a co-op demonstration and a kitchen-table activity. Voluntary return, usefulness of the note and learning away from the game would need direct observation.

The [school edition](../site/schools/index.html) uses the same software with named groups, alias selection, a seven-day focus and printable observations. A teacher can start locally without child sign-ups. No household, school or hardware trial gates the next engineering milestone.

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

**The local build has six playable worlds.** [Choose a destination](../site/worlds/index.html) on the first visit or go straight to Little Acres. The five illustrated worlds have [22 playable projects](../game/src/worlds/index.ts). A keeper can leave a wiring job on the moon, play a different game, then come back to the same circuit and question. The farm, the world projects and the scrapbook belong to that keeper. A shared learner history carries review dates and prior help across worlds.

**Little Acres** starts with one goat, one hen and seven care jobs. A keeper can save after one job, run the egg stall, prepare a picnic, open the gate, sell produce and count the value box. The [15 farm activities](../game/src/ui/minigames/index.ts) support direct answers, pieces, retries and help. A grown-up can set practice and see examples, including when a keeper used a related idea elsewhere.

**For families and schools**, the local PIN protects adult controls. A class can use several named groups, keeper aliases, one seven-day focus per group and a printable note. A keeper’s encrypted file can be read elsewhere or restored as a separate copy. The [teacher guide](teacher-custodied-profiles.md) explains what moves. Live account sync and paid services are outside this build.

**Everyday maths** offers adults six practical topics on a separate start screen. Practice is shared by people using that browser. It never changes a keeper’s progress. [Adult guide](../site/guide/index.html#everyday) · [Release checks](../game/docs/roadmap-verification.md)

**18 December 2026.** The [first-day audit](../game/tests/home-fact-audit.test.ts) requests 66 multiplication pairs with factors from 2 to 12, 121 division facts and 19 bonds on each starter card. All 1,442 cases went from a generated question through the direct answer form to the matching example on the maths map. This covers four chore types across two pens, with one seeded example for each fact and card. Separate checks cover hands-on answers, interrupted work and help. [Delivery checks](animal-care-game/farm-park-game-design.md#delivery-roadmap) · [Fact families](../game/src/content/atoms.ts)

The packaged game has completed an offline day in desktop Chromium and Firefox. Child-initiated return, delayed learning, recognition of the watering scene, real classroom use and sustained performance on the target Chromebook and Android tablet remain open questions. The current school prototype offers a local roster, seven-day focus and printable per-device group note. [School deployment and current limitations](../site/schools/index.html)


---

## 4. Alignment audit

| Founding commitment | Status | Where it lives |
|---|---|---|
| Mastery over memorisation | **Held** | Concept and strategy atoms are prerequisites of fact atoms; the scheduler cannot introduce a fact whose concepts are not secure. `game/src/content/atoms.ts`, `core/curriculum/graph.ts` |
| Not just times tables | **Partial primary coverage** | Counting, bonds, operations, place value, money and fraction tasks appear in [content](../game/src/content/atoms.ts). The picnic uses shares of a whole, the expedition adds measurements and the railway asks about capacity. |
| …and adults too | **Playable locally** | [Everyday maths](../game/src/app/everyday/) covers six topics with spoken prompts, hints and working. |
| Architecture and content | **Implemented** | Common arithmetic relations, validated bindings, one learner and one review history. See G-1. |
| Distinct worlds | **Playable locally** | Each destination supplies an illustrated scene, actions, wording and consequences. The world map offers every implemented destination from the start. |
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

### 5.4 Learning at different ages

Children around 7–9 are still the primary audience for the worlds. Starbase established a second route through the learning engine. That made it possible to add [Everyday maths](../game/src/app/everyday/) for adults with separate examples, presentation and records. The same scheduler and assessment code serve both routes. No adult is asked to make a child profile.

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

**Next build, 20 December 2026.** Follow the [connected worlds build strategy](connected-worlds-build-strategy.md) for the sequence after the original six worlds. Start with automated release checks and a standalone Robot Factory workshop. Then connect designs to Little Acres, support voluntary local collaboration and extend Railway Island. Family and classroom feedback can change priorities whenever it arrives. Development continues independently.

The [Little Acres delivery plan](animal-care-game/farm-park-game-design.md#delivery-roadmap) covers the home edition. The three tracks below share the same learning and accessibility requirements. Real-world observation can inform improvements at any time.

### Track A — the product

**Engineering status, 18 December 2026.** All six phases have a playable local implementation. The full 3D farm is the largest world. The other five are illustrated games with shorter projects and independent state. The [browser checks](../game/docs/roadmap-verification.md) cover both direct answers and manipulation.

**Phase 0 — Little Acres.** The original [six-world plan](animal-care-game/little_acres_six_world_roadmap.md) numbers the farm and Starbase phases 1 and 2. This document uses 0 and 1.

| Engineering check | Evidence |
|---|---|
| Play and replay | Save after one job, return offline, finish the visitor day and collect another order. A separate picnic project offers halves, quarters and three quarters of a quantity. |
| Maths identity | The generator separates the relationship, quantities, unknown and division meaning from each world's objects and prompts. Legacy farm tasks retain their template ids and validate on resume. |
| Fair evidence | The first attempt, pieces, hints, retries and worked examples remain distinguishable. Immediate repetition, delayed recall and trying another action have separate evidence flags. |
| Access and resilience | Test the keyboard, touch, enlarged text, reduced motion, zoom and offline recovery. Capture browser, graphics mode, viewport and build with any performance result. |

#### Phase 0 delivery sequence

1. Keep the starter farm, stall, money and placement regressions running.
2. Reuse the questions that survived those checks. [Construct tests](../game/tests/constructs.test.ts) exercise every active arithmetic fact and pre-platform farm tasks.
3. Carry one keeper through a farm job, a matching Starbase activity, an offline reload and a return to the same farm. Check the item history, day and wallet. [Packaged browser test](../game/scripts/playtest-worlds.mjs)
4. Apply the same checks to each further world, including the real effect of its actions, and test isolated saves, decline, failed writes and independent entry. [Session tests](../game/tests/adventures.test.ts)

#### Open observations

A desktop viewport or simulated history cannot establish comfort, voluntary return, classroom demand or a change in a child's understanding. The earlier family tally is available if anyone wants to run a study. No household recruitment, school pilot or physical hardware is required to move on with development.

#### Local verification run, 6 December 2026

| Track | What the local run verified |
|---|---|
| Playability | On the production build, a keyboard user requested a hint, counted the second scoop, left the rabbit water job and resumed offline. The same scoop, hint and rabbit card survived. A separate 1024 × 768 Chromium touch run reloaded offline mid-count and finished the correct card. A development-browser run completed all ten care cards, counted the day’s takings and started day two with fresh cards and empty troughs. |
| Art and animation | All 4 goats, 5 rabbits, 6 hens and 3 ducks reached separate feeding places in their own habitat. Each species also reached its places with reduced motion. [Four-habitat comparison](../game/docs/art-review/feeding/four-habitats.webp) · [Goat walking and feeding](../game/docs/art-review/feeding/goat-feeding.webp) |
| Learning progression | A repeated sharing error across different contexts led from a retry to a diagnostic question and guided practice. The guided task can revisit a prerequisite and stays unscored. One clean run can trigger a stretch probe. A further clean run can bring planned transfer practice forward. The grown-up sees a message once the current curriculum is secure. |
| Verification | All 1,202 tests passed, including 24 long-run checks covering three simulated 365-day farm histories. Typechecking and the production build passed. [Implementation and verification notes](../game/docs/decisions.md#n-32-resuming-a-chore-preserves-the-keepers-work) |

#### Local verification and field checks, 18 December 2026

The [verification record](../game/docs/roadmap-verification.md) covers the farm layout update in `396b5168a210`. The build passed 2,929 tests in 173 files. Chrome and Firefox exercised the layout controls, grouping and offline saves. On the preceding six-world build `b4eead91d687`, all 22 illustrated projects were completed with keyboard controls and with touch. The two wider progression runs passed at the existing limits. These are local software results. The earlier farm figures below remain a point of comparison.

The earlier farm build `3b1523e9548a` passed typechecking, the production build and 2,615 tests in 147 files. Two separate sets of 64 seeds for each of two answer policies gave 256 simulated 120-day histories. Both sets passed the [existing progression limits](../game/docs/decisions.md#n-93-keep-maths-within-reach-of-todays-jobs). Every history opened the last table step. The simulation cannot establish learning.

The [packaged playthrough](../game/README.md#run-it) finished an offline day, collected two orders, counted the value box and recovered the same keeper, jobs and wallet across a staged update. Both browsers detected a missing field sheet. Chrome also switched between touch, keyboard and wheel, recovered an edited answer after a refused graphics context and ran a phone-sized visit with CPU throttling.

The following figures come from one 1,024 × 768 desktop run per browser on a shared Linux machine. Each cell gives the **mean / longest** active frame gap in milliseconds, followed by the **number of gaps of 100 ms or more** in parentheses. Chrome used `--gpu`. Firefox ran under a virtual display. System load and graphics settings differed, so these figures only establish that the check can catch a pause.

| Browser and graphics | Farm | Indoor jobs | With visitors |
|---|---|---|---|
| Chrome 159 · Full | 17.3 / 365 (2) | 16.7 / 23 (0) | 16.7 / 23 (0) |
| Firefox 159 · Simple | 38.9 / 278 (3) | 22.3 / 130 (1) | 39.9 / 122 (1) |

In that earlier farm build, Vite flagged large bundles. The largest contained the sculpted models and measures 7.23 MB before compression, with a gzip estimate of 2.22 MB. On each target device, try the first online visit as well as an offline return.

Use the [four printable sheets](../site/schools/field-notes/index.html) online or from Grown-ups once the game is cached. Each can be printed separately. Leave personal details out of notes and keep them with the adult.

- **Device and art, G-4 and G-18.** Open **Grown-ups → Check this device**. Choose **Check offline files**, then **Check the next visit**. Walk, zoom, water the goat, open the gate and settle. After saving, copy the build and frame figures before reloading. Check the saved day offline. Record missed controls, stalls and whether the water change was clear. Repeat the affected scene on the same hardware after a fix.
- **Families, G-5.** The original [tally](animal-care-game/family-trial-tally.md) describes a possible study. Keep first responses, help and later opportunities separate if observations become available. No participants are assumed.
- **Schools.** Keep the group sheet separate. A school test cannot answer the family return question.

No household observations or target-device results were collected in the local runs. Record any future findings separately in §7.

#### Choosing where things go

The goat pen and hen house start close together on the green. From the first morning, **Layout** or **Farm menu → Arrange the farm** opens an overhead view. The keeper can zoom out, pick up pens and items, draw paths and undo changes before saving. On an existing farm, **Group pens** offers a compact arrangement while keeping items and drawn paths in place. The flower pot and signpost are free. The shop opens after the morning jobs.

New farms start with Bramble the goat and Marigold the hen. Completed mornings of care bring ten chicks, then Hazel the rabbit and other arrivals. Older farms with a promised Day 3 hutch for Pebble keep that project. The duck pond costs £25 in farm coins.

**Animal homes** offers suitable plots with a preview of the footprint, entrance, price and Pip’s suggestion. Once built, a home can move. The brooder stays beside the hen house. Each public gate keeps an approach and visitors can follow connected shortcuts the keeper draws. The [layout tests](../game/src/world/layout-editor.test.ts) check available space and gate access. The [browser playthrough](../game/scripts/playtest-layout.mjs) exercises the controls, local saving, shed, shop and return to chores.

#### Little Acres market garden

**19 December 2026.** The [companion-planted market garden](animal-care-game/farm-park-game-design.md#a-companion-planted-market-garden) brings crops and flowers alongside animal care. Keepers plan mixed beds, watch pollinators visit the plants, pack mixed baskets for market and choose between the pantry, picnic and a neighbour. The design goal is to make the benefits of diversity and generosity visible on the farm and in the community.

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

**Phase 1 — Starbase.** A keeper can start on the moon, fuel a rocket, connect solar banks, share oxygen and load a rover. The integrated offline check took a nine-times-table job from a farm into a solar array. It restored a partly wired array after reload and returned the keeper to the same wallet and chores. The second attempt used the original cue, family and arithmetic. It was an immediate repeat. A separate controlled-clock test exercises the delayed path.

**Phases 2–5 — further worlds.** Each introduces a distinct task and a visible consequence. A change of artwork alone earns no transfer credit. The [world plan](animal-care-game/little_acres_six_world_roadmap.md) describes the design of each.

| Phase | Work | What to check |
|---|---|---|
| 2 · Dragon Academy | Hatch and nurture creatures, work with potions and grow the sanctuary | Each creature changes with the places visited. The same keeper can continue another world independently. |
| 3 · Railway Island | Set the points, load trains, carry passengers and operate signals | Route selection and loading survive undo and resume. Moving the right amount to the wrong place cannot finish a delivery. |
| 4 · Dinosaur Expedition | Excavate finds, measure tracks, assemble bones and arrange a gallery | A keeper can inspect discoveries again. The gallery distinguishes sharing between trays from filling trays of a known size. |
| 5 · Monster Hotel | Serve unusual guests, prepare meals, allocate rooms and host a party | Check guest requests and reactions against the room, food, laundry or seating that the keeper arranged. |

**Decision rule.** Improve or hold back a broken activity if it misrepresents the maths, loses work or excludes a control route. Continue work on the other activities. Record research uncertainties separately from software defects.

### Track B — reach

| Need | Delivered in the local build | Remaining evidence or decision |
|---|---|---|
| Home education | [First visits](../site/home-education/first-visits/index.html), a printable kitchen-table activity, weekly examples, a short co-op demonstration and family backups | Voluntary return and usefulness to families are open questions. |
| Schools | [Group register](../game/src/app/shell/parent/practiceGroup.ts), alias selection, membership changes, focused practice, printable group and keeper notes | No school pilot or managed-device deployment has taken place. |
| Curriculum | [29 local references](../game/src/app/shell/parent/curriculumMapping.ts) to parts of England’s Years 1–4 programme, with direct practice distinguished from related skills | Coverage is partial. The game cannot establish statutory attainment or readiness for the multiplication tables check. |
| Parent view and portability | Read progress, time, examples and farm spending under a local PIN. Open one encrypted keeper file on another device as a dated report or restore a new copy. | No automatic exchange or merging of records. The household PIN, group register, payment preferences and AI settings stay local. |
| Distribution | [Static site and offline launcher](../game/docs/offline-start.txt) checked in real browsers on localhost. The launcher works without installing game dependencies. | No public release or physical USB, Chromebook or Android test is claimed. |

Future work still calls for optional verified-adult sign-in through an open decentralised identity library, encrypted progress sync and a signed-in parent view of time, progress, balances and spending across devices. The [adult gate](../game/src/app/shell/ports.ts) currently accepts a device PIN for local features. Before connecting a service, agree the trusted issuer, adult-to-device binding, recovery, revocation and conflict rules. Verify the chosen library and measure the effect on offline installation. [Teacher custody decisions](teacher-custodied-profiles.md) describe what a school can already do locally. Keep account-free play available through every failure.

### Local communities before remote collaboration

The [local community strategy](local-community-strategy.md) takes the co-op from a shared computer to disconnected classroom activities and then an optional school or home-education network. Test a local project hub before considering roaming records. Keep central support, hosting and adult identity separate decisions.

### Track C — every age

Open **Everyday maths** without creating a keeper. Six topics use fictional documents for bills and credits, percentage discounts, scaling recipes, hire rates, hours and pay, and payslip deductions. Each offers a hint and a worked solution. A saved draft keeps its first response and original review timing. Worked solutions are unscored. The desk offers larger text, contrast and an independent clear action. [Generated content](../game/src/content/everyday.ts) · [Session](../game/src/app/everyday/session.ts) · [Browser check](../game/scripts/playtest-workflows.mjs)

Practising with fictional examples provides no evidence about real household decisions. The desk is local and shared on the browser, so another user can see unfinished examples.

---

## 7. Gap register

Live list. Add to it honestly; close it with evidence.

### Open gaps in delivery order

| # | Gap | Severity | Resolution |
|---|---|---|---|
| G-4 | Performance on physical low-end Chromebook and Android tablets is unknown. | Optional physical checks | The [welcome screen](../game/src/app/shell/frontDoor.ts) defers the 3D renderer and model data. Farm setup builds vegetation for the chosen graphics tier once. Review [desktop browser timings](../game/docs/roadmap-verification.md) separately from physical performance. |
| G-5 | Voluntary return, pace and delayed learning remain unverified. | Optional field research | **18 Dec.** The [visit](../site/schools/field-notes/index.html#visits) and [matched learning](../site/schools/field-notes/index.html#learning) sheets work offline. There are no participant results yet. Record genuine choices, help, interruptions and missed opportunities separately. |
| G-18 | The goat and trough have a watering comparison in both graphics modes. Feeding approaches and poses have also been reviewed for all four habitats. | Visual review | [Laptop watering](../game/docs/art-review/goat-pen/laptop.webp) · [Tablet watering](../game/docs/art-review/goat-pen/tablet.webp) · [Four-habitat feeding](../game/docs/art-review/feeding/four-habitats.webp). Check recognition with a child and frame times on target devices. **15 Dec 2026:** the whole game is now sculpted (N-44 to N-50). The first visit downloads about 3.0 MB, of which the models are 2.1 MB; after that it plays offline. Full graphics draws about 230,000 triangles in a busy view and Simple about 60,000 to 70,000, measured only in a software renderer, so the frame-time check on real devices matters more than before. |
| G-2 | Whether children choose to return remains open. | Optional field research | The stall supports repeat orders. The farm picnic now gives a keeper a second project with visible, saved consequences. No return rate has been measured. |
| G-11 | Uptake of optional AI features is unknown. | Optional research | Keep ordinary play independent of a provider, key or account. |
| G-17 | Primary coverage and reasoning are partial. | Content and progression | The farm picnic covers halves, quarters and three quarters. Eight strategy tasks distinguish using a method from finding a total. The expedition includes classification and measuring with an offset ruler. More reasoning contexts and wider age coverage remain open. |
| G-3 | The curriculum reference covers parts of Years 1–4. | School evidence | [Mapping tests](../game/tests/curriculum-reference.test.ts) distinguish direct practice from related content. The printable note covers the selected focus. Curriculum-wide coverage and multiplication tables check validation remain open. |
| G-10 | Verified-adult accounts, live cross-device reports and encrypted sync remain open. | Optional services | [PIN-gated files](../game/src/app/backup/) support offline handover and read-only reports. A file and code give access to a dated copy. A PIN or possession of the file does not verify an adult’s identity. See [custody decisions](teacher-custodied-profiles.md). |
| G-6 | Real payments are disabled. | Optional services | Farm purchases use pretend coins. An adult may make a private arrangement at home. No payment provider or money transfer is connected. |

### Garden follow-up

The [first garden](../game/src/app/garden/) supports one basket recipe and two, three or four baskets. The [playthrough](../game/scripts/playtest-garden.mjs) checks the order and the last delivery to each destination. The keeper can reserve a bean for the next planting. If a neighbour receives beans, one grows by their cottage in the next round. Free seed stays available. The [flower border](../game/src/core/session/border.ts) connects the pens, village compost heap and market. Six litres of rain grow three flowers. Keepers can leave them all for bees or take two to market. A second order uses division. A keeper can group all the flowers into pairs for bouquets and choose where the vegetables go. Spare flowers can go to seed. Both the keeper and a neighbour can start a mixed garden from the same harvest. The keeper can compare family, bakery and café orders. Each one previews what will be left to save or share. The [one-page market](../site/home-education/market-day/index.html) uses the same three customers and adds pretend prices and change at the kitchen table. It works offline, with no account or score. After delivering baskets the keeper can also practise change on the farm, using the same £5 payment. This optional activity never changes the farm wallet. Keepers can show a customer which patches supplied each crop and account for every item in the order, saved seed and delivery. They can also keep one of each pair and share the other with the neighbour, deciding together where any extras should go. A keeper can compare two layouts side by side on the same plot and choose which to water.

The [village lunch](animal-care-game/farm-park-game-design.md#village-lunch) gives each delivery a use at the table. Keepers can change the guest list, share lettuces in halves and serve two cooked beans per roll. The baker brings bread and the village garden supplies any shortfall. Both gardens keep their seed. A meal earns no money or marks. [Two more for lunch](../site/home-education/village-lunch/index.html) carries the family order into a paper activity with a basket, six plates and a fold-under answer strip.

Test whether a child can explain how a different plan changes the harvest and recognise the same groups away from the screen.

### Closed gaps and supporting evidence

| # | Gap | Severity | Resolution |
|---|---|---|---|
| ~~G-1~~ | Farm-only tasks prevented reuse. | Resolved in the local build | **18 Dec 2026.** Shared [algebra](../game/src/core/generator/algebra.ts), [relations](../game/src/core/generator/relations.ts) and [world bindings](../game/src/core/generator/constructs.ts) keep equivalence independent of surface. The farm keeps its scene rules. See [design history](animal-care-game/construct-layer-design-notes.md) and N-96. |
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
