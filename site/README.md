# Proovit website and family guides

The public-facing site for the game in `game/`: landing page, complete user
guide, audience pages (parents, home education, schools), the seven playable
worlds and Everyday maths, and safety & privacy. Static HTML with local styles, illustrations and fonts. A small script handles the mobile menu and the farm tour. All links work without JavaScript.

## Structure

```
index.html            Landing page
assets/site.css       Shared styles, also used by the offline family sheets
assets/menu.js        Mobile menu and tour controls
assets/fonts/         Local copies of Fredoka and Nunito with licences
assets/meadow.webp    Rendered with game/art/website.py
assets/worlds/        Six actual game landscapes, refreshed by npm run site:art
assets/shots/         Screenshots of the game with disposable keeper profiles
guide/                Complete user guide for grown-ups
parents/              Audience page: parents
home-education/       Audience page: home educators
schools/              Audience page: schools
worlds/               Six playable destinations and their direct links
safety/               Safety & privacy (privacy, wellbeing, money, accessibility)
play/                 Placeholder — replaced by the game bundle at deploy (below)
```

## Deploying

From `game/`, run `npm run build:site`. Serve `game/dist-site/` on a static host. The family link at `home-education/` launches the production game at `play/`. Its service worker covers the game under that path. Use HTTPS or localhost for offline installation. The source placeholder in `site/play/` is replaced only in the generated release directory.

For the portable copy, run `npm run build:usb` in `game/`. The local launcher and `START.txt` appear in `game/dist-usb/`. A browser can reopen the game and included worksheets offline once installed. The rest of the website needs the launcher or host.

For distribution, `npm run build:release` in `game/` creates three ZIPs in the root `dist/proovit-<build>/` directory. The site archive includes the public pages and game, the offline archive adds the launcher, and the guides archive contains printable A4 and Letter PDFs. This command uses Chrome and Python 3. See the [verification record](../game/docs/roadmap-verification.md) for the local checks.

## Editing

- When a scene changes, run `npm run site:art` from `game/`. It exports the static postcards from the five world modules and copies the farm gate image. Rebuild the site afterwards.
- Each illustrated link uses `play/?world=<id>`. The adult desk uses `play/?practice=everyday`. The game recognises a fixed set of world IDs and ignores unknown ones.


- Every page embeds the same nav/footer markup — a change to either must be
  applied to every page (index, guide, parents, home-education,
  schools, worlds, safety, play).
- Design tokens (palette, type, spacing) live at the top of
  `assets/site.css`.
- Copy rules follow the project voice: plain, warm, specific, honest —
  British English. Claims about the game must stay true to
  `research/vision-and-roadmap.md` (especially the gap register: no
  pretending the playtests have happened).

## Licence

The text and images on this site are CC BY 4.0 (see `LICENSE-CONTENT` at the repository root). CSS and JavaScript are MIT. Font files from Fontsource retain their SIL Open Font Licences in `assets/fonts/`.
