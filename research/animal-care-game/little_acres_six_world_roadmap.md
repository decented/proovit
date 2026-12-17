# Little Acres: Six-World Product Roadmap

## Product vision

Little Acres begins as a 3D farm-based mathematics game, but the long-term product is a shared learning platform expressed through six distinct game worlds.

Each world uses the same underlying learning engine:

- curriculum and concept model;
- adaptive learner profile;
- spaced-repetition scheduler;
- misconception diagnosis;
- task-generation system;
- accessibility and input adaptations;
- local-first save format;
- transfer and retention tracking.

The worlds are not intended to be simple visual skins. Each must provide a different fantasy, atmosphere, objective and physical interpretation of the same mathematical structures.

Six is the target because it provides broad thematic coverage while remaining a coherent, maintainable product. It also supports strong presentation patterns such as a 3 × 2 grid, 2 × 3 tablet layout, six-part wheel, or hexagonal world hub.

---

## The six-world set

| World | Core fantasy | Principal appeal | Example mathematical actions |
|---|---|---|---|
| **Little Acres** | Run and grow a small farm park | Nurturing and belonging | Feed animals in equal groups, share supplies, arrange planting beds, collect and trade produce |
| **Starbase** | Build and supply a planetary colony | Exploration and technology | Load pods, divide oxygen, arrange solar arrays, calculate rover trips, distribute power cells |
| **Dragon Academy** | Raise magical creatures and restore a sanctuary | Collecting and transformation | Share food, mix potion quantities, arrange runes, combine magical values, prepare creature habitats |
| **Railway Island** | Connect towns through a working railway | Systems and construction | Load carriages, divide passengers, arrange seats, calculate journeys, deliver materials |
| **Dinosaur Expedition** | Discover fossils and build a living museum | Discovery and completion | Divide dig sites, pack fossils, reconstruct repeated bone groups, supply expeditions and exhibits |
| **Monster Hotel** | Operate a hotel for unusual comic guests | Humour and character play | Allocate rooms, prepare meals, arrange tables, calculate beds, distribute supplies and organise events |

Together, the six worlds cover six broad motivations:

1. Nurturing.
2. Exploring.
3. Collecting and transforming.
4. Constructing and organising.
5. Discovering and completing.
6. Comedy and social play.

---

## Roadmap principles

### One learning engine, six interpretations

A task should first exist in an abstract mathematical form, such as:

> Distribute 18 units equally among 6 recipients.

Each world then provides its own physical interpretation:

- 18 scoops shared between 6 goats;
- 18 oxygen cells allocated to 6 astronauts;
- 18 potion drops divided between 6 dragon nests;
- 18 passengers placed into 6 compartments;
- 18 fossil fragments packed into 6 trays;
- 18 breakfasts delivered to 6 monster tables.

The world must change more than the artwork. The interaction, objects, animation, sound and consequence should match the fiction.

### Choice from the beginning

Once multiple worlds exist, children should not be required to complete Little Acres before accessing another theme.

All available worlds should be visible at the start, allowing the child to choose the fantasy that appeals to them. Mathematical placement remains controlled by the adaptive learner model, not by the selected world.

### Shared learning, separate adventures

The product should maintain two kinds of progress.

**Shared learning progress** follows the child between worlds:

- concept estimates;
- retrieval stability;
- misconception evidence;
- support preferences;
- accessibility adaptations;
- transfer evidence.

**World-specific progress** remains inside each setting:

- areas restored;
- characters and creatures discovered;
- buildings and systems developed;
- decorations and cosmetic choices;
- local story progression;
- collections and achievements.

### Worlds as a transfer system

The six-world structure should serve an educational purpose. The same mathematical structure can appear in contrasting contexts, allowing the learning engine to test whether understanding transfers beyond one representation.

A learner who succeeds with four groups of three on the farm may later encounter:

- four lunar pods with three batteries each;
- four train tables with three passengers each;
- four monster rooms with three beds each.

Cross-world success becomes evidence of conceptual transfer rather than familiarity with one activity.

---

# Development roadmap

## Phase 1 — Prove the formula with Little Acres

### Goal

Create one genuinely enjoyable, complete world that proves the educational and gameplay model.

### Deliverables

- Core farm loop: care, maintenance, visitors, production and trading.
- Mathematical actions embedded directly into the world.
- Removal of worksheet-style full-screen task panels where possible.
- Natural commitment actions instead of generic submit buttons.
- Responsive 3D objects, animals, sound and world-state feedback.
- Complete adaptive learner engine.
- Local-first save system and offline PWA support.
- Accessibility floor across all interactions.
- Initial parent-facing progress summary.
- Authoring tools and data structures that do not hard-code farm terminology.

### Exit criteria

Do not begin full production on World 2 until:

- children voluntarily re-enter the farm activities;
- mathematical actions feel like part of the game;
- the learner model receives sufficiently clean evidence;
- the game runs acceptably on low-end Chromebooks and Android tablets;
- task content can be generated from world-independent templates;
- core accessibility alternatives are working;
- retention and transfer can be measured independently of in-game success.

---

## Phase 2 — Prove portability with Starbase

### Goal

Demonstrate that the system is a reusable learning platform rather than a farm game with interchangeable artwork.

Starbase should be deliberately different from Little Acres in tone, movement, objects and motivation.

### Deliverables

- A smaller but coherent Starbase vertical slice.
- Space-specific interactions rather than farm interactions with renamed assets.
- Shared learner profile and scheduler across both worlds.
- Cross-world task equivalence metadata.
- First explicit cross-context transfer probes.
- Shared content-authoring pipeline.
- World-selection interface.

### What this phase must prove

- A mathematical task can be expressed through a substantially different physical mechanic.
- The learning engine is genuinely world-agnostic.
- A child can move between worlds without losing learning continuity.
- Cross-world performance provides useful transfer evidence.
- Adding a world does not require duplicating the entire application architecture.

### Exit criteria

Proceed only when the second world feels like a different game fantasy while remaining part of the same product.

---

## Phase 3 — Establish breadth with Dragon Academy

### Goal

Add a fantasy and collecting-oriented world to test appeal beyond realistic and technological environments.

### Focus

- Creature attachment and discovery.
- Transformations that communicate mathematical consequences.
- Magical systems for number bonds, grouping and composition.
- Testing whether the same learner engages differently across distinct themes.

### Product milestone

At three worlds, the platform should be credible as a multi-world product rather than an experiment.

This is the point to evaluate:

- which themes attract different learners;
- whether children consistently remain in one world or move between them;
- whether world choice affects persistence or anxiety;
- whether transfer improves when mathematical structures reappear in contrasting worlds.

---

## Phase 4 — Add systems play with Railway Island

### Goal

Serve children motivated by vehicles, order, maps, repetition and connected systems.

### Focus

- Capacity, arrays, grouping and repeated journeys.
- Visible cause-and-effect across a working network.
- Mathematical decisions that alter routes, schedules and deliveries.
- Calm, predictable interactions with rhythmic feedback.

Railway Island should extend the engine’s capability for multi-stage and system-level tasks rather than only adding content.

---

## Phase 5 — Add discovery play with Dinosaur Expedition

### Goal

Introduce a factual, collector-oriented world based on excavation, identification and reconstruction.

### Focus

- Sorting and classification.
- Repeated structures and assembly.
- Measurement and spatial reasoning.
- Expedition planning and resource distribution.
- Long-term collections that reward completion without manipulative retention mechanics.

This phase should also test how the platform handles more knowledge-rich content alongside mathematics.

---

## Phase 6 — Complete the core set with Monster Hotel

### Goal

Complete the six-world product with a humorous, character-led environment.

### Focus

- Room capacity and allocation.
- Meals, parties and service logistics.
- Comedic mathematical consequences.
- More social and narrative task structures.
- Expressive characters that react meaningfully without shaming the learner.

Monster Hotel provides tonal balance and should prevent the final product from feeling overly worthy, mechanical or instructional.

---

# Product presentation

## Six-world hub

The mature product should present the worlds as a deliberate set of six.

Possible layouts include:

- 3 × 2 world cards on desktop;
- 2 × 3 cards on tablets;
- a horizontal carousel on narrow phones;
- six portals around a central hub;
- six regions around a miniature globe;
- a hexagonal map with the learner at its centre.

The centre can represent the child rather than another world. It may contain:

- learner avatar and profile;
- shared discoveries;
- cross-world collections;
- accessibility settings;
- backup and sync controls;
- parent access;
- a record of places visited.

The six outer worlds should all be equally legitimate starting points. Avoid presenting one as the compulsory educational route and the others as rewards.

---

# Shared architecture requirements

The following systems must be independent of any one world before expansion begins:

1. **Mathematical task schema** — construct, parameters, representation and success state.
2. **World adapter layer** — maps an abstract task into objects, actions and consequences.
3. **Learner model** — shared across every world.
4. **Scheduler** — selects learning needs independently of theme.
5. **Misconception model** — records competing explanations and diagnostic evidence.
6. **Interaction telemetry** — captures actions without depending on a submit button.
7. **Accessibility model** — persists input, language, sensory and presentation preferences.
8. **Save schema** — versioned and portable across web, PWA and future wrappers.
9. **Content validation** — verifies mathematical equivalence across generated world variants.
10. **Transfer tracker** — distinguishes repeated success from success in a new representation or context.

---

# Scope controls

Each new world should be approved only when it satisfies at least one of these conditions:

- reaches a meaningfully different child motivation;
- adds mathematical interactions not well expressed elsewhere;
- provides a useful transfer context;
- expands the engine in a reusable way;
- demonstrates demand from learners, families or schools.

A world should not be created merely because its visual theme is attractive.

To preserve quality:

- complete worlds sequentially rather than producing six shallow prototypes;
- reuse learning systems, not identical interactions;
- share technical infrastructure, but give every world its own interaction language;
- maintain consistent accessibility and performance standards;
- test each world independently with its likely audience;
- avoid tying the commercial or educational model to endless world releases.

---

# Indicative release structure

## Initial release

- Little Acres as the complete flagship experience.
- Architecture prepared for multiple worlds.
- Starbase teaser or small prototype may be visible, but not promised until the farm formula is proven.

## Platform proof release

- Little Acres and Starbase.
- Shared learner progress.
- Initial cross-world transfer measurement.

## Early multi-world release

- Little Acres, Starbase and Dragon Academy.
- Enough variety to validate the multi-world proposition.

## Mature core product

- All six worlds.
- Deliberate hexagonal or six-part presentation.
- Shared learning engine and independent world progression.
- Cross-world transfer integrated into normal play.

---

# Definition of success

The six-world strategy succeeds when:

- children choose worlds based on genuine personal interest;
- no child is forced through an unwanted theme to access learning;
- mathematical progress transfers seamlessly between worlds;
- each world feels like a distinct game rather than a reskin;
- the product reaches children motivated by care, exploration, fantasy, machines, discovery or humour;
- cross-world activities demonstrate learning beyond one visual representation;
- the team can add and maintain worlds without duplicating the learning architecture;
- all six worlds meet the same accessibility, privacy, performance and ethical standards.

---

## Roadmap decision

> Build Little Acres deeply enough to prove the complete formula. Build Starbase second to prove that the learning engine and game mechanics can transfer into a fundamentally different fantasy. Add four further worlds sequentially until the product forms a deliberate six-world set: Little Acres, Starbase, Dragon Academy, Railway Island, Dinosaur Expedition and Monster Hotel.

Six worlds define the mature core product. Further worlds should be considered only where they reach a clearly underserved audience or introduce a genuinely valuable new mathematical interaction.
