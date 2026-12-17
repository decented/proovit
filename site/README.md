# Little Acres — marketing & user-guide website

The public-facing site for the game in `game/`: landing page, complete user
guide, audience pages (parents, home education, schools), the six-world
roadmap, and safety & privacy. Static HTML + one shared stylesheet
(`assets/site.css`), zero dependencies, no build step.

## Structure

```
index.html            Landing page
assets/site.css       The whole design system
assets/shots/         Screenshots from an earlier build (before the sculpted-model redraw); to be re-shot
guide/                Complete user guide for grown-ups
parents/              Audience page: parents
home-education/       Audience page: home educators
schools/              Audience page: schools
worlds/               Little Acres + the five coming worlds
safety/               Safety & privacy (privacy, wellbeing, money, accessibility)
play/                 Placeholder — replaced by the game bundle at deploy (below)
```

## Deploying

From `game/`, run `npm run build:site`. Serve `game/dist-site/` on a static host. The family link at `home-education/` launches the production game at `play/`. Its service worker covers the game under that path. Use HTTPS or localhost for offline installation. The source placeholder in `site/play/` is replaced only in the generated release directory.

## Editing

- Every page embeds the same nav/footer markup — a change to either must be
  applied to every page (index, guide, parents, home-education,
  schools, worlds, safety, play).
- Design tokens (palette, type, spacing) live at the top of
  `assets/site.css`. Indigo is interactive-only, per the game's style guide.
- Copy rules follow the project voice: plain, warm, specific, honest —
  British English. Claims about the game must stay true to
  `research/vision-and-roadmap.md` (especially the gap register: no
  pretending the playtests have happened).

## Licence

The text and images on this site are CC BY 4.0 (see `LICENSE-CONTENT` at the repository root); `assets/site.css` is MIT.
