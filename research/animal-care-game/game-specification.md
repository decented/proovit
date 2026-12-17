# Animal Care Maths Game
## Detailed Product, Learning and Build Specification

**Working title:** Animal Care Maths Game  
**Document type:** Product and implementation specification  
**Primary platform:** Android APK  
**Recommended engine:** Godot 4.x  
**Status:** Concept specification for prototyping and AI-assisted implementation  
**Core purpose:** Build durable mathematical recall and understanding through meaningful, low-pressure, animal-care gameplay.

---

# 1. Design Principles

These principles are the decision-making framework for the entire product. Any feature, reward, mechanic, interface element or technical choice should be tested against them.

## 1.1 Optimise for durable learning, not temporary performance

The game must prioritise what the child is likely to remember weeks, months and years later, rather than what they can repeat successfully during a single session.

A high score today is not sufficient evidence of learning. The game must distinguish between:

- Immediate performance.
- Genuine conceptual understanding.
- Memory strength.
- Automaticity.
- Ability to apply the same knowledge in a different context.
- Long-term retention after meaningful gaps.

The system should deliberately revisit knowledge after increasingly long intervals.

## 1.2 Mathematics must serve a meaningful in-world purpose

The child should not normally be shown an abstract question merely because the game wants an answer.

Instead of:

> 4 × 3 = ?

The game should create a situation such as:

> Four goats each need three scoops of feed. How many scoops are needed?

The arithmetic exists because the player needs it to care for the animals, organise the reserve, distribute resources, prepare medicine, load transport or complete another credible task.

The mathematics should be useful within the world rather than cosmetically pasted onto it.

## 1.3 Understanding and recall are separate but complementary

The game must not assume that a child who can quickly answer `4 × 3` understands multiplication.

The product should develop and track at least four separate dimensions:

1. **Conceptual understanding**  
   Does the child understand equal groups, repeated quantities, arrays, sharing and grouping?

2. **Memory strength**  
   Can the child retrieve the fact after a meaningful interval?

3. **Automaticity**  
   Can the child retrieve it fluently enough that it does not consume excessive working memory?

4. **Transfer**  
   Can the child recognise and use the same mathematical relationship in a different situation?

The child may be strong in one dimension and weak in another.

## 1.4 Adaptive retrieval should be invisible

The learning engine should quietly determine which facts and concepts appear.

The child should experience a coherent animal-care game. They should not feel that they are being processed through a flashcard scheduler.

The scheduler should select appropriate knowledge based on:

- Previous accuracy.
- Time since the last attempt.
- Time since the last successful unassisted recall.
- Response latency.
- Use of hints or manipulatives.
- Consistency across multiple contexts.
- Number of previous exposures.
- Recent errors.
- Prerequisite knowledge.
- Estimated difficulty for that individual child.

## 1.5 Measure recall speed privately, never turn it into pressure

Response time is useful evidence, but it should normally remain hidden.

The game should:

- Measure latency in the background.
- Compare a child mainly with their own previous performance.
- Avoid visible countdown timers for core learning.
- Avoid public speed rankings.
- Avoid language suggesting that fast children are better at maths.
- Exclude animation time, reading time and motor interaction time wherever possible.
- Distinguish hesitation caused by thinking from delay caused by interface friction.
- Allow slower but accurate reasoning to remain a successful experience.

Speed may be used diagnostically by the learning model, not as the emotional centre of the game.

## 1.6 Aim for effortful success, not repeated failure

The desired retrieval point is where remembering is becoming effortful but is still reasonably achievable.

The system should not deliberately wait until failure is likely merely to create difficulty.

If the child answers incorrectly:

- The error should be low-stakes.
- The game should provide immediate useful feedback.
- The correct relationship should be demonstrated.
- The child should get a supported opportunity to complete the task.
- The same knowledge should reappear later, not necessarily immediately in identical form.
- Repeated rapid drilling after an error should be avoided unless research later supports a specific relearning pattern.

## 1.7 Errors must be informative, reversible and emotionally safe

Incorrect mathematics may have a visible in-world consequence, but it should not create guilt or imply that the child has harmed an animal.

Suitable consequences include:

- An animal still waiting for its share.
- Unequal piles causing comic disagreement.
- Too many buckets cluttering the feeding area.
- A feed cart becoming overloaded.
- A keeper noticing that the quantities do not balance.
- An animal appearing puzzled, impatient or mildly grumpy.
- The player being invited to redistribute or correct the amount.

Avoid:

- Animals becoming seriously ill because of the child.
- Threats, punishment or shame.
- Permanent loss caused by a maths error.
- Harsh fail screens.
- Repeated negative sound effects.
- Public comparison with classmates.

## 1.8 Progress should reflect retained competence, not grinding

Unlocks should not be awarded solely because the child completed a large number of questions.

Progress should reflect a mixture of:

- Conceptual understanding.
- Successful retrieval after spacing.
- Ability to use the fact in different contexts.
- Reduced need for support.
- Stable performance over time.

A child should not be able to grind one fact fifty times in one session and have the system treat it as permanently mastered.

## 1.9 Play should remain intrinsically worthwhile

The game should still be enjoyable after the daily learning needs have been met.

Activities may include:

- Petting animals.
- Grooming.
- Decorating enclosures.
- Choosing harmless clothing or accessories.
- Exploring.
- Taking photographs.
- Naming animals.
- Collecting visual items.
- Improving habitats.
- Watching animal behaviours.
- Playing simple non-maths interactions.
- Completing optional stories.

The product should not depend entirely on extrinsic rewards, streak pressure or fear of losing progress.

## 1.10 Daily chores should create structure, not coercion

A daily animal-care round provides a natural reason for a focused learning session.

The game can ask the child to complete essential care before some optional activities open, but it must always provide scaffolding that allows the child to finish.

The system should not trap a child behind a question they cannot answer.

The intended emotional pattern is:

> The animals need looking after, I can work this out, and then I can spend time with them.

Not:

> I am not allowed to play until I pass a test.

## 1.11 The curriculum should be a dependency graph, not a rigid list

The game should not simply teach one complete times table, then the next.

Knowledge should be represented as connected ideas and facts.

For example:

- `2 × 6` relates to doubling six.
- `4 × 6` can build from doubling `2 × 6`.
- `8 × 6` can build from doubling `4 × 6`.
- `5 × 6` relates to half of `10 × 6`.
- `6 × 6` may be derived from `5 × 6 + 6`.
- `24 ÷ 6` belongs to the same fact family as `6 × 4 = 24`.

The game may still use a familiar progression, but it should exploit relationships rather than treat every fact as isolated.

## 1.12 The learning engine and game content must be decoupled

The same mathematical atom should be usable in many scenarios.

For example, `4 × 3 = 12` could appear as:

- Four goats needing three scoops each.
- Three pens containing four animals each.
- Four shelves holding three medicine bottles each.
- Twelve animals divided between four trailers.
- An array of four rows with three beds per row.

The scheduler selects the knowledge. The content system selects a suitable scenario.

This separation is important for variety, future expansion and testing.

## 1.13 Offline-first and local-first

The game should work fully without an internet connection.

Core player data should remain on the device.

No account should be required for normal play.

Optional encrypted backup and device transfer may later use Nostr, but the learning experience must not depend on a server.

## 1.14 Respect the child

The product must avoid manipulative engagement design.

Do not rely on:

- Punitive streaks.
- Artificial scarcity.
- Gambling-style rewards.
- Social humiliation.
- Infinite notification pressure.
- Fear of an animal suffering while the child is away.
- Purchased academic advantage.
- Hidden advertising.
- Selling learning data.

## 1.15 Build the core with replaceable presentation

Early artwork may be placeholder quality.

The architecture should allow:

- Animals to be swapped.
- Tilesets to be replaced.
- Animations to be improved.
- Sound to be replaced.
- Chore themes to be changed.
- The whole setting to move from farm to zoo, sanctuary or nature reserve.

The core intellectual property is the interaction between the learning model, curriculum structure and meaningful gameplay.

---

# 2. Product Vision

Create a calm, offline-first animal-care game for younger children in which mathematics is used for genuine in-world purposes.

The child runs or helps run a farm, petting zoo, wildlife sanctuary, animal reserve or similar environment. Animals require food, water, bedding, medicine, transport and enclosure management. The player uses number facts and mathematical understanding to perform these responsibilities correctly.

The game quietly tracks learning over time and chooses tasks that are likely to strengthen durable memory.

The intended result is not merely that a child can answer a times-table question quickly. The intended result is that they:

- Understand what multiplication and division mean.
- Recognise where the operations are useful.
- Build long-term recall of important facts.
- Become fluent without being pressured by a visible timer.
- Retain the knowledge after long gaps.
- Feel competent and responsible inside a world they care about.

---

# 3. Product Goals

## 3.1 Primary goals

1. Build durable recall of foundational mathematical facts.
2. Develop conceptual understanding alongside factual recall.
3. Provide meaningful contexts for multiplication, division, addition and subtraction.
4. Adapt to the individual child.
5. Make a useful daily learning session feel like part of a game.
6. Support continued free play after focused learning.
7. Work fully offline on Android.
8. Keep the learning model local and private.
9. Avoid visible speed pressure.
10. Make content expandable without rewriting the learning engine.

## 3.2 Secondary goals

- Help parents understand what has genuinely been retained.
- Support children who dislike conventional timed maths software.
- Accommodate different learning speeds.
- Support multiple player profiles on one device.
- Provide a foundation that could later extend beyond arithmetic facts.
- Allow optional encrypted backup and transfer between devices.
- Make it practical for home education and potentially classroom use.

## 3.3 Non-goals for the first version

The first version does not need to:

- Cover the whole mathematics curriculum.
- Provide multiplayer.
- Include competitive leaderboards.
- Require teacher accounts.
- Require internet connectivity.
- Offer complex 3D graphics.
- Simulate animal care with complete realism.
- Use generative AI during play.
- Implement Nostr synchronisation in the first prototype.
- Replace formal teaching of every mathematical concept.
- Diagnose learning disabilities.

---

# 4. Intended Audience

## 4.1 Primary audience

Children approximately 5–11 years old, with the initial product likely strongest for children working on:

- Counting and quantity.
- Addition and subtraction facts.
- Number bonds.
- Multiplication concepts.
- Times-table facts.
- Division concepts and fact families.

The interface should be usable by a child who is not yet a confident reader.

## 4.2 Secondary audience

- Parents.
- Home educators.
- Primary teachers.
- Tutors.
- Children who experience stress with timed maths products.
- Children who benefit from visual, spatial and manipulative representations.

## 4.3 Player profiles

The game should support multiple local child profiles.

Each profile should contain:

- Display name.
- Optional avatar.
- Age or school year, used only as a starting estimate.
- Reading support preference.
- Audio preference.
- Accessibility settings.
- Learning state.
- World state.
- Play history.
- Parent-facing summary.

The child should not need an email address.

---

# 5. Core Learning Model

# 5.1 Knowledge atoms

A **knowledge atom** is the smallest independently trackable piece of knowledge or skill.

Examples:

- `3 + 4 = 7`
- `7 - 3 = 4`
- Number bond: `6 + 4 = 10`
- `4 × 3 = 12`
- `12 ÷ 4 = 3`
- `12 ÷ 3 = 4`
- `1/2 = 0.5`
- `1/4 = 25%`
- Ten ones make one ten.
- The value of the digit 4 in 347 is 40.
- Double 6 is 12.
- Half of 18 is 9.

Each atom should have:

- A unique ID.
- Knowledge domain.
- Operands.
- Result.
- Related fact-family IDs.
- Prerequisites.
- Derived strategies.
- Supported visual representations.
- Suitable game contexts.
- Difficulty estimate.
- Curriculum metadata.
- Current player-specific learning state.

## 5.2 Learning dimensions per atom

Each child should have separate estimates for:

### Concept understanding

Evidence may come from:

- Correctly building equal groups.
- Creating an array.
- Explaining through action how a quantity is shared.
- Recognising whether a scenario represents multiplication or division.
- Correcting an unequal distribution.
- Matching multiple representations.

### Memory strength

Evidence may come from:

- Correct retrieval after a delay.
- Correct retrieval after a longer delay.
- Recall without a hint.
- Recall across several sessions.
- Resistance to forgetting.

### Automaticity

Evidence may come from:

- Stable response latency.
- Low hesitation across repeated spaced attempts.
- Minimal use of manipulatives.
- Ability to retrieve while engaged in a larger task.

### Transfer

Evidence may come from:

- Using the same fact in a different chore.
- Moving between multiplication and division.
- Moving between arrays, groups and symbolic notation.
- Applying the fact with different visual arrangements.
- Recognising the relationship in a word problem.

These values must not be collapsed into one simplistic mastery percentage.

## 5.3 Attempt data

Every meaningful learning interaction should create an attempt record.

Suggested fields:

```text
attempt_id
profile_id
knowledge_atom_id
timestamp
scenario_id
interaction_type
prompt_representation
response_value
correct
completed_with_hint
hint_level
used_manipulative
response_latency_ms
active_thinking_latency_ms
input_latency_ms
confidence_input_optional
previous_interval_seconds
session_position
error_type
correction_type
outcome
```

The data remains local.

## 5.4 Response latency

Latency can be useful but is noisy.

The game should start timing only after:

- The prompt is fully visible.
- Required narration is complete, unless narration can be skipped.
- The child can interact.

The game should stop or separately record timing when:

- The first meaningful answer action is made.
- A drag begins.
- A number entry begins.
- A hint is requested.

The system should distinguish:

- Reading time.
- Thinking time.
- Physical interaction time.
- Animation time.

For early versions, exact separation may not be possible. The implementation should still avoid measuring obvious non-thinking delays.

Latency should be normalised against:

- That child’s recent response times.
- That interaction type.
- The size and complexity of the prompt.
- Whether reading was required.
- Whether a manipulative task was used.

Do not compare a drag-and-drop distribution task directly with a single-tap number answer.

## 5.5 Retrieval scheduling

The scheduler should estimate when an atom is becoming effortful but remains retrievable.

The desired target is not a fixed number of days. It is a configurable predicted probability of successful recall.

A provisional target range for early experimentation may be around 75–90% predicted success, but this must remain configurable until researched and validated.

The scheduler should:

1. Find atoms due for review.
2. Prefer atoms near the target retrieval difficulty.
3. Avoid presenting too many recently failed atoms together.
4. Interleave domains when appropriate.
5. Respect conceptual prerequisites.
6. Avoid excessive repetition in one session.
7. Use different contexts for repeated atoms.
8. Include occasional easier facts to support confidence and flow.
9. Include a limited number of new atoms.
10. Schedule post-error relearning without immediate monotonous drilling.

## 5.6 Provisional scheduler for the prototype

The first build needs a functioning model even before deep research produces a more advanced algorithm.

Each player-specific atom state can contain:

```text
knowledge_atom_id
introduced
concept_score          0.0 to 1.0
memory_strength        0.0 to 1.0
automaticity_score     0.0 to 1.0
transfer_score         0.0 to 1.0
difficulty             0.0 to 1.0
stability_seconds
last_attempt_at
last_success_at
next_due_at
attempt_count
success_count
unassisted_success_count
recent_error_count
current_support_level
```

Prototype scheduling behaviour:

### On a correct unassisted response

- Increase memory strength.
- Increase stability.
- Slightly increase automaticity if latency is strong relative to the child’s baseline.
- Increase transfer if the context differs from previous successful contexts.
- Schedule the next review later.
- Do not immediately repeat the same atom unless the interaction is part of a conceptual demonstration.

### On a correct supported response

- Increase conceptual score if the child successfully completes a manipulative representation.
- Increase memory strength only slightly.
- Keep the next interval relatively short.
- Record the level of support used.

### On an incorrect response

- Do not treat the task as completed until the child sees or constructs the correct relationship.
- Lower the current memory estimate.
- Reduce the next interval.
- Provide a concrete representation.
- Revisit later in the session after several unrelated tasks where practical.
- Revisit again in a later session.
- Avoid presenting the identical wording immediately several times.

### On a very slow but correct response

- Treat the recall as successful.
- Do not penalise the child-facing outcome.
- Increase memory strength.
- Increase automaticity only slightly or not at all.
- Schedule a somewhat earlier future review than for a fluent response.

### On a very fast correct response

- Increase memory strength.
- Increase automaticity.
- Extend the interval, but not so aggressively that a single lucky guess creates false mastery.

## 5.7 New knowledge introduction

The scheduler should not introduce new atoms merely because the child has completed a fixed number of questions.

New knowledge should be introduced when:

- Prerequisite concepts are sufficiently secure.
- The current session has capacity.
- The child is not already struggling with too many active atoms.
- The new atom can be introduced through a meaningful interaction.
- A suitable animal-care scenario is available.

A new atom should usually begin with:

1. Concrete quantity or physical action.
2. Visual representation.
3. Spoken or written mathematical language.
4. Symbolic notation.
5. Later retrieval without the full representation.

## 5.8 Interleaving

The game should gradually mix related problem types.

Examples:

- Multiplication and division from the same fact family.
- Addition and subtraction inverse relationships.
- Different tables within the same chore round.
- Different representations of the same fact.
- Previously learned facts mixed with newly introduced facts.

Interleaving should not be used so aggressively that a beginner cannot recognise the underlying concept.

## 5.9 Mastery and retention

Avoid a permanent binary “mastered” flag.

Use states such as:

- Not introduced.
- Exploring.
- Supported.
- Independently recalled.
- Strengthening.
- Stable.
- Due for confirmation.
- Relearning.

A fact considered stable may still return after a long interval.

If a child forgets a previously stable fact, the game should frame this as normal refreshing rather than loss of status.

---

# 6. Mathematics Scope

# 6.1 Initial priority domains

## A. Counting and one-to-one correspondence

- Counting objects.
- Matching one item to one animal.
- Recognising small quantities.
- Understanding that the final count represents the total.
- Comparing more, fewer and equal.

## B. Addition facts

- Single-digit addition.
- Addition within 10.
- Addition within 20.
- Doubles.
- Near doubles.
- Bridging through 10.
- Complements to 10.
- Complements to 20.
- Later complements to 100.

## C. Subtraction facts

- Subtraction within 10.
- Subtraction within 20.
- Difference and removal.
- Missing-part problems.
- Inverse relationship with addition.

## D. Number bonds

- Bonds to 5.
- Bonds to 10.
- Bonds to 20.
- Bonds to 50.
- Bonds to 100.
- Partitioning quantities in multiple ways.

## E. Multiplication concepts

- Equal groups.
- Repeated addition.
- Arrays.
- Rows and columns.
- Scaling.
- Commutativity.
- Relationship to doubling and halving.
- Relationship between known and derived facts.

## F. Multiplication facts

The game should eventually support facts up to `12 × 12`.

A likely introductory progression is:

- ×1
- ×2
- ×10
- ×5
- ×4
- ×8
- ×3
- ×6
- ×9
- ×7
- ×11
- ×12

This is not a rigid requirement. The dependency graph and the child’s existing knowledge should influence the order.

## G. Division concepts

Division must include both major interpretations:

1. **Sharing:**  
   Twelve scoops shared equally among four goats. How many each?

2. **Grouping:**  
   Twelve scoops are available. Each goat needs three. How many goats can be fed?

The game should also teach:

- Division as the inverse of multiplication.
- Equal sharing.
- Group size.
- Number of groups.
- Remainders.
- When a remainder has a practical meaning.
- Why some quantities cannot be divided equally.

## H. Place value facts

- Ten ones make one ten.
- Ten tens make one hundred.
- Digit value.
- Partitioning numbers.
- Recombining quantities.
- Multiplying and dividing by 10 within conceptual limits.
- Comparing numbers.

## I. Fraction, decimal and percentage equivalence

Later content may include:

- One half = 0.5 = 50%.
- One quarter = 0.25 = 25%.
- Three quarters = 0.75 = 75%.
- One tenth = 0.1 = 10%.
- Common simple fractions.
- Equivalent fractions.
- Fractions of quantities.

## J. Other useful fact-memory domains for later consideration

- Doubles and halves.
- Common metric conversions.
- Time facts.
- Days, weeks and months.
- Money combinations.
- Common angle facts.
- Simple shape properties.
- Common fraction complements.
- Multiples and factors.
- Prime numbers.
- Square numbers.

These should only be added where they can be integrated meaningfully.

---

# 7. Curriculum Dependency Graph

The system should store prerequisite relationships.

Example:

```text
equal_groups_concept
    -> multiplication_symbol_meaning
    -> multiply_by_1
    -> multiply_by_2
    -> double_strategy
    -> multiply_by_4
    -> multiply_by_8
```

Another example:

```text
multiply_3_by_4
    <-> multiply_4_by_3
    <-> divide_12_by_3
    <-> divide_12_by_4
    -> array_3_rows_4_columns
    -> array_4_rows_3_columns
```

A fact family should be explicitly represented.

Example fact family:

```text
3 × 4 = 12
4 × 3 = 12
12 ÷ 3 = 4
12 ÷ 4 = 3
```

The system should know that success on one fact provides some evidence, but not complete proof, for the others.

---

# 8. World and Theme

# 8.1 Setting

The initial setting can be described as an animal sanctuary or small mixed animal-care reserve.

This is broader than a conventional farm and permits:

- Familiar domestic animals.
- Small exotic animals.
- Rescue animals.
- Petting-zoo interactions.
- Distinct habitats.
- Animal transport.
- Veterinary care.
- Conservation stories.

The setting can later be reskinned.

## 8.2 Visual style

Recommended presentation:

- 2D isometric view.
- Pseudo-3D depth through layering.
- Tile-based world.
- Soft, readable shapes.
- Strong object silhouettes.
- Calm animation.
- Limited screen clutter.
- Clear interactive highlights.
- Placeholder assets acceptable during prototype development.

The term “isometric” should be used operationally even if the final projection is a slightly modified three-quarter top-down view.

## 8.3 Player role

The player is a junior keeper, sanctuary helper, farmer or reserve manager.

The role should communicate responsibility without implying that the child is solely responsible for animal safety.

An adult keeper character may:

- Introduce new tasks.
- Provide hints.
- Notice incorrect quantities.
- Explain animal needs.
- Confirm when a chore is complete.
- Model mathematical thinking.

## 8.4 Animal characters

Animals should have:

- Names.
- Species.
- Visual identity.
- Temperament.
- Preferred interactions.
- Habitat.
- Care needs.
- Simple animation states.
- Optional accessories.
- Relationship or trust level.
- Distinct sound cues.
- A reason for the child to care about them.

Personality should support motivation, but should not obscure the maths.

## 8.5 Example initial animals

For an MVP:

- Goats.
- Rabbits.
- Chickens.

Reasons:

- Familiar to children.
- Different sizes.
- Different enclosure designs.
- Plausible feeding and grouping tasks.
- Visually distinct.
- Suitable for petting, grooming and free-play interactions.

Later animals may include:

- Sheep.
- Pigs.
- Ponies.
- Ducks.
- Guinea pigs.
- Alpacas.
- Tortoises.
- Meerkats.
- Penguins.
- Otters.
- Small rescue wildlife.

Quantities must remain credible enough that the context does not become absurd.

---

# 9. Core Game Loop

# 9.1 Daily session loop

1. Child enters the reserve.
2. Animals greet or react to the player.
3. A care board shows a small number of tasks.
4. The learning scheduler selects due mathematical atoms.
5. The content system wraps those atoms in suitable chores.
6. The child completes the chores.
7. Incorrect quantities create clear, harmless and correctable consequences.
8. The child sees the correct relationship and resolves the task.
9. Completed care opens optional free play, customisation and exploration.
10. The game records learning evidence locally.
11. The session naturally reaches a stopping point after approximately 10–15 minutes.
12. The child may continue playing.

## 9.2 Session duration

The focused learning portion should be designed around approximately 10–15 minutes.

The system should not require exactly fifteen minutes.

A typical session might contain:

- One brief arrival interaction.
- Three to six chore sequences.
- A mixture of retrieval and conceptual interactions.
- One new idea at most, depending on readiness.
- One free-play reward moment.

The number of mathematical decisions matters more than clock duration.

## 9.3 Continuing beyond the focused session

After the daily care round:

- No additional required learning should be forced immediately.
- Optional maths may continue naturally.
- The player can explore.
- The player can decorate.
- The player can interact with animals.
- The player can replay manipulatives.
- The player can complete stories.
- The player can perform optional extra chores.
- The scheduler may include occasional low-pressure review if the child chooses relevant activities.

## 9.4 Returning after a gap

If the child returns after days or weeks:

- Animals should be fine.
- No guilt-inducing neglect state.
- No lost streak.
- The keeper may say the reserve is glad to see them.
- The scheduler should reassess memory through ordinary play.
- Stable facts may return for confirmation.
- Forgotten facts should move into relearning smoothly.

---

# 10. Chore System

A chore is a meaningful in-world activity containing one or more mathematical decisions.

Each chore template should define:

```text
chore_id
name
domain_tags
supported_atom_patterns
world_location
required_animals
required_props
interaction_sequence
valid_number_ranges
representation_types
error_consequences
hint_sequence
completion_animation
free_play_follow_up
```

# 10.1 Feeding

Possible maths:

- One item per animal.
- Equal amounts per animal.
- Total feed required.
- Number of animals that can be fed.
- Remaining feed.
- Comparing feed amounts.
- Fractional portions.
- Combining feed types.

Examples:

- Four goats need three scoops each.
- Twelve scoops must be shared among four goats.
- Each rabbit needs two carrot pieces; eight pieces are available.
- Six animals need one bucket each; three goats and three sheep are present.
- A feed bin holds twenty scoops and seven have been used.

# 10.2 Water troughs

Possible maths:

- Capacity.
- Missing amount.
- Number bonds.
- Repeated filling.
- Litres and half-litres.
- Comparing volumes.
- Fractions of a tank.

Examples:

- A trough holds 10 units and currently contains 6.
- Three troughs each need 4 buckets.
- Twelve litres are divided equally between three pens.

# 10.3 Mucking out and bedding

Possible maths:

- Number of stalls.
- Shovels per stall.
- Bedding bundles.
- Grouping waste sacks.
- Missing quantities.
- Repeated addition.

Tone should remain light and humorous rather than unpleasant.

# 10.4 Medicine and health checks

Possible maths:

- Number of animals requiring treatment.
- Dose units.
- Timetable intervals.
- Packs containing a fixed number of doses.
- Safe distribution.

For child safety and emotional tone:

- Use fictionalised units and simplified keeper-supervised tasks.
- Do not teach children to dose real animals independently.
- Do not imply severe consequences from mistakes.
- The adult keeper verifies the final result.

# 10.5 Transport

Possible maths:

- Animals per trailer.
- Number of trailers required.
- Equal groups.
- Maximum capacity.
- Remainders.
- Total journey groups.
- Seating or pen arrangements.

Examples:

- Twelve goats, four per trailer.
- Ten rabbits, three carriers each holding three, with one special carrier for the remainder.
- Four trailers with five spaces each.

# 10.6 Enclosure preparation

Possible maths:

- Beds per pen.
- Fence panels.
- Rows and columns.
- Area-like arrays.
- Number of feeding stations.
- Grouping animals by habitat.

# 10.7 Stockroom and vendor

Possible maths:

- Buying exact quantities.
- Packs and units.
- Total cost.
- Change.
- Combining inventory.
- Choosing efficient pack sizes.
- Comparing options.

The vendor is a strong context for retrieving a total before returning to the animals.

Example:

- Four goats need three scoops each.
- Feed is collected by individual scoop in the earliest version.
- Later, bags may contain 5 or 10 scoops, introducing decomposition and number bonds.

# 10.8 Egg and produce collection

Possible maths:

- Arrays.
- Groups of six or twelve.
- Missing items.
- Packaging.
- Counting and subtraction.
- Fractions of a full tray.

# 10.9 Grooming and equipment

Possible maths:

- One brush per animal.
- Pairs of boots or wraps.
- Matching sets.
- Number of accessories.
- Symmetry.
- Sequences and patterns.

These tasks may be more playful and less central to the daily learning round.

---

# 11. Mini-Games

Mini-games introduce concepts, provide manipulatives and create varied evidence of understanding.

# 11.1 Equal sharing

**Purpose:** Understand division as sharing.

**Interaction:**

- Animals stand in a row.
- A pile of feed pieces or buckets is visible.
- The child drags one item at a time or distributes automatically in rounds.
- The child sees whether each animal receives the same quantity.

**Learning evidence:**

- Whether the child creates equal groups.
- Whether they identify the amount per animal.
- Whether they recognise a remainder.
- Whether they can later state the division fact.

**Difficulty scaling:**

- Begin with small visible quantities.
- Add more animals.
- Use grouped items.
- Hide the running count.
- Ask for prediction before distribution.
- Move from concrete manipulation to symbolic input.

# 11.2 Group-making

**Purpose:** Understand division as finding the number of groups.

**Interaction:**

- A feed pile is available.
- Each animal requires a fixed number.
- The child builds complete portions.
- The game asks how many animals can be fed.

**Remainder behaviour:**

- Remaining items stay visibly separate.
- The game asks what the remainder means.
- The answer depends on the context.

# 11.3 Array builder

**Purpose:** Connect multiplication to rows, columns and commutativity.

**Interaction:**

- The child places beds, food bowls, nests or pens in rows.
- The same total can be rearranged.
- Rotating an array demonstrates `3 × 4` and `4 × 3`.

**Later extensions:**

- Missing row.
- Missing column.
- Area models.
- Factor pairs.
- Efficient enclosure design.

# 11.4 Feed order at the vendor

**Purpose:** Retrieve totals in a purposeful setting.

**Interaction:**

- The child reviews animal requirements.
- They order or collect the correct total.
- The vendor may offer individual units or packs.

**Error consequences:**

- Too few means some animals are still waiting.
- Too many means surplus feed must be stored or returned.
- An impossible pack choice prompts decomposition.

# 11.5 Balance and compare

**Purpose:** Equality, number bonds and comparison.

**Interaction:**

- Two carts, troughs or feed pans must balance.
- The child adds the missing quantity.
- The game may represent an equation without immediately using symbolic notation.

# 11.6 Fill to capacity

**Purpose:** Number bonds and subtraction.

**Interaction:**

- A trough, feed bin or medicine tray has a target capacity.
- It is partially filled.
- The child adds the missing amount.

Examples:

- Capacity 10, currently 6.
- Capacity 20, currently 13.
- Capacity 100 units in later content.

# 11.7 Trailer loader

**Purpose:** Multiplication, division, grouping and remainders.

**Interaction:**

- Animals or crates must be allocated to trailers.
- Each trailer has a capacity.
- The child predicts the number of trailers.
- They may then check by loading.

# 11.8 Fractional feed mixer

**Purpose:** Fractions, decimals and percentages.

**Interaction:**

- A fictional feed mix uses simple portions.
- The child fills one half, one quarter or three quarters of a container.
- Equivalent labels can be introduced later.

This should be used only when the child has sufficient conceptual readiness.

# 11.9 Pack and unpack

**Purpose:** Place value.

**Interaction:**

- Ten single items can be bundled into one crate.
- Ten crates can become one pallet.
- The child exchanges units.
- The physical representation supports tens and hundreds.

# 11.10 Family fact sorter

**Purpose:** Connect inverse operations.

**Interaction:**

- A situation produces a total and two factors.
- The child matches multiplication and division statements belonging to it.
- This can be themed as labels for feed crates or animal groups.

---

# 12. Mathematical Task Generation

The task generator should follow this order:

1. Scheduler selects a knowledge atom or concept.
2. System identifies compatible chore templates.
3. System filters by current world state and unlocked content.
4. System checks that quantities are credible.
5. System selects a representation appropriate to the child’s support level.
6. System generates the scenario.
7. Validator checks mathematical correctness and unique solvability.
8. UI presents the task.
9. Attempt data is recorded.
10. World consequence and feedback are shown.

## 12.1 Scenario validity rules

Every generated task must:

- Have a correct answer.
- Have enough information.
- Avoid ambiguous language.
- Use quantities that fit the objects.
- Avoid implausible animal-care claims.
- Avoid introducing unrelated vocabulary difficulty.
- Match the child’s reading level.
- Be solvable through the intended concept.
- Avoid always placing the unknown in the same position.
- Avoid accidental clues from object count unless a concrete representation is intentional.

## 12.2 Variety rules

The same atom should appear across different contexts.

For example, `3 × 4 = 12` should not always mean four goats needing three scoops.

Track recent scenario usage to prevent repetition.

Variation may include:

- Different animal.
- Different item.
- Different wording.
- Different visual layout.
- Different unknown.
- Multiplication or inverse division.
- Concrete, visual or symbolic representation.
- Different chore category.

---

# 13. Feedback and Error Handling

# 13.1 Correct answer

The game should:

- Complete the action.
- Show the relationship visually where useful.
- Use brief positive acknowledgement.
- Avoid excessive celebration for every trivial response.
- Continue the flow.

Example:

- Twelve scoops move into four equal piles of three.
- The goats begin eating.
- A small caption may show `4 × 3 = 12`.

# 13.2 Incorrect total: too few

Example:

- The child collects 10 scoops for four goats needing three each.
- Three goats receive three, and one receives one.
- The final goat looks expectantly at the remaining gap.
- The keeper says, “Each goat needs three. How many more do we need?”

The child then completes the quantity.

# 13.3 Incorrect total: too many

Example:

- Four goats need twelve scoops, but sixteen are collected.
- After equal distribution, four remain.
- The game asks where the extras should go.
- The child may return them to storage.

This demonstrates surplus without suggesting the animals were dangerously overfed.

# 13.4 Unequal division

Example:

- Twelve items are distributed as 4, 3, 3 and 2.
- Animals compare piles.
- The game highlights that the shares are not equal.
- The child redistributes.

# 13.5 Remainders

Remainders should be contextual.

Examples:

- One spare carrot piece can be stored.
- One animal may need a separate carrier.
- Half a fictional scoop may or may not be allowed.
- A trailer cannot be split, so another trailer may be required.
- A remainder may mean not every animal can receive a complete portion.

The game must not teach that every remainder is handled in the same way.

# 13.6 Hint ladder

Hints should progress from light to explicit.

Suggested levels:

1. Repeat or simplify the wording.
2. Highlight the relevant quantities.
3. Show a partial visual representation.
4. Offer a known related fact.
5. Allow the child to manipulate objects.
6. Demonstrate the complete relationship.
7. Ask the child to finish the final step.

Use of hints is recorded but does not create a child-facing penalty.

---

# 14. Progression and Unlocks

# 14.1 Progression structure

Progress should operate on several layers:

- Learning progression.
- Reserve progression.
- Animal relationship progression.
- Cosmetic progression.
- Story progression.
- Tool progression.

## 14.2 Animal unlocks

New animals can be unlocked when the child demonstrates stable competence in relevant areas.

The animal should be the reward, not a literal embodiment of one times table.

Avoid permanently assigning:

- Goats = ×2.
- Rabbits = ×5.
- Hamsters = ×10.

That approach would make the world rigid and could produce implausible quantities.

Instead:

- New animals unlock at broad learning milestones.
- Any suitable animal can generate tasks across several mathematical facts.
- A new habitat may introduce new kinds of quantities or interactions.
- Species can still have characteristic patterns without being confined to one table.

## 14.3 Competence gates

A milestone should consider:

- Minimum conceptual score.
- Minimum number of unassisted spaced successes.
- At least one successful transfer context.
- No severe instability across recent attempts.
- Confirmation after a meaningful delay.

All thresholds should be configurable.

## 14.4 Free-play unlocks

Examples:

- Grooming brush.
- New enclosure decoration.
- Animal accessory.
- Camera mode.
- Additional petting interaction.
- Habitat object.
- New area of the reserve.
- New animal animation.
- Toy for an animal.

Unlocks should not be purchasable in a way that disadvantages learning.

## 14.5 No punitive streaks

The game may acknowledge regular play, but:

- Missing a day must not erase progress.
- Animals must not suffer.
- Rewards must not disappear.
- The child should not be pressured to preserve a streak.

---

# 15. User Experience

# 15.1 Main screens

## Profile selection

- Large child-friendly profile cards.
- Local profiles only.
- Parent settings behind a simple adult gate.

## Reserve map

- Isometric playable world.
- Animals visible.
- Interactive locations highlighted subtly.
- Daily care board accessible.
- No dense HUD.

## Care board

Shows:

- Chores available.
- Animals involved.
- Approximate progress.
- No visible school-style question count unless testing shows it helps.
- No countdown clock.

## Chore scene

- Focused interaction.
- Clear quantities.
- Minimal distractions.
- Optional narration.
- Hint button.
- Back or pause available.

## Animal detail

- Name.
- Simple preferences.
- Care status.
- Relationship.
- Accessories.
- Optional child-safe facts about the species.

## Inventory

- Feed.
- Tools.
- Bedding.
- Cosmetic items.
- Supplies.

Quantities in inventory can provide natural mathematical contexts.

## Parent area

- Protected by an adult gate.
- Shows learning trends.
- Allows content range settings.
- Allows audio and accessibility configuration.
- Supports export or backup later.

# 15.2 Input methods

Support:

- Tapping a number.
- On-screen numeric keypad.
- Drag and drop.
- Repeated distribution.
- Selecting groups.
- Arranging arrays.
- Choosing between visual options.
- Optional spoken narration.

Do not require precise drag control for all tasks.

# 15.3 Child-facing language

Use:

- Short sentences.
- Concrete nouns.
- Spoken support.
- Consistent mathematical terms.
- Minimal unnecessary text.

Avoid:

- “You failed.”
- “Too slow.”
- “Wrong again.”
- “You should know this.”
- School test language.
- Public grades.

---

# 16. Accessibility and Inclusion

The game should be designed to support:

- Children with dyscalculia.
- Children with dyslexia.
- Children with ADHD.
- Autistic children.
- Children with motor difficulties.
- Children with hearing impairment.
- Children with colour-vision differences.
- Children who experience maths anxiety.

Features should include:

- No mandatory timer.
- Adjustable text size.
- High-contrast mode.
- Colour not used as the only signal.
- Optional narration.
- Repeat instruction button.
- Reduced animation mode.
- Reduced sound mode.
- Adjustable interaction speed.
- Tap alternatives for dragging.
- Clear focus states.
- Consistent object placement.
- Ability to pause.
- No loss for interruption.
- Reading complexity independent from mathematical complexity.

The system should not infer a diagnosis.

---

# 17. Parent-Facing Learning Information

The parent dashboard should emphasise durable learning rather than raw daily scores.

Possible views:

- Concepts currently being explored.
- Facts likely to be stable.
- Facts due for refreshing.
- Areas requiring manipulatives.
- Ability to use facts across contexts.
- Recent session duration.
- Confidence trend.
- Optional detailed attempt history.

Avoid presenting a single deceptive percentage such as “87% of maths mastered.”

Better categories:

- Understands with objects.
- Recalls with support.
- Recalls independently.
- Retained after spacing.
- Fluent in varied contexts.
- Needs refreshing.

Response speed may be shown only as a broad private trend and should be framed carefully.

---

# 18. Technical Direction

# 18.1 Recommended engine

Use **Godot 4.x**.

Reasons:

- Open source.
- Strong 2D support.
- Good Android export.
- Suitable for isometric tilemaps.
- Lightweight relative to Unity.
- GDScript is accessible to AI coding systems.
- No dependence on a proprietary cloud service.
- Suitable for local-first architecture.
- Assets and scenes can be swapped later.

## 18.2 Rendering approach

Use a 2D isometric tile-based world.

Recommended implementation:

- `TileMapLayer` or equivalent Godot 4 tilemap workflow.
- Y-sorting for actors and props.
- 2D sprite animation.
- Isometric coordinate conversion where required.
- Camera constrained to the reserve.
- Touch-friendly navigation.
- Optional keyboard and mouse controls for development.

Do not begin with full 3D unless prototype testing proves 2D is inadequate.

## 18.3 Platform

Initial target:

- Android APK.
- Offline operation.
- Landscape orientation is likely preferable for the isometric world, but portrait should be evaluated during prototyping.
- Minimum device specification should target ordinary family Android hardware rather than high-end gaming phones.

## 18.4 Architecture

Recommended major modules:

```text
App
├── ProfileManager
├── SaveManager
├── LearningEngine
│   ├── CurriculumGraph
│   ├── Scheduler
│   ├── AttemptRecorder
│   ├── MasteryEstimator
│   └── TaskSelector
├── ContentEngine
│   ├── ChoreTemplates
│   ├── ScenarioGenerator
│   ├── ScenarioValidator
│   └── DialogueTemplates
├── GameWorld
│   ├── ReserveMap
│   ├── AnimalManager
│   ├── InventoryManager
│   ├── ChoreManager
│   └── ProgressionManager
├── UI
│   ├── ProfileUI
│   ├── WorldUI
│   ├── ChoreUI
│   ├── MiniGameUI
│   ├── ParentUI
│   └── AccessibilityUI
└── BackupAdapter
    ├── LocalExport
    └── FutureNostrAdapter
```

The `LearningEngine` must not directly depend on specific animal scenes.

The `ContentEngine` translates learning needs into world tasks.

## 18.5 Persistence

For the first prototype:

- Use a versioned local JSON save format behind a `SaveManager` interface.
- Use atomic writes.
- Keep a backup copy of the previous valid save.
- Validate data on load.
- Include schema versioning and migrations.

A later production build may move attempt history to SQLite if volume or query complexity requires it.

Suggested file separation:

```text
profiles.json
profile_<id>_learning.json
profile_<id>_world.json
profile_<id>_attempts_<period>.jsonl
settings.json
```

Use append-only JSON Lines for attempt logs if practical.

## 18.6 Optional Nostr backup

Not required for the first prototype.

Future requirements:

- Optional only.
- Encrypted before publication.
- User-controlled keys.
- Supports device-to-device transfer.
- Does not expose child learning data publicly.
- Can back up profile, world and learning state.
- Local game remains authoritative during offline use.
- Conflict resolution is defined before multi-device editing is enabled.

## 18.7 Content data

Mathematical atoms, chore templates and animal definitions should be data-driven.

Example knowledge atom:

```json
{
  "id": "mul_4_3",
  "domain": "multiplication_fact",
  "operands": [4, 3],
  "result": 12,
  "fact_family": ["mul_3_4", "div_12_4", "div_12_3"],
  "prerequisites": ["equal_groups", "mul_2_3"],
  "representations": ["groups", "array", "symbolic"],
  "scenario_tags": ["feeding", "bedding", "transport", "stockroom"]
}
```

Example chore template:

```json
{
  "id": "feed_equal_amount_each",
  "domains": ["multiplication_fact", "division_sharing"],
  "unknown_types": ["total", "amount_per_animal", "animal_count"],
  "animal_count_range": [2, 12],
  "amount_each_range": [1, 12],
  "interaction_modes": ["numeric_entry", "drag_distribution"],
  "error_consequences": ["shortage", "surplus", "unequal_shares"]
}
```

---

# 19. Suggested Godot Scene Structure

```text
Main.tscn
├── AppController
├── AudioManager
├── SaveManager
├── LearningEngine
├── ContentEngine
├── SceneRouter
└── UIOverlay

ReserveWorld.tscn
├── TileMapGround
├── TileMapProps
├── YSortEntities
│   ├── Player
│   ├── Animals
│   └── InteractiveObjects
├── Camera2D
└── WorldUI

ChoreScene.tscn
├── ChoreController
├── PromptPanel
├── InteractionArea
├── HintController
├── FeedbackController
└── CompletionController

MiniGames/
├── EqualSharing.tscn
├── GroupMaking.tscn
├── ArrayBuilder.tscn
├── FillCapacity.tscn
├── TrailerLoader.tscn
└── PackUnpack.tscn
```

Recommended scripts:

```text
learning/knowledge_atom.gd
learning/atom_state.gd
learning/curriculum_graph.gd
learning/scheduler.gd
learning/attempt_record.gd
learning/mastery_estimator.gd

content/chore_template.gd
content/scenario.gd
content/scenario_generator.gd
content/scenario_validator.gd

world/animal_definition.gd
world/animal_instance.gd
world/chore_manager.gd
world/progression_manager.gd
world/inventory_manager.gd

persistence/save_manager.gd
persistence/schema_migrations.gd
```

---

# 20. Data Model

# 20.1 Player profile

```text
id
display_name
avatar_id
created_at
approximate_age
curriculum_start_point
audio_enabled
narration_enabled
reduced_motion
high_contrast
input_preferences
parent_settings
```

# 20.2 Knowledge atom

```text
id
domain
subdomain
operands
result
symbolic_forms
fact_family_ids
prerequisite_ids
derived_strategy_ids
representation_ids
scenario_tags
difficulty_default
curriculum_tags
```

# 20.3 Player atom state

```text
profile_id
atom_id
introduced
concept_score
memory_strength
automaticity_score
transfer_score
difficulty
stability_seconds
last_attempt_at
last_success_at
next_due_at
attempt_count
success_count
unassisted_success_count
recent_context_ids
recent_error_types
support_level
```

# 20.4 Animal definition

```text
species_id
display_name
habitat_type
sprite_set
animation_set
sound_set
care_task_tags
quantity_constraints
personality_templates
unlock_requirements
```

# 20.5 Animal instance

```text
animal_id
species_id
name
habitat_id
relationship_level
accessories
animation_state
care_state
story_flags
```

# 20.6 Chore instance

```text
chore_instance_id
template_id
generated_at
scheduled_atom_ids
animal_ids
scenario_parameters
interaction_mode
support_level
completion_state
attempt_ids
world_outcome
```

# 20.7 Session

```text
session_id
profile_id
started_at
ended_at
focused_round_completed
chore_ids
atoms_reviewed
new_atoms_introduced
free_play_duration
interrupted
```

---

# 21. Task Selection Logic

Illustrative pseudocode:

```text
function build_daily_care_round(profile):
    due_atoms = scheduler.get_due_atoms(profile)
    fragile_atoms = scheduler.get_fragile_recent_atoms(profile)
    candidate_new_atoms = curriculum.get_ready_new_atoms(profile)

    selected = []

    selected += choose_due_atoms(
        due_atoms,
        target_count = 3,
        favour_target_retrieval_difficulty = true,
        avoid_same_fact_family_repetition = true
    )

    selected += choose_fragile_atoms(
        fragile_atoms,
        target_count = 1,
        avoid_immediate_repeat = true
    )

    if session_capacity_allows_new_learning(profile):
        selected += choose_new_atoms(candidate_new_atoms, target_count = 1)

    selected = interleave(selected)
    chores = content_engine.wrap_atoms_in_chore_sequence(selected)

    return chores
```

For each atom:

```text
function select_representation(atom_state):
    if atom_state.concept_score is low:
        return concrete_or_manipulative

    if atom_state.memory_strength is low:
        return visual_with_optional_support

    if atom_state.transfer_score is low:
        return unfamiliar_context

    if atom_state.automaticity_score is low:
        return concise_retrieval_without_visible_timer

    return varied_confirmation_context
```

---

# 22. Prototype Memory Update Heuristic

This is deliberately provisional and should be replaced or refined after research.

```text
function update_atom_state(state, attempt):
    if attempt.correct and not attempt.completed_with_hint:
        state.memory_strength += gain_based_on_interval(attempt.previous_interval)
        state.concept_score += concept_gain(attempt.interaction_type)
        state.transfer_score += context_novelty_gain(attempt.scenario_id)
        state.automaticity_score += latency_gain(attempt.response_latency_ms)
        state.stability_seconds *= stability_multiplier(attempt)
        state.next_due_at = now + state.stability_seconds

    elif attempt.correct and attempt.completed_with_hint:
        state.concept_score += supported_concept_gain(attempt.hint_level)
        state.memory_strength += small_gain
        state.stability_seconds = short_supported_interval(state)
        state.next_due_at = now + state.stability_seconds

    else:
        state.memory_strength *= failure_reduction
        state.automaticity_score *= mild_reduction
        state.recent_error_count += 1
        state.stability_seconds = relearning_interval(state)
        state.next_due_at = now + state.stability_seconds
```

Important:

- Gains should be capped.
- One response must not cause a huge mastery jump.
- Long-interval success should be stronger evidence than immediate repetition.
- Fast guessing should be guarded against.
- Supported success should not be treated as independent recall.
- All constants must be configuration values rather than hard-coded throughout the codebase.

---

# 23. Game Economy

The game should use a simple non-commercial in-game economy, if any.

Possible resources:

- Care tokens earned by completing meaningful tasks.
- Decoration materials.
- Habitat stars.
- Animal friendship.
- Photo album items.

Rules:

- No real-money purchases in the child experience.
- No loot boxes.
- No random reward schedule designed to encourage compulsive use.
- No energy system that blocks learning.
- No currency loss for wrong answers.
- No academic advantage sold to parents.

For an MVP, the economy may be omitted entirely in favour of direct unlocks.

---

# 24. Audio and Animation

Audio should support comprehension and emotional tone.

Include:

- Optional narration of instructions.
- Animal sounds.
- Soft confirmation sounds.
- Distinct but non-harsh correction sound.
- Ambient reserve sound.
- Repeat narration button.

Animation states may include:

- Idle.
- Greeting.
- Waiting.
- Eating.
- Drinking.
- Curious.
- Mildly grumpy.
- Happy.
- Grooming.
- Playing.
- Travelling.

Incorrect answers should not trigger dramatic distress animation.

---

# 25. Notifications

The first version does not require notifications.

If added later:

- Notifications must be optional.
- Do not imply animals are suffering.
- Do not use guilt.
- Do not pressure daily streak maintenance.
- A suitable notification might be: “The reserve has some new jobs when you next visit.”

---

# 26. MVP Scope

The MVP should prove that meaningful animal-care gameplay and adaptive learning can work together.

## 26.1 MVP learning content

- Number bonds to 10.
- Multiplication as equal groups.
- Multiplication facts for ×1, ×2, ×5 and ×10.
- Division as equal sharing.
- Division as grouping.
- Fact-family relationships for included tables.

## 26.2 MVP world content

- One small reserve map.
- Three animal species.
- One adult keeper character.
- Feed store.
- Three enclosures.
- Water point.
- Storage shed.
- Simple free-play area.

## 26.3 MVP chores

- Feeding total required.
- Equal sharing.
- Group-making.
- Fill the trough to capacity.
- Trailer or pen grouping.

## 26.4 MVP mini-games

- Equal Sharing.
- Group Making.
- Array Builder.
- Fill to Capacity.
- Vendor Collection.

## 26.5 MVP technical features

- Android APK export.
- Local profiles.
- Local save.
- Data-driven knowledge atoms.
- Basic adaptive scheduler.
- Attempt logging.
- Daily care round.
- Optional continued play.
- Placeholder isometric assets.
- Basic parent summary.
- Accessibility basics.
- No internet requirement.

## 26.6 MVP art requirements

- Placeholder tileset.
- Player sprite.
- Keeper sprite.
- Three animal sprite sets.
- Feed item.
- Bucket.
- Trough.
- Trailer or pen.
- Storage props.
- Simple UI icons.

Art quality should not block testing.

---

# 27. Post-MVP Expansion

## Phase 2

- More multiplication tables.
- Wider addition and subtraction.
- More animals.
- More habitats.
- Improved scheduler.
- Parent learning dashboard.
- Audio narration.
- More scenario variety.
- Story progression.

## Phase 3

- Full facts to 12 × 12.
- Wider division.
- Place value.
- Fractions and equivalence.
- Money and measure.
- Optional encrypted backup.
- Device transfer.
- Additional accessibility modes.

## Phase 4

- Teacher or home-education management tools.
- Curriculum configuration.
- Local classroom mode.
- Content authoring tools.
- Additional languages.
- Optional community-created content with strict validation.

---

# 28. Acceptance Criteria

The prototype should be considered successful only if the following are true.

## Learning

- Each child profile has independent atom-level state.
- A correct answer immediately repeated does not count as strong long-term evidence.
- Facts return after variable intervals.
- Incorrect answers receive meaningful feedback and later review.
- The game can distinguish supported and unsupported success.
- Response time is recorded privately.
- The child is not shown a countdown timer during core tasks.
- Multiplication and division are represented concretely as well as symbolically.
- The same fact can appear in multiple contexts.

## Gameplay

- The child can walk around an isometric reserve.
- Chores arise from visible animal needs.
- Completing maths visibly resolves the chore.
- Too few, too many and unequal quantities create distinct correctable outcomes.
- The child can continue into free play after the focused round.
- Animals remain safe regardless of mistakes or absence.
- At least three animal species have distinct interactions.

## Technical

- The game runs without internet.
- Progress persists after closing the app.
- Save data is versioned.
- Learning logic is separate from animal presentation.
- Chore templates are data-driven.
- APK can be installed on a test Android phone.
- Placeholder assets can be replaced without rewriting core logic.

## Ethical and accessibility

- No public leaderboard.
- No punitive streak.
- No advertising.
- No required account.
- No guilt-based notifications.
- Narration can be repeated.
- Core play is possible without rapid input.
- Errors do not produce harsh failure states.

---

# 29. Open Design Decisions

These decisions remain deliberately unresolved and should be tested rather than guessed.

1. Farm, zoo, sanctuary or reserve as the final framing.
2. Exact target age range for the first release.
3. Landscape or portrait orientation.
4. Whether the player directly walks around or taps destinations.
5. Exact length and number of daily chores.
6. How much free play should be available before chores.
7. Whether child-facing progress should show any learning indicators.
8. Whether the parent sets curriculum limits manually.
9. How animal unlocks relate to learning milestones.
10. Whether an adult keeper gives all instructions or animals communicate needs visually.
11. Whether symbolic equations appear during the first interaction or only after manipulation.
12. How often a failed atom should return within the same session.
13. Whether optional confidence ratings are useful for older children.
14. Whether the reserve operates in real time or only while the game is open.
15. Whether accessories are purely cosmetic or unlock interactions.
16. Whether multiple mathematical decisions can appear in one complex chore.
17. How to prevent word-reading difficulty from distorting maths measurement.
18. Whether local parent data can be exported in a human-readable report.
19. Whether the eventual project should support desktop builds.
20. How Nostr identity and backup should work without adding friction.

---

# 30. Recommended Deep Research Programme

The following research should be completed before treating the learning model as final. The current specification should be understood as a strong design hypothesis, not a validated scientific implementation.

# 30.1 Retrieval practice and long-term retention

Research questions:

- What retrieval success probability produces the best durable learning?
- How much benefit comes from effortful retrieval compared with easy successful recall?
- What happens when a child attempts retrieval and fails?
- What feedback timing is most effective after an error?
- When should the same fact be revisited after failure?
- How do retrieval schedules differ for children of different ages?
- How many retrievals across how many days indicate durable learning?
- What evidence distinguishes temporary familiarity from retrievable memory?

# 30.2 Spaced repetition algorithms

Compare:

- Leitner systems.
- SuperMemo approaches.
- SM-2.
- FSRS.
- Half-life regression.
- Bayesian knowledge tracing.
- Performance Factors Analysis.
- Item-response models.
- Deep knowledge tracing.
- Simpler interpretable heuristics suitable for children.

Research should determine:

- Which model works with sparse child data.
- Which model handles changing response latency.
- Which model can represent conceptual understanding separately from recall.
- How to avoid overfitting to noisy interactions.
- How to initialise a new child.
- How to deal with long absences.
- How to combine facts within a family.

# 30.3 Response latency as evidence

Research questions:

- How reliable is response time as a proxy for automaticity?
- How should latency be normalised by age and interaction type?
- How should reading time be separated from mathematical thinking?
- How should motor difficulty be separated from recall?
- Is first-action latency more useful than completion time?
- What latency changes genuinely predict future retention?
- How should guesses be detected?
- Should the model use confidence as well as latency?

# 30.4 Errorful learning and corrective feedback

Research questions:

- When does an unsuccessful retrieval attempt improve later learning?
- What kind of immediate correction is most effective?
- Is it useful to ask the child to generate an answer before showing support?
- When does repeated failure become harmful?
- How should misconceptions be distinguished from memory lapses?
- How soon should a corrected item return?
- Should the child reconstruct the answer using manipulatives after an error?

# 30.5 Interleaving versus blocked practice

Research questions:

- When should a child practise one operation repeatedly?
- When should multiplication and division be mixed?
- When should different tables be mixed?
- How much contextual variation supports transfer?
- Can too much variation prevent pattern recognition?
- What is the best progression from blocked introduction to interleaved retrieval?

# 30.6 Mathematics learning progression

Research should review:

- Development of counting and cardinality.
- Addition and subtraction fact development.
- Number-bond learning.
- Equal groups and arrays.
- Multiplicative reasoning.
- Division as sharing and grouping.
- Fact-family learning.
- Commutativity.
- Derived fact strategies.
- Progression of multiplication tables.
- Role of manipulatives.
- Concrete–pictorial–abstract progression.
- Place value.
- Fractions, decimals and percentages.

The research should not simply copy the current school sequence. It should evaluate the strongest evidence for conceptual and durable learning.

# 30.7 Times-table acquisition

Research questions:

- What order of tables is best supported?
- Is table-by-table teaching optimal?
- Which facts should be derived from other facts?
- What is the role of doubling, halving and ×10/×5 relationships?
- When should commutative pairs be introduced?
- How should square facts be treated?
- How should division facts be integrated?
- What level of fluency is useful without creating speed anxiety?
- How does the UK Multiplication Tables Check influence current teaching behaviour?
- What aspects of products such as TT Rock Stars improve performance, and which may not improve retention or understanding?

# 30.8 Transfer from game context to abstract mathematics

Research questions:

- Does contextualised practice improve or hinder symbolic fluency?
- How should the game fade visual support?
- When should equations be displayed?
- How many contexts are needed before transfer is likely?
- How can the game test whether the child recognises the same structure in a novel situation?
- How can surface details avoid distracting from the mathematical relationship?

# 30.9 Maths anxiety and timed performance

Research questions:

- How do visible timers affect different children?
- Which children benefit or suffer from speed-based practice?
- How should the game build automaticity without timer pressure?
- What feedback language reduces anxiety?
- How do competition and leaderboards affect motivation and performance?
- How can private timing be used ethically?
- What signs suggest the session should reduce difficulty?

# 30.10 Motivation and game design

Research questions:

- What makes care games motivating for children?
- How should chores and free play be balanced?
- Does gating free play behind chores create healthy structure or resentment?
- Which rewards support intrinsic motivation?
- How can animal relationships motivate return without guilt?
- How much narrative is useful?
- How long is the ideal focused session by age?
- What causes children to continue voluntarily after the learning round?
- How much task variety is required?
- How should repetition be disguised without obscuring learning?

# 30.11 Child development and session length

Research questions:

- Appropriate focused session duration by age.
- Number of new facts per session.
- Number of retrievals per fact.
- Working-memory limits.
- Reading-load limits.
- Fine-motor considerations.
- Appropriate complexity of multi-step chores.
- Differences between ages 5–7, 7–9 and 9–11.

# 30.12 Neurodiversity and accessibility

Research should cover:

- Dyscalculia.
- Dyslexia.
- ADHD.
- Autism.
- Developmental coordination difficulties.
- Visual-processing differences.
- Auditory-processing differences.
- Maths anxiety.

The goal is to identify interface adaptations without claiming diagnosis or forcing children into labelled modes.

# 30.13 Animal-care realism

Research questions:

- Which chores are credible for each species?
- Which quantities are sensible?
- Which scenarios risk teaching unsafe real-world animal care?
- How should medicine be fictionalised?
- Which animal behaviours communicate shortage, surplus and inequality without distress?
- Which animals are most appealing to the target age?
- Are there cultural differences in familiarity with farm and zoo animals?

# 30.14 Competitor analysis

Products and categories to examine may include:

- TT Rock Stars.
- DoodleMaths.
- Sumdog.
- Times Tables Games.
- Khan Academy Kids.
- DragonBox.
- Prodigy.
- SplashLearn.
- Mathseeds.
- Montessori maths apps.
- Spaced-repetition learning apps.
- Virtual pet and animal-care games.
- Farm and zoo management games for children.

Research should identify:

- Core loops.
- Use of speed.
- Use of competition.
- Adaptation methods.
- Parent reporting.
- Conceptual representations.
- Retention claims.
- Reward systems.
- Pricing.
- Privacy.
- Offline support.
- Gaps this game can occupy.

# 30.15 Ethical child-product design

Research questions:

- Relevant UK child privacy rules.
- Age-appropriate design obligations.
- Data minimisation.
- Parent consent.
- Local analytics.
- Notification ethics.
- Avoidance of dark patterns.
- Accessibility expectations.
- Advertising restrictions.
- Safe backup architecture.

# 30.16 Technical research

Research areas:

- Best Godot 4 isometric workflow.
- Android performance on low-cost devices.
- Touch input for isometric navigation.
- Save integrity.
- Local encrypted storage.
- JSON versus SQLite.
- Godot automated testing.
- Data-driven content validation.
- Asset pipelines.
- Accessibility in Godot.
- Nostr encrypted backup patterns.
- Safe key handling for child profiles.
- Device-to-device migration.

# 30.17 Validation and experimental design

The project should define tests for its key claims.

Possible studies:

- Compare immediate repetition with adaptive spacing.
- Compare abstract prompts with contextual prompts.
- Compare contextual-only learning with context plus symbolic fading.
- Compare visible timing with hidden timing.
- Measure retention after one week, one month and longer.
- Test whether skills transfer to paper questions.
- Test whether children voluntarily continue playing.
- Observe frustration and hint use.
- Interview parents and teachers.
- Compare children who already know the facts with children learning them for the first time.

Success metrics should include:

- Delayed recall.
- Transfer.
- Conceptual explanation.
- Reduced support use.
- Voluntary engagement.
- Anxiety or frustration indicators.
- Parent trust.
- Child enjoyment.

---

# 31. Immediate Next Design Work

Before full production, the next practical design tasks should be:

1. Define the MVP knowledge-atom set.
2. Draw the curriculum dependency graph.
3. Define the first five chore templates.
4. Define the first three mini-games in interaction detail.
5. Specify the prototype scheduler constants.
6. Create paper or clickable prototypes.
7. Test whether children understand the animal-care purpose.
8. Test whether the chores feel like play rather than disguised worksheets.
9. Build one complete vertical slice in Godot.
10. Conduct the deep research programme and revise this specification.

---

# 32. First-Prototype Summary

The first prototype (originally planned as an offline Android Godot build; see the platform strategy note, which supersedes the engine choice) should have the following essential characteristics:

- A 2D isometric animal reserve.
- Local child profiles.
- Three animals.
- Daily animal-care chores.
- Number bonds, multiplication and division content.
- Concrete mini-games for sharing, grouping and arrays.
- A hidden adaptive scheduler.
- Per-atom tracking of concept, memory, automaticity and transfer.
- Private response latency tracking.
- No visible timer.
- Harmless, reversible consequences for wrong quantities.
- Immediate corrective feedback.
- Later spaced revisiting.
- Approximately 10–15 minutes of focused daily care.
- Free play after the care round.
- Local versioned save data.
- Data-driven maths and chore definitions.
- Replaceable placeholder art.
- No account, internet, advertising, leaderboard or punitive streak.

The prototype should demonstrate the complete loop with a small amount of polished content rather than attempting the entire curriculum with shallow interactions.
