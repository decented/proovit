# Proovit connected worlds · build strategy

20 December 2026 · Proposed delivery sequence after the [six playable worlds](animal-care-game/little_acres_six_world_roadmap.md). The table records the intended sequence. The local build now includes the workshop, a choice of farm helper, a same-browser co-op and the [printable greenhouse](../game/docs/community-greenhouse.pdf). It has not been published. The shelf uses reusable seed varieties, kits and tested designs. No finite stock is transferred. A network hub, roaming profiles and in-game railway dispatch remain future work. [Verification records](../game/docs/roadmap-verification.md) describe what has actually passed.

**Robot Factory is the first connected project.** Give an engineer a complete game of their own. Then let a farmer benefit from the engineer's invention without either child having to switch games, share a device or wait for someone else. Keep Little Acres working throughout. Continue fixes for all existing worlds.

The first measure of progress is a working story. A child builds a sweeper, tests it, sees it clear a workshop path and comes back offline to change the design. A farm keeper can later choose that design and watch it work on their own paths. Both can play alone.

## Next release

Little Acres sets the standard. Keep it as the only playable child world. Show the other six as non-interactive “Coming soon” cards. Keep previous visits and maths evidence. Check the website, game map, old links, scrapbook and offline relaunch before publishing.

Deepen Robot Factory first, then Railway Island. Before opening either, verify that a child can explore a 3D space, make meaningful choices, see lasting changes and find new reasons to return over many sessions. A child must be able to stay in that world indefinitely. Test both fresh keepers and returning learners. Changing worlds should change the activity while preserving the appropriate maths challenge. Sharing must remain optional.

## What abundance means in play

- **Copy an idea.** Giving away a blueprint leaves the original, tools and materials available. The receiving child can adapt a copy. They owe nothing.
- **Show what the invention changes.** A cleared route opens space to try another machine. When a water carrier helps, a volunteer can plant flowers or sit with the animals. Keep hand watering available.
- **Let interests lead.** Offer a story about where a machine came from. Give the same useful machine through the local workshop if the child never opens another world. No locked essentials, outstanding requests, waiting periods or reminders.
- **Make different contributions count.** A route, colour pattern or habitat plan can change the shared result as visibly as a machine. Avoid totals that rank children or reward sending more gifts.

## One learner per keeper, from the first release

The browser stores local profiles. A computer cannot tell which sibling is sitting there. Use the keeper's stable profile ID across all worlds. Show the active alias and picture, offer a quick switch and confirm the keeper on a shared device before opening a save, including through a direct link. A returning solo player can resume their own profile. Never match by name, age or device alone. Separate browser profiles and computers stay separate unless a grown-up restores a backup.

- **Shared across one child's games.** Use the existing [journey session](../game/src/app/adventures/session.ts) as the reference for loading learner state, evidence, due reviews, practice focus and individual facts. Teach the workshop controls separately. Choose the first maths job from the same current plan as the farm. A child fluent in multiplication may still need support with sharing or measurement. Keep help and free play available.
- **Independent world saves.** Keep each child's farm, factory, inventory and unfinished jobs separate. Restore a started question exactly. Before the next fresh job, read the latest saved learner state, including progress made elsewhere. Never write an old scene's copy over newer learning. If the preferred job cannot show the selected fact, offer a suitable different job or free building. Never silently substitute a starter question or credit a fact that was not shown.
- **Independent children.** On switch, finish or retry writes under the original ID, clear the previous session and load the selected keeper. Discard stale callbacks. A teacher can suggest a common theme while each child's evidence and support remain individual. A shared outcome never awards a whole class the same maths result.

### Required automated journeys for steps 0 and 1

Establish these checks against the farm and an existing adventure first. Repeat them with Robot Factory before its first release. Test the problem displayed and the evidence saved, as well as the chosen profile.

| Starting state | Journey and expected result |
| --- | --- |
| A is practising 6 × 8, B is counting | Fix the clock and seed with that fact due for A. A enters the workshop from a farm and sees six trays of eight bolts. B enters via the same link on the same browser and gets a suitable counting job. Switch back offline. No drafts, hints or records cross profiles. |
| Factory first | Solve a due fact in the workshop, then open a new farm job. Check that the shared scheduler has consumed that review once. Reverse the direction. Compare with a same-profile control using the same evidence. |
| Two farms, one class device | Give two keepers identical display names and different IDs. Interrupt a save, change turns and reload. Check both histories, inventories and unfinished tasks. A teacher focus changes neither child's prior evidence. |
| Experienced learner, unfamiliar skill | Offer an appropriate supported task for the new skill. Preserve secure facts and verify that a controls tutorial, stock robot or donated item adds no maths credit. |

## The local co-op

Start with an optional seed shelf between two farms, then add factory designs, finished robots and spare components. A child can contribute without requesting anything in return. Keep stock seed and standard parts freely available. A farmer can use a donated machine without opening the factory. Two engineers can share without owning farms.

- Preview the item and quantity. Label a copied blueprint separately from a donation of physical stock. Never deduct a child's last essential supplies. Commit a donation and its stock change together. Give each offer a stable ID and apply a claim once, even after a retry or two tabs racing. Keep accepted items in the recipient's own save.
- Show new arrivals quietly on the shelf. Once seen, leave them in the shelf history. Opening a menu, starting another day or reloading offline must never announce the same gift again. Routine feed refills and free supplies happen silently. Reserve neighbour stories for distinct events with a visible consequence, such as the first flower grown from a shared seed.
- Test a cancelled gift, no recipient, a full shelf, failed writes, a repeat claim and switching keepers. Verify that one donation produces one receipt, no duplicated stock, no maths evidence and no access to another child's progress. Keep sharing within the selected household or class group.

## Delivery order

Work down the table. Each row ends in a playable result or a repeatable check. Keep unfinished routes out of the public chooser. If a row grows too large, cut options first and preserve the complete journey, save recovery and access checks.

| Step | Build | Evidence needed to move on |
| --- | --- | --- |
| 0 · Protect existing play | Add automated checks on pull requests and before Pages deployment. Capture a synthetic old save with a moved pen, a working sweeper and a served lunch. Record current download size and offline startup on the same test runner. | A deliberately failing check in a disposable branch prevents publication. The old keeper can resume offline, walk to lunch and run the sweeper. A second keeper remains separate. |
| 1 · Workshop | A small 3D room, a workbench, one sweeper, a choice of finishes, a test course and a clear floor for experimenting. Offer direct entry and a return to the chooser. | Complete the first visit below from a new profile with no farm. Reopen offline, rebuild and run a different route. Verify that leaving halfway works. This is the first playable release. |
| 2 · First connection | Offer a copy of the tested design to the same keeper's farm. Use the existing sweeper and farm paths. Offer an equivalent village design on the farm. | Accept, decline, change back and retry after a failed save. The design is recognisable in motion. A moved path still works. An existing purchase, programme, wallet and learning history survive. No second reward or machine appears on reload. |
| 3 · A second invention | Build a water carrier. Try two trips of three litres and three trips of two. Let a volunteer choose a new activity when the carrier helps. | Both routes deliver six litres. A partly completed trip resumes once. Manual care remains possible and the same pen cannot be credited twice. Check the visible result with reduced motion. |
| 4 · Siblings | A grown-up can enable the local co-op for a household or class. Release seed sharing first, then designs and supplies. | Two synthetic keepers take turns offline. Editing, declining or removing a copy leaves the other keeper's work intact. Turning sharing off prevents further browsing. No personal records appear on the shelf. |
| 5 · Classroom | Start with an offline class project, a printable design card and a teacher-led demonstration. Use the existing local group tools. | Rehearse with one device and with two disconnected devices. Groups can join late, change roles, skip a station or finish with stock designs. Print and reload without exposing another group's records. |
| 6 · Railway Island | Extend the existing freight project so children can route a workshop delivery to a farm or village. | Compare two loads, use spare capacity and see the arrival. Complete the journey with stock cargo, with a design and with no farm save. No order is delivered twice. |

**First release boundary.** One machine is enough. Defer conveyor belts, factory economics, open-ended scripting, accounts, live multiplayer, cross-device services and a shared village map. If 3D performance is poor, simplify the room and effects before cutting the accessible workbench or offline support.

## First playable visit

1. Choose **Robot Factory** directly. An unfinished sweeper stands beside a path scattered with paper. The child can inspect the job, explore the bench or leave.
2. Choose a job using the selected keeper’s current maths. A beginner might fit two pairs of wheels. Another keeper might pack six trays of eight bolts or divide 48 bolts among six trays. Allow direct answers and moving pieces. Demonstrate one group on request and record the help. Allow a ready-made chassis for free building without awarding a solved fact.
3. Choose a body colour and a stripe pattern. Add forward and turn instructions using the farm's familiar controls. Run, pause, step through, undo and try again. A blocked step highlights the obstacle and leaves the programme editable.
4. Watch the actual design sweep the workshop path. Offer another layout or a free build. Keep the machine available even if the child stops here.
5. Save and return offline. Restore the chosen parts, instructions and last completed result. Reopen a half-built machine too. Show a retry after a failed write and retain the draft.

Use the existing learning engine for the selected assembly question. Confirm the actual fact presented, answer route, first attempt and help in the keeper record. An assembly job earns at most one record. Replays, decorating, programming, gifting and receiving create none. Later, show the same grouping in a different context, using the same quantities in a farm delivery. Record the new response separately. A scripted success establishes that the task works. Only observations of children can establish transfer.

## How to build it

Keep one installable Proovit app for now. Give Robot Factory its own entrance, visual identity, saved project and direct route. This keeps offline installation, accessibility preferences, backups and learning records consistent. Revisit separate distribution if measured download size or independent installation needs justify it.

| Area | Implementation boundary |
| --- | --- |
| Entry and rendering | Inspect [world registration](../game/src/worlds/index.ts) and the [architecture](../game/docs/architecture.md). Route the workshop to its own lazily loaded scene. Keep the illustrated adventures working. Dispose of scene resources on exit. Verify offline assets even if the workshop was never opened online. |
| Logic | Put parts, route simulation, capacity and completion in deterministic core functions. Reuse the [farm's movement vocabulary](../game/src/content/strings/en-GB/robotProgram.ts). Test command behaviour before extracting shared code. Render from state. Supply an equivalent keyboard and touch workbench with a readable step list. |
| Persistence | Make workshop state optional for older saves. Validate parts and commands on load. Test migration, backup, restore, interrupted saves and switching profiles. A damaged design falls back to stock parts without resetting a farm. Keep completed designs separate from unfinished edits. |
| First exchange | Copy a small versioned design containing machine type, body colour and pattern from fixed choices. A workshop route belongs to its test course. The farm uses its own [path logic](../game/src/world/sweepers.ts). Preview before applying. Store the chosen appearance with the recipient. Reapplying it has no economic effect. |
| Privacy | Keep sharing local and off by default between keepers. Keep internal ownership and group checks separate from visible items. Exclude names, free text, identifiers, learning data, wallets and source saves from designs. Explain that removing a published design leaves previously accepted copies intact. Keep the shelf out of individual backups. No analytics or messaging. |

Build only the exchange needed by the sweeper. After the carrier and railway journeys, compare their actual common needs before introducing a general system.

## Testing and release ownership

**The person or agent implementing a milestone owns its tests, diagnosis, fixes and release evidence.** No family session, school pilot, external reviewer or physical device is required to start, merge or release a working increment. Run the following checks with disposable data. Keep the existing release live when a required check fails.

| When | Required checks |
| --- | --- |
| Each change | Typecheck, focused deterministic tests and the full suite. Cover both answer routes, hints, bypass, undo, bad input and conservation of parts or water. Test repeated actions and failed writes. Use seeded runs to vary routes and interrupt every saved step. |
| Each playable increment | Run a new production browser script for the workshop. Exercise Chrome and Firefox, mouse and keyboard, simulated touch at 320 and 390 pixels, large text, reduced motion and simple graphics. Check focus, touch targets and clipping. Save screenshots and inspect the finished scene and key choices. |
| Each release | Build the release, run the existing world, farm, layout, lunch and hosted journeys plus the new ones. Test offline first entry after installation, service worker update, old saves, backup and restore. Compare download size, startup, frame timings and repeated scene changes with step 0 on the same runner. Investigate regressions before publishing. Verify all archive checksums. |
| After publishing | Match the public build identifier to the tested build. Open both entry routes, verify the guide and try an offline return. Log the commit, build, commands, results, screenshots and limits in the verification record. |

Start from the [existing scripts](../game/package.json) and [Pages workflow](../.github/workflows/pages.yml). Today Pages builds and deploys on a push to main. Step 0 adds the checks ahead of deployment. Run the following from `game/` on Node 22 with the release dependencies installed.

```sh
npm ci
npm run typecheck
npm test -- --maxWorkers=4 --testTimeout=20000
npm run build:release
node scripts/playtest-browser.mjs
node scripts/playtest-worlds.mjs
node scripts/playtest-layout.mjs
node scripts/playtest-garden.mjs --lunch
node scripts/playtest-hosted.mjs dist-site
```

Add `scripts/playtest-factory.mjs` in step 1 and extend it with each connection. In CI, retain logs and screenshots for failed journeys. If a release fails after deployment, disable the affected entry or restore the last verified compatible build. Check save compatibility first. Preserve newer saves and fix forward if an older reader could discard them.

## Optional feedback and decisions

For any voluntary session, the most useful notes are what the child chose, where they needed help, what they thought changed and what they tried next. A short anonymous description is enough. No recording or recruitment target is needed. Keep personal details out of issues and test fixtures.

- **A lost save, privacy leak or blocked route** takes priority immediately. Reproduce with synthetic data, add a regression test and fix the affected path.
- **Repeated confusion** moves the earliest confusing step ahead of new features. If children think they must visit the farm, change the invitation and show the workshop outcome first.
- **An unexpected interest** suggests a small experiment. If children keep redesigning machines, try interchangeable parts before expanding production lines.
- **No feedback** means continue down the delivery table. Keep voluntary return, independent understanding, classroom usefulness and real-device comfort marked unknown. Browser emulation and simulated classes cannot establish those outcomes.

## Longer-term local collaboration

Follow the [known groups and local network plan](local-community-strategy.md) after the offline classroom milestone. Test a shared greenhouse on a school server or portable Raspberry Pi while keeping individual learning histories on devices. A named support supplier can be independent of where data lives.

## Expansion after the first three connected worlds

Use one shared project to choose the next addition. A community greenhouse could use Robot Factory's watering system, Railway Island's spare freight space and Little Acres' seeds. Give every station a complete solo route and a visible result. A teacher can use paper cards to carry designs between devices with no network.

Then try **Builder's Bay** for the greenhouse structure, **Creative Studios** for patterns and signs, **Wildwood** for pollinator habitats and **Power Planet** for energy. Bring regenerative farming back through shade, water use and fruit trees. Reuse Starbase, Dragon Academy, Dinosaur Expedition and Monster Hotel when a project fits their stories.

Build **Proovit Village** once several contributions already make sense together. Its first job is to let children visit what they helped create. Each proposed world must offer a satisfying independent activity, a distinct mathematical idea and one optional contribution that another child can see. If an existing world can do all three, extend it first.
