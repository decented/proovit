/**
 * Emote billboards — small floating glyph sprites over animals/visitors
 * (mood, reactions, payment coins). Glyphs are drawn procedurally onto
 * canvas textures: shapes only, never text, never a UI colour. Sprites rise
 * and fade (`feel.animation.emoteRiseSeconds`); in reduced motion they fade
 * in place without rising (accessibility brief D10 — meaning kept, motion
 * dropped).
 */

import * as THREE from 'three'
import { feel } from '@tuning/index'
import { worldFeel } from './worldFeel'

export type EmoteKind =
  | 'heart' // happy / greeting
  | 'note' // content
  | 'question' // curious / puzzled visitor
  | 'food' // peckish
  | 'sparkle' // cleaned / delight
  | 'coin' // payment drop
  | 'droplet' // watered
  | 'egg' // egg laid/collected

const GLYPH_COLOURS: Record<EmoteKind, string> = {
  heart: feel.palette.chickenComb,
  note: feel.palette.woodDark,
  question: feel.palette.woodDark,
  food: feel.palette.straw,
  sparkle: feel.palette.uiStar,
  coin: feel.palette.uiCoin,
  droplet: feel.palette.water,
  egg: feel.palette.chickenWhite,
}

function drawGlyph(ctx: CanvasRenderingContext2D, kind: EmoteKind, s: number): void {
  const c = s / 2
  ctx.clearRect(0, 0, s, s)
  // Soft warm-paper backing disc so glyphs read against any world colour
  ctx.fillStyle = 'rgba(253, 249, 239, 0.92)' // feel.palette.uiPanel at 92%
  ctx.beginPath()
  ctx.arc(c, c, s * 0.46, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = GLYPH_COLOURS[kind]
  ctx.strokeStyle = GLYPH_COLOURS[kind]
  ctx.lineWidth = s * 0.07
  ctx.lineCap = 'round'
  switch (kind) {
    case 'heart': {
      const r = s * 0.14
      ctx.beginPath()
      ctx.arc(c - r, c - r * 0.6, r, 0, Math.PI * 2)
      ctx.arc(c + r, c - r * 0.6, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(c - r * 2, c - r * 0.4)
      ctx.lineTo(c, c + r * 2.1)
      ctx.lineTo(c + r * 2, c - r * 0.4)
      ctx.closePath()
      ctx.fill()
      break
    }
    case 'note': {
      ctx.beginPath()
      ctx.ellipse(c - s * 0.1, c + s * 0.18, s * 0.1, s * 0.075, -0.4, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(c - s * 0.02, c + s * 0.16)
      ctx.lineTo(c - s * 0.02, c - s * 0.22)
      ctx.lineTo(c + s * 0.2, c - s * 0.28)
      ctx.stroke()
      break
    }
    case 'question': {
      ctx.beginPath()
      ctx.arc(c, c - s * 0.08, s * 0.14, Math.PI * 0.9, Math.PI * 2.25)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(c + s * 0.035, c + s * 0.02)
      ctx.lineTo(c + s * 0.01, c + s * 0.12)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(c, c + s * 0.26, s * 0.045, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case 'food': {
      // Feed bowl: half-disc with three seed dots
      ctx.beginPath()
      ctx.arc(c, c + s * 0.05, s * 0.24, 0, Math.PI)
      ctx.closePath()
      ctx.fill()
      for (const dx of [-0.1, 0, 0.1]) {
        ctx.beginPath()
        ctx.arc(c + s * dx, c - s * 0.06, s * 0.045, 0, Math.PI * 2)
        ctx.fill()
      }
      break
    }
    case 'sparkle': {
      ctx.beginPath()
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2
        const r = i % 2 === 0 ? s * 0.28 : s * 0.1
        const x = c + Math.cos(a) * r
        const y = c + Math.sin(a) * r
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
      ctx.fill()
      break
    }
    case 'coin': {
      ctx.beginPath()
      ctx.arc(c, c, s * 0.24, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(0,0,0,0.18)'
      ctx.beginPath()
      ctx.arc(c, c, s * 0.16, 0, Math.PI * 2)
      ctx.stroke()
      break
    }
    case 'droplet': {
      ctx.beginPath()
      ctx.moveTo(c, c - s * 0.26)
      ctx.bezierCurveTo(c + s * 0.22, c + s * 0.05, c + s * 0.16, c + s * 0.24, c, c + s * 0.24)
      ctx.bezierCurveTo(c - s * 0.16, c + s * 0.24, c - s * 0.22, c + s * 0.05, c, c - s * 0.26)
      ctx.fill()
      break
    }
    case 'egg': {
      ctx.beginPath()
      ctx.ellipse(c, c, s * 0.17, s * 0.23, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(0,0,0,0.12)'
      ctx.stroke()
      break
    }
  }
}

interface ActiveEmote {
  sprite: THREE.Sprite
  age: number
  baseY: number
}

export class EmoteSystem {
  readonly group = new THREE.Group()
  private readonly materials = new Map<EmoteKind, THREE.SpriteMaterial>()
  private readonly active: ActiveEmote[] = []

  constructor() {
    this.group.name = 'emotes'
  }

  private materialFor(kind: EmoteKind): THREE.SpriteMaterial {
    let m = this.materials.get(kind)
    if (!m) {
      const size = 128
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      if (ctx) drawGlyph(ctx, kind, size)
      const tex = new THREE.CanvasTexture(canvas)
      tex.colorSpace = THREE.SRGBColorSpace
      m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })
      this.materials.set(kind, m)
    }
    return m
  }

  /** Spawn an emote above a world position (y already includes headroom). */
  spawn(position: THREE.Vector3, kind: EmoteKind): void {
    const sprite = new THREE.Sprite(this.materialFor(kind).clone())
    const s = worldFeel.emote.sizeM
    sprite.scale.set(s, s, 1)
    sprite.position.copy(position)
    sprite.position.y += worldFeel.emote.headroomM
    this.group.add(sprite)
    this.active.push({ sprite, age: 0, baseY: sprite.position.y })
  }

  update(dt: number, reducedMotion: boolean): void {
    const life = feel.animation.emoteRiseSeconds
    for (let i = this.active.length - 1; i >= 0; i--) {
      const e = this.active[i]!
      e.age += dt
      const t = e.age / life
      if (t >= 1) {
        this.group.remove(e.sprite)
        ;(e.sprite.material as THREE.SpriteMaterial).dispose()
        this.active.splice(i, 1)
        continue
      }
      if (!reducedMotion) {
        e.sprite.position.y = e.baseY + t * worldFeel.emote.riseM
      }
      const m = e.sprite.material as THREE.SpriteMaterial
      m.opacity = t < 0.15 ? t / 0.15 : t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1
    }
  }

  clear(): void {
    for (const e of this.active) {
      this.group.remove(e.sprite)
      ;(e.sprite.material as THREE.SpriteMaterial).dispose()
    }
    this.active.length = 0
  }

  dispose(): void {
    this.clear()
    for (const m of this.materials.values()) {
      m.map?.dispose()
      m.dispose()
    }
    this.materials.clear()
  }
}
