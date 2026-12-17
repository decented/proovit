/**
 * Name tag placement: pure rect maths, no DOM. Tags are placed nearest the
 * camera first; one that would overlap a tag already placed is lifted by its
 * own height plus a small gap, up to `maxLifts` times, and hidden if it still
 * overlaps.
 */

export interface TagBox {
  /** Screen x of the tag's horizontal centre. */
  x: number
  /** Screen y of the foot of the tag (just above the head). */
  y: number
  /** Size at the scale it will be drawn. */
  w: number
  h: number
  /** Distance from the camera; nearer tags are placed first. */
  dist: number
}

export interface TagPlacement {
  /** Whole-pixel top-left corner. */
  left: number
  top: number
  hidden: boolean
}

/** 1 up close, shrinking to `minScale` far away, in steps so it never jitters. */
export function tagScale(dist: number, nearM: number, farM: number, minScale: number, step = 0.05): number {
  const t = Math.min(1, Math.max(0, (dist - nearM) / Math.max(1e-6, farM - nearM)))
  const s = 1 - t * (1 - minScale)
  return Math.round(s / step) * step
}

export function layoutTags(boxes: readonly TagBox[], gapPx = 2, maxLifts = 2): TagPlacement[] {
  const out: TagPlacement[] = boxes.map(() => ({ left: 0, top: 0, hidden: false }))
  const order = boxes.map((_, i) => i).sort((a, b) => boxes[a]!.dist - boxes[b]!.dist || a - b)
  const placed: { l: number; t: number; r: number; b: number }[] = []
  for (const i of order) {
    const box = boxes[i]!
    const left = Math.round(box.x - box.w / 2)
    let top = Math.round(box.y - box.h)
    let tries = 0
    const hits = () => placed.some(p => left < p.r && left + box.w > p.l && top < p.b && top + box.h > p.t)
    while (hits() && tries < maxLifts) {
      top -= Math.round(box.h) + gapPx
      tries++
    }
    const hidden = hits()
    out[i] = { left, top, hidden }
    if (!hidden) placed.push({ l: left, t: top - gapPx / 2, r: left + box.w, b: top + box.h + gapPx / 2 })
  }
  return out
}
