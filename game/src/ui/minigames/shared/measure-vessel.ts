/**
 * Measures pour into vessels (N-80).
 *
 * A feed scoop, a water dipper, a jug or a handful is a tool, not a thing to
 * count. In a real yard you scoop into a bowl: you do not end up with a pile of
 * scoops. So wherever the counted piece is a measure, the tool is shown once,
 * and every count tips it into a vessel whose contents rise by one step.
 *
 * The vessel shows the amount two ways at once:
 *  - its contents stand at a level, against graduation marks on its side, one
 *    mark per unit (a longer one at five, the strongest at ten), so the picture
 *    still shows exactly the number;
 *  - a paper tag hung on it carries the running count as a large numeral.
 *
 * A bowl, bucket or pail is equipment (N-17) and holds ten. Beyond ten the
 * full one is set aside with its tag at 10 and a new one starts, so 23 scoops
 * reads as two full buckets and one with 3, the same tens the trough-of-10 and
 * the bonds-to-10 jobs use. A trough, barrel or bin the prompt names keeps the
 * capacity the prompt states.
 *
 * The vessel is drawn side-on with its near wall cut away, like the fill job's
 * trough (N-40), because the photographed vessels are seen from above and a
 * level cannot be read through their near wall. What is inside is the
 * photographed stuff itself (feed, grain) or water.
 *
 * Every identical vessel is identical markup; only its level and tag differ.
 * Reduced motion: the same end state, no tip and no rise.
 */

import { feel } from '@tuning/index';
import { picture } from '../art/pictures';
import { itemArt } from './item-art';
import { mixHex } from './mix-hex';

/** Item kinds that are measures: a tool you pour with, not a piece you count. */
export const MEASURE_KINDS = ['scoop', 'water-scoop', 'jug', 'grain-handful'] as const;

export function isMeasureKind(kind: string | undefined): boolean {
  return (MEASURE_KINDS as readonly string[]).includes(kind ?? '');
}

export type Material = 'feed' | 'water' | 'grain';

/** What a measure pours. */
export function materialFor(kind: string | undefined): Material {
  if (kind === 'water-scoop' || kind === 'jug') return 'water';
  if (kind === 'grain-handful') return 'grain';
  return 'feed';
}

export type VesselShape = 'bucket' | 'pail' | 'bowl' | 'trough' | 'bin' | 'barrel';

/** The vessel a task's container word is drawn as. */
export function vesselShapeFor(container: string): VesselShape {
  if (container === 'bucket' || container === 'pail' || container === 'bowl' || container === 'trough') return container;
  if (container === 'barrel') return 'barrel';
  if (container === 'bin') return 'bin';
  return 'bucket';
}

/** The source a measure is filled from: a feed bin, a rain barrel. */
export function sourceShapeFor(material: Material): VesselShape {
  return material === 'water' ? 'barrel' : 'bin';
}

/**
 * How a running count stands in vessels that each hold `holds`: the full ones
 * first, then the one being filled. Zero is one empty vessel; a count that
 * fills its last vessel exactly ends on that full vessel.
 */
export function vesselLoads(count: number, holds: number = feel.measure.perVessel): number[] {
  const n = Math.max(0, Math.floor(count));
  if (n === 0) return [0];
  const full = Math.floor(n / holds);
  const rest = n % holds;
  return [...Array.from({ length: full }, () => holds), ...(rest > 0 ? [rest] : [])];
}

interface Geometry {
  w: number;
  h: number;
  /** The cut-away inside: what the contents fill. */
  inside: string;
  /** Top and bottom of the inside, for the level and the marks. */
  top: number;
  bottom: number;
  /** Where the marks start along the left inside wall, at the bottom and the top. */
  markX0: number;
  markX1: number;
  /** The tag's string is tied here (a handle, a rim corner). */
  tie: [number, number];
}

const GEOMETRY: Record<VesselShape, Geometry> = {
  bucket: { w: 100, h: 112, inside: 'M14 34 H86 L78 102 H22 Z', top: 34, bottom: 102, markX0: 22, markX1: 14, tie: [86, 30] },
  pail: { w: 100, h: 112, inside: 'M14 34 H86 L78 102 H22 Z', top: 34, bottom: 102, markX0: 22, markX1: 14, tie: [86, 30] },
  bowl: { w: 120, h: 92, inside: 'M9 20 H111 C110 62 92 82 60 82 C28 82 10 62 9 20 Z', top: 20, bottom: 82, markX0: 24, markX1: 10, tie: [112, 16] },
  trough: { w: 150, h: 84, inside: 'M10 16 H140 V66 H10 Z', top: 16, bottom: 66, markX0: 10, markX1: 10, tie: [142, 12] },
  bin: { w: 96, h: 112, inside: 'M12 14 H84 V100 H12 Z', top: 14, bottom: 100, markX0: 12, markX1: 12, tie: [86, 10] },
  barrel: { w: 96, h: 112, inside: 'M18 14 H78 C86 44 86 72 78 100 H18 C10 72 10 44 18 14 Z', top: 14, bottom: 100, markX0: 18, markX1: 18, tie: [80, 10] },
};

/**
 * The gradients, textures and inside shapes live once in the page, in a hidden
 * picture of their own, so every vessel of a kind is the same markup (identical
 * things look identical, down to the code) and no id is ever repeated.
 */
function ensureDefs(shape: VesselShape, material: Material): string {
  const id = `mv-${shape}-${material}`;
  if (typeof document === 'undefined' || document.getElementById(`${id}i`)) return id;
  const g = GEOMETRY[shape];
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  host.setAttribute('aria-hidden', 'true');
  host.setAttribute('width', '0');
  host.setAttribute('height', '0');
  host.style.position = 'absolute';
  host.innerHTML =
    `<defs><clipPath id="${id}i"><path d="${g.inside}"/></clipPath>${contentsFill(material, id).defs}${bodyParts(shape, g, id).defs}</defs>`;
  document.body.appendChild(host);
  return id;
}

/** The vessel's walls, rim, handle and feet: everything but its contents and marks. */
function bodyParts(shape: VesselShape, g: Geometry, id: string): { defs: string; back: string; front: string } {
  const p = feel.palette;
  const metalLight = mixHex(p.scoopMetal, '#ffffff', 0.45);
  const woodDeep = mixHex(p.woodDark, '#000000', 0.35);
  switch (shape) {
    case 'bucket':
    case 'pail': {
      const pail = shape === 'pail';
      const wall = pail ? p.enamel : p.scoopMetal;
      const wallDark = pail ? mixHex(p.enamel, '#000000', 0.18) : p.scoopMetalDark;
      const rim = pail ? p.enamelTrim : metalLight;
      return {
        defs: `<linearGradient id="${id}w" x1="0" x2="1"><stop offset="0" stop-color="${wallDark}"/><stop offset=".5" stop-color="${wall}"/><stop offset="1" stop-color="${wallDark}"/></linearGradient>`,
        back: `<path d="M14 34 H86 L78 102 H22 Z" fill="${mixHex(wallDark, '#000000', 0.25)}"/>`,
        front:
          `<path d="M8 32 Q50 -14 92 32" fill="none" stroke="${p.scoopMetalDark}" stroke-width="2.6" stroke-linecap="round"/>` +
          `<rect x="40" y="7" width="20" height="5" rx="2.5" fill="${p.woodLight}" stroke="${p.woodDark}" stroke-width="1"/>` +
          `<path d="M8 32 L20 106 H80 L92 32 L86 34 L78 102 H22 L14 34 Z" fill="url(#${id}w)"/>` +
          `<rect x="5" y="28" width="90" height="8" rx="4" fill="${rim}" stroke="${wallDark}" stroke-width="1"/>` +
          `<rect x="17" y="102" width="66" height="7" rx="3" fill="${wallDark}"/>`,
      };
    }
    case 'bowl':
      return {
        defs: '',
        back:
          `<path d="M9 20 H111 C110 62 92 82 60 82 C28 82 10 62 9 20 Z" fill="${mixHex(p.enamel, p.bowlEnamelDark, 0.25)}"/>`,
        front:
          `<path d="M3 18 H117 C116 66 94 88 60 88 C26 88 4 66 3 18 Z M9 20 C10 62 28 82 60 82 C92 82 110 62 111 20 Z" fill="${p.bowlEnamel}" fill-rule="evenodd"/>` +
          `<rect x="1" y="14" width="118" height="8" rx="4" fill="${mixHex(p.bowlEnamel, '#ffffff', 0.3)}" stroke="${p.bowlEnamelDark}" stroke-width="1"/>` +
          `<rect x="42" y="86" width="36" height="6" rx="2" fill="${p.bowlEnamelDark}"/>`,
      };
    case 'trough':
      return {
        defs: '',
        back: `<rect x="10" y="16" width="130" height="50" fill="${mixHex(p.scoopMetalDark, '#000000', 0.25)}"/>`,
        front:
          `<path d="M4 12 H146 V72 H4 Z M10 16 V66 H140 V16 Z" fill="${p.scoopMetal}" fill-rule="evenodd"/>` +
          `<rect x="2" y="9" width="146" height="8" rx="4" fill="${metalLight}" stroke="${p.scoopMetalDark}" stroke-width="1"/>` +
          `<rect x="14" y="72" width="16" height="12" fill="${p.scoopMetalDark}"/><rect x="120" y="72" width="16" height="12" fill="${p.scoopMetalDark}"/>`,
      };
    case 'bin':
      return {
        defs: '',
        back: `<rect x="12" y="14" width="72" height="86" fill="${woodDeep}"/>`,
        front:
          `<path d="M4 8 H92 V106 H4 Z M12 14 V100 H84 V14 Z" fill="${p.woodDark}" fill-rule="evenodd"/>` +
          `<rect x="2" y="5" width="92" height="9" rx="2" fill="${p.woodLight}" stroke="${p.woodDark}" stroke-width="1"/>` +
          `<rect x="2" y="100" width="92" height="10" rx="2" fill="${woodDeep}"/>`,
      };
    case 'barrel':
      return {
        defs: '',
        back: `<path d="M18 14 H78 C86 44 86 72 78 100 H18 C10 72 10 44 18 14 Z" fill="${woodDeep}"/>`,
        front:
          `<path d="M12 8 H84 C96 42 96 74 84 108 H12 C0 74 0 42 12 8 Z M18 14 C10 44 10 72 18 100 H78 C86 72 86 44 78 14 Z" fill="${p.woodDark}" fill-rule="evenodd"/>` +
          `<rect x="9" y="5" width="78" height="8" rx="3" fill="${p.scoopMetalDark}"/>` +
          `<rect x="9" y="103" width="78" height="7" rx="3" fill="${p.scoopMetalDark}"/>` +
          `<path d="M4 40 H18 M78 40 H92 M4 74 H18 M78 74 H92" stroke="${p.scoopMetalDark}" stroke-width="5"/>`,
      };
  }
}

/** What fills the vessel: the photographed stuff itself, or water. */
function contentsFill(material: Material, id: string): { defs: string; fill: string; surface: string } {
  const p = feel.palette;
  if (material === 'water') {
    return {
      defs: `<linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.water}"/><stop offset="1" stop-color="${p.waterDeep}"/></linearGradient>`,
      fill: `url(#${id}c)`,
      surface: p.waterLight,
    };
  }
  const name = material === 'grain' ? 'fill-grain' : 'fill-feed';
  const base = material === 'grain' ? p.grain : p.feedPellet;
  return {
    defs:
      `<pattern id="${id}c" patternUnits="userSpaceOnUse" width="40" height="40">` +
      `<rect width="40" height="40" fill="${base}"/><image href="${picture(name)}" width="40" height="40"/></pattern>`,
    fill: `url(#${id}c)`,
    surface: material === 'grain' ? p.grainDark : p.feedPelletDark,
  };
}

/** The graduation marks: one per unit, longer at five, strongest at ten. */
export function graduationMarks(holds: number, g: Geometry = GEOMETRY.bucket): Array<{ y: number; len: number; weight: 1 | 2 | 3 }> {
  const marks: Array<{ y: number; len: number; weight: 1 | 2 | 3 }> = [];
  for (let i = 1; i <= holds; i++) {
    const weight: 1 | 2 | 3 = i % 10 === 0 ? 3 : i % 5 === 0 ? 2 : 1;
    marks.push({ y: g.bottom - (i / holds) * (g.bottom - g.top), len: weight === 1 ? 7 : weight === 2 ? 11 : 15, weight });
  }
  return marks;
}

export interface MeasureVessel {
  root: HTMLElement;
  /** The level, in units. `pour` dresses a rise (motion allowing). */
  set(level: number, pour?: boolean): void;
  level(): number;
  readonly holds: number;
}

export interface MeasureVesselOptions {
  shape: VesselShape;
  material: Material;
  holds: number;
  /** A hung tag with the running count. A source being counted out has none. */
  tagged?: boolean;
  reduced?: boolean;
  /** Drawn width in px. */
  px?: number;
  /** The accessible name, given the level. */
  label?(level: number): string;
  /** Extra class on the tag (a pack prints its size as its count). */
  tagClass?: string;
}

/** One vessel: walls, contents at a level, graduation marks, and its tag. */
export function createMeasureVessel(o: MeasureVesselOptions): MeasureVessel {
  ensureStyles();
  const g = GEOMETRY[o.shape];
  const id = ensureDefs(o.shape, o.material);
  const p = feel.palette;
  const parts = bodyParts(o.shape, g, id);
  const contents = contentsFill(o.material, id);
  const H = g.bottom - g.top;
  const marks = graduationMarks(o.holds, g)
    .map((m) => {
      // The mark sits on the left inside wall, following its slope.
      const t = (g.bottom - m.y) / H;
      const x = g.markX0 + (g.markX1 - g.markX0) * t;
      const sw = m.weight === 3 ? 2.6 : m.weight === 2 ? 2 : 1.4;
      return `<line x1="${x.toFixed(1)}" y1="${m.y.toFixed(1)}" x2="${(x + m.len).toFixed(1)}" y2="${m.y.toFixed(1)}" stroke-width="${sw}"/>`;
    })
    .join('');
  const root = document.createElement('div');
  root.className = `mv-vessel mv-vessel--${o.shape} mv-vessel--${o.material}`;
  root.dataset.holds = String(o.holds);
  root.setAttribute('role', 'img');
  const px = o.px ?? feel.measure.vesselPx;
  root.style.width = `${px}px`;
  // The tag's numeral scales with its vessel, never below the 28 px of a maths moment.
  root.style.setProperty('--mv-tag-px', `${Math.max(28, Math.round(px * 0.24))}px`);
  root.innerHTML =
    `<svg class="mv-svg" viewBox="0 0 ${g.w} ${g.h}" width="${px}" height="${Math.round((px * g.h) / g.w)}" aria-hidden="true" focusable="false">` +
    parts.back +
    `<g clip-path="url(#${id}i)"><g class="mv-contents" style="transform: translateY(${H}px)">` +
    `<rect x="0" y="${g.top}" width="${g.w}" height="${H + 2}" fill="${contents.fill}"/>` +
    `<rect x="0" y="${g.top}" width="${g.w}" height="3" fill="${contents.surface}" opacity="0.9"/>` +
    `</g></g>` +
    `<g class="mv-marks" stroke="${p.uiInk}" stroke-linecap="round">${marks}</g>` +
    parts.front +
    `</svg>`;
  const contentsEl = root.querySelector<SVGGElement>('.mv-contents')!;
  let tag: HTMLElement | null = null;
  if (o.tagged !== false) {
    tag = document.createElement('div');
    tag.className = o.tagClass ? `mv-tag ${o.tagClass}` : 'mv-tag';
    tag.setAttribute('aria-hidden', 'true');
    tag.style.left = `${((g.tie[0] / g.w) * 100).toFixed(1)}%`;
    tag.style.top = `${((g.tie[1] / g.h) * 100).toFixed(1)}%`;
    root.appendChild(tag);
  }
  let level = 0;
  const vessel: MeasureVessel = {
    root,
    holds: o.holds,
    level: () => level,
    set(next: number, pour = false): void {
      level = Math.max(0, Math.min(o.holds, Math.floor(next)));
      const motion = pour && !o.reduced;
      contentsEl.style.transition = motion
        ? `transform ${feel.measure.levelMs}ms ease-out ${feel.measure.levelDelayMs}ms`
        : 'none';
      contentsEl.style.transform = `translateY(${(H * (1 - level / o.holds)).toFixed(2)}px)`;
      root.dataset.level = String(level);
      if (tag) tag.textContent = String(level);
      if (o.label) root.setAttribute('aria-label', o.label(level));
    },
  };
  vessel.set(0);
  return vessel;
}

export interface MeasureRow {
  root: HTMLElement;
  /** Set the running count; `pour` dresses the newest unit as a pour. */
  setCount(n: number, pour?: boolean): void;
  count(): number;
  /** The vessel the next pour lands in (for the tool to aim at). */
  target(): HTMLElement;
}

/**
 * A row of equipment vessels that each hold `holds` (ten): the full ones set
 * aside on the left with their tags at 10, the one being filled on the right.
 */
export function createMeasureRow(o: Omit<MeasureVesselOptions, 'holds'> & { holds?: number }): MeasureRow {
  ensureStyles();
  const holds = o.holds ?? feel.measure.perVessel;
  const root = document.createElement('div');
  root.className = 'mv-row';
  const vessels: MeasureVessel[] = [];
  let count = 0;
  const row: MeasureRow = {
    root,
    count: () => count,
    target: () => (vessels[vessels.length - 1] ?? vessels[0])!.root,
    setCount(n: number, pour = false): void {
      count = Math.max(0, Math.floor(n));
      // Pouring the eleventh starts the second vessel: the tenth stays full.
      const loads = vesselLoads(count, holds);
      while (vessels.length > loads.length) vessels.pop()!.root.remove();
      while (vessels.length < loads.length) {
        const v = createMeasureVessel({ ...o, holds });
        vessels.push(v);
        root.appendChild(v.root);
      }
      loads.forEach((load, i) => {
        const v = vessels[i]!;
        const isNewest = i === loads.length - 1;
        if (v.level() !== load) v.set(load, pour && isNewest);
        v.root.classList.toggle('mv-vessel--aside', !isNewest);
      });
      root.dataset.count = String(count);
    },
  };
  row.setCount(0);
  return row;
}

export interface MeasureTool {
  root: HTMLElement;
  /** Tip the tool over `target` and back. Motion only; nothing logical. */
  pour(target: HTMLElement): void;
}

/** The one tool, at rest by the source. */
export function createMeasureTool(kind: string, reduced: boolean): MeasureTool {
  ensureStyles();
  const root = document.createElement('div');
  root.className = 'mv-tool';
  root.dataset.itemKind = kind;
  root.innerHTML = itemArt(kind, { size: feel.measure.toolPx });
  let anim: Animation | null = null;
  return {
    root,
    pour(target: HTMLElement): void {
      if (reduced || typeof root.animate !== 'function') return;
      anim?.cancel();
      const from = root.getBoundingClientRect();
      const to = target.getBoundingClientRect();
      const dx = to.left + to.width * 0.55 - (from.left + from.width / 2);
      const dy = to.top - from.height * 0.55 - (from.top + from.height / 2);
      anim = root.animate(
        [
          { transform: 'translate(0, 0) rotate(0deg)' },
          { transform: `translate(${dx}px, ${dy}px) rotate(-10deg)`, offset: 0.4 },
          { transform: `translate(${dx}px, ${dy}px) rotate(-100deg)`, offset: 0.62 },
          { transform: `translate(${dx}px, ${dy}px) rotate(-100deg)`, offset: 0.72 },
          { transform: 'translate(0, 0) rotate(0deg)' },
        ],
        { duration: feel.measure.tipMs, easing: 'ease-in-out' },
      );
    },
  };
}

const STYLE_ID = 'measure-vessel-styles';

function ensureStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const p = feel.palette;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
/* Room between vessels for the tag that hangs over each one's right rim. */
.mv-row { display: flex; align-items: flex-end; justify-content: center; gap: 14px 30px; flex-wrap: wrap; max-width: 100%; }
.mv-vessel { position: relative; flex: none; max-width: 100%; filter: drop-shadow(0 6px 6px rgb(40 24 8 / 0.25)); }
.mv-svg { display: block; width: 100%; height: auto; overflow: visible; }
.mv-marks line { stroke: ${p.uiInk}; }
/* The tag hangs from the handle or the rim on its string: a straw paper tag
   with a punched hole and a large numeral (the keepers' name tags, N-75). */
.mv-tag {
  position: absolute; transform: translate(-30%, 10px) rotate(6deg); transform-origin: 30% -10px; z-index: 2;
  min-width: 1.6em; padding: 10px 8px 3px; box-sizing: border-box; text-align: center;
  font-size: var(--mv-tag-px, 32px); font-weight: 800; line-height: 1;
  color: ${p.uiInk}; background: ${p.straw}; border: 2px solid ${p.woodDark}; border-radius: 6px 6px 8px 8px;
  box-shadow: 0 3px 0 ${p.woodDark}; font-variant-numeric: tabular-nums;
}
.mv-tag::before {
  content: ''; position: absolute; left: 50%; top: 3px; width: 6px; height: 6px; margin-left: -3px;
  border-radius: 50%; background: ${mixHex(p.woodDark, '#000000', 0.3)};
}
.mv-tag::after {
  content: ''; position: absolute; left: 50%; top: -12px; width: 2px; height: 16px; margin-left: -1px;
  background: ${p.twine};
}
.mv-vessel--aside { opacity: 0.96; }
.mv-tool { flex: none; width: ${feel.measure.toolPx}px; height: ${feel.measure.toolPx}px; transform-origin: 50% 70%; filter: drop-shadow(0 3px 3px rgb(40 24 8 / 0.35)); }
.mv-tool svg { display: block; width: 100%; height: 100%; }
`;
  document.head.appendChild(style);
}
