// Clean Break / 掰筷子: a pair of disposable chopsticks on an office desk. Take the tips and pull them apart; the wood
// bows and creaks, then gives with one crack. Where you held and how fast you were pulling decide the break (model.ts).
//
// Three canvases: the desk (laminate, mouse mat, kraft box with the receipt; baked once per size), the props (the
// sleeves, the empty sleeve, the used row; redrawn when they change) and the live layer (the pair, the crack, the
// splinters; redrawn only while something moves: no idle frames). The pair is baked once per pair as wood and cut into
// two pieces; the bow is drawn by shearing the pieces in 4 px slices below the joint.
// A `?shot=` still is the real model driven by one scripted pointer on a virtual clock, not hand-placed state.
import { CX, HEAD, JOINT, PRESS_R, GRIP_TOP, TIP, Speed, bowAt, clamp, gripOf, knotted, outcome, pressYOf, rng, uBreak, type Out } from './model'
import {
  BUNDLE, EMPTY_SLEEVE, HT, RECEIPT, SLEEVE_K, SLEEVE_TOP, type BreakGeo, type Broken, type Piece, type Pt, type Spr,
  bakeBroken, bakeWhole, bakeWood, breakGeo, drawBox, drawBundle, drawEmptySleeve, drawTick, mk, paintDesk as paintLaminate, wrapReceipt,
} from './art'
import { sound } from './sound'

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')
const SEED = Number(Q.get('seed')) || 7
const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const num = (k: string, d: number) => {
  const v = Q.get(k)
  return v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d
}

/** timings (spec section 3; starting values) */
const SLIDE_MS = 300
const SPRING_MS = 120
const CRACK_MS = 60
const FLY_MS = 250
const NEXT_MS = 1200
const FLY_DX = 40
const FLY_ROT = (6 * Math.PI) / 180
/** the used row: two rows of five at 0.4 */
const ROW_K = 0.4
const ROW_MAX = 10
/** the two pieces of a used pair stand this far apart (scene px, each side) */
const ROW_GAP = 2.4

export interface BreakInfo {
  out: Out
  d: number
  g: number
  v: number
  du: number
  fingers: 1 | 2
  knot: boolean
  pair: number
}

export interface GameHooks {
  onReady(): void
  /** the first touch on the pair */
  onFirst(): void
  /** any pointer down (the idle timer) */
  onTouch(): void
  onCrack(info: BreakInfo): void
  /** the pieces are apart (0.15 s after the crack): the moment for the card's picture */
  onApart(): void
  onLetGo(at: number): void
  onHairline(n: 1 | 2): void
  onCreak(f: number): void
  onSpring(): void
  onPairIn(pair: number, knot: boolean): void
  onSwap(knot: boolean): void
  onWhisker(): void
  onReceipt(): void
  onSleeve(): void
  /** the pair reached the used row (its slot index) */
  onRowed(pair: number, clean: boolean): void
}

export interface GameApi {
  snapshot(): HTMLCanvasElement
  /** scene → screen */
  toScreen(x: number, y: number): [number, number]
  /** the screen position just right of a pair's tick in the used row (null once it has left the row) */
  tickOf(pair: number): [number, number] | null
  sleeveAt(): [number, number] | null
  setRed(red: boolean): void
  setReceipt(text: string): void
  dispose(): void
}

export interface GameOpts {
  red: boolean
  receipt: string
  /** the first pair has a knot (?knot=1) */
  knotFirst: boolean
}

interface Layout {
  W: number
  H: number
  dpr: number
  s: number
  ox: number
  oy: number
  R: number
}

function layoutFor(W: number, H: number): Layout {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  // the link preview (1200 x 630): closer, from the box's lower edge to the tips, centred
  if (SHOT === 'og') {
    const s = H / 480
    return { W, H, dpr, s, ox: W / 2 - 205 * s, oy: 6 - 226 * s, R: dpr * s }
  }
  // phones: fit 390 x 844; desktop: scaled by height (at most 1.6) and centred, the desk fills the rest
  const s = W >= 700 && W > H ? Math.min(H / 844, 1.6) : Math.min(W / 390, H / 844)
  return { W, H, dpr, s, ox: (W - 390 * s) / 2, oy: Math.max(0, (H - 844 * s) / 2), R: dpr * s }
}

interface Finger {
  id: number
  side: -1 | 0 | 1
  px: number
  py: number
  x: number
  u: number
}

interface Pose {
  tx: number
  ty: number
  rot: number
  k: number
}
const REST: Pose = { tx: 0, ty: 0, rot: 0, k: 1 }

interface Used {
  mini: Spr
  clean: boolean
  pair: number
}

interface Splinter {
  x: number
  y: number
  vx: number
  vy: number
  a: number
  va: number
  len: number
  age: number
  life: number
}

interface Strand {
  a: Pt
  b: Pt
  tb: number
}

type Phase = 'in' | 'idle' | 'pull' | 'spring' | 'crack' | 'fly' | 'done' | 'out' | 'swap'

export function startGame(host: HTMLElement, hooks: GameHooks, opts: GameOpts): GameApi {
  const mkCanvas = () => {
    const c = document.createElement('canvas')
    c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;'
    host.appendChild(c)
    return { c, g: c.getContext('2d')! }
  }
  const desk = mkCanvas()
  const props = mkCanvas()
  const live = mkCanvas()
  let L = layoutFor(innerWidth, innerHeight)
  let red = opts.red
  let receiptText = opts.receipt

  // ---------------------------------------------------------------- state
  let now = 0
  let phase: Phase = 'in'
  let phaseAt = 0
  let pairNo = 0
  let knot = false
  let weakened = false
  let hair = 0
  let wood: Spr | null = null
  let whole: { l: Piece; r: Piece } | null = null
  let nextWood: Spr | null = null
  const fingers = new Map<number, Finger>()
  let uL = 0
  let uR = 0
  let pyL = TIP
  let pyR = TIP
  /** the opening when the fingers let go (the spring back starts from it) */
  let uL0 = 0
  let uR0 = 0
  let creakAt = 0
  const speed = new Speed()
  let geo: BreakGeo | null = null
  let broken: Broken | null = null
  let info: BreakInfo | null = null
  let uAtBreak = { l: 0, r: 0 }
  let whiskerOn = false
  let splinters: Splinter[] = []
  let strands: Strand[] = []
  const used: Used[] = []
  let sleeveOut = false
  let touchedOnce = false
  let apartSent = false
  let swapKnot = false

  const pairT = () => {
    // the pair's own transform while it slides out of the top sleeve (or back into it, swapping)
    const [scx, stop] = SLEEVE_TOP
    const from = { dx: scx - CX, dy: stop - 26 - HT, k: SLEEVE_K }
    let p = 1
    if (phase === 'in') p = clamp((now - phaseAt) / SLIDE_MS, 0, 1)
    else if (phase === 'swap') p = 1 - clamp((now - phaseAt) / SLIDE_MS, 0, 1)
    const e = 1 - Math.pow(1 - p, 3)
    return { dx: from.dx * (1 - e), dy: from.dy * (1 - e), k: from.k + (1 - from.k) * e }
  }

  function newPair() {
    pairNo++
    knot = knotted(pairNo) || (pairNo === 1 && opts.knotFirst)
    weakened = false
    hair = 0
    wood = nextWood && !knot ? nextWood : bakeWood(L.R, { seed: SEED, pair: pairNo, knot })
    whole = bakeWhole(wood)
    nextWood = bakeWood(L.R, { seed: SEED, pair: pairNo + 1, knot: false })
    geo = null
    broken = null
    info = null
    whiskerOn = false
    uL = uR = 0
    phase = 'in'
    phaseAt = now
    paintProps()
    hooks.onPairIn(pairNo, knot)
  }

  // ---------------------------------------------------------------- desk and props
  function paintDesk() {
    const { W, H, dpr } = L
    for (const k of [desk, props, live]) {
      k.c.width = Math.round(W * dpr)
      k.c.height = Math.round(H * dpr)
    }
    const g = desk.g
    paintLaminate(g, W, H, dpr, SEED)
    const r = rng(SEED * 5 + 1)
    g.setTransform(L.R, 0, 0, L.R, L.ox * dpr, L.oy * dpr)
    // CJK at 13 px, Latin at 12 (it wraps to three lines on the slip)
    const fontPx = /[぀-ヿ㐀-鿿]/.test(receiptText) ? 13 : 12
    drawBox(g, r, wrapReceipt(g, receiptText, fontPx), fontPx)
  }

  function rowSlot(i: number): [number, number] {
    const row = Math.floor(i / 5)
    const col = i % 5
    return [29 + col * 18, 304 + row * 206]
  }

  function paintProps() {
    const g = props.g
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, props.c.width, props.c.height)
    g.setTransform(L.R, 0, 0, L.R, L.ox * L.dpr, L.oy * L.dpr)
    if (sleeveOut) drawEmptySleeve(g, red, SEED)
    drawBundle(g, red, SEED, nextWood)
    const show = used.slice(-ROW_MAX)
    show.forEach((u, i) => {
      const [x, y] = rowSlot(i)
      g.drawImage(u.mini.c, x + u.mini.x, y + u.mini.y, u.mini.w, u.mini.h)
      if (u.clean) drawTick(g, x, y + (TIP - HT) * ROW_K + 9)
    })
  }

  /** the pair in the used row: both pieces upright, side by side, at 0.4 */
  function bakeMini(): Spr | null {
    if (!broken) return null
    const k = ROW_K
    const w = 40
    const h = (TIP - HT) * k + 16
    const { s, g } = mk(-w / 2, -6, w, h, L.R)
    for (const p of [broken.pulled, broken.other]) {
      const gap = p.side * ROW_GAP
      g.save()
      g.translate(gap, 0)
      g.scale(k, k)
      g.translate(-CX, -HT)
      g.drawImage(p.sh.c, p.sh.x + 1, p.sh.y + 1, p.sh.w, p.sh.h)
      g.drawImage(p.spr.c, p.spr.x, p.spr.y, p.spr.w, p.spr.h)
      g.restore()
    }
    return s
  }

  // ---------------------------------------------------------------- input
  const toScene = (x: number, y: number): [number, number] => [(x - L.ox) / L.s, (y - L.oy) / L.s]
  const inRect = (x: number, y: number, r: { x0: number; y0: number; x1: number; y1: number }, pad = 0) =>
    x >= r.x0 - pad && x <= r.x1 + pad && y >= r.y0 - pad && y <= r.y1 + pad

  function down(id: number, sx: number, sy: number) {
    hooks.onTouch()
    sound.unlock()
    const [x, y] = toScene(sx, sy)
    // the whisker, plucked
    if (whiskerOn && broken?.other.whisker && (phase === 'done' || phase === 'fly')) {
      const [wx, wy] = poseApply(broken.other, poseOf(broken.other), [broken.other.whisker.x, broken.other.whisker.y])
      if (Math.hypot(x - wx, y - wy) < 18) {
        whiskerOn = false
        const w = broken.other.whisker
        splinters.push({ x: wx, y: wy, vx: w.dir * -60, vy: -40, a: 0.2, va: 9, len: 12, age: 0, life: 900 })
        hooks.onWhisker()
        kick()
        return
      }
    }
    if (inRect(x, y, RECEIPT)) {
      hooks.onReceipt()
      return
    }
    if (sleeveOut && Math.abs(x - EMPTY_SLEEVE[0]) < 16 && Math.abs(y - EMPTY_SLEEVE[1]) < 108) {
      hooks.onSleeve()
      return
    }
    if (inRect(x, y, BUNDLE, 4)) {
      if (phase === 'idle' || phase === 'in') swap()
      return
    }
    if (phase === 'done' || phase === 'fly') {
      next()
      return
    }
    if (phase === 'in' || phase === 'idle' || phase === 'spring' || phase === 'pull') {
      const inZone = Math.abs(x - CX) <= PRESS_R && y >= GRIP_TOP && y <= TIP
      if (!inZone) return
      if (phase === 'in') {
        phase = 'idle'
        phaseAt = now
      }
      if (phase === 'spring') {
        // grabbed again on the way back
        phase = 'idle'
      }
      if (fingers.size >= 2) return
      const d = x - CX
      let side: -1 | 0 | 1 = Math.abs(d) < 1 ? 0 : d < 0 ? -1 : 1
      if (fingers.size === 1) {
        const f0 = [...fingers.values()][0]
        // a second finger on the other stick: each stick follows its own finger
        const s0 = f0.side || (d < 0 ? 1 : -1)
        side = (-s0 as -1 | 1)
      }
      fingers.set(id, { id, side, px: x, py: y, x, u: 0 })
      if (fingers.size === 1) {
        speed.reset()
        speed.push(now, 0)
        uL0 = uL
        uR0 = uR
      }
      phase = 'pull'
      if (!touchedOnce) {
        touchedOnce = true
        hooks.onFirst()
      }
      kick()
    }
  }

  function move(id: number, sx: number, sy: number) {
    const f = fingers.get(id)
    if (!f || phase !== 'pull') return
    const [x] = toScene(sx, sy)
    f.x = x
    if (f.side === 0) {
      if (Math.abs(x - f.px) >= 4) f.side = x < f.px ? -1 : 1
      else return
    }
    f.u = Math.max(0, f.side * (x - f.px))
    update()
    kick()
  }

  /** the pull from the fingers, the creak and the tells, and the break */
  function update() {
    const fs = [...fingers.values()].filter((f) => f.side !== 0)
    if (!fs.length) return
    let u: number
    let g: number
    let du = 0
    let pulled: -1 | 1
    if (fs.length === 1) {
      const f = fs[0]
      u = f.u
      g = gripOf(f.py)
      uL = uR = u
      pyL = pyR = f.py
      pulled = f.side as -1 | 1
    } else {
      const fl = fs.find((f) => f.side === -1)!
      const fr = fs.find((f) => f.side === 1)!
      uL = fl.u
      uR = fr.u
      pyL = fl.py
      pyR = fr.py
      u = (uL + uR) / 2
      g = (gripOf(fl.py) + gripOf(fr.py)) / 2
      du = Math.abs(uL - uR)
      pulled = uL > uR ? -1 : 1
    }
    speed.push(now, u)
    const ub = uBreak(g, weakened)
    const k = u / ub
    if (k >= 0.7 && hair < 0.2) {
      hair = 0.2
      hooks.onHairline(1)
    }
    if (k >= 0.85 && hair < 0.45) {
      hair = 0.45
      hooks.onHairline(2)
    }
    // the creak: from half way, stopping at 0.97 (60 ms of silence before the crack)
    if (k >= 0.5 && k < 0.97) {
      const rate = 6 + 24 * clamp((k - 0.5) / 0.47, 0, 1)
      if (now - creakAt > 1000 / rate) {
        creakAt = now
        hooks.onCreak(clamp((k - 0.5) / 0.47, 0, 1))
      }
    }
    if (u >= ub) crack(g, speed.v(), du, pulled, fs.length as 1 | 2)
  }

  function up(id: number) {
    const f = fingers.get(id)
    if (!f) return
    fingers.delete(id)
    if (phase !== 'pull') return
    if (fingers.size) {
      // one finger left: it drives both sticks again
      const f2 = [...fingers.values()][0]
      f2.px = f2.x - (f2.side || 1) * f2.u
      update()
      kick()
      return
    }
    const u = Math.max(uL, uR)
    const g = gripOf(f.py)
    if (u > 3) {
      const at = Math.min(9, Math.floor((u / uBreak(g, weakened)) * 10))
      weakened = true
      hooks.onLetGo(at)
      hooks.onSpring()
    }
    uL0 = uL
    uR0 = uR
    phase = 'spring'
    phaseAt = now
    kick()
  }

  function crack(g: number, v: number, du: number, pulled: -1 | 1, n: 1 | 2) {
    const o = outcome(g, v, du, knot)
    info = { out: o.out, d: o.d, g, v, du, fingers: n, knot, pair: pairNo }
    geo = breakGeo(o.d, o.out, pulled, SEED, pairNo)
    uAtBreak = { l: uL, r: uR }
    fingers.clear()
    phase = 'crack'
    phaseAt = now
    // the pieces are cut while the crack runs (60 ms of held breath)
    broken = bakeBroken(wood!, geo, SEED, pairNo)
    whiskerOn = !!broken.other.whisker
    apartSent = false
    hooks.onCrack(info)
    kick()
  }

  function release() {
    phase = 'fly'
    phaseAt = now
    // three to six splinter hairs fly off the crack; a few fibres stretch across the gap and snap
    const r = rng(SEED * 41 + pairNo * 13)
    const C = geo!.stepped
    const n = 3 + Math.floor(r() * 4)
    splinters = []
    for (let i = 0; i < n; i++) {
      const p = C[Math.floor(r() * C.length)]
      const a = -Math.PI / 2 + (r() - 0.5) * 2.4
      const sp = 140 + r() * 260
      splinters.push({ x: p[0], y: p[1], vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8, a: r() * 3, va: (r() - 0.5) * 30, len: 3 + r() * 6, age: 0, life: 1100 + r() * 400 })
    }
    strands = []
    for (let i = 0; i < 5; i++) {
      const p = C[Math.floor((0.15 + r() * 0.8) * (C.length - 1))]
      strands.push({ a: [p[0], p[1] + (r() - 0.5) * 3], b: [p[0], p[1] + (r() - 0.5) * 3 + 2], tb: 25 + r() * 80 })
    }
  }

  function next() {
    if (!broken || !info) return
    phase = 'out'
    phaseAt = now
    kick()
  }

  function swap() {
    swapKnot = knot
    phase = 'swap'
    phaseAt = now
    hooks.onSwap(knot)
    kick()
  }

  // ---------------------------------------------------------------- poses
  function poseOf(p: Piece): Pose {
    if (phase === 'crack' || !broken) return REST
    const t = now - phaseAt
    const fly = (k: number): Pose => {
      const e = 1 - Math.pow(1 - k, 3)
      // pulled pieces go their own way; the heads turn outward
      return REDUCED ? { tx: p.side * FLY_DX * k, ty: 0, rot: 0, k: 1 } : { tx: p.side * FLY_DX * e, ty: -3 * e, rot: p.side * FLY_ROT * e, k: 1 }
    }
    if (phase === 'fly') return fly(clamp(t / FLY_MS, 0, 1))
    if (phase === 'done') return fly(1)
    if (phase === 'out') {
      const a = fly(1)
      const slot = Math.min(used.length, ROW_MAX - 1)
      const [sx, sy] = rowSlot(used.length >= ROW_MAX ? ROW_MAX - 1 : slot)
      // in the row the pieces are upright and close, scaled about the pair's head
      const kk = ROW_K
      // a rest point P lands at slot + (P − head)·k + gap: t = slot − head·k + gap − pivot·(1 − k)
      const b: Pose = { tx: sx - CX * kk + p.side * ROW_GAP - p.cx * (1 - kk), ty: sy - HT * kk - p.cy * (1 - kk), rot: 0, k: kk }
      const e = clamp((t) / SLIDE_MS, 0, 1)
      const q = 1 - Math.pow(1 - e, 3)
      return { tx: a.tx + (b.tx - a.tx) * q, ty: a.ty + (b.ty - a.ty) * q, rot: a.rot * (1 - q), k: 1 + (kk - 1) * q }
    }
    return REST
  }

  /** a rest-pose scene point through a piece's pose (rotation and scale about its pivot) */
  function poseApply(p: Piece, o: Pose, [x, y]: Pt): Pt {
    const dx = (x - p.cx) * o.k
    const dy = (y - p.cy) * o.k
    const c = Math.cos(o.rot)
    const s = Math.sin(o.rot)
    return [p.cx + o.tx + dx * c - dy * s, p.cy + o.ty + dx * s + dy * c]
  }

  /** the bow of each stick now: while pulling, springing back, and decaying after the crack */
  function bowNow(): { l: number; r: number } {
    if (phase === 'pull' || phase === 'idle') return { l: uL, r: uR }
    if (phase === 'spring') {
      const k = clamp((now - phaseAt) / SPRING_MS, 0, 1)
      const e = REDUCED ? 1 - k : Math.cos((k * Math.PI) / 2) * (1 - 0.12 * Math.sin(k * Math.PI))
      return { l: uL0 * e, r: uR0 * e }
    }
    if (phase === 'crack') return uAtBreak
    if (phase === 'fly') {
      const t = now - phaseAt
      const f = REDUCED ? Math.max(0, 1 - t / 80) : Math.exp(-t / 45) * Math.cos((2 * Math.PI * t) / 160)
      return { l: uAtBreak.l * f, r: uAtBreak.r * f }
    }
    return { l: 0, r: 0 }
  }

  // ---------------------------------------------------------------- drawing
  const frameMs: number[] = []

  /** one piece: its shadow or its wood, sheared in slices below the joint by the bow */
  function drawPiece(g: CanvasRenderingContext2D, p: Piece, o: Pose, bow: number, py: number, shadow: boolean, lift: number) {
    const spr = shadow ? p.sh : p.spr
    g.save()
    g.translate(p.cx + o.tx, p.cy + o.ty)
    g.rotate(o.rot)
    g.scale(o.k, o.k)
    g.translate(-p.cx, -p.cy)
    if (shadow) g.translate(4, 4)
    if (bow < 0.05) {
      g.drawImage(spr.c, spr.x, spr.y, spr.w, spr.h)
      g.restore()
      return
    }
    const R = spr.R
    const top = JOINT - spr.y
    // above the joint nothing moves
    g.drawImage(spr.c, 0, 0, spr.c.width, Math.round(top * R), spr.x, spr.y, spr.w, Math.round(top * R) / R)
    const STEP = 4
    for (let y0 = JOINT; y0 < spr.y + spr.h; y0 += STEP) {
      const y1 = Math.min(spr.y + spr.h, y0 + STEP)
      const off = (y: number) => {
        const yy = Math.min(TIP, y)
        let v = p.side * bowAt(yy, bow, py)
        if (y > TIP) v += p.side * (bowAt(TIP, bow, py) - bowAt(TIP - 1, bow, py)) * (y - TIP)
        // the shadow falls away from a lifted, bowed stick toward the tips
        if (shadow) v += lift * clamp((y - JOINT) / (TIP - JOINT), 0, 1)
        return v
      }
      const o0 = off(y0)
      const o1 = off(y1)
      const c = (o1 - o0) / (y1 - y0)
      const sy0 = Math.round((y0 - spr.y) * R)
      const sy1 = Math.round((y1 - spr.y) * R)
      if (sy1 <= sy0) continue
      g.save()
      g.transform(1, 0, c, 1, o0 - c * y0, 0)
      // the wood overlaps its neighbour by a device row (no seams); the shadow is translucent, so it must not
      const ov = !shadow && y1 < spr.y + spr.h ? 1 : 0
      g.drawImage(spr.c, 0, sy0, spr.c.width, sy1 - sy0 + ov, spr.x, spr.y + sy0 / R, spr.w, (sy1 - sy0 + ov) / R)
      g.restore()
    }
    g.restore()
  }

  function drawHairline(g: CanvasRenderingContext2D, frac: number) {
    if (frac <= 0) return
    const top = JOINT - frac * (JOINT - HEAD)
    const r = rng(SEED * 3 + pairNo)
    g.strokeStyle = 'rgba(55,36,14,0.8)'
    g.lineWidth = 0.7
    g.beginPath()
    g.moveTo(CX, JOINT)
    for (let y = JOINT - 3; y > top; y -= 3) g.lineTo(CX - 0.5 + (r() - 0.5) * 0.7, y)
    g.lineTo(CX - 0.4, top)
    g.stroke()
  }

  /** the crack racing up the joint, 60 ms */
  function drawCrackLine(g: CanvasRenderingContext2D, k: number) {
    if (!geo) return
    const C = geo.stepped
    let total = 0
    for (let i = 1; i < C.length; i++) total += Math.hypot(C[i][0] - C[i - 1][0], C[i][1] - C[i - 1][1])
    let left = total * k
    g.strokeStyle = 'rgba(40,25,8,0.9)'
    g.lineWidth = 1
    g.lineJoin = 'miter'
    g.beginPath()
    g.moveTo(C[0][0], C[0][1])
    for (let i = 1; i < C.length && left > 0; i++) {
      const l = Math.hypot(C[i][0] - C[i - 1][0], C[i][1] - C[i - 1][1])
      if (l <= left) g.lineTo(C[i][0], C[i][1])
      else {
        const q = left / l
        g.lineTo(C[i - 1][0] + (C[i][0] - C[i - 1][0]) * q, C[i - 1][1] + (C[i][1] - C[i - 1][1]) * q)
      }
      left -= l
    }
    g.stroke()
  }

  function render() {
    const t0 = performance.now()
    const g = live.g
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, live.c.width, live.c.height)
    g.setTransform(L.R, 0, 0, L.R, L.ox * L.dpr, L.oy * L.dpr)
    const bow = bowNow()
    const lift = Math.min(6, Math.max(bow.l, bow.r) * 0.09)
    if (whole && (!broken || phase === 'crack') && phase !== 'out') {
      // the whole pair (sliding in, waiting, strained, springing back, or held while the crack runs)
      const T = pairT()
      g.save()
      g.translate(CX + T.dx, HT + T.dy)
      g.scale(T.k, T.k)
      g.translate(-CX, -HT)
      drawPiece(g, whole.l, REST, bow.l, pyL, true, lift)
      drawPiece(g, whole.r, REST, bow.r, pyR, true, lift)
      drawPiece(g, whole.l, REST, bow.l, pyL, false, 0)
      drawPiece(g, whole.r, REST, bow.r, pyR, false, 0)
      drawHairline(g, hair)
      if (phase === 'crack') drawCrackLine(g, clamp((now - phaseAt) / CRACK_MS, 0, 1))
      g.restore()
    } else if (broken) {
      const ps = [broken.pulled, broken.other]
      const bw = (p: Piece) => (p.side === -1 ? bow.l : bow.r)
      const py = (p: Piece) => (p.side === -1 ? pyL : pyR)
      for (const p of ps) drawPiece(g, p, poseOf(p), bw(p), py(p), true, lift)
      for (const p of ps) drawPiece(g, p, poseOf(p), bw(p), py(p), false, 0)
      // fibres stretched across the gap, snapping one by one
      if (phase === 'fly') {
        const t = now - phaseAt
        for (const s of strands) {
          if (t > s.tb) continue
          const a = poseApply(broken.pulled, poseOf(broken.pulled), s.a)
          const b = poseApply(broken.other, poseOf(broken.other), s.b)
          g.strokeStyle = `rgba(236,222,190,${0.9 * (1 - t / s.tb)})`
          g.lineWidth = 0.7
          g.beginPath()
          g.moveTo(a[0], a[1])
          g.lineTo(b[0], b[1])
          g.stroke()
        }
      }
      // the whisker standing at the break
      const w = broken.other.whisker
      if (w && whiskerOn) {
        const o = poseOf(broken.other)
        const [bx, by] = poseApply(broken.other, o, [w.x, w.y])
        const ang = o.rot + w.dir * 0.42
        const L2 = 12 * o.k
        const ex = bx + Math.sin(ang) * L2 * w.dir * 0.9
        const ey = by + Math.cos(ang) * L2
        g.lineCap = 'round'
        g.strokeStyle = 'rgba(110,80,36,0.55)'
        g.lineWidth = 1.6 * o.k
        g.beginPath()
        g.moveTo(bx, by)
        g.quadraticCurveTo(bx + (ex - bx) * 0.5 + w.dir * 1.2, by + (ey - by) * 0.5, ex, ey)
        g.stroke()
        g.strokeStyle = '#F1E4C4'
        g.lineWidth = 0.9 * o.k
        g.stroke()
      }
    }
    for (const s of splinters) {
      const a = Math.min(1, (s.life - s.age) / 300)
      if (a <= 0) continue
      g.save()
      g.globalAlpha = a
      g.translate(s.x, s.y)
      g.rotate(s.a)
      g.fillStyle = 'rgba(110,80,36,0.5)'
      g.fillRect(-s.len / 2 - 0.3, -0.8, s.len + 0.6, 1.6)
      g.fillStyle = '#EFE2C2'
      g.fillRect(-s.len / 2, -0.45, s.len, 0.9)
      g.restore()
    }
    frameMs.push(performance.now() - t0)
    if (frameMs.length > 600) frameMs.shift()
  }

  /** advance the state; true while something still moves */
  function step(dt: number): boolean {
    let moving = false
    const t = now - phaseAt
    switch (phase) {
      case 'in':
        if (t >= SLIDE_MS) {
          phase = 'idle'
          phaseAt = now
        }
        moving = true
        break
      case 'swap':
        if (t >= SLIDE_MS) {
          newPairAfterSwap()
        }
        moving = true
        break
      case 'spring':
        if (t >= SPRING_MS) {
          phase = 'idle'
          uL = uR = 0
          phaseAt = now
        } else moving = true
        break
      case 'crack':
        if (t >= CRACK_MS) release()
        moving = true
        break
      case 'fly':
        if (!apartSent && t >= 150 - CRACK_MS) {
          apartSent = true
          hooks.onApart()
        }
        if (t >= FLY_MS + 200) {
          phase = 'done'
          phaseAt = now
          // the pair's empty sleeve now lies beside the bundle (after the crack, not during it)
          if (!sleeveOut) {
            sleeveOut = true
            paintProps()
          }
        }
        moving = true
        break
      case 'done':
        if (t >= NEXT_MS - FLY_MS - 200 && !SHOT_HOLD) next()
        moving = splinters.length > 0
        break
      case 'out':
        if (t >= SLIDE_MS) {
          const mini = bakeMini()
          const clean = info?.out === 0
          const was = pairNo
          if (mini) used.push({ mini, clean, pair: was })
          if (used.length > ROW_MAX + 2) used.shift()
          broken = null
          splinters = []
          newPair()
          hooks.onRowed(was, clean)
        }
        moving = true
        break
      case 'pull':
        update()
        break
    }
    if (splinters.length) {
      for (const s of splinters) {
        s.age += dt * 1000
        const f = Math.exp(-dt * 7)
        s.vx *= f
        s.vy *= f
        s.va *= f
        s.x += s.vx * dt
        s.y += s.vy * dt
        s.a += s.va * dt
      }
      splinters = splinters.filter((s) => s.age < s.life)
      moving = true
    }
    return moving
  }
  /** the stills hold the pair where it broke */
  let SHOT_HOLD = !!SHOT

  function newPairAfterSwap() {
    void swapKnot
    newPair()
  }

  // ---------------------------------------------------------------- the loop: only while something moves
  let raf = 0
  let last = 0
  function frame(t: number) {
    raf = 0
    const dt = Math.min(0.05, (t - last) / 1000)
    last = t
    now = t - t0
    const moving = step(dt)
    render()
    if (moving || phase === 'pull') raf = requestAnimationFrame(frame)
  }
  function kick() {
    if (SHOT || raf) return
    last = performance.now()
    raf = requestAnimationFrame(frame)
  }
  const t0 = performance.now()

  // ---------------------------------------------------------------- events
  const ev = (e: PointerEvent) => {
    if (SHOT) return
    now = performance.now() - t0
    if (e.type === 'pointerdown') {
      live.c.setPointerCapture?.(e.pointerId)
      down(e.pointerId, e.clientX, e.clientY)
    } else if (e.type === 'pointermove') move(e.pointerId, e.clientX, e.clientY)
    else up(e.pointerId)
  }
  for (const n of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const) live.c.addEventListener(n, ev)

  function rebake() {
    // a new size: every sprite at the new resolution
    wood = bakeWood(L.R, { seed: SEED, pair: pairNo, knot })
    whole = bakeWhole(wood)
    nextWood = bakeWood(L.R, { seed: SEED, pair: pairNo + 1, knot: false })
    if (geo) broken = bakeBroken(wood, geo, SEED, pairNo)
  }
  function resize() {
    L = layoutFor(innerWidth, innerHeight)
    paintDesk()
    rebake()
    paintProps()
    render()
  }
  let resizeTimer = 0
  const onResize = () => {
    window.clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(resize, 120)
  }
  window.addEventListener('resize', onResize)

  // ---------------------------------------------------------------- the scripted stills
  const sx = (x: number) => L.ox + x * L.s
  const sy = (y: number) => L.oy + y * L.s
  function run(ms: number) {
    const end = now + ms
    while (now < end - 1e-6) {
      const dt = Math.min(1000 / 60, end - now)
      now += dt
      step(dt / 1000)
    }
  }
  /** one finger at grip g on the right stick, pulled outward at v px/s until the break (or until u reaches stopU) */
  function pull(g: number, v: number, stopU = Infinity) {
    const y = pressYOf(g)
    const x0 = CX + 6
    down(1, sx(x0), sy(y))
    let u = 0
    for (let i = 0; i < 2000 && phase === 'pull'; i++) {
      const du = v / 60
      if (u + du >= stopU) {
        // the last step lands exactly on stopU
        run(((stopU - u) / v) * 1000)
        u = stopU
        move(1, sx(x0 + u), sy(y))
        return
      }
      run(1000 / 60)
      u += du
      move(1, sx(x0 + u), sy(y))
    }
  }
  function splitOne(g: number, v: number) {
    pull(g, v)
    run(FLY_MS + 260)
    next()
    run(SLIDE_MS + 20)
    run(SLIDE_MS + 20)
  }

  async function shot(name: string) {
    const G = clamp(num('grip', name === 'crooked' || name === 'card' || name === 'og' ? 4 : name === 'beheaded' ? 0 : 10), 0, 10) / 10
    const V = Math.max(1, num('pull', name === 'clean' || name === 'strain' ? 100 : 300))
    const after = num('after', 300)
    run(SLIDE_MS + 300)
    switch (name) {
      case 'strain':
        pull(G, V, 0.9 * uBreak(G))
        break
      case 'clean':
      case 'crooked':
      case 'beheaded':
      case 'split':
      case 'og':
        pull(G, V)
        run(after)
        break
      case 'row': {
        const seq: [number, number][] = [[4, 300], [10, 100], [0, 300], [6, 250], [2, 200], [8, 400], [10, 150], [5, 300], [1, 100], [3, 300]]
        for (const [g, v] of seq) splitOne(g / 10, v)
        run(400)
        break
      }
      case 'card':
        pull(G, V)
        run(150)
        break
      default:
        break
    }
    render()
  }

  // ---------------------------------------------------------------- go
  paintDesk()
  newPair()
  if (SHOT) {
    void shot(SHOT).then(() => hooks.onReady())
  } else {
    SHOT_HOLD = false
    kick()
    hooks.onReady()
  }

  const api: GameApi = {
    /** the card's picture: the break filling it (the heads and the top of the split, 240 x 150 scene px; the card's
     *  focus 0.28 lands just below the heads) */
    snapshot() {
      const X0 = CX - 120
      const Y0 = HEAD - 28
      const w = 240
      const h = 150
      const c = document.createElement('canvas')
      c.width = Math.round(w * L.R)
      c.height = Math.round(h * L.R)
      const x = c.getContext('2d')!
      const s0x = (L.ox + X0 * L.s) * L.dpr
      const s0y = (L.oy + Y0 * L.s) * L.dpr
      for (const k of [desk, props, live]) x.drawImage(k.c, s0x, s0y, c.width, c.height, 0, 0, c.width, c.height)
      return c
    },
    toScreen: (x, y) => [sx(x), sy(y)],
    tickOf(pair) {
      // where that pair stands in the row now (it moves along as pairs are added; null once it has left)
      const slot = used.slice(-ROW_MAX).findIndex((u) => u.pair === pair)
      if (slot < 0) return null
      const [x, y] = rowSlot(slot)
      return [sx(x + 8), sy(y + (TIP - HT) * ROW_K + 9)]
    },
    sleeveAt: () => (sleeveOut ? [sx(EMPTY_SLEEVE[0] - 14), sy(EMPTY_SLEEVE[1])] : null),
    setRed(v) {
      red = v
      paintProps()
    },
    setReceipt(text) {
      receiptText = text
      paintDesk()
    },
    dispose() {
      if (raf) cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      desk.c.remove()
      props.c.remove()
      live.c.remove()
    },
  }
  if (!SHOT || Q.has('debug')) {
    ;(window as unknown as { __split: object }).__split = {
      frameMs,
      down,
      move,
      up,
      get phase() {
        return phase
      },
      /** the heads of the two pieces (or of the pair), in CSS px: for the 4x crops */
      heads() {
        if (!broken) return { pair: [sx(CX), sy(HT + 30)] }
        const h = (p: Piece) => {
          const q = poseApply(p, poseOf(p), [CX + p.side * 6.5, info?.out === 3 ? HEAD + 32 : HEAD + 26])
          return [sx(q[0]), sy(q[1])]
        }
        return { pulled: h(broken.pulled), other: h(broken.other), side: geo?.side, out: info?.out, d: info?.d, v: info?.v, g: info?.g }
      },
    }
  }
  return api
}
