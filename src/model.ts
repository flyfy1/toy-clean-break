// Clean Break / 掰筷子: the outcome model (spec section 3), pure and DOM-free so test/model.test.ts runs it under node.
// All numbers are CSS px of the 390 x 844 scene. The outcome model and its table are exact; the bow, the crack's
// shape and the timings are starting values.

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

/** mulberry32, as everywhere on the site */
export function rng(a: number) {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---------------------------------------------------------------- geometry
/** the centre line, the head (joined end), the end of the factory slit, the tips */
export const CX = 195
export const HEAD = 236
export const JOINT = 430
export const TIP = 676
/** a grip counts from just below the joint to the tips */
export const GRIP_TOP = 440
export const GRIP_SPAN = TIP - GRIP_TOP
/** a press within this of the centre line grips the pair */
export const PRESS_R = 34
export const HEAD_W = 13
export const TIP_W = 8
/** the beheaded stub's length */
export const STUB = 40

/** one stick's width at height y (13 at the head, 8 at the tip) */
export const stickW = (y: number) => HEAD_W - ((HEAD_W - TIP_W) * clamp((y - HEAD) / (TIP - HEAD), 0, 1))
/** half the slit's gap at height y: none above the joint, 1 px at the joint widening to 1.5 at the tips */
export const slitHalf = (y: number) => (y <= JOINT ? 0 : Math.min(1, (y - JOINT) / 8) + (0.5 * (y - JOINT)) / (TIP - JOINT))

/** g: 0 just below the joint, 1 at the tips */
export const gripOf = (pressY: number) => Math.round(clamp((pressY - GRIP_TOP) / GRIP_SPAN, 0, 1) * 1e6) / 1e6
/** the press height for a grip (the inverse, for the scripted stills) */
export const pressYOf = (g: number) => GRIP_TOP + g * GRIP_SPAN

// ---------------------------------------------------------------- the break
/** the pull at which the pair breaks; a pair that was let go once breaks 10% sooner */
export const uBreak = (g: number, weakened = false) => (30 + 34 * g) * (weakened ? 0.9 : 1)

export const KNOT = 0.25
/** D: how many px of the pulled stick's 13 px head the crack cuts off */
export function depth(g: number, v: number, du = 0, knot = false): number {
  return 13 * clamp(0.9 * (1 - g) ** 2 + (v / 600) ** 2 + du / 40 + (knot ? KNOT : 0) - 0.08, 0, 1)
}

export type Out = 0 | 1 | 2 | 3
export const OUTS = ['clean', 'slight', 'crooked', 'beheaded'] as const
export type OutName = (typeof OUTS)[number]
export const classOf = (d: number): Out => (d < 1.5 ? 0 : d < 5 ? 1 : d < 10 ? 2 : 3)

export function outcome(g: number, v: number, du = 0, knot = false): { d: number; out: Out; name: OutName } {
  const d = depth(g, v, du, knot)
  const out = classOf(d)
  return { d, out, name: OUTS[out] }
}

/** the fastest pull that is still clean at grip g (px/s), or 0 if there is none */
export function cleanVmax(g: number): number {
  const r = 1.5 / 13 + 0.08 - 0.9 * (1 - g) ** 2
  return r > 0 ? 600 * Math.sqrt(r) : 0
}

/** GA buckets (spec section 8) */
export const vBucket = (v: number) => (v < 150 ? 0 : v < 300 ? 1 : v < 500 ? 2 : 3)
export const gTenths = (g: number) => Math.round(g * 10)

/** v: the mean of du/dt over the 80 ms before the break frame. Samples are (ms, u); the window is interpolated. */
export class Speed {
  private s: { t: number; u: number }[] = []
  reset() {
    this.s.length = 0
  }
  push(t: number, u: number) {
    // two samples at one instant (a frame and a pointer move): the later one stands
    const last = this.s[this.s.length - 1]
    if (last && last.t === t) {
      last.u = u
      return
    }
    this.s.push({ t, u })
    while (this.s.length > 2 && this.s[1].t < t - 200) this.s.shift()
  }
  /** px/s over the last `win` ms (from the first sample if the pull is younger than that) */
  v(win = 80): number {
    const s = this.s
    if (s.length < 2) return 0
    const b = s[s.length - 1]
    const t0 = b.t - win
    let a = s[0]
    if (a.t < t0) {
      for (let i = s.length - 1; i > 0; i--) {
        if (s[i - 1].t <= t0) {
          const p = s[i - 1]
          const q = s[i]
          const k = q.t === p.t ? 1 : (t0 - p.t) / (q.t - p.t)
          a = { t: t0, u: p.u + (q.u - p.u) * k }
          break
        }
      }
    }
    return b.t > a.t ? ((b.u - a.u) * 1000) / (b.t - a.t) : 0
  }
}

// ---------------------------------------------------------------- the bow (starting values)
/** the tips may swing at most this far sideways (the spec's straight-line continuation reaches 1,400 px at grip 0) */
export const TIP_CAP = 80
/** a stick's sideways offset at height y for a pull u gripped at pressY: a cantilever from the joint,
 *  u·((y − 430)/(pressY − 430))² up to the grip, then straight on along its tangent (the slope capped so the tip
 *  never swings more than TIP_CAP) */
export function bowAt(y: number, u: number, pressY: number): number {
  if (y <= JOINT || u <= 0) return 0
  const L = Math.max(4, pressY - JOINT)
  if (y <= pressY) return u * ((y - JOINT) / L) ** 2
  // straight on along the tangent, softly limited (tanh keeps the slope continuous at the grip)
  const raw = ((2 * u) / L) * (y - pressY)
  return u + TIP_CAP * Math.tanh(raw / TIP_CAP)
}

// ---------------------------------------------------------------- the crack
/** where the crack leaves the groove (y), for an uneven break */
export const veerY = (d: number) => HEAD + 14 * d

/** the crack's path from (195, 430) upward, as 4 or 5 points. side: the pulled stick, -1 left or +1 right.
 *  Clean: up the groove to the head. Uneven: leaves the groove at 236 + 14D and reaches the head D px inside the pulled
 *  stick. Beheaded (D ≥ 10): runs out through the pulled stick's outer side STUB px below the head. Interior points
 *  are jittered by up to 1 px from the seed and the pair's number; the class never changes. */
export function crackPath(d: number, side: -1 | 1, seed: number, pair: number): [number, number][] {
  const r = rng(seed * 7919 + pair * 104729 + 13)
  const j = () => r() * 2 - 1
  const out = classOf(d)
  if (out === 0) {
    return [
      [CX, JOINT],
      [CX + 0.6 * j(), 382 + j()],
      [CX + 0.6 * j(), 318 + j()],
      [CX + 0.6 * j(), 272 + j()],
      [CX, HEAD],
    ]
  }
  const yv = veerY(d)
  if (out === 3) {
    // out through the outer side at y 276 (stays clear of the groove in x by at least 3 px before it gets there)
    const ys = HEAD + STUB
    const xo = CX + side * (stickW(ys) + 1)
    const ym = yv + (ys - yv) * 0.45
    return [
      [CX, JOINT],
      [CX, yv],
      [CX + side * (stickW(ym) * 0.42 + 0.6 * j()), ym + j()],
      [xo, ys],
    ]
  }
  // into the pulled stick, D px in at the head; the veer bends early (the fibre runs off the grain, then along it)
  const at = (k: number): [number, number] => [CX + side * d * Math.pow(k, 0.7), yv + (HEAD - yv) * k]
  const p2 = at(0.35)
  const p3 = at(0.7)
  return [
    [CX, JOINT],
    [CX, yv],
    [p2[0] + 0.8 * j() * side * Math.min(1, d / 3), p2[1] + j()],
    [p3[0] + 0.8 * j() * side * Math.min(1, d / 3), p3[1] + j()],
    [CX + side * d, HEAD],
  ]
}

/** which pair numbers have a knot: every sixth (6, 12, 18, ...) */
export const knotted = (n: number) => n > 0 && n % 6 === 0
