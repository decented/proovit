# Proovit

Proovit is an open-source, mastery-led maths platform for children (and,
in time, adults). It is built on one idea: understand the maths first, then
make it quick, and keep the whole thing free, with no accounts, no ads and no
pressure. Proovit is a decented project.

**Little Acres** is its first world: a gentle 3D farm park for children
roughly 7 to 9, where an adaptive maths engine sits invisibly inside every
chore, sale and settlement. It is a farm, and the farm needs you. It runs in
a web browser, works offline once loaded, and keeps everything on the
device (unless a grown-up turns on the optional AI extras, described below).

## Run it

You need Node 22 or newer.

```sh
cd game
npm ci
npm run dev
```

Then open the address Vite prints. `npm test` runs the unit tests,
`npm run typecheck` checks the types, and `npm run build` makes a static
bundle you can host anywhere.

## Where to read more

- [`site/`](site/) is the public website: a user guide, pages for parents,
  home educators and schools, and the safety and privacy page. It is plain
  static HTML.
- [`research/vision-and-roadmap.md`](research/vision-and-roadmap.md) is the
  vision, the decisions of principle, the phase gates and the live register
  of what is still unproven.
- [`game/`](game/) holds Little Acres. Its docs are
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
