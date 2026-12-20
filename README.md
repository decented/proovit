# Proovit

Proovit is an open-source maths platform by decented. A child explores Little Acres, solves a problem by moving objects or entering a number and sees the result in that world. One keeper carries the learning history between visits. The game is free and works offline after installation. There are no accounts, adverts or analytics.

[Little Acres](game/src/app/game.ts) is the 3D farm. Its first morning starts with Bramble the goat and Marigold the hen. Open **Today’s jobs → Market garden** to grow a mixed bed, follow the bees and pack baskets from the harvest. After a delivery, plan a [village lunch](site/guide/index.html#village-lunch) together. In the development workshop, [five illustrated worlds](game/src/worlds/) offer 22 shorter projects. Wire a solar array in Starbase, care for a hatchling in Dragon Academy, deliver freight on Railway Island, measure a fossil in Dinosaur Expedition or prepare a party in Monster Hotel.

The local [Robot Factory prototype](game/src/worlds/robot-factory/) adds three adaptive parts jobs, a programmable sweeper and a water carrier. The optional group co-op shares designs, spare parts and seeds in one browser. [Getting started](game/README.md#robot-factory).

![The original six destinations on the keeper’s map](site/assets/shots/world-map.webp)

**Everyday maths** gives adults a separate place to practise bills, discounts, recipes, unit rates, paid hours and payslips. The fictional examples share one local history in this browser. They never add to a keeper’s records.

## Run it

You need Node 22 or newer.

```sh
cd game
npm ci
npm run dev
```

Open the address Vite prints and select **Choose a world** or **Everyday maths**. For unfinished worlds use `npm run dev:worlds` locally. The release accepts `?world=little-acres` or `?practice=everyday` at that address.

- Run `npm test` and `npm run typecheck` from `game/` to check the code.
- `npm run build:site` packages the website with the game at `play/` under `game/dist-site/`. Serve it through localhost or HTTPS to install for offline use.
- `npm run build:usb` also prepares `game/dist-usb/` with a local launcher. Copy that folder and follow `START.txt` on a computer with Node 22 or later. The launcher serves this computer only.
- `npm run build:release` builds the website, launcher and A4 and Letter guides into three ZIPs with checksums in `dist/proovit-<build>/`. Packaging needs Chrome and Python 3. The [verification record](game/docs/roadmap-verification.md) covers these copies.
- Saves belong to the browser profile and address. Before changing either, use **Grown-ups → Back up or restore a keeper**. Keep the encrypted file and its recovery code separately. A restored keeper is a separate copy. There is no automatic sync.

## Where to read more

- The [connected worlds build strategy](research/connected-worlds-build-strategy.md) covers Robot Factory, optional cooperation and release checks.

- [`site/`](site/) is the public website: a user guide, pages for parents,
  home educators and schools, and the safety and privacy page. It is plain
  static HTML.
- [`research/vision-and-roadmap.md`](research/vision-and-roadmap.md) is the
  vision, the decisions of principle, the engineering checks and the live register
  of what is still unproven.
- [`game/`](game/) holds the games, the practice desk and their shared learning engine. Its docs are
  [`game/README.md`](game/README.md),
  [`game/docs/architecture.md`](game/docs/architecture.md),
  [`game/docs/style-guide.md`](game/docs/style-guide.md) and the decision log,
  [`game/docs/decisions.md`](game/docs/decisions.md).

## Optional AI extras

Everything works without them. A grown-up can, if they want, add their own
key from an AI provider in the grown-ups' area to switch on a more natural
voice and reworded spoken hints. They are off until a key is added, and
nothing goes to Proovit. What is sent, and to whom, is spelled out on the
[safety and privacy page](site/safety/index.html) and in the
[game README](game/README.md).

One more thing worth knowing: spoken labels use the device's own voice. If a
device has no built-in English voice, the browser may use its maker's online
voice service, which then receives the words being read. Turning off "Read
things out loud" in Settings avoids this.

## Licences

| What | Licence |
|---|---|
| Code (`game/src`, `game/scripts`, the scripts in `game/art`, the styles and JavaScript in `site/assets/`) | MIT, see [`LICENSE`](LICENSE) (and [`game/LICENSE`](game/LICENSE)) |
| Website fonts (Fredoka and Nunito) | SIL Open Font License, see [font licences](site/assets/fonts/) |
| Art and images (the sculpted models, icons, screenshots and hero images) | CC BY 4.0, see [`LICENSE-CONTENT`](LICENSE-CONTENT) |
| Writing (`research/`, the text of `site/`, `game/docs/`) | CC BY 4.0, see [`LICENSE-CONTENT`](LICENSE-CONTENT) |
| Everything else (tests, build and config files, HTML entry points, the service worker) | MIT, see [`LICENSE`](LICENSE) |

The game models and website meadow are generated with scripts in
`game/art`. The website’s barn mark and icons are original SVG drawings. The AI transport code is ported from
[decented/fathom](https://github.com/decented/fathom), which is MIT.

## Contributing and security

- To help, see [`CONTRIBUTING.md`](CONTRIBUTING.md).
- To report a security problem privately, see [`SECURITY.md`](SECURITY.md).
