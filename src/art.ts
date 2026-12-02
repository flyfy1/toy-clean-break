// Clean Break: everything drawn once and kept as sprites. Raw pale wood with long grain and a fuzzy edge; the broken
// pieces with a pale torn face, a stepped splintery edge and fibres standing off it; the desk, the kraft box with the
// receipt, the paper sleeves. Canvas 2D only, no ctx.filter. Coordinates are CSS px of the 390 x 844 scene; a sprite
// is baked at R device px per scene px.
import { CX, HEAD, JOINT, STUB, TIP, clamp, crackPath, rng, slitHalf, stickW } from './model'

export interface Spr {
  c: HTMLCanvasElement
  /** the scene position of the sprite's top-left corner, and its resolution */
  x: number
  y: number
  w: number
  h: number
  R: number
}

export type Pt = [number, number]

/** raw pale wood, unvarnished (the base; each stick is tinted a touch either way of it) */
export const WOOD = '#E9D9B5'
const FACE = '#F3E8CC'
const TORN = '#F6EDD6'
const GRAIN = 'rgba(150,115,60,0.25)'

/** the top of the saw-cut end face (the face shows as a band from here to HEAD) */
export const HT = HEAD - 3.5
/** a pair sprite's box round the centre line */
const BX = 44
const BY0 = HT - 22
const BY1 = TIP + 22

export function mk(x: number, y: number, w: number, h: number, R: number): { s: Spr; g: CanvasRenderingContext2D } {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.ceil(w * R))
  c.height = Math.max(1, Math.ceil(h * R))
  const g = c.getContext('2d')!
  g.setTransform(R, 0, 0, R, -x * R, -y * R)
  return { s: { c, x, y, w, h, R }, g }
}

const outerX = (s: number, y: number) => CX + s * (slitHalf(y) + stickW(y))
const innerX = (s: number, y: number) => CX + s * slitHalf(y)

/** the outer edge of one stick from the head down to the tip (y increasing), sampled */
function outerEdge(s: number, y0 = HT, y1 = TIP): Pt[] {
  const out: Pt[] = []
  const n = Math.max(2, Math.ceil((y1 - y0) / 6))
  for (let i = 0; i <= n; i++) {
    const y = y0 + ((y1 - y0) * i) / n
    out.push([outerX(s, y), y])
  }
  return out
}
/** the slit's edge of one stick from the tip up to the joint */
function slitEdge(s: number): Pt[] {
  const out: Pt[] = []
  for (let y = TIP; y > JOINT; y -= 6) out.push([innerX(s, y), y])
  out.push([CX, JOINT])
  return out
}

/** one whole stick, joined along the groove (the pair before it breaks) */
export function stickPoly(s: -1 | 1): Pt[] {
  return [[CX, HT], ...outerEdge(s), [innerX(s, TIP), TIP], ...slitEdge(s)]
}

const path = (g: CanvasRenderingContext2D, p: Pt[], close = true) => {
  g.beginPath()
  g.moveTo(p[0][0], p[0][1])
  for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1])
  if (close) g.closePath()
}

// ---------------------------------------------------------------- the pair's wood
export interface WoodOpts {
  seed: number
  pair: number
  /** a knot on the left stick, 30 px below the head */
  knot: boolean
}
export const KNOT_AT: Pt = [CX - 6.3, HEAD + 30]

/** both sticks, unbroken, with the groove, the saw-cut end, the grain and the fuzzy edges */
export function bakeWood(R: number, o: WoodOpts): Spr {
  const { s: spr, g } = mk(CX - BX, BY0, BX * 2, BY1 - BY0, R)
  const r = rng(o.seed * 31 + o.pair * 977 + 5)
  const px = 1 / R
  for (const s of [-1, 1] as const) {
    const poly = stickPoly(s)
    g.save()
    path(g, poly)
    g.clip()
    // base, each stick a touch different
    const tint = (r() - 0.5) * 10
    g.fillStyle = `rgb(${233 + tint},${217 + tint * 0.9},${181 + tint * 0.6})`
    g.fillRect(CX - BX, BY0, BX * 2, BY1 - BY0)
    // the light from the window at the top falls off a little toward the tips
    const lg = g.createLinearGradient(0, HT, 0, TIP)
    lg.addColorStop(0, 'rgba(255,252,240,0.10)')
    lg.addColorStop(1, 'rgba(120,90,40,0.05)')
    g.fillStyle = lg
    g.fillRect(CX - BX, BY0, BX * 2, BY1 - BY0)
    // long soft streaks along the stick (earlywood and latewood, barely there)
    const fx = (f: number, y: number) => innerX(s, y) + s * f * stickW(y)
    for (let i = 0; i < 9; i++) {
      const f = r()
      const wdt = 0.6 + r() * 2.2
      const dark = r() < 0.55
      g.fillStyle = dark ? `rgba(160,120,60,${0.03 + r() * 0.05})` : `rgba(255,250,235,${0.05 + r() * 0.08})`
      const y0 = HT + r() * 120
      const y1 = TIP - r() * 160
      g.beginPath()
      g.moveTo(fx(f, y0), y0)
      g.lineTo(fx(f, y1), y1)
      g.lineTo(fx(f, y1) + s * wdt, y1)
      g.lineTo(fx(f, y0) + s * wdt, y0)
      g.closePath()
      g.fill()
    }
    // fine fibre texture: short faint dashes along the grain
    for (let i = 0; i < 320; i++) {
      const y = HT + r() * (TIP - HT)
      const f = r()
      const x = fx(f, y)
      const len = 1.5 + r() * r() * 14
      g.fillStyle = r() < 0.82 ? `rgba(140,100,50,${0.04 + r() * 0.1})` : `rgba(255,250,236,${0.08 + r() * 0.12})`
      g.fillRect(x, y, px * (r() < 0.85 ? 1 : 2), len)
    }
    // a soft mottle across the grain (birch is never one flat colour)
    for (let y = HT; y < TIP; y += 3 + r() * 9) {
      g.fillStyle = r() < 0.5 ? `rgba(150,110,55,${0.02 + r() * 0.04})` : `rgba(255,248,230,${0.03 + r() * 0.05})`
      g.fillRect(CX - BX, y, BX * 2, 2 + r() * 8)
    }
    // pores: a few dark specks
    for (let i = 0; i < 46; i++) {
      const y = HT + r() * (TIP - HT)
      g.fillStyle = `rgba(110,78,35,${0.12 + r() * 0.16})`
      g.fillRect(fx(r(), y), y, px * 1.2, px * (1 + r() * 2.5))
    }
    // the grain: 3 to 5 lines, not quite parallel, some running out of the edge (the stick is not cut on the grain)
    const lines = 3 + Math.floor(r() * 3)
    for (let i = 0; i < lines; i++) {
      const f0 = 0.14 + ((i + 0.2 + r() * 0.6) / lines) * 0.74
      const drift = (r() - 0.5) * 0.5
      const ph = r() * 6.3
      const wl = 70 + r() * 90
      const amp = 0.25 + r() * 0.35
      const y0 = r() < 0.4 ? HT : HT + r() * 140
      const y1 = r() < 0.5 ? TIP : TIP - r() * 150
      g.strokeStyle = GRAIN
      g.lineWidth = 0.9 + r() * 0.35
      g.beginPath()
      for (let y = y0, k = 0; y <= y1; y += 3, k++) {
        const t = (y - HT) / (TIP - HT)
        let x = fx(f0 + drift * t, y) + amp * Math.sin(y / wl + ph)
        if (o.knot && s === -1) {
          // the grain bends round the knot
          const dx = x - KNOT_AT[0]
          const dy = (y - KNOT_AT[1]) / 9
          const push = Math.exp(-dy * dy) * Math.max(0, 6.5 - Math.abs(dx))
          x += (dx >= 0 ? 1 : -1) * push * 0.75
        }
        if (k === 0) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      g.stroke()
    }
    // the knot itself
    if (o.knot && s === -1) {
      const [kx, ky] = KNOT_AT
      for (let i = 0; i < 3; i++) {
        g.strokeStyle = `rgba(140,100,50,${0.22 - i * 0.05})`
        g.lineWidth = 0.8
        g.beginPath()
        g.ellipse(kx, ky, 4.3 + i * 1.3, 6.2 + i * 1.9, 0.05, 0, Math.PI * 2)
        g.stroke()
      }
      const kg = g.createRadialGradient(kx - 0.6, ky - 1, 0.5, kx, ky, 5.5)
      kg.addColorStop(0, '#6E5028')
      kg.addColorStop(0.55, '#8A6A3A')
      kg.addColorStop(1, 'rgba(138,106,58,0.6)')
      g.fillStyle = kg
      g.beginPath()
      g.ellipse(kx, ky, 3.5, 5, 0.05, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = 'rgba(70,48,20,0.55)'
      g.lineWidth = 0.6
      g.stroke()
      // a check (a small crack) through the knot
      g.strokeStyle = 'rgba(50,32,12,0.6)'
      g.lineWidth = 0.5
      g.beginPath()
      g.moveTo(kx - 0.4, ky - 3.2)
      g.lineTo(kx + 0.3, ky - 0.5)
      g.lineTo(kx - 0.2, ky + 2.6)
      g.stroke()
    }
    // edges: a slightly darker arris on the outside, and shade down into the slit
    g.strokeStyle = 'rgba(130,95,45,0.28)'
    g.lineWidth = 1.1
    path(g, outerEdge(s), false)
    g.stroke()
    g.strokeStyle = 'rgba(120,88,40,0.3)'
    g.lineWidth = 1.2
    path(g, slitEdge(s), false)
    g.stroke()
    g.restore()
  }
  // the saw-cut end face: a paler band at the head with faint diagonal saw marks
  g.save()
  g.beginPath()
  g.rect(outerX(-1, HT), HT, outerX(1, HT) - outerX(-1, HT), HEAD - HT)
  g.clip()
  g.fillStyle = FACE
  g.fillRect(CX - BX, HT - 1, BX * 2, HEAD - HT + 2)
  g.strokeStyle = 'rgba(150,120,70,0.2)'
  g.lineWidth = 0.55
  for (let x = CX - 20; x < CX + 20; x += 1.6 + r() * 1.1) {
    g.beginPath()
    g.moveTo(x, HEAD + 0.5)
    g.lineTo(x + 4.5, HT - 0.5)
    g.stroke()
  }
  // end grain: tiny dots
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(150,115,65,${0.15 + r() * 0.2})`
    g.fillRect(CX - 13 + r() * 26, HT + r() * (HEAD - HT), px * 1.3, px * 1.3)
  }
  // the edge between the end face and the top, and the groove's notch in the end
  g.fillStyle = 'rgba(150,115,60,0.35)'
  g.fillRect(CX - 14, HEAD - 0.4, 28, 0.6)
  g.fillStyle = 'rgba(90,65,30,0.45)'
  g.beginPath()
  g.moveTo(CX - 1.4, HT)
  g.lineTo(CX + 1.4, HT)
  g.lineTo(CX, HEAD)
  g.closePath()
  g.fill()
  g.restore()
  // the V groove: a dark line with a light one to its right; a little depth either side
  g.fillStyle = 'rgba(120,90,45,0.10)'
  g.fillRect(CX - 1.6, HEAD, 3.2, JOINT - HEAD)
  for (let y = HEAD; y < JOINT; y += 2) {
    // a factory groove is straight (a wobble here reads as a crack before there is one)
    const w = 0
    g.fillStyle = 'rgba(90,65,30,0.6)'
    g.fillRect(CX - 1 + w, y, 1, 2.05)
    g.fillStyle = 'rgba(255,250,232,0.75)'
    g.fillRect(CX + w, y, 1, 2.05)
  }
  fuzz(g, r, [outerEdge(-1), outerEdge(1)], 1)
  fuzz(g, r, [slitEdge(-1), slitEdge(1)], 0.5)
  return spr
}

/** the outline breaks up every few px: small notches and short hairs along the grain */
function fuzz(g: CanvasRenderingContext2D, r: () => number, edges: Pt[][], amount: number) {
  for (const e of edges) {
    for (let i = 0; i < e.length - 1; i++) {
      const [x0, y0] = e[i]
      const [x1, y1] = e[i + 1]
      const len = Math.hypot(x1 - x0, y1 - y0)
      const nx = (x0 + x1) / 2 - CX
      const s = nx >= 0 ? 1 : -1
      for (let d = r() * 3; d < len; d += 2 + r() * 3) {
        const k = d / len
        const x = x0 + (x1 - x0) * k
        const y = y0 + (y1 - y0) * k
        const q = r()
        if (q < 0.28 * amount) {
          g.save()
          g.globalCompositeOperation = 'destination-out'
          g.beginPath()
          g.ellipse(x + s * 0.1, y, 0.35 + r() * 0.45, 0.6 + r() * 1.4, 0, 0, Math.PI * 2)
          g.fill()
          g.restore()
        } else if (q < 0.62 * amount) {
          const l = 1.2 + r() * 3
          const down = r() < 0.7 ? 1 : -1
          g.strokeStyle = `rgba(${185 + r() * 30},${158 + r() * 30},${108 + r() * 25},0.85)`
          g.lineWidth = 0.45 + r() * 0.35
          g.beginPath()
          g.moveTo(x - s * 0.3, y)
          g.lineTo(x + s * (0.4 + r() * 1.1), y + down * l)
          g.stroke()
        }
      }
    }
  }
}

// ---------------------------------------------------------------- the break
export interface Piece {
  /** which stick it is mostly: -1 left, +1 right */
  side: -1 | 1
  spr: Spr
  sh: Spr
  /** the pivot it turns about when it flies (its centroid) */
  cx: number
  cy: number
  /** where its whisker stands, if it has one (scene coords, rest pose) */
  whisker?: { x: number; y: number; dir: number }
  /** the area above the joint, for the used row (how fat its head is) */
  headW: number
}

/** the crack as a stepped, splintery edge: runs along the grain, then jogs across it */
export function steppedCrack(p: Pt[], r: () => number, clean: boolean): Pt[] {
  const out: Pt[] = [[p[0][0], p[0][1]]]
  const xAt = (y: number) => {
    for (let i = 0; i < p.length - 1; i++) {
      const [x0, y0] = p[i]
      const [x1, y1] = p[i + 1]
      const lo = Math.min(y0, y1)
      const hi = Math.max(y0, y1)
      if (y >= lo - 1e-9 && y <= hi + 1e-9) return hi === lo ? x1 : x0 + ((x1 - x0) * (y - y0)) / (y1 - y0)
    }
    return p[p.length - 1][0]
  }
  const yEnd = p[p.length - 1][1]
  // a beheaded crack ends going sideways; its last leg is followed as is
  const lastLegFlat = Math.abs(p[p.length - 1][1] - p[p.length - 2][1]) < Math.abs(p[p.length - 1][0] - p[p.length - 2][0])
  const stopY = lastLegFlat ? p[p.length - 2][1] : yEnd
  let y = p[0][1]
  let x = p[0][0]
  while (y - stopY > 0.5) {
    const run = clean ? 4 + r() * 8 : 2.5 + r() * 6
    const ny = Math.max(stopY, y - run)
    // along the grain (a slight wander), then a jog to where the crack is now
    out.push([x + (r() - 0.5) * 0.35, (y + ny) / 2])
    out.push([x, ny])
    const tx = xAt(ny) + (clean ? (r() - 0.5) * 0.9 : (r() - 0.5) * 1.2)
    x = tx
    out.push([x, ny - (r() * 0.6)])
    y = ny
  }
  if (lastLegFlat) {
    // across the grain: a ragged line of short steps
    const [ax, ay] = out[out.length - 1]
    const [bx, by] = p[p.length - 1]
    const n = 7
    for (let i = 1; i <= n; i++) {
      const k = i / n
      const jx = ax + (bx - ax) * k
      const jy = ay + (by - ay) * k + (i < n ? (r() - 0.5) * 3 : 0)
      out.push([jx, jy])
    }
  } else {
    out.push([p[p.length - 1][0], yEnd])
  }
  return out
}

export interface BreakGeo {
  d: number
  out: number
  /** the pulled stick */
  side: -1 | 1
  /** the model's crack (model.ts crackPath, exact) */
  crack: Pt[]
  /** the drawn crack, stepped; for an uneven break it is the long tear below */
  stepped: Pt[]
  /** where the drawn crack starts (its lowest point): the joint, or lower for a long tear */
  y0: number
}

/** how far down the stick an uneven tear runs (from the head, as a share of the stick's length; the lead's gate, 2026-12-03) */
export const TEAR = 0.6

/** the drawn tear of a slight or crooked break (rendering only; D and the class are the model's): it starts on the pulled
 *  stick's slit edge 60% of the way down, runs up inside the pulled stick getting deeper, and reaches the head D px in.
 *  The fat stick keeps a long tapering strip of the thin one's wood over most of their length. */
function tearPath(d: number, side: -1 | 1, r: () => number): Pt[] {
  const y0 = HEAD + TEAR * (TIP - HEAD)
  const out: Pt[] = []
  const n = 10
  for (let i = 0; i <= n; i++) {
    const y = y0 + ((HEAD - y0) * i) / n
    const u = (y - HEAD) / (y0 - HEAD)
    const depth = d * (1 - Math.pow(u, 1.6))
    const j = i === 0 || i === n ? 0 : (r() - 0.5) * 0.8 * Math.min(1, depth / 1.5)
    out.push([CX + side * (slitHalf(y) + depth + j), y])
  }
  return out
}

export function breakGeo(d: number, out: number, side: -1 | 1, seed: number, pair: number): BreakGeo {
  const crack = crackPath(d, side, seed, pair)
  const r = rng(seed * 131 + pair * 7 + 3)
  if (out === 1 || out === 2) {
    const t = tearPath(d, side, r)
    return { d, out, side, crack, stepped: steppedCrack(t, r, false), y0: t[0][1] }
  }
  return { d, out, side, crack, stepped: steppedCrack(crack, r, out === 0), y0: JOINT }
}

/** one stick's slit edge from the tip up to y0 (≥ the joint) */
function slitEdgeTo(s: number, y0: number): Pt[] {
  const out: Pt[] = []
  for (let y = TIP; y > y0 + 0.5; y -= 6) out.push([innerX(s, y), y])
  out.push([innerX(s, y0), y0])
  return out
}
/** one stick's slit edge from y0 up to the joint */
function slitEdgeUp(s: number, y0: number): Pt[] {
  const out: Pt[] = []
  for (let y = y0 - 6; y > JOINT; y -= 6) out.push([innerX(s, y), y])
  out.push([CX, JOINT])
  return out
}

/** the two pieces' outlines (rest pose), from the stepped crack */
function piecePolys(b: BreakGeo): { pulled: Pt[]; other: Pt[] } {
  const s = b.side
  const C = b.stepped
  const rev = [...C].reverse()
  if (b.out < 3) {
    const E = C[C.length - 1]
    const top: Pt = [E[0], HT]
    // pulled: its outer edge down, the slit up to the joint, the crack up to the head, across the end to its outer corner
    // (a long tear starts below the joint on the pulled stick's slit edge; the strip between it and the slit stays on the
    // other piece)
    const pulled: Pt[] = [...outerEdge(s), [innerX(s, TIP), TIP], ...slitEdgeTo(s, b.y0), ...C.slice(1), top]
    const other: Pt[] = [top, ...rev, ...(b.y0 > JOINT + 0.5 ? slitEdgeUp(s, b.y0) : []), [CX, JOINT], ...slitEdge(-s as -1 | 1).reverse(), [innerX(-s, TIP), TIP], ...outerEdge(-s as -1 | 1).reverse()]
    return { pulled, other }
  }
  // beheaded: the crack ends outside the pulled stick's outer side, STUB px below the head
  const E = C[C.length - 1]
  const ys = HEAD + STUB
  const pulled: Pt[] = [...outerEdge(s, ys + 0.5, TIP), [innerX(s, TIP), TIP], ...slitEdge(s), ...C.slice(1), [E[0] + s * 1.5, E[1] + 2]]
  const other: Pt[] = [
    ...outerEdge(s, HT, ys - 0.5).slice(0, -1),
    [E[0] + s * 1.5, E[1] - 1],
    ...rev.slice(0, -1),
    [CX, JOINT],
    ...slitEdge(-s as -1 | 1).reverse(),
    [innerX(-s, TIP), TIP],
    ...outerEdge(-s as -1 | 1).reverse(),
  ]
  return { pulled, other }
}

const centroid = (p: Pt[]): Pt => {
  let a = 0
  let x = 0
  let y = 0
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i]
    const [x1, y1] = p[(i + 1) % p.length]
    const c = x0 * y1 - x1 * y0
    a += c
    x += (x0 + x1) * c
    y += (y0 + y1) * c
  }
  return a ? [x / (3 * a), y / (3 * a)] : [CX, (HEAD + TIP) / 2]
}

/** a piece's shadow: its silhouette, soft, 25% black */
function bakeShadow(src: Spr): Spr {
  const pad = 4
  const { s, g } = mk(src.x - pad, src.y - pad, src.w + pad * 2, src.h + pad * 2, src.R)
  g.setTransform(1, 0, 0, 1, 0, 0)
  const off = 20000
  g.shadowColor = 'rgba(0,0,0,0.25)'
  g.shadowBlur = 2.6 * src.R
  g.shadowOffsetX = off
  g.drawImage(src.c, pad * src.R - off, pad * src.R)
  return s
}

/** a piece cut from the pair's wood along a polygon. torn: the stepped crack, whose edge gets the pale torn face and
 *  the standing fibres; endGrain: the part of the crack that crosses the grain (beheaded) */
function bakePiece(wood: Spr, poly: Pt[], side: -1 | 1, torn: Pt[] | null, b: BreakGeo | null, isPulled: boolean, r: () => number): Spr {
  const { s: spr, g } = mk(wood.x, wood.y, wood.w, wood.h, wood.R)
  g.save()
  path(g, poly)
  g.clip()
  g.drawImage(wood.c, wood.x, wood.y, wood.w, wood.h)
  if (torn && b) {
    // the fat stick's extra wood (the strip it took from the thin one): a pale fresh-cut face, the whole strip
    if (!isPulled && (b.out === 1 || b.out === 2)) {
      const s = b.side
      const strip: Pt[] = [...torn]
      for (let y = HEAD; y < b.y0; y += 4) strip.push([innerX(s, y) + s * 0.6, y])
      strip.push([innerX(s, b.y0), b.y0])
      g.fillStyle = 'rgba(250,243,224,0.72)'
      path(g, strip)
      g.fill()
      // its fibres, along the grain
      for (let i = 0; i < 14; i++) {
        const y = HEAD + 4 + r() * (b.y0 - HEAD - 20)
        const len = 6 + r() * 30
        const x = innerX(s, y) + s * (0.8 + r() * 4)
        g.fillStyle = `rgba(175,135,75,${0.12 + r() * 0.14})`
        g.fillRect(x, y, 0.45, len)
      }
      // the old groove line it carries is a shadow line now
      g.fillStyle = 'rgba(120,88,40,0.35)'
      g.fillRect(CX + (s > 0 ? 0 : -0.7), HEAD, 0.7, JOINT - HEAD)
    }
    // the torn face: paler than the outside, in a ragged band along the crack
    g.lineJoin = 'miter'
    g.strokeStyle = TORN
    g.lineWidth = 3.4
    path(g, torn, false)
    g.stroke()
    for (let i = 1; i < torn.length - 1; i++) {
      const [x0, y0] = torn[i]
      const [x1, y1] = torn[i + 1]
      g.strokeStyle = `rgba(250,244,226,${0.5 + r() * 0.5})`
      g.lineWidth = 3 + r() * 3.2
      g.beginPath()
      g.moveTo(x0, y0)
      g.lineTo(x1, y1)
      g.stroke()
    }
    // fibre lines in the torn face, along the grain
    for (let i = 0; i < torn.length - 1; i += 1) {
      const [x0, y0] = torn[i]
      const [x1, y1] = torn[i + 1]
      if (Math.abs(y1 - y0) < 1) continue
      g.strokeStyle = `rgba(170,130,70,${0.12 + r() * 0.18})`
      g.lineWidth = 0.45
      const inset = (0.6 + r() * 1.2) * -side * (isPulled ? 1 : -1)
      g.beginPath()
      g.moveTo(x0 + inset, y0)
      g.lineTo(x1 + inset, y1)
      g.stroke()
    }
    // the steps cast tiny shadows on the face
    for (let i = 1; i < torn.length - 1; i++) {
      const [x0, y0] = torn[i]
      const [x1, y1] = torn[i + 1]
      if (Math.abs(x1 - x0) > 0.4 && Math.abs(y1 - y0) < 1.2) {
        g.fillStyle = 'rgba(110,80,40,0.35)'
        g.fillRect(Math.min(x0, x1) - 0.6, Math.min(y0, y1) - 0.2, Math.abs(x1 - x0) + 1.2, 0.5)
      }
    }
    // a beheaded break tears across the grain: end grain on both sides of the tear
    if (b.out === 3) {
      const ys = HEAD + STUB
      for (let i = 0; i < 40; i++) {
        const k = r()
        const x = CX + b.side * (stickW(ys) * (0.05 + 0.9 * k) + 1.2)
        const y = ys + (r() - 0.5) * 5 + (CX - x) * b.side * -0.2
        g.fillStyle = `rgba(150,112,60,${0.2 + r() * 0.3})`
        g.fillRect(x, y, 0.45, 0.45)
      }
    }
  }
  g.restore()
  // the edge darkens a hair where the wood is cut (keeps the outline legible against the pale desk)
  g.save()
  path(g, poly)
  g.strokeStyle = 'rgba(120,88,40,0.18)'
  g.lineWidth = 0.5
  g.stroke()
  g.restore()
  if (torn && b) fibres(g, torn, side, b, isPulled, r)
  return spr
}

/** fibres standing off the break: 1 px, 4 to 14 px long, following the grain, pulled out into the gap */
function fibres(g: CanvasRenderingContext2D, torn: Pt[], side: -1 | 1, b: BreakGeo, isPulled: boolean, r: () => number) {
  // which way is "out of this piece" across the crack: the pulled piece lies on the pulled side of the crack
  const outward = isPulled ? -b.side : b.side
  let acc = r() * 6
  for (let i = 0; i < torn.length - 1; i++) {
    const [x0, y0] = torn[i]
    const [x1, y1] = torn[i + 1]
    const len = Math.hypot(x1 - x0, y1 - y0)
    const across = Math.abs(x1 - x0) > Math.abs(y1 - y0)
    // a split along the groove is nearly clean (a few short fibres); where the crack leaves the groove and tears through
    // the grain, and where it starts at the slit, the fibres are long and thick
    const xm = (x0 + x1) / 2
    const ym = (y0 + y1) / 2
    const off = Math.abs(xm - CX)
    // a long tear (slight, crooked) is dense only near the head and where it starts; along its length, a medium fringe
    const long = b.y0 > JOINT + 1
    const intense = long ? ym < HEAD + 34 || ym > b.y0 - 14 : off > 1.1 || (b.out === 3 && across) || ym > JOINT - 10
    const medium = long && !intense
    const gap = () => (intense ? 2.6 + r() * 4.5 : medium ? 6 + r() * 8 : 10 + r() * 14)
    let d = acc
    for (; d < len; d += gap()) {
      const k = d / len
      const bx = x0 + (x1 - x0) * k
      const by = y0 + (y1 - y0) * k
      // sometimes a small clump tears out together
      const clump = intense && r() < 0.25 ? 2 + Math.floor(r() * 2) : 1
      for (let c = 0; c < clump; c++) {
        // where the crack crosses the grain, the fibres point along the grain (up out of the pulled piece's tear, down
        // off the stub); along the grain, they lean out of the face toward the tips (the way the pieces were pulled)
        let dx: number
        let dy: number
        let L = intense ? 4 + r() * 10 : medium ? 3 + r() * 6 : 2 + r() * 4
        if (b.out === 3 && across) {
          const dir = isPulled ? -1 : 1
          dx = (r() - 0.5) * 0.6
          dy = dir
          L = 3 + r() * 9
        } else {
          const a = (intense ? 0.08 + r() * 0.32 : 0.05 + r() * 0.15) * (r() < 0.85 ? 1 : -1)
          dx = outward * Math.abs(Math.sin(a)) * (0.6 + r() * 0.8)
          dy = Math.cos(a) * (r() < 0.8 ? 1 : -1)
        }
        const n = Math.hypot(dx, dy)
        dx /= n
        dy /= n
        const ox = bx - dx * 1.2 + (c ? (r() - 0.5) * 1.2 : 0)
        const oy = by - dy * 1.2 + (c ? (r() - 0.5) * 2 : 0)
        const ex = ox + dx * L
        const ey = oy + dy * L
        // the free end curls a little
        const cx = ox + dx * L * 0.55 + outward * (r() - 0.3) * 1.1
        const cy = oy + dy * L * 0.55
        if (r() < (intense ? 0.55 : 0.3)) {
          // a sliver: a thin wedge of wood peeled off the face, pale with a darker edge
          const wB = 0.8 + r() * 1.1
          const px = -dy
          const py = dx
          g.beginPath()
          g.moveTo(ox + (px * wB) / 2, oy + (py * wB) / 2)
          g.quadraticCurveTo(cx + (px * wB) / 4, cy + (py * wB) / 4, ex, ey)
          g.quadraticCurveTo(cx - (px * wB) / 4, cy - (py * wB) / 4, ox - (px * wB) / 2, oy - (py * wB) / 2)
          g.closePath()
          g.fillStyle = r() < 0.5 ? '#F2E5C6' : '#E9D9B3'
          g.fill()
          g.strokeStyle = `rgba(120,86,38,${0.3 + r() * 0.2})`
          g.lineWidth = 0.35
          g.stroke()
        } else {
          // a hair
          g.lineCap = 'round'
          g.strokeStyle = 'rgba(120,88,40,0.28)'
          g.lineWidth = 0.95
          g.beginPath()
          g.moveTo(ox, oy)
          g.quadraticCurveTo(cx, cy, ex, ey)
          g.stroke()
          g.strokeStyle = r() < 0.5 ? '#F3E7CB' : '#E6D5AE'
          g.lineWidth = 0.5
          g.stroke()
        }
      }
    }
    // the spacing runs on along the whole crack, not from each step
    acc = d - len
  }
  void side
}

export interface Broken {
  pulled: Piece
  other: Piece
}

export function bakeBroken(wood: Spr, b: BreakGeo, seed: number, pair: number): Broken {
  const r = rng(seed * 977 + pair * 31 + 17)
  const polys = piecePolys(b)
  const s = b.side
  const mkPiece = (poly: Pt[], isPulled: boolean): Piece => {
    const spr = bakePiece(wood, poly, isPulled ? s : (-s as -1 | 1), b.stepped, b, isPulled, r)
    const [cx, cy] = centroid(poly)
    // the head's width: the poly's extent at HEAD + 2
    const y = HEAD + 2
    const xs: number[] = []
    for (let i = 0; i < poly.length; i++) {
      const [x0, y0] = poly[i]
      const [x1, y1] = poly[(i + 1) % poly.length]
      if ((y0 - y) * (y1 - y) <= 0 && y0 !== y1) xs.push(x0 + ((x1 - x0) * (y - y0)) / (y1 - y0))
    }
    const headW = xs.length >= 2 ? Math.max(...xs) - Math.min(...xs) : 0
    return { side: isPulled ? s : (-s as -1 | 1), spr, sh: bakeShadow(spr), cx, cy, headW }
  }
  const pulled = mkPiece(polys.pulled, true)
  const other = mkPiece(polys.other, false)
  if (b.out >= 2) {
    // one whisker stands at the break: on the fat piece, where the crack leaves the groove
    const C = b.stepped
    const i = Math.min(C.length - 1, Math.max(1, Math.floor(C.length * (b.out === 3 ? 0.55 : 0.6))))
    other.whisker = { x: C[i][0], y: C[i][1], dir: b.side }
  }
  return { pulled, other }
}

export function bakeWhole(wood: Spr): { l: Piece; r: Piece } {
  const one = (s: -1 | 1): Piece => {
    const poly = stickPoly(s)
    const spr = bakePiece(wood, poly, s, null, null, false, () => 0.5)
    return { side: s, spr, sh: bakeShadow(spr), cx: CX + s * 6, cy: (HEAD + TIP) / 2, headW: 13 }
  }
  return { l: one(-1), r: one(1) }
}

// ---------------------------------------------------------------- the desk and its props
/** pale grey laminate with a faint speckle, the light from the window falling off down the desk */
export function paintDesk(g: CanvasRenderingContext2D, W: number, H: number, dpr: number, seed: number) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.fillStyle = '#D8D9D6'
  g.fillRect(0, 0, W, H)
  const r = rng(seed * 3 + 11)
  // the laminate's printed woodgrain: long, faint, horizontal (across the chopsticks, so it never reads as their grain)
  const k = Math.max(1, H / 844)
  for (let y = -10; y < H + 10; ) {
    const h = (0.6 + r() * 3.2) * k
    const dark = r() < 0.55
    const a = dark ? 0.015 + r() * 0.035 : 0.03 + r() * 0.05
    g.fillStyle = dark ? `rgba(110,104,92,${a})` : `rgba(255,253,246,${a})`
    const amp = (1 + r() * 4) * k
    const wl = 300 + r() * 500
    const ph = r() * 6.3
    g.beginPath()
    g.moveTo(0, y)
    for (let x = 0; x <= W + 40; x += 40) g.lineTo(x, y + amp * Math.sin(x / wl + ph))
    for (let x = W + 40; x >= 0; x -= 40) g.lineTo(x, y + h + amp * Math.sin(x / wl + ph) * 0.9)
    g.closePath()
    g.fill()
    y += h + (1 + r() * 7) * k
  }
  // a few grain "cathedrals": long soft darker arcs
  for (let i = 0; i < 5; i++) {
    const cy = r() * H
    const cx = r() * W
    g.strokeStyle = `rgba(110,100,85,${0.025 + r() * 0.025})`
    g.lineWidth = (1 + r() * 2) * k
    g.beginPath()
    g.ellipse(cx, cy, (220 + r() * 260) * k, (10 + r() * 14) * k, 0, Math.PI * 1.05, Math.PI * 1.95)
    g.stroke()
  }
  // the desk lamp: a soft pool of warm light toward the top, falling off to the corners
  const lamp = g.createRadialGradient(W * 0.55, H * 0.18, 0, W * 0.55, H * 0.18, Math.hypot(W, H) * 0.75)
  lamp.addColorStop(0, 'rgba(255,250,235,0.16)')
  lamp.addColorStop(0.45, 'rgba(255,250,235,0.04)')
  lamp.addColorStop(1, 'rgba(50,48,42,0.16)')
  g.fillStyle = lamp
  g.fillRect(0, 0, W, H)
  const n = Math.round((W * H) / 22)
  const p = 1 / dpr
  for (let i = 0; i < n; i++) {
    const dark = r() < 0.6
    g.fillStyle = dark ? `rgba(70,72,68,${0.04 + r() * 0.07})` : `rgba(255,255,255,${0.12 + r() * 0.2})`
    g.fillRect(r() * W, r() * H, p * (1 + Math.floor(r() * 2)), p * (1 + Math.floor(r() * 2)))
  }
}

/** the corner of a dark mouse mat at the top left (scene coords) */
export function drawMat(g: CanvasRenderingContext2D, r: () => number) {
  g.save()
  g.shadowColor = 'rgba(0,0,0,0.18)'
  g.shadowBlur = 6
  g.shadowOffsetY = 2
  g.fillStyle = '#2E3135'
  g.beginPath()
  g.roundRect(-60, -60, 132, 128, 14)
  g.fill()
  g.restore()
  g.save()
  g.beginPath()
  g.roundRect(-60, -60, 132, 128, 14)
  g.clip()
  for (let i = 0; i < 900; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${0.02 + r() * 0.04})` : `rgba(0,0,0,${0.05 + r() * 0.08})`
    g.fillRect(-60 + r() * 132, -60 + r() * 128, 0.6, 0.6)
  }
  // the stitched rim
  g.strokeStyle = 'rgba(255,255,255,0.10)'
  g.setLineDash([1.6, 1.4])
  g.lineWidth = 0.8
  g.beginPath()
  g.roundRect(-57, -57, 126, 122, 12)
  g.stroke()
  g.restore()
}

export const BOX = { x0: 96, y0: 96, x1: 300, y1: 216 }
export const RECEIPT = { x0: 140, y0: 113, x1: 287, y1: 203 }
/** the lid is inset from the box's footprint: the walls taper out to the desk */
const LID = 12

/** the closed kraft takeout box across the top, seen from above: the lid, the four tapered walls with their corner
 *  folds, the tuck tab, and the receipt taped to the lid */
export function drawBox(g: CanvasRenderingContext2D, r: () => number, lines: string[], fontPx: number) {
  const { x0, y0, x1, y1 } = BOX
  const lx0 = x0 + LID
  const ly0 = y0 + LID - 2
  const lx1 = x1 - LID
  const ly1 = y1 - LID + 1
  g.save()
  g.shadowColor = 'rgba(0,0,0,0.24)'
  g.shadowBlur = 10
  g.shadowOffsetX = 3
  g.shadowOffsetY = 6
  g.fillStyle = '#B8935A'
  g.fillRect(x0, y0, x1 - x0, y1 - y0)
  g.restore()
  // the walls: lit from the window at the top, so the far wall is light and the near one dark
  const wall = (pts: Pt[], fill: string) => {
    g.fillStyle = fill
    path(g, pts)
    g.fill()
  }
  wall([[x0, y0], [x1, y0], [lx1, ly0], [lx0, ly0]], '#D9B77D')
  wall([[x1, y0], [x1, y1], [lx1, ly1], [lx1, ly0]], '#C09A5E')
  wall([[x0, y1], [x1, y1], [lx1, ly1], [lx0, ly1]], '#A98450')
  wall([[x0, y0], [x0, y1], [lx0, ly1], [lx0, ly0]], '#BF995D')
  // the lid
  g.fillStyle = '#C9A56B'
  g.fillRect(lx0, ly0, lx1 - lx0, ly1 - ly0)
  // kraft: fibres and flecks everywhere
  g.save()
  g.beginPath()
  g.rect(x0, y0, x1 - x0, y1 - y0)
  g.clip()
  for (let i = 0; i < 1500; i++) {
    const x = x0 + r() * (x1 - x0)
    const y = y0 + r() * (y1 - y0)
    const q = r()
    g.fillStyle = q < 0.45 ? `rgba(120,85,40,${0.08 + r() * 0.12})` : q < 0.8 ? `rgba(240,215,170,${0.1 + r() * 0.15})` : `rgba(80,55,25,${0.15 + r() * 0.2})`
    if (q < 0.9) g.fillRect(x, y, 0.5 + r() * 2.2, 0.5)
    else g.fillRect(x, y, 0.6, 0.6)
  }
  const crease = (ax: number, ay: number, bx: number, by: number, a = 0.45) => {
    g.strokeStyle = `rgba(110,78,36,${a})`
    g.lineWidth = 0.8
    g.beginPath()
    g.moveTo(ax, ay)
    g.lineTo(bx, by)
    g.stroke()
  }
  // the corner folds (gussets) in the walls, and the lid's edge
  crease(x0 + 1, y0 + 1, lx0, ly0)
  crease(x1 - 1, y0 + 1, lx1, ly0)
  crease(x0 + 1, y1 - 1, lx0, ly1)
  crease(x1 - 1, y1 - 1, lx1, ly1)
  g.strokeStyle = 'rgba(255,240,210,0.45)'
  g.lineWidth = 0.8
  g.strokeRect(lx0 + 0.5, ly0 + 0.5, lx1 - lx0 - 1, ly1 - ly0 - 1)
  g.strokeStyle = 'rgba(100,70,30,0.35)'
  g.strokeRect(lx0 - 0.3, ly0 - 0.3, lx1 - lx0 + 0.6, ly1 - ly0 + 0.6)
  // a fold across the lid (it closes in two flaps) and the tuck tab in its slot
  crease(lx0 + 2, (ly0 + ly1) / 2 + 6, lx1 - 2, (ly0 + ly1) / 2 + 6, 0.25)
  const tx = lx0 + 22
  const ty = ly1 - 2
  g.fillStyle = '#D3B077'
  g.beginPath()
  g.moveTo(tx - 13, ty)
  g.quadraticCurveTo(tx, ty - 17, tx + 13, ty)
  g.closePath()
  g.fill()
  g.strokeStyle = 'rgba(100,70,30,0.45)'
  g.lineWidth = 0.7
  g.stroke()
  g.restore()
  drawReceipt(g, r, lines, fontPx)
}

/** white with black print, upright: the order note, 12 px or larger */
function drawReceipt(g: CanvasRenderingContext2D, r: () => number, lines: string[], fontPx: number) {
  const { x0, y0, x1, y1 } = RECEIPT
  // a torn thermal-paper bottom edge
  const edge: Pt[] = []
  for (let x = x1; x >= x0; x -= 3) edge.push([x, y1 - (r() < 0.5 ? 0 : 1.4)])
  const shape: Pt[] = [[x0, y0], [x1, y0], ...edge]
  g.save()
  g.shadowColor = 'rgba(60,40,10,0.25)'
  g.shadowBlur = 3
  g.shadowOffsetY = 1
  g.fillStyle = '#FCFCFA'
  path(g, shape)
  g.fill()
  g.restore()
  g.save()
  path(g, shape)
  g.clip()
  // a faint curl: the paper is a little grey toward its bottom
  const pg = g.createLinearGradient(0, y0, 0, y1)
  pg.addColorStop(0, 'rgba(0,0,0,0)')
  pg.addColorStop(1, 'rgba(0,0,0,0.035)')
  g.fillStyle = pg
  g.fillRect(x0, y0, x1 - x0, y1 - y0)
  // the printing: dashed rules round the note
  g.fillStyle = '#1A1A1A'
  for (const yy of [y0 + 15, y1 - 13]) for (let x = x0 + 10; x < x1 - 10; x += 5) g.fillRect(x, yy, 3, 1)
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  g.font = `600 ${fontPx}px ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Noto Sans SC", "Hiragino Sans", sans-serif`
  const lh = fontPx * 1.35
  const top = (y0 + 15 + y1 - 13) / 2 - (lines.length * lh) / 2 + fontPx * 0.98
  lines.forEach((l, i) => g.fillText(l, x0 + 12, top + i * lh))
  g.restore()
  // two strips of matt tape
  for (const [tx, tw] of [[x0 - 6, 1], [x1 - 22, -1]] as const) {
    g.save()
    g.translate(tx + 14, y0 - 1)
    g.rotate(tw * -0.5)
    g.fillStyle = 'rgba(250,248,236,0.55)'
    g.fillRect(-14, -5, 28, 11)
    g.strokeStyle = 'rgba(160,150,120,0.25)'
    g.lineWidth = 0.5
    g.strokeRect(-14, -5, 28, 11)
    g.restore()
  }
}

/** split the receipt's line into lines that fit the slip at this size */
export function wrapReceipt(g: CanvasRenderingContext2D, text: string, fontPx: number): string[] {
  g.font = `600 ${fontPx}px ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Noto Sans SC", "Hiragino Sans", sans-serif`
  const max = RECEIPT.x1 - RECEIPT.x0 - 22
  const parts = text.split('\n')
  const out: string[] = []
  for (const p of parts) {
    const cjk = /[぀-ヿ㐀-鿿]/.test(p)
    const tokens = cjk ? Array.from(p) : p.split(/(\s+)/)
    let line = ''
    for (const t of tokens) {
      const next = line + t
      if (g.measureText(next.trim()).width > max && line.trim()) {
        out.push(line.trim())
        line = t.trimStart()
      } else line = next
    }
    if (line.trim()) out.push(line.trim())
  }
  return out
}

export const BUNDLE = { x0: 300, y0: 300, x1: 370, y1: 520 }
/** the sleeves are drawn at half scale: a sleeve and the pair in it */
export const SLEEVE_K = 0.5
const SLEEVE_W = 25
const SLEEVE_H = 212

/** one paper sleeve, upright, its open end at the top. red: the New Year's Eve sleeves */
export function drawSleeve(g: CanvasRenderingContext2D, cx: number, top: number, rot: number, red: boolean, r: () => number, flat = false) {
  g.save()
  g.translate(cx, top + SLEEVE_H / 2)
  g.rotate(rot)
  const w = SLEEVE_W
  const h = SLEEVE_H
  g.save()
  g.shadowColor = 'rgba(0,0,0,0.2)'
  g.shadowBlur = 4
  g.shadowOffsetX = 2
  g.shadowOffsetY = 3
  g.fillStyle = red ? '#B8271E' : '#FBFAF6'
  g.beginPath()
  // the open end has a thumb notch
  g.moveTo(-w / 2, -h / 2)
  g.lineTo(-4, -h / 2)
  g.quadraticCurveTo(0, -h / 2 + 5, 4, -h / 2)
  g.lineTo(w / 2, -h / 2)
  g.lineTo(w / 2, h / 2)
  g.lineTo(-w / 2, h / 2)
  g.closePath()
  g.fill()
  g.restore()
  g.save()
  g.clip()
  // paper: a faint fibre speckle, the seam down one side, the folded-over bottom
  for (let i = 0; i < 70; i++) {
    g.fillStyle = red ? `rgba(60,0,0,${0.05 + r() * 0.08})` : `rgba(120,120,110,${0.04 + r() * 0.06})`
    g.fillRect(-w / 2 + r() * w, -h / 2 + r() * h, 0.6 + r() * 1.5, 0.5)
  }
  g.fillStyle = red ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.06)'
  g.fillRect(w / 2 - 5, -h / 2, 5, h)
  g.fillStyle = red ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.10)'
  g.fillRect(w / 2 - 5, -h / 2, 0.6, h)
  g.fillStyle = red ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)'
  g.fillRect(-w / 2, h / 2 - 14, w, 0.7)
  // one red stripe (gold on the red ones), nothing printed
  g.fillStyle = red ? '#E8C873' : '#B5281C'
  g.fillRect(-w / 2, h * 0.16, w, 5)
  if (flat) {
    // an empty sleeve is crumpled a little: two soft creases
    g.strokeStyle = red ? 'rgba(0,0,0,0.2)' : 'rgba(0,0,0,0.10)'
    g.lineWidth = 0.8
    g.beginPath()
    g.moveTo(-w / 2, -h * 0.1)
    g.lineTo(w / 2, -h * 0.05)
    g.moveTo(-w / 2, h * 0.3)
    g.lineTo(w / 2, h * 0.27)
    g.stroke()
  }
  g.restore()
  g.restore()
}

/** the sleeves' places in the bundle: [centre x, top, rotation]; the last is on top and holds the waiting pair */
export const SLEEVES: [number, number, number][] = [
  [318, 304, -0.05],
  [342, 306, 0.04],
  [330, 302, -0.01],
  [352, 308, 0.07],
  [335, 310, 0.015],
]
export const SLEEVE_TOP = SLEEVES[SLEEVES.length - 1]

export function drawBundle(g: CanvasRenderingContext2D, red: boolean, seed: number, heads: Spr | null) {
  const r = rng(seed * 17 + 3)
  for (let i = 0; i < SLEEVES.length; i++) {
    const [cx, top, rot] = SLEEVES[i]
    if (i === SLEEVES.length - 1 && heads) {
      // the waiting pair's heads stick out of the top sleeve
      g.save()
      g.translate(cx, top + SLEEVE_H / 2)
      g.rotate(rot)
      g.translate(-cx, -(top + SLEEVE_H / 2))
      const k = SLEEVE_K
      const ty = top - 26
      g.save()
      g.beginPath()
      g.rect(cx - 20, ty - 4, 40, 40)
      g.clip()
      g.drawImage(heads.c, cx + (heads.x - CX) * k, ty + (heads.y - HT) * k, heads.w * k, heads.h * k)
      g.restore()
      g.restore()
    }
    drawSleeve(g, cx, top, rot, red, r)
  }
}

/** the empty sleeve beside the bundle after a split */
export const EMPTY_SLEEVE: Pt = [280, 540]
export function drawEmptySleeve(g: CanvasRenderingContext2D, red: boolean, seed: number) {
  const r = rng(seed * 23 + 9)
  const [x, y] = EMPTY_SLEEVE
  drawSleeve(g, x, y - SLEEVE_H / 2, 0.06, red, r, true)
}

/** the red tick under a clean pair in the used row */
export function drawTick(g: CanvasRenderingContext2D, x: number, y: number) {
  g.save()
  g.strokeStyle = '#B5281C'
  g.lineWidth = 1.8
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.beginPath()
  g.moveTo(x - 4, y)
  g.lineTo(x - 1.2, y + 3)
  g.lineTo(x + 4.5, y - 4)
  g.stroke()
  g.restore()
}

export const clampN = clamp
