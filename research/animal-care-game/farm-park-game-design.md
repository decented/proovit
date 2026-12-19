# Little Acres — Game vision and delivery plan

**19 December 2026 · Home-educating families first, schools second.**

[Little Acres moonshot and market garden](#a-companion-planted-market-garden) · [Delivery roadmap](#delivery-roadmap)

The local build includes short visits, the stall, a picnic, the market garden, strategy activities and the [six-world map](little_acres_six_world_roadmap.md#local-implementation). The [release record](../../game/docs/roadmap-verification.md) separates tested software from open research. The earlier farm examples and measurements below remain as history. Household participation and physical-device trials are optional.

A child comes back to Little Acres because there is something on *their* farm they want to do. They can picture six cartons filling, work out how many eggs are needed, and see where their answer went. Later, setting places for lunch, that same child sees six groups of four and knows where to start. We want the child to have a farm worth returning to and maths they can take away from it.

For a home educator, the promise is equally specific. Open a browser on the family device, let each child choose their keeper, and do as much of the morning as suits today. The game remembers where each person was. The adult can join in for pleasure, leave a confident child to play, or look afterwards and find one good idea to pick up at the kitchen table. The family chooses the rhythm. Free, open-source play and local records are part of that promise.

The plan below governs the current game experience and delivery order. The August specification below it preserves the original world and economy design. Where the two differ, use today's rules for visit length, question-first activities, error recovery and market priority. The [platform roadmap](../vision-and-roadmap.md) governs expansion beyond this game.

## What a week on the farm should feel like

| Moment | The child's experience | What the team must make happen |
|---|---|---|
| First 90 seconds, design target | “Those are my goats. I can feed them.” A child can hear the invitation, choose a job and understand what the goats need. A confident child can go straight to the quantity. | Give the animal, the question, the pieces and the answer control one clear focus. Make the care board reachable with touch or keyboard. Touring and learning to steer can wait. |
| A short visit, around five minutes | “I fed them. I'll do the rabbits next time.” The care board shows the completed pen and offers another job or a way to save and leave. | Preserve the same keeper, pen, morning and completed work across a reload. A sibling can use another profile in between. Time estimates are design targets, never deadlines. |
| A whole farm day, around 10–15 minutes | “The animals are ready. Now I can invite people in.” The child opens the visitor gate, sees people enjoying the farm, counts their gifts and chooses whether to spend or save. | Start with the gate closed. After the last care job, guide the first-time keeper to the gate and explain its purpose. Honour the reminder preference. A morning can span several visits. |
| Three visits, whenever they fit | “I want to finish our egg stall.” On one visit the child picks a sign for the stall. On another they pack an order. On the third they put it out and see a visitor use the stall. Their sign stays there. | Build this one small project beside the existing stall. Make the first contribution possible after a single job. Save each contribution once, offer the next one on return and let the keeper change activities freely. The local build supports each contribution and visitor collection. The existing duck pond remains a longer-term savings goal. |
| A later week | A confident keeper starts seeing the answer before touching the eggs. Another still uses the cartons and can also build the stall. An adult knows which idea is worth revisiting during lunch. | Revisit the relationship in a different situation and occasionally away from the farm. Keep help available. Completion, independent work with pieces, independent recall and adult assistance have different meanings in the record. |

Art and sound serve the keeper. Four distinct eggs must fit visibly in each carton. A goat crossing to a newly filled feeder tells the child what they accomplished. A child using reduced motion should get the same information from the filled feeder, the goats' positions and the completed job. Spend polish time on scenes where a child makes a decision or sees its result.

## What every activity owes the child

1. State the job as an answerable question up front, with the quantity and unit clear. Offer typing or tapping an answer alongside placing, grouping, sharing or undoing one piece at a time. Accept either route throughout.
2. On a correct answer, say it is right and complete the remaining farm action once. A child who has arranged half the eggs sees the rest fill the empty places. A child who has arranged them all keeps their arrangement. Record how the child actually solved it.
3. On a first miss, clearly invite another try and keep their useful work. After a second miss, show a relevant step and return control. If a keeper types 6 for six cartons of four, draw attention to the four spaces inside one carton. The grown-up can see that help was used. A mistake never puts an animal at risk.
4. Make the same interaction work with keyboard, touch, large targets and spoken prompts. Keep ordinary practice untimed. Revisiting after a long gap must feel like returning to one's own farm.

**Two learning sequences to build and audit first**

| Relationship | Teach it on the farm | Look for it later |
|---|---|---|
| Making ten and finding a missing part | A ten-space feed tray has eight pieces. “How many more will fill the tray?” The child can enter 2 or place the pieces. After two misses, show the occupied spaces and invite them to count the gaps. Later show a full tray with eight used and ask how many remain. | Another day, ask a new missing-part question without the tray. At home, offer eight spoons and ten places. Record whether the child found the two missing spoons and which supports they chose. |
| Equal groups, multiplication and inverse division | Six cartons each hold four eggs. “How many eggs will fill the cartons?” Filling one carton exposes a group of four. Later the stall has 24 eggs to pack four per box. “How many boxes do we need?” Six is now the answer. | Revisit 6 × 4 without cartons. Separately, offer 24 chairs for tables of four and ask how many tables to set out. A remembered product and a successful new grouping problem answer different questions. |

**The grown-up's view.** A useful weekly note might read, “Sam found two empty spaces in a tray of ten on their own. With the eggs, one worked example helped them pack groups of four. Next time you lay the table, try putting out four spoons on each of three tables for a pretend café.” Every statement about a child must trace to their own saved work. Offer one optional off-screen idea, a dated printable note for a family logbook and a clear indication when an idea has yet to be seen. Siblings have separate records. A parent who never opens the report still gets the complete farm.

## Where to compete first

Give home educators a reason to choose Little Acres for the part of the week when a child needs to *understand* a number relationship, practise it independently and put it to use later. Take fact-level fluency seriously alongside Times Tables Rock Stars, give foundations the care NumBots gives them, make independent entry as approachable as Khan Academy Kids, and aim for an explanation as responsive to the child's work as Synthesis Tutor's. The game earns its place when a family can name something the child understood and something on the farm they want to do next. The [competitive comparison](../vision-and-roadmap.md#what-children-and-schools-can-already-choose) links each product and the choices it informed.

A home-education co-op or library session can use the same link and demonstrate one job. The first school use is a teacher with a small mixed-readiness group. Local profiles, accessibility, fact coverage and an honest learning record serve both settings. Class lists, a shared weekly focus and a teacher's aggregate report become a separate investment once families are choosing the game and the school trial has an owner.

## Delivery roadmap

Ship each build as soon as its acceptance checks pass. The order below describes dependencies. The seven-day recall interval is a measurement window and runs independently of engineering. The current build includes seven starter care jobs, fourteen activity types, question-first interaction, saved farms, a local parent area, an egg stall and the unlockable duck pond. Return motivation and learning away from the farm remain open. [Build baseline](../vision-and-roadmap.md#3-where-things-stand)

| Order | Deliverable and owner | Ready when |
|---|---|---|
| Short visits | **A short visit.** Game engineering adds an explicit stop after one job. Align the family guidance with it. Write the two example sequences above and use them as acceptance cases. | A keeper finishes one job, saves from the board and can resume the same day after a reload. Gate, wallet, completed and remaining jobs agree. Existing first-visit and full-day routes still work. |
| Exact maths | **Trustworthy maths and saves.** Maths/content lead follows both example families through generation, on-screen wording, solver, feedback and evidence. Engineering exercises both input routes, interruption after a hint, two siblings alternating and offline relaunch. Record where a requested fact can fall back to a different task. | An audit identifies each actual fact, representation and level of help credited. Close mismatches before using those records in the family note. Both siblings recover their own work. Repeat the full day on a physical low-end Chromebook and Android tablet as hardware becomes available. |
| Farm project | **A reason to return.** Game design and engineering build the three-visit stall project above, using the existing stall, visitor and save system. Allow choosing between two signs, pausing and resuming. Provide an explicit invitation on return. | A child can contribute on a short visit. Existing saves can start the project. Reloading never duplicates an order, reward or decoration. A visitor uses the completed stall, including with reduced motion. The project works for keepers practising bonds as well as tables. |
| Family records | **A family can use the evidence.** Build on the local parent progress panel. Ship a short weekly example, one optional kitchen-table activity, a print view and a first-visit guide. Link directly from the existing home-education page. | Seed two contrasting keeper histories. Printed and on-screen records match the selected child and date range. Supported work, independent work and ideas still unseen stay distinguishable. Printing and subsequent play work offline after setup. |
| Home release | **A home edition worth sharing.** Prepare a no-account start guide, shared-device recovery instructions, a two-minute co-op demonstration and a public list of verified maths coverage and device results. Audit the playable tables to 12 × 12 and their inverse division facts for generation, presentation and evidence. Fix gaps in the starting families first. | Families can start from the home-education page, try one job and return on their own device. Publish verified coverage and limits. Use the family decision below to choose between widening reach, repairing a learning sequence or improving the reason to return. |
| Further projects | **Picnic and reusable maths.** Share fruit between the Oak and Willow tables. Make halves and quarters concrete and carry the same question model to the next destination. | Reload each dish, recover the arrangement and earlier help, and check the finished picnic on the grass. Travel to a second world and check both saves. |

**Original reproduction cases, before the fix on 7 December.** A browser playthrough completed goat feeding, used the new save button, reloaded and restored day one with that pen ticked, nine jobs available, the same wallet and the gate closed. On the production build, two sibling profiles completed different jobs, left the farm, then reloaded and resumed offline with only their own job ticked. A simulated failed save kept the care board open, offered a retry and saved successfully on the next attempt. The production build and all 1,214 automated tests passed. A separate generator check used the shipped starter world, the feeding or egg-collection context, the due-fact intent and six deterministic seeds (0–5) per case. It checked the quantities actually presented. These are reproducible examples, not frequencies experienced by families.

| Requested relationship | What the generator delivered | Release consequence |
|---|---|---|
| 8 + 2 = 10 | Seed 0 gave a ten-space feed tray with eight filled. Seed 1 gave an 18-space tray with nine filled. | Keep both as playable tasks. Only credit the bond to ten when the quantities support it. |
| 4 × 6 = 24 | Seed 1 gave four boxes of six, with 24 as the answer. Seed 5 gave four rows of two, with 8 as the answer. | Route a fact-specific check to a compatible template. Ordinary array practice can still use either arrangement. |
| 24 ÷ 4 = 6 | Seed 0 gave fifteen eggs, five to a box, with three boxes as the answer. None of the six seeds asked for the number of groups of four in 24. | Verify the divisor, total **and the missing quantity** before recording independent division recall. |

For reproduction, use the existing generator test fixtures with `makeRealGenerator()`, `realStarterWorld()`, `createRng(seed, atomId)` and the relevant `scenarioTag`, starting a fresh generator per case. The ordinary chore completion path passes the scheduled intent into the learning record. The shipped generator now compares the operation, operands and missing quantity on both generated and fallback tasks. The completion path repeats the check when resuming an existing task. The weekly note reads the delivered question or reconstructs an older example from its versioned solution and saved quantities. [Generator fixtures](../../game/tests/generator.test.ts) · [Chore completion and learning record](../../game/src/app/game.ts)

**Local release.** The packaged home edition includes the egg-stall project, keeper-specific printable weekly note, family start guide, co-op demonstration, kitchen-table activity and optional local group roster with a seven-day focus. Prepare the release with `npm run build:site` in `game/`. It includes a [family guide](../../site/home-education/first-visits/index.html) and [pilot sheets](../../site/schools/field-notes/index.html). No real participant outcomes have been collected. Keep the family and school release decisions separate from engineering completion.

**Earlier release checks, 7 December 2026.** On the packaged game, a keeper picked the clover sign, resumed an unfinished order offline, stocked the counter, finished all ten jobs and opened the gate. A visitor collected the order. The adult printed the keeper's note and group note while offline, created two more keeper aliases and assigned equal groups. One of those keepers started a separate farm and received 24 ÷ 4 in their first job. At that point the generator suite included the unit facts, which have since retired from practice. A scene test checks the pickup beside the actual office counter with normal and reduced motion. The full suite passed 1,221 tests. In a separate 1024 × 768 touch-browser run, the ten-space order survived an offline reload after a miss, gave help on the second miss, and appeared as supported work in the printed weekly note. These checks establish software behaviour. Use the field sheets for voluntary return and learning decisions. [Task-generation tests](../../game/tests/generator.test.ts) · [World behaviour tests](../../game/src/world/world-behaviour.test.ts)

**Family release update, 7 December 2026.** A returning keeper can pick up an unfinished egg stall from the farm picker. Pip’s tour controls stay on screen when she walks beyond the edge of the camera. In Grown-ups, the printable maths map shows the selected keeper’s latest completed questions by topic and by times table. A browser playthrough recorded a test keeper answering 24 ÷ 4, left the corresponding multiplication entry empty and kept the sibling’s map separate. Both the kitchen-table activity and the pilot observation sheet opened and printed while the browser was offline. The production build and 1,225 automated tests passed. Physical-device checks and voluntary family observations remain open.

**Choosing what to practise.** In Grown-ups → Maths coverage, a family can select any times table from 2 to 12 or number bonds to 5, 10 or 20. Up to three morning jobs use that focus, with ordinary jobs in between. A family can make this choice while naming a keeper, before the first job. A shared-device co-op or school group can set its own table or number bonds. The first suitable job uses the group focus before the keeper’s individual choice. The group note identifies each pupil’s latest matching example and gives an activity for that focus. Each fact’s due date informs selection. A keeper who chooses “Not today” on a focused job can leave that focus for the remainder of the farm day. Families can change or clear the choice from the same map. After a second miss, the shared answer panel gives a worked starting step for supported arithmetic and retains the clue when the keeper resumes.

**Returning to the farm.** After collection, the stall sign leads to another customer order. The keeper chooses a ten-egg box or boxes of four. The quantities vary between orders, and an incoming customer collects freshly stocked eggs at the office while the gate is open. If the day’s visitors have all arrived, someone can come just for the order. The sign and completed deliveries survive a reload.

**Help after two tries.** For six cartons of four, an answer of six prompts Pip to point out how many pieces are in one group. An answer of four prompts the child to count the remaining groups. An answer of ten prompts them to build six groups of four. Each clue offers one group of countable dots and a “Hear the clue” button. Refreshing the tab reselects the keeper who was playing, including on a shared device. They can return to the same clue and their edited answer. The grown-up’s note records the support the keeper received.

**Repeatable release checks.** Run `npm run test:play` in `game/` to build a production copy and exercise the home-education entry, local PIN, keeper focus, direct entry, offline saves and adult report with disposable keepers. The [generator suite](../../game/tests/generator.test.ts) checks 748 multiplication and division combinations and 76 bond combinations across four chore types. The [first-day audit](../../game/tests/home-fact-audit.test.ts) exercises all 206 facts on each of the seven actual starter cards with one goat and one hen. It submits the independently solved answer through the activity form and compares the resulting first response, final response and grown-up example with the prompt. The audit checks direct entry. Separate interaction tests cover pieces and help. The map can report a first-try answer after at least seven days since a previous completed question for the same fact. It checks the recorded attempts for an intervening exposure and excludes resumed instances. A reported gap describes practice recorded on this device. Independent play and learning away from the game still require real observations.

**18 December 2026.** The [browser checks](../../game/README.md#run-it) open the offline observation sheets and verify all ten places for lunch and all sixteen seats at the café tables. With `--stall`, they finish the seven jobs, measure one visit, reload offline between customer orders, count each coin and check the wallet after another reload. The game only displays the frame measurements in Grown-ups. The adult can clear them, and a reload discards them. [Build and device results](../vision-and-roadmap.md#local-verification-and-field-checks-18-december-2026)

**What the release can demonstrate.**

| Requirement | Check on the packaged game |
|---|---|
| A child can answer immediately or place pieces | The shared activity tests exercise retries, help, completion and a single recorded outcome across the activity registry. A 144-egg regression checks every position after a direct answer with ordinary motion enabled. |
| The gate and stall give a reason to return | A test keeper completed the morning jobs, walked to the gate, opened it and received two successive customer collections. The later order used different quantities and the original stall sign. |
| Siblings and groups can practise different maths | A nine-times-table keeper and an eleven-times-table group pupil completed their assigned jobs. The group report included the pupil’s example and kept a group member with no completed work separate. |
| An adult can see how a chosen practice set fits the England curriculum | The printable keeper and group reports name the relevant year and objective for each choice. The description works offline, and the source link opens the corresponding section of the [Department for Education’s mathematics programme of study](https://www.gov.uk/government/publications/national-curriculum-in-england-mathematics-programmes-of-study/national-curriculum-in-england-mathematics-programmes-of-study). |
| A household can continue with the network off | The browser suite creates disposable keepers and uses the offline game for focused practice, a declined job, second-miss help, saved progress and the grown-up report. It has passed on Chromium and Firefox. |

An earlier December 2026 build passed all 1,245 automated tests. The packaged game passed the family and group playthroughs in Chromium and Firefox. Chromium also completed two customer collections offline and ran the number-bond session in a 390-pixel touch viewport with threefold CPU throttling.

Children’s voluntary return, later use of the maths away from the screen, physical low-end device performance and comparative performance against competing products remain field questions. The release tests can run without a family supervising them.

**Getting the game into homes.** The first route is a shareable play link from the home-education page. A co-op organiser can demonstrate one pen, hand the device back to the child, then share the same link for home. Supply a single printable kitchen-table activity alongside it. In the initial rollout, record how many families accepted an invitation, started and asked to keep using it, using voluntary replies. Track setup questions and support time. If families enjoy the demonstration but never start at home, improve the first-run or offline instructions before adding another acquisition channel.

**Engineering decision, 18 December 2026.** The farm picnic and the world picker follow the automated home checks. A new project must show a result, preserve the keeper's work and give useful evidence about the maths. The [platform roadmap](../vision-and-roadmap.md#6-the-roadmap) gives the current engineering sequence. The proposed family exercise and tests on named hardware are optional observations. They do not block development.

## A companion-planted market garden

**Little Acres moonshot · 19 December 2026.** Grow from caring for two animals to caring for a place where people, animals and plants help one another thrive. A keeper might start with lettuce for a market basket and return to find a neighbour growing beans from their gift. Give the child a reason to say “look what we grew together”. Keep the original short animal visits available throughout. [Proovit direction](../vision-and-roadmap.md#the-proovit-moonshot)

### First build · From a bed to a basket

**Playable online and offline, 19 December 2026.** Open **Today’s jobs → Market garden** or use the Farm menu. The [garden](../../game/src/app/garden/) can span three visits or fit into one. The keeper sets the pace. Nothing wilts while they are away.

1. **Plan the garden.** Six patches share a raised bed. Mix climbing runner beans, low lettuces and flowers. Try a different layout by moving a plant back to the nursery. Show which bean patches a bee can reach from flowers next door. A single crop is a reversible experiment. A mixed order gives the keeper a reason to grow all three kinds. Replanting is free.
2. **Follow a bee.** Watch it move from a flower to a neighbouring runner bean blossom, then see pods appear. Give the same information in still pictures and spoken words. Each lettuce patch supplies two lettuces, each flower patch four flowers and each bean patch eight beans plus two per neighbouring flower patch. These are game quantities. Real bees fly further, and planting neighbours cannot guarantee yields.
3. **Pack the market order.** Each basket takes one lettuce, two flowers and four beans. The harvest sets the largest order. The keeper can compare two baskets for a family, three for the bakery and four for the café when enough grows. The preview shows what is left, and the chosen amount survives an offline return. Two patches of each can supply four baskets. One bean patch between two flower patches, with two lettuce patches, supplies three baskets. The order asks, “We need 3 baskets with 4 beans in each. How many beans altogether?” A keeper can enter a total or fill baskets by hand. Or choose bouquets and tie pairs of flowers. Four to eighteen flowers make two to nine bouquets, leaving the vegetables for the keeper to use. The saved example records division by two for bouquets and multiplication by four for baskets. Record the first try, help and retries separately.
4. **Choose what happens next.** Show the actual remainder. A keeper can save one surplus bean and let one spare flower go to seed. Set the rest aside in the pantry, take it to the picnic or share with a neighbour. When the next bed starts, the saved flower starts patch one and the bean starts patch two. A neighbour receiving both grows them together by the cottage. A gift of just beans or flowers grows just that crop. Give each choice a visible result and let the next planting begin for free. No choice earns extra marks, coins or preferential access.

**Acceptance.** Compare two mixed beds and a single crop. Recover a missing companion without destroying plants. Verify every possible order against the produce grown. Reload offline mid-bed, mid-answer and after a gift. Check the farm’s appearance, the maths record, another keeper, keyboard, touch and reduced motion. Ask what the keeper would grow next and why. A child's answer is optional research.

The [garden rules](../../game/src/core/session/garden.ts) keep the last delivery to each place. Pictures show the result in the garden. Seed saving carries flowers and beans into the next bed. Other seeds stay free. There is no separate village inventory or payment in this build. The [family guide](../../site/guide/index.html#market-garden) includes a kitchen-table example.

**Example to check after a reload.** Place beans, flowers and beans across the back, then lettuce, lettuce and flowers in front. Three neighbouring pairs add six beans to sixteen. Four baskets use sixteen of the twenty-two beans. The keeper saves one of the six remaining beans and gives five to a neighbour. In the next bed, place flowers either side of the saved bean and plant two lettuce patches. Three baskets now leave one lettuce and two flowers. Try keeping them. The neighbour’s plant is still visible.

### Compare two plans

Remember one layout while trying another in the same six patches. Both forecasts include the current border, so changing a companion is easy to isolate. The keeper can swap plans, undo, change the border and reopen the comparison offline. A plan without a bee route shows no possible orders. Watering starts just one harvest and clears the spare layout. Comparing plans earns no score.

### Rain and compost

A clean-out supplies old bedding. The village takes bedding or free leaves for its heap and gives the keeper finished compost from an older heap. The keeper divides six litres of rain between three pots (1 + 2 + 3). Water can be returned and shared again. Uncut flowers stay across plantings. Cutting supplies two flowers once, leaving the sunflower for bees. In a bed with two bean patches, two lettuces and one flower patch beside beans, the extra flowers allow a third basket. Both choices are welcome.

### Share between two homes

After putting seeds aside, the keeper can share one of each pair with a neighbour and keep the other. Preview both shares, choose which home gets the unpaired items, or go back. A split saves both pictures together. Each remains the last delivery to that home until replaced. The next planting can start a mixed bed at both homes. No choice changes anyone’s maths record or farm money.

### Village lunch

After any delivery, the keeper can invite two, four or six people. The baker brings the rolls and Pip halves one lettuce for every pair. Add two cooked beans to each roll. Change the guest list before serving to see what each home can bring and what the village garden adds. If the harvest went to two homes, they put the shares together for lunch. Keep both gardens’ seeds aside. Up to one spare flower per pair goes in the jug.

**Example.** Save a bean and a flower from the family order, then share the rest. The two homes receive 13 beans, two lettuces and three flowers altogether. The neighbour keeps one bean and one flower to plant. Four guests use eight beans and two lettuces. Six use all twelve beans and need one more lettuce from the village. Serving fixes the guest list. A keeper can return offline and see the same meal. [Rules](../../game/src/core/session/lunch.ts) · [Family guide](../../site/guide/index.html#village-lunch)

### Show a customer around

After delivery, **Where did it grow?** lets the keeper answer a visitor’s question about the last harvest. Select a crop to trace the patches and any cut flowers, then see what was packed, saved for seed and delivered. The totals describe just this bed, even if other delivery pictures remain. A customer buying bouquets can see which crops grew alongside them.

### Change for the customer

After sharing the surplus from a basket order, the keeper can use a pretend till. The price is £1 per basket. Tap pound coins to count from the price to £5 and undo any coin. A running total explains overpayment. The tray survives an offline return. Leaving the exercise clears the tray. Neither practice nor replay changes the wallet, deliveries or recorded maths attempts.

### Market day away from the screen

[Print the market](../../site/home-education/market-day/index.html) or draw counters for the same harvest of 22 beans, four lettuces and eight flowers. Each basket costs a pretend £1. The customer pays with £5. Compare what each order leaves for food and for planting two gardens, then reset and swap roles. The paper exercise has no effect on the farm wallet. A4 and Letter sheets are part of the guides archive.

After filling the family order, save one bean and one flower for each garden. Bring the remaining twelve beans, two lettuces and two flowers to [Two more for lunch](../../site/home-education/village-lunch/index.html). The first pair keep their plates as each new pair joins. Can the child predict when the village garden will need to help? Fold the answers under and ask them to show how they know.

### Where the garden could lead

| Stage | What the keeper does | Maths and acceptance check |
|---|---|---|
| Regenerate the farm | Plant herbs and fruit trees. Preview shade from a trellis. | Compare litres, area and growing times. Trace a resource through two plantings. Free essentials keep every plan recoverable. |
| Run a varied market | Try family requests for different mixes of vegetables and flowers. | Practise division, remainders, money and change. Compare equal-sized plots across several orders and avoid one dominant crop or layout. |
| Connect the village | Supply a baker with eggs, lend equipment, visit a neighbour’s garden and plan a route for the lunch deliveries. | Plan routes, loads, time and portions. Let a neighbour contribute expertise too. Show what the community did with a gift without promising repayment. |
| Invest in time and habitat | Choose between a greenhouse, better irrigation, wildflower borders and shared tools. Link volunteers and the existing programmable helpers to real jobs. | Compare costs, future output and time saved. Make saved time available for free play. Preserve space for wildlife and quiet visits. |

Keep the story in the landscape. A full pantry, a meal on the table and a flowering lane are three different signs of prosperity. None needs a wealth score.

## Two decisions that need people

**1. Does the home edition merit a wider family release?** The [original tally](family-trial-tally.md) and [observation sheets](../../site/schools/field-notes/index.html) describe a possible future study. Its sample size and proposed thresholds below apply only to that study. They are not release or development requirements.

- **Play and value.** Proposed thresholds for this release decision are six of eight children completing a first job and describing its effect without adult takeover, five of eight choosing a later farm visit, and six of eight parents correctly interpreting one piece of evidence and naming a feasible next step. Record how many were offered each opportunity, declined, needed help or missed it. A missed opportunity stays unknown. If a threshold is missed, repair the earliest repeated obstacle. Repeat only the affected observation.
- **Learning.** For each ready child, capture a brief unprompted baseline. At follow-up offer an equivalent recall item and a fresh non-farm problem in the same fact family. Record first responses, chosen pieces, hints and adult help separately. Show the number of children and matched opportunities as well as the changes from baseline. As a provisional investment threshold, look for a gain of at least ten percentage points in *both* independent recall and transfer with at least six matched children. If only recall moves, revise the representations and new-context tasks. If learning moves but children decline to return, keep the teaching and revise the farm project. Small numbers guide the next build. A comparative efficacy claim would need a separate, adequately sized comparison.
- **Privacy and effort.** Keep play records local. Use anonymous observation notes and only the extracts a caregiver chooses to share. The team prepares the build, instructions, note and analysis. The project owner need only become involved if access to willing families requires an introduction.

**2. Is classroom investment justified?** Only when a teacher partner and the shared-device workflow exist, offer a six-week block to three classes across two schools. Use the same learning measures alongside the school's normal practice. Have the teachers attempt setup, interpret a pupil's report and run the second session themselves. Expand if at least two of three can independently run that session, identify a sensible next teaching step and elect to run another block. Capture setup time and the reasons for declining. If administration is the obstacle, fix that workflow. If there is little demand, continue home delivery and park the school investment. The home launch has no school sign-off dependency.

---

## August 2026 build reference

**Date:** 3 August 2026
**Status:** Decided through conversation. This document layers on top of
[game-specification.md](game-specification.md) and
[platform-and-reach-strategy.md](platform-and-reach-strategy.md). Where it
conflicts with the game specification it **supersedes** it — specifically the
visual style (spec §8.2), the game economy (spec §23), and a number of the open
design decisions (spec §29). The learning engine, chore system, minigame
designs, feedback model, mathematics scope and data model in the game
specification all still stand.

The purpose of this document is to close the remaining game-design gaps so
that, together with the existing research, an implementation session can build
the first version of the game in one shot.

---

## 1. Concept

You are a junior keeper running a small educational farm park. Look after your
animals well and visitors come to potter about your farm. Visitors pay
value-for-value on their way out — each leaves what the visit was worth to
them. That money is yours: spend it on costumes, decorations and new animals,
or save it. Good husbandry grows your farm park, animal by animal, toward a
zoo.

Every link in that chain is where the maths lives — feeding quantities,
totalling the day's takings, ordering supplies, paying for purchases — pitched
adaptively at wherever the child is. Nothing on the surface says "maths
practice". It's a farm, and the farm needs you.

The game is fully open source, completely free to use, and value-for-value
funded — the same model the farm itself runs on inside the fiction.

## 2. Decisions resolved here

| # | Decision | Resolution |
|---|----------|------------|
| 1 | Setting (spec §29.1) | Educational **farm park that grows into a zoo**. Start with farm animals; exotic animals are later unlocks. |
| 2 | Age anchor (spec §29.2) | **7–9 (lower KS2)**. Content, reading level and UI centre here; the adaptive engine stretches down and up. |
| 3 | Orientation (spec §29.3) | **Landscape-first.** A 3D third-person world reads best wide. Portrait works but is not the design target. |
| 4 | Navigation (spec §29.4) | The player **directly walks a character** around a true 3D world. Not tap-a-menu, not isometric 2D. |
| 5 | Real time (spec §29.14) | **One game-day per session.** Nothing decays or suffers while the child is away. |
| 6 | Economy (spec §23) | **Value-for-value visitor payments into a single child-owned wallet. No farm accountancy.** See §4. |
| 7 | Currency | **Player/parent-chosen display currency** — GBP (default), USD, EUR, sats, other majors. No real money is ever transacted in the game. |
| 8 | Wrong-answer consequences | **Tiered by mastery** — see §4.5. Resolves the tension with spec §1.7 (errors reversible and emotionally safe). |
| 9 | External world scope | **Order-in for the first build.** Wholesaler catalogue at the farm office; travel, distances and fuel maths are Phase 2. |
| 10 | Minigame presentation | **2D overlay panels over the blurred 3D world.** |

## 3. The game-day loop

One session is one game-day, an arc of roughly 10–15 focused minutes matching
the session structure in spec §9.

1. **Morning — gates closed.** The day's chores: feeding, water, mucking out,
   egg collection (health checks and medicine join in a later phase). Each
   chore embeds a task chosen by the
   adaptive scheduler (arrays, equal sharing, capacity, number bonds — the
   chore and minigame designs of spec §10–§11).
2. **Gates open.** Visitor NPCs arrive and potter around the farm. Their
   number and mood reflect the quality of the child's husbandry. The child is
   free: groom animals, chat to visitors, tidy, do optional tasks, or just
   play.
3. **End of day — the value box.** Visitors leave value-for-value payments in
   the box at the gate. The child totals the takings in a scaffolded
   settlement moment (§4.2). Reputation updates.
4. **Spend or save.** The shop (costumes, decorations, activities) and the
   wholesaler catalogue (supplies for the days ahead). Then the day closes,
   the game saves, and the child returns to the lobby or starts the next day.

A child returning after a gap is welcomed warmly. There are no penalties,
no withered crops, no sad animals — spec §9.4 applies unchanged.

## 4. The economy: value-for-value

### 4.1 Visitors pay what it was worth

There is no ticket price and no farm accountancy — no running costs, no rent,
no wages, no income-minus-expenses bookkeeping. Instead, each visitor leaves a
value-for-value payment in the value box on their way out, sized by their
experience: animal health and happiness, clean pens, decorations, activities,
and moments they enjoyed (watching a feeding, petting a rabbit).

Better husbandry therefore pays twice: more visitors come, and each leaves
more. That is the whole financial engine of the game, and it mirrors exactly
how the project itself is funded.

### 4.2 The settlement is a maths moment

Mixed voluntary payments make richer arithmetic than a flat ticket price. The
end-of-day settlement is scaffolded to the child's level:

- Early: count the coins in the box.
- Core (ages 7–9): grouped totals — "8 visitors left £2 and 3 left £5 —
  how much altogether?" — multiplication plus addition, in money notation.
- Stretch: comparisons and averages — "Was today better than yesterday?
  What did the average visitor leave?"

The task generator produces amounts with curriculum-appropriate magnitudes for
whichever display currency is active (decimal money for £/$/€, integers for
sats).

### 4.3 One wallet, all of it the child's

All value-box income accrues to the child's single wallet, displayed in the
chosen currency. Every purchase in the game — costumes for the keeper,
decorations, activities, new pens and animals — is discretionary and spends
from this wallet. Supplies are not purchases: feed, bedding and medicine are
provided to the farm (community-supported, value-for-value, in-fiction), so
ordering them is a logistics task, not a financial drain (§4.6).

### 4.4 The real-world payout bridge (designed for, built later)

When parents set up the game they can define a real budget for a period — £20
a term, 1,000 sats, $10 — and at the end of the period may agree to pay out
the child's wallet balance (up to that budget). This flips the in-app-purchase
narrative completely: **in-game purchases save the parent money**, and it is
the child's genuine decision whether to spend on a costume in the game or keep
the money for sweets, a toy, or the piggy bank. Opportunity cost, taught for
real.

No real money ever moves inside the game. The bridge is an agreement between
parent and child, recorded and displayed by the game. It ships **after** the
first build — the wallet and settings data model must simply not preclude it.
Exact payout rules (proportionality, caps, what happens if the wallet exceeds
the budget) are design work for that phase.

### 4.5 Wrong calculations: consequences tiered by mastery

The game specification requires errors to be informative, reversible and
emotionally safe (spec §1.7) and bans currency loss for wrong answers (spec
§23). The tension with "pseudo-real-world consequences" is resolved by tying
consequence realism to the learner model's mastery estimate for the skill in
play:

- **Learning tier** — the counterparty catches the error kindly and in the
  moment. "Let's count that again together." Nothing is lost. This is the
  hint-ladder world of spec §13.
- **Consolidating tier** — the error goes through, and the world nudges soon
  after: the shopkeeper calls the child back with the overpayment; the
  delivery arrives visibly short.
- **Fluent tier** — the error genuinely stands until the child notices:
  money gone from the wallet until they spot it, hay stacking up in the barn
  from over-ordering. Discovery, correction and recovery are always possible
  within the same session.

At every tier the consequence is recoverable, never humiliating, and never
blocks learning or play. The tier is per-skill, not per-child — a child fluent
in totalling may still be in the learning tier for giving change.

### 4.6 The wholesaler: quantity maths, order-in

At the farm office the child orders supplies from a wholesaler catalogue for
delivery next game-day. The maths is quantities, rates and durations, not
prices:

- "Four goats eat two bags a day. How many bags for the week?"
- "The trough holds 12 litres and the jug holds 3 — how many jugs?"
- "You have 5 bags left and use 2 a day. When must the order arrive?"

Over- and under-ordering carry the tiered consequences of §4.5 (a barn full of
hay; a morning short of feed with a same-day emergency top-up so no animal
ever suffers for a maths error). Driving to the wholesaler, route distances,
fuel and journey-time maths arrive in Phase 2 with a drivable vehicle.

## 5. World, camera and controls

### 5.1 A true 3D world

Per the platform strategy: Three.js rendering, custom TypeScript engine,
stylised low-poly art (flat colours, soft lighting, strong silhouettes,
readable at a distance — placeholder-friendly during development). This
supersedes the 2D-isometric recommendation of spec §8.2. The world is the
farm park: pens, barn, farm office, gate with value box, paths, decorations.

### 5.2 Camera

Third-person follow camera above and behind the keeper. Zoom is a smooth
dolly along a fixed arc: close over-the-shoulder at one end, near-overhead
farm overview at the other. No free orbit in the first build — one axis of
camera control keeps it learnable and motion-safe.

- **Touch:** pinch to zoom.
- **Trackpad:** two-finger scroll.
- **Mouse:** scroll wheel.

### 5.3 Movement

- **Primary (all devices):** tap or click the ground and the keeper walks
  there. Identical on every device and the most motor-accessible option.
- **Keyboard:** WASD / arrow keys for direct steering.
- **Touch option:** a virtual joystick, off by default, on in settings.

### 5.4 Input-mode handling

The game detects capability, but never traps the user in a wrong guess:

- Detection via pointer events (`pointerType` per interaction), presence of
  keyboard events, and coarse/fine pointer media queries.
- A **Control Mode setting: Auto / Touch / Keyboard & Mouse.** Auto adapts
  per-interaction, so a touchscreen laptop or a tablet with a keyboard works
  without configuration; the manual modes exist for when Auto guesses wrong.
- UI hit targets are sized for fingers everywhere, regardless of mode
  (accessibility floor from the accessibility report).

### 5.5 Interaction

Walk near anything interactive — an animal, a pen gate, the value box, the
farm office — and a single large contextual button appears (icon plus short
label, audio on tap-and-hold). Tapping it opens the interaction. One button,
context-dependent, no verb menus.

## 6. Minigames: 2D overlays

All manipulative minigames from spec §11 (equal sharing, group-making, array
builder, fill to capacity, feed order, and the rest) run as clean 2D overlay
panels with the 3D world blurred behind them. Rationale:

- Manipulatives need big, flat, precisely draggable pieces — the
  digital-manipulatives research is unambiguous that clarity beats spectacle.
- The accessibility layer (semantic DOM interaction per the platform
  strategy) is far stronger over 2D panels.
- Minigame content ships with zero 3D asset cost.

The seam is diegetic: feeding starts in 3D (walk to the barn, pick up the
bucket, carry it to the pen) and resolves in the 2D manipulative (share the
feed fairly between the goats), then returns to 3D with the outcome visible
in the world.

## 7. Progression: farm to zoo

- **Reputation** (displayed as stars) summarises husbandry quality; it drives
  visitor numbers and generosity.
- Wallet savings buy **new pens and new animals**. The arc runs from starter
  farm animals (goats, rabbits, chickens) through more farm stock (sheep,
  pigs, ponies, ducks) toward zoo animals (guinea pigs, alpacas, tortoises,
  meerkats, otters, penguins) — the farm park slowly becoming a zoo is the
  progression fantasy.
- Animal unlocks sit behind **both** savings and the competence gates of spec
  §14.3 — a new animal arrives when the child can genuinely care for it.
  No punitive streaks, ever (spec §14.5).
- Costumes and decorations are purely cosmetic, except decorations also
  please visitors (feeding reputation, so beautifying the farm is a real
  investment decision).

## 8. Shell: lobby, HUD, menus, fullscreen, PWA

### 8.1 Lobby

Profile picker (local-first, no sign-in to start — per the decision log) →
farm status card (day number, wallet, reputation, animals) → **Play**, plus
Wardrobe, Settings, and the PIN-gated Parent Area. Exiting the game always
returns here; quitting mid-day saves silently and resumes exactly where the
child left off.

### 8.2 HUD (deliberately sparse)

Persistent: wallet balance, day-phase indicator (chores / gates open /
settlement), reputation stars, current-objective hint (dismissible), pause
button. Everything else — settings, resume, exit to lobby, help — lives in
the pause menu. No timers on screen, ever (spec §1.5).

### 8.3 Fullscreen

- An explicit enter/exit fullscreen button in the HUD and pause menu, using
  the Fullscreen API.
- Esc **will** drop browser fullscreen — that is browser behaviour and must
  not be fought. The game listens for `fullscreenchange` and shows a small
  "return to fullscreen" chip; it does not pause, break layout, or nag.
- Installed as a PWA the game runs standalone and the issue disappears.

### 8.4 PWA

First-class, per the platform strategy: web app manifest, service worker,
offline-first (the whole game playable with no connection), installable to
the home screen or desktop as its own app. Install is offered gently after
the child has something worth keeping, alongside the persistent-storage
request — never as a wall.

## 9. Parent area and parental dashboard

**First build (local):** a PIN-gated parent area holding: child profiles
(create, rename, switch), display currency, control mode, audio/reading
support settings, session-length guidance, and a plain-language progress
summary per child (what's secure, what's being worked on — spec §17
language).

**Later (verified-adult dashboard):** a full parental dashboard where parents sign in with
a verified-adult credential they own (child identities derived from it, with
encrypted data — per the identity and storage decision). Parents manage multiple children
across devices, see usage and progression, configure settings remotely, set
the payout budget and honour payouts (§4.4). The first build's data model is
shaped so this bolts on without migration: per-child profiles, settings and
wallet already separate and serialisable.

## 10. First-build scope

**World:** the farm park environment; goat pen, rabbit hutch run, chicken
coop; barn, farm office, gate with value box; ~6 visitor NPC variants;
keeper avatar with 3–5 unlockable costumes; a starter set of decorations.

**Animals:** goats, rabbits, chickens (spec §8.5), with names, moods, trust
levels and idle/reaction animations.

**Loop:** the full game-day (§3) including value-box settlement, shop, and
wholesaler catalogue.

**Chores:** feeding, water troughs, mucking out, egg collection.

**Minigames (five):** equal sharing, array builder, group-making, fill to
capacity, feed order at the vendor.

**Learning core:** knowledge atoms and per-atom state (spec §5, §20), the
lightweight-hybrid learner model and custom stability scheduler (per the
decision log), content covering counting, number bonds, addition/subtraction
facts, multiplication/division concepts and facts, and money — anchored at
ages 7–9.

**Shell:** lobby, HUD, pause menu, fullscreen handling, PWA install,
local parent area, local versioned saves (IndexedDB), settings.

**Explicitly out of the first build:** travel/vehicles and distance-fuel
maths, animal dealers as visitable characters, the parental sign-in dashboard, the
payout bridge, encrypted sync, additional animals beyond the three,
seasons/weather, sound-design polish beyond core feedback cues.

## 11. Later phases

- **Phase 2:** drivable vehicle, town map, wholesaler and animal-dealer
  visits — route, distance, fuel and journey-time mathematics; more animals;
  more minigames; produce stalls.
- **Phase 3:** a parental dashboard behind sign-in; payout bridge; verified-adult sign-in as
  the backup/portability upgrade path; encrypted multi-device sync.
- **Phase 4:** zoo-tier animals and habitats; visitor requests and events;
  seasonal content; community content authoring through a verified-contributor pipeline.

## 12. Remaining open questions

Carried deliberately, to be resolved in build or later design work:

1. The game's name (working title: none — "Proovit Farm Park" is a
   placeholder, and the farm itself should be nameable by the child).
2. Visitor payment calibration — the amount distribution per reputation
   level, and how much variance keeps settlement maths interesting without
   feeling arbitrary.
3. Exact reputation formula (which husbandry signals, what weights).
4. Payout-bridge rules (proportionality, caps, over-budget balances) —
   Phase 3 design work.
5. Art direction specifics beyond "stylised low-poly" — needs a visual
   development pass.
6. Whether visitors ever speak (text/audio) or communicate purely through
   emotes — reading-load implications (spec §29.17).
