# Proovit local verification

## Market garden

19 December 2026 · Game build `481982543e7f` · Linux desktop

Open **Today’s jobs → Market garden**. The [family guide](../../site/guide/index.html#market-garden) shows a mixed layout and a related activity away from the screen. The [farm roadmap](../../research/animal-care-game/farm-park-game-design.md#a-companion-planted-market-garden) explains the simplified bee flights and harvests.

The [browser check](../scripts/playtest-garden.mjs) passed in desktop Chrome and Firefox, each at 1280 × 800 with mouse and keyboard and 390 × 844 with simulated touch and reduced motion. Disposable keepers tried a single crop, edited the bed and completed two different market orders. The browser went offline after planting. Reloading preserved a partly filled basket order, the first attempt, the seed choice and the neighbour’s delivery. Six spare beans became five to give away and one to plant. Both gardens grew on the next planting. The next order left a lettuce and two flowers for the pantry. The learning record contained one entry per order, with the intended facts and use of pieces. The wallet and care jobs were unchanged.

Vitest passed 2,986 tests across 177 files. The [garden tests](../tests/garden.test.ts) enumerate 4,096 possible beds and check orders, help, save recovery and seed use. The [storage test](../tests/persistence.test.ts) keeps two keepers’ records separate. Chrome also passed the layout and offline launcher checks. The three local archives passed checksum verification. These checks establish software behaviour. No physical tablet, family observation or change in mindset has been measured. No public release was made.

Run from `game/` with the browser tools listed below.

```sh
npm run build:release
npm test -- --maxWorkers=3
node scripts/playtest-garden.mjs
xvfb-run -a node scripts/playtest-garden.mjs --firefox
node scripts/playtest-layout.mjs
node scripts/playtest-offline.mjs
```

## Earlier farm build

18 December 2026 · Game build `396b5168a210` · Linux desktop

Open **Choose a world** for the map. All six destinations accept a new keeper. Little Acres is the 3D farm. The other five are illustrated projects. **Everyday maths** opens a separate practice space for adults. See the [roadmap](../../research/vision-and-roadmap.md) and [decisions N-96 onwards](decisions.md#n-96-continue-engineering-independently-of-participant-research).

These checks used disposable local profiles. No family or school took part. The project can continue without a household quota or a device trial. Actual Chromebook and Android tablet performance, recognition of the artwork, voluntary return, learning gains and classroom usefulness remain unknown. No release was published.

## Farm layout

Open **Layout** from the first morning. The [guide](../../site/guide/index.html#wardrobe) shows the overhead view and the [decision record](decisions.md#n-104-arrange-the-farm-from-above) describes what is saved.

Node 22.24.0 passed TypeScript and the production build. Vitest passed 2,929 tests in 173 files. Chrome and Firefox both completed the [layout playthrough](../scripts/playtest-layout.mjs) offline with a mouse and keyboard at 1,280 × 800 and with simulated touch at 390 × 844. Chrome also exercised a pinch, a fast drag from the shelf and an immediate Undo tap. The test browsers mute sound and speech without changing the keeper’s preferences.

| Check | Result |
|---|---|
| Starting farm | The goat pen and hen house start together. A blocked move left Undo empty. After moving a pen, the keeper could start feeding there. |
| Guided tour | A separate development run moved the goat pen during Pip’s walk. Her introduction appeared at the new gate. Both continued to the barn after another edit was undone and cancelled. |
| Edits | The map stayed still between path endpoints. Undo and redo worked. A cancelled draft kept the previous layout. A saved edit restored the pen, path and turned item on an offline reload. |
| Older keeper | Opening an older farm left its original positions intact. A purchased flower bed could go back in the shed and come out again for one payment. |
| All homes | Grouping brought seven homes together and kept the brooder attached. Both items, all animal IDs and the chosen side for the chicks survived. Each home was selectable on the reloaded map. |
| Screen sizes | Chrome checked all three tabs at 15 sizes from 320 × 568 to 1,440 × 900, with standard and enlarged text. A horizontal swipe scrolled the shelf without moving anything on the farm. The [seven pen pictures](../../site/assets/shots/layout-grouped.webp) fitted together at standard text size on a 1,280 × 800 screen in both browsers. |
| Leaving the farm | Chrome and Firefox both went from a farm job to the solar array in Starbase and back. The same keeper returned with the same day, jobs and wallet. The review followed the keeper between worlds. |

The release command verified 165 files in the website archive, 164 in the offline archive and nine in the guides archive. All three checksums passed. A clean install reproduced both game archives byte for byte and all eight PDFs matched in text. Each of the 18 printed pages carried the build identifier. All 314 local references across 12 HTML pages resolved. Chrome opened those pages at seven widths with no broken images or horizontal overflow.

The extracted launcher preserved the draft offline and after a folder move. The extracted website recovered from a deliberately interrupted installation and installed all 123 expected cache entries under a subpath. After the server stopped, the same keeper, seven jobs, first question and paper activity opened offline.

To repeat the layout checks from `game/`, use Node 22, Chrome, Playwright Firefox and Python 3. The virtual display is for headless Linux.

```sh
npm ci
npm run build:release
npm test -- --maxWorkers=3
node scripts/playtest-layout.mjs
xvfb-run -a node scripts/playtest-layout.mjs --firefox
node scripts/playtest-worlds.mjs --farm-only --gpu
xvfb-run -a node scripts/playtest-worlds.mjs --farm-only --firefox
```

## Earlier six-world checks

The following measurements, package counts and progression runs refer to build `b4eead91d687`, before the overhead editor.

### Build and packages

A second copy containing the source files and a fresh `npm ci` produced the same game identifier. The static site and launcher archives matched the workspace copies byte for byte. The PDF text matched. Chrome embeds creation metadata, so compare the checksums supplied with the actual downloads.

Node 22.24.0 passed the production build and TypeScript checks. Vitest passed 2,876 tests in 169 files. The browser checks used Chrome 159 and Playwright Firefox 159. The 390 × 844 Chrome farm run used threefold CPU throttling. The browser and operating system ran on the desktop throughout.

| Package | What was checked |
|---|---|
| Website | 159 files including notices. The public inventory contained 12 HTML pages and 310 local links and images. A local server served it under `/proovit/`. |
| Portable | 158 files including the launcher and start guide. The server listens on `127.0.0.1:41783`. A busy port and a missing file both stopped setup with instructions. |
| Guides | Eight PDFs plus the content licence. A4 and Letter each contain a two-page home guide, a two-page school guide, one kitchen-table activity and four optional observation sheets. |

All three extracted archives passed the supplied SHA-256 checksums. The build identifier appeared on all 18 printed pages. Checks found no links to the build computer in the PDFs and no source maps or keeper files in the public archives. Chrome opened 12 routes from the extracted site at widths of 320, 390, 740, 820, 1,024, 1,280 and 2,024 CSS pixels. All 84 combinations loaded with decodable images and no horizontal overflow after resizing settled. Narrow layouts can scroll vertically.

From `game/`, with Node 22, npm, Chrome and Python 3 available, run the following.

```sh
npm ci
npm run build:release
npm test -- --maxWorkers=2
```

The release command checks TypeScript, refreshes the world pictures, builds the production game and worker, verifies the public inventory, prints the guides, checks internal links and reads each ZIP back. Find `SHA256SUMS` and the three archives in the repository's `dist/proovit-<build>/` folder. Run `sha256sum --check SHA256SUMS` there. **Use the same browser profile and address to find a local save.** Follow `START.txt` in the unpacked portable folder. Moving the launcher is separate from [moving a keeper](../../site/guide/index.html#backups).

### What the tests exercise

- The [generator](../tests/constructs.test.ts) keeps a fact consistent across objects and actions. The [first-day audit](../tests/home-fact-audit.test.ts) checks 1,442 direct-answer cases across seven starter cards. The [transfer checks](../tests/transfer-integrity.test.ts) distinguish a new action from typing the same number in a different setting.
- A fully demonstrated solution earns no scored review. Asking for a clue, seeing an answer in another world or completing an intervening attempt can shorten the recorded gap. Declining an invitation leaves that gap alone. Pausing an immediate question cannot earn delayed credit.
- The [class register](../tests/practice-register.test.ts) keeps each keeper in at most one group. When an assignment changes, a paused farm job can still be answered or declined without consuming the new focus. The [29 curriculum references](../tests/curriculum-reference.test.ts) cover selected parts of England’s Years 1–4 programme. They cannot establish statutory attainment or multiplication tables check readiness.
- The [adult generator](../tests/everyday-content.test.ts) checks 128 examples for each of six topics. Its [separate session](../tests/everyday-desk.test.ts) preserves an interrupted example and can be cleared without deleting a keeper.
- [File checks](../tests/keeper-backup.test.ts) cover a fresh code per file, wrong codes, damaged bytes, rejected records and rollback after a collision. [Viewing a report](../tests/keeper-backup-report.test.ts) uses the file date. A deliberate restore creates a new keeper. A file and its code grant access to that copy. There is no verified sign-in, automatic sync or remote recovery.

### Browser checks

Both browsers passed the farm and world playthroughs on build `b4eead91d687`. Each preserved the keeper, jobs and wallet across a staged update and opened the restored farm after a handover. Each also completed the school, adult practice and encrypted file workflows. Chrome passed the three hands-on runs and the separate enlarged-text map check. The portable launcher and hosted subpath checks passed on the extracted ZIPs.

From `game/` after packaging, run these with Chrome and Playwright's Firefox. On headless Linux, install Firefox with `npx playwright-core install firefox` if needed. Run Firefox under a virtual display for the 3D checks.

```sh
node scripts/playtest-worlds.mjs --gpu
xvfb-run -a node scripts/playtest-worlds.mjs --firefox
node scripts/playtest-worlds.mjs --map-only --large
node scripts/playtest-boards.mjs
node scripts/playtest-boards.mjs --phone
node scripts/playtest-boards.mjs --phone --large --no-3d
node scripts/playtest.mjs --gpu --hybrid --slow-touch --stall --update
xvfb-run -a node scripts/playtest.mjs --firefox --stall --update
node scripts/playtest-offline.mjs
node scripts/playtest-hosted.mjs
```

The final two commands also accept a folder containing the extracted portable or website archive respectively. Both use a temporary browser profile. The farm test stages a changed build stamp on a disposable loopback server. It has no access to the public deployment.

| Check | Scope |
|---|---|
| Map and answers | Follow each website link, visit a solar array from the farm, return to the same day and wallet, try every project, resume a saved hint and response, change settings and check sibling separation. |
| Hands-on activities | Complete 4 Starbase, 4 Dragon Academy, 4 Railway Island, 6 Dinosaur Expedition and 4 Monster Hotel projects without typing. Use the real Tab order, Enter, Space and arrow keys in one run and touch in another. Restore a move and undo it, then check a repaired response separately. |
| Access | Test 320px with 150% text, easier reading and stronger colours. Check for horizontal overflow, undersized visible buttons and broken labels. Disable WebGL and check that the playing page loads no renderer or farm model scripts on this route. |
| Farm | Keep one job, replay a saved answer, complete the day, collect two orders, count the value box and reopen a saved wallet across an update. The Chrome run also changes input modes, refuses a graphics context and slows the CPU for a phone-sized visit. |
| Shared device | Set up a PIN, two groups and four aliases. Check the group filter, the assigned question and a decline after restart. Download a keeper file, open its dated report elsewhere, cancel, reject a changed file, restore and resume. |
| Everyday maths | Complete six fictional documents, including independent totals, a hint, a worked example and a resumed entry. Check isolated clearing. |
| Offline recovery | Drop the field sheet during installation, check the warning, retry and compare all 119 cache addresses with the expected game scope. Stop the server and open the seven farm cards, a question and the printable activity. Restart a separate browser profile offline, then relaunch from a moved folder. |

A separate storage check opened **Grown-ups → Check this device** on 320px and 1,024px screens. Chrome declined the real persistence request. The granted, high-usage and blocked-access cases were simulated. A storage grant cannot prevent someone clearing browser data.

Six visits from the map to Settings previously left six fullscreen event listeners on the document. Each return now leaves zero. A 320px run timed out during its first world selection while several browser and simulation processes were running. The isolated retry and the final packaged run both completed the map. On the extracted site, a further 20 offline trips through Settings, the map and Starbase all succeeded at 320px with fourfold CPU throttling. Each left zero fullscreen listeners. The original timeout did not establish a cause.

### Progression

The [120-day simulation](../tests/progression-sim.test.ts) uses two answer policies. The steady policy answers 90% correctly without help. The other gets 60% right on its first try and takes help otherwise. Both decline optional probes. These runs test reachability and pacing under the stated policies.

```sh
SIM_SEEDS=64 SIM_REPORT=/tmp/proovit-0.tsv npx vitest run tests/progression-sim.test.ts
SIM_SEEDS=64 SIM_SEED_OFFSET=64 SIM_REPORT=/tmp/proovit-64.tsv npx vitest run tests/progression-sim.test.ts
```

All eight checks passed in each run. Across 256 distinct histories every run opened the final table step by day 83. The columns below show days, with the 90th percentile taken by nearest rank.

| Seeds | Policy | First ordinary new tens fact, median / 90th percentile | Longest gap between table steps | Latest day the final step opened |
|---|---|---:|---:|---:|
| 0–63 | 90% | 10 / 18 | 43 | 83 |
| 0–63 | 60% then help | 9 / 10 | 29 | 65 |
| 64–127 | 90% | 9 / 17 | 32 | 68 |
| 64–127 | 60% then help | 9 / 10 | 26 | 64 |

The limits for that first fact are median day 12 and 90th percentile day 18. No gap may exceed 60 days. The two reports were unchanged after limiting delayed credit following assisted work. The [scoring tests](../tests/evidence.test.ts) separately exercise full demonstrations and the cases involving help.

### Startup and frame gaps

The earlier farm build `3b1523e9548a` named 9,054,625 bytes of JavaScript directly in its launch page. The six-world build names 931,206 bytes. Compressing those scripts individually at gzip level 9 gives 2,730,125 and 272,228 bytes respectively. The current number covers the entry module and module preloads. The service worker separately retrieves all the files for offline play. The public `play/` folder contains 10,153,261 uncompressed bytes including the worker.

Six fresh Chrome contexts per version alternated the order of the two extracted builds. On a 1,024 × 768 screen with reduced motion, the median time to the visible nickname field was **2.54 seconds** for the earlier farm (range 2.52–2.56) and **0.49 seconds** for the six-world build (range 0.48–0.51). This local test used gzip with Chrome's page connection set to 45 ms latency and a 10 Mbit/s download. It measured the welcome screen. It did not measure completion of the background install, time to enter the 3D farm or performance over a real school network.

A separate implementation comparison used 24 cold offline Chrome starts, alternating the two versions six times per graphics setting. The median opening frame gap went from 200.4 to 156.3 ms on Full and 181.8 to 148.6 ms on Simple. The first gap is included. Terrain images and vegetation geometry matched across four layouts. The remaining pause is visible in the timing record. No physical-device result can be inferred from these tests.

For the packaged build, **Grown-ups → Check this device → Check the next visit** recorded the following single visits at 1,024 × 768. Each row reports milliseconds between frames, including pauses. Chrome selected Full with `--gpu`. Firefox selected Simple under a virtual display. The machine was shared with other work. Browser, load and graphics tier differ, so these observations cannot rank the browsers.

| Scene | Browser | Recorded gaps | Mean (ms) | Longest (ms) | At least 100 ms |
|---|---|---:|---:|---:|---:|
| Farm | Chrome | 746 | 17.4 | 378 | 2 |
| Indoor jobs | Chrome | 451 | 16.6 | 30 | 0 |
| Visitors | Chrome | 549 | 16.7 | 18 | 0 |
| Farm | Firefox | 227 | 58.3 | 287 | 9 |
| Indoor jobs | Firefox | 260 | 32.1 | 157 | 1 |
| Visitors | Firefox | 146 | 59.4 | 140 | 4 |

The Chrome farm paused despite its lower mean gap. Firefox had repeated long gaps even in Simple. Farm performance remains an open limitation. A family can still choose an illustrated world on a browser where the 3D farm is slow or unavailable.

### Rain and compost, 19 December 2026

The market garden went live in `35fa191`. Build `2924e417c888` extends it with a village compost heap and three flower pots. After `npm run build:site`, run `node scripts/playtest-garden.mjs --border` from game. Chrome and Firefox passed desktop and touch paths including a clean-out, a partial pour restored offline, a change of plan, an extra basket, picnic delivery and starting over with leaves. Opus independently passed the desktop and touch script and 25 focused checks. All three release archives matched SHA256SUMS. These are software checks. Child understanding and real screen-reader behaviour still need observation.

### Bouquet orders, 19 December 2026

Rain and compost went live in `5489ae9`. Build `36069cad82cd` adds a second order. Run `node scripts/playtest-garden.mjs --market` after the site build. Chrome and Firefox completed the desktop and touch paths. Opus passed 23 focused tests and the desktop and touch playthrough. The example uses eight flowers, four bouquets, a saved bean and a delivery of 21 beans and four lettuces. All three release checksums passed. Pairs are visible throughout, so a typed answer alone cannot establish independent recall.

### Cottage garden, 19 December 2026

Bouquets went live in `5285cc0`. Build `7aff7bc396a9` lets the keeper save a flower for seed. Opus passed 26 focused checks and `node scripts/playtest-garden.mjs --seeds` on desktop and touch. Firefox also passed both paths. The test reloads offline with two seeds reserved and checks that the keeper and neighbour both start mixed beds. The last delivery to the cottage stays visible across deliveries to other places. All three archive checksums passed.

The parallel run passed 3,002 of 3,003 checks. One feeding scenario timed out after five seconds. All 22 tests in that file passed on a separate run at the original timeout.

### Flexible orders, 19 December 2026

Cottage seeds went live in `0bef1a2`. Build `275681d837bf` shows what the family, bakery and café orders will leave. Opus passed 87 focused checks and `node scripts/playtest-garden.mjs --orders` on desktop and touch. Firefox also passed. That script checks the singular lettuce on the bakery preview, restores a family order offline, confirms the eight-bean question and reconciles the pantry with the preview. All three archive checksums passed.

### Market day at the kitchen table, 19 December 2026

Flexible orders went live in `7735ebf`. Build `2c0884a70a38` includes the printable activity in the game’s offline cache. Opus independently checked the three answers and passed 28 garden and border checks plus the offline desktop and touch script. Run `node scripts/playtest-garden.mjs --paper` after building the site. Chrome and Firefox both passed. The A4 and Letter PDFs each fit one page. The release build checked 393 local links and images on 14 pages. All three archives matched their checksums. The pretend £5 payment and change belong to the paper exercise only.

### Practise change, 19 December 2026

Market day went live in `8c3e192`. Build `ac819bb56380` adds optional pretend change after a basket delivery. From game run `node scripts/playtest-garden.mjs --change` after the site build. The bakery scenario checks an offline return, too much change and undoing a coin. It compares the wallet, deliveries and number of evidence records before and after practice. Opus passed 91 focused tests including all three prices and both browser paths. Chrome and Firefox completed the exercise on desktop and touch. The three release archive checksums passed.

### Where did it grow, 19 December 2026

The pretend till went live in `83360df`. Build `061c3a869c38` traces a crop from numbered patches to the final delivery. Opus passed 92 focused checks and `node scripts/playtest-garden.mjs --story` on desktop and touch. Firefox also passed both paths. Across the 4,096 layouts the tests check every playable order with and without cut flowers. They reconcile the harvest and delivery and include the bee contribution once. The browser test reopens a gift offline, reads all three crops and confirms that viewing them leaves the saved garden and attempt count unchanged. All three release archives passed checksum verification.

### Share between two homes, 19 December 2026

Crop stories went live in `2a7a581`. Build `a11723654e7c` adds paired sharing. Opus passed 93 focused checks and the desktop and touch scenarios in `node scripts/playtest-garden.mjs --split`. Firefox also passed both paths. The test sends 6 beans, 1 lettuce and 1 flower to the pantry and 7 beans, 1 lettuce and 2 flowers to the neighbour, restores the receipt and checks the next planting. All playable orders are checked for conservation and a difference of at most one of each crop. All three release checksums passed.

### Compare two beds, 19 December 2026

Sharing between homes went live in `ca47493`. Build `aed28d589bbc` lets keepers compare planting plans. Run `node scripts/playtest-garden.mjs --compare` after the site build. The two example plans forecast 12 and 22 beans, two and three bee visits and three and four possible baskets. Restoring offline, swapping, undoing and watering leave one active harvest. The comparison has no score.

Opus held an earlier candidate because the minigame renderer stored an invalid path for the swap icon. All three renderers now use one path and a regression test checks their SVG output. Opus cleared the hold after 122 focused tests and desktop and touch playthroughs. A combined Firefox check also completed the comparison, a split delivery, the crop story, a £3 change exercise and both new gardens offline, with the original wallet and one maths record. All three release archives passed checksum verification.

### Village lunch, 19 December 2026

Comparing beds went live in `651358c`. Build `a470ee52cc80` adds [Village lunch](../../site/guide/index.html#village-lunch). From `game/`, run `npm run build:release` and `node scripts/playtest-garden.mjs --lunch`. Add `--large` for 150% text with both reading aids, or `--firefox` for Firefox. The large touch run uses a 320-pixel viewport.

Chrome and Firefox passed the desktop and simulated touch paths at both text sizes. The playthrough changes two guests to six, restores a partial plate offline and serves twelve beans with three lettuces. The two homes supply twelve beans and two lettuces. The village adds one lettuce. The saved picture has six plates and two flowers. The browser restores that meal and both gardens still receive their seeds. The wallet, delivery receipts and single maths record stay the same.

All 3,051 tests passed across 179 files with four workers and a 20-second timeout. The [lunch tests](../tests/village-lunch.test.ts) reconcile all 4,096 planting layouts with and without cut flowers, including every playable order, seed choice, destination and guest count. Opus independently passed 160 focused tests and the desktop and touch playthrough. All three releases matched their checksums. These checks do not establish how children understand the meal.

### Two more for lunch, 19 December 2026

Village lunch went live in `d5a6b52`. Build `cb82db02436f` adds [Two more for lunch](../../site/home-education/village-lunch/index.html). After the family order, set aside a bean and a flower for each of the two gardens. The handout starts with the twelve beans, two lettuces and two flowers left to serve. A test compares every number on the answer strip to the meal in the game.

Chrome and Firefox passed `node scripts/playtest-garden.mjs --paper` on desktop and simulated touch, including a 320-pixel screen. Both sheets link to one another and to First visits. With the server stopped, `node scripts/playtest-hosted.mjs` opened both from **Grown-ups → Sections → Activity sheets**, then reopened the same keeper and a first job. The guides ZIP contains a one-page, tagged PDF for each of A4 and Letter. The build checked 451 local links and images and all three archives matched their checksums.

All 176 focused checks passed. Opus independently ran 69 garden and lunch tests, 46 shell and accessibility checks and both offline browser routes. The hosted check passed for the staged website and the portable copy. A separate playthrough opened the sheet with one bean on a roll, then restored the partial meal offline. Print previews establish page layout. A family trial would tell us whether the instructions are clear to children.

### A table on the grass, 19 December 2026

A served lunch now draws a table beside the garden. Build `54b4dce0d328` adds **Walk to our table** to the served meal and **See our lunch** beside the table, which opens a read-only copy of the meal with **Done**. Looking never saves. Replanting removes the table. The [guide](../../site/guide/index.html#village-lunch) describes the walk.

From `game/`, all of these ran on this build and passed: `npm run typecheck`; `npm test -- --maxWorkers=4 --testTimeout=20000` (3,066 tests across 180 files); `npm run build:release`; `node scripts/playtest-garden.mjs --lunch`; the same with `--large`; `xvfb-run -a node scripts/playtest-garden.mjs --lunch --firefox --large`; `node scripts/playtest-garden.mjs --paper --large`; `node scripts/playtest-hosted.mjs dist-site`; and `git diff --check`. Each garden run covers desktop and simulated touch. The release checksums matched.

The `--lunch` playthrough presses **Walk to our table** straight after **Serve lunch**, waits for the chip, opens the meal (6 plates, 2 flowers) and closes it. It then reloads offline and walks again. A half-counted till survives a reload with the wallet and one maths record unchanged. It compares garden, wallet and maths records byte for byte before and after each visit, then replants and checks that the table, the chip and the saved lunch are gone. A served lunch and a counting tray cannot be open together in the garden, so a visit was never made with a tray open.

The first playthrough found that the walk was not offered right after serving, because the table appears only once the save finishes. It also found that the walk ended on the jobs menu instead of the grass when the garden was opened from that menu. Both are fixed, with unit tests for the first and the playthrough for the second.

On the 390-pixel and 320-pixel phone screens the table sits at the right edge, partly under the music and volume buttons, and the chip text wraps. It can still be tapped. At 150% text the meal panel scrolls to reach **Done**. Touch was browser emulation only, on no real device. These checks do not tell us whether children understand the table.

### The table on a phone, 19 December 2026

Build `377a64124e18` fixes the phone framing above:
- The keeper now stops on the camera side of the picnic, the bed and the table. The target ends up in front of them on a portrait screen.
- Every chip stays inside the screen and its safe area. It steps clear of the fixed controls, wraps only between words, and holds its side near a crossover instead of flickering.
- **Walk to our table** goes straight to the grass without reopening the previous menu. It is offered only once the save has finished.
- The meal opens on arrival unless the player steered away or opened something else on the way. The chip offers it either way.

From `game/`, all of these ran on this build and passed:
- `npm run typecheck`
- `npm test -- --maxWorkers=4 --testTimeout=20000` (3,075 tests across 181 files)
- `npm run build:release`
- `node scripts/playtest-garden.mjs` with each of `--lunch`, `--market`, `--orders`, `--change`, `--seeds`, `--compare`, `--split`, `--story` and `--border`
- `--lunch --large`, the Firefox `--lunch --large` run, and `--paper --large`
- `node scripts/playtest-browser.mjs`, `playtest-worlds.mjs`, `playtest-layout.mjs` and `playtest-hosted.mjs dist-site`
- `git diff --check`

The release checksums matched.

The `--lunch` touch pass now checks, at 390 and 320 pixels, that the chip lies wholly on screen, on one line and clear of both sound buttons. At 320 pixels the whole table is on screen, a little right of centre. Touch was still browser emulation only.

#### Continuing the garden work

- Start with [the Proovit moonshot](../../research/vision-and-roadmap.md#the-proovit-moonshot) and [the Little Acres design](../../research/animal-care-game/farm-park-game-design.md#a-companion-planted-market-garden). Keep companion planting, free essentials and equal standing for keeping, sharing or saving a harvest.
- The [garden rules and save checks](../src/core/session/garden.ts) serve the [interactive garden](../src/app/garden/index.ts). Optional fields preserve earlier saves. The order is scored once. Planning, seed and delivery choices, the crop story, lunch and pretend change are voluntary and unscored.
- From `game/`, build with `npm run build:release`. The [README](../README.md#run-it) lists focused browser runs. Pushing main triggers Pages. Verify the live play page’s build identifier and the guide.

## Robot Factory and local co-op · 20 December 2026

Local build `c2bd5a9a99a7` on branch `feature/local-robot-factory`. No push or deployment. The release build typechecked, checked 450 local links and images, and packaged three archives. All three matched SHA256SUMS. Run the scripts below from `game/` after `npm run build:release`.

| Check | Result |
| --- | --- |
| `node scripts/playtest-factory.mjs` and `xvfb-run -a node scripts/playtest-factory.mjs --firefox` | Chrome and Firefox built a machine, corrected a blocked route, ran the sweeper and restored a half-finished water job offline. In simulated touch at 320 pixels, a second keeper used a shared design while retaining a separate unfinished workshop. Chrome also checked the receiving farm’s jobs board. |
| `node scripts/playtest-boards.mjs --no-3d` | All 25 projects completed with keyboard-operated pieces. Checked evidence, reload and a separate repair. No farm or Three.js bundle loaded on the page. The installed service worker still caches graphics for later use. |
| `node scripts/playtest-worlds.mjs --links-only --school-only --backup-only` | Seven direct routes, matching artwork, two groups, four keepers, declined practice, backup and restore. |
| `node scripts/playtest-offline.mjs` | Offline draft restored across restarts, including moving the launcher. A busy port and an incomplete copy were detected. |
| `node scripts/playtest-hosted.mjs dist-site` | A temporary local server reproduced an interrupted install. After repair the same keeper, jobs, first question and paper activity opened with the server stopped. |

The farm scene tests use an emulated renderer. They exercise dispatch, collection and return at the green and one water round. The browser tests do not establish physical tablet performance or learning outcomes. The [greenhouse sheet](community-greenhouse.pdf) is a separate one-page, tagged A4 printable. No network service is required.

The final full run passed 3,086 tests across 182 files. The final Chrome map run (`node scripts/playtest-worlds.mjs --map-only`) completed 25 jobs with saved help, reloads and independent keepers. Earlier development runs had a missed simulated tap and a missing saved hint in the fossil pit. Both paths passed on the final package. These runs do not rule out intermittent timing issues.
