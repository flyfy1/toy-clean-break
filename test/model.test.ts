// node --test test/  (Node 23+ strips the types). Reproduces the outcome table, the five clean-speed limits, the knot
// row and the two-finger row of spec section 3 (computed by /tmp/agent-tasks/toys-batch8/calc/calc.mjs, 2026-12-03).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CX, HEAD, OUTS, STUB, Speed, TIP, TIP_CAP, bowAt, classOf, cleanVmax, crackPath, depth, gripOf, knotted, outcome, pressYOf, stickW, uBreak, vBucket } from '../src/model.ts'

const cell = (g: number, v: number, du = 0, knot = false) => {
  const o = outcome(g, v, du, knot)
  return `${o.d.toFixed(1)} ${o.name}`
}

test('the outcome table (g by v), exact', () => {
  const V = [100, 200, 250, 300, 400, 700]
  const T: [number, number, string[]][] = [
    [0, 30, ['11.0 beheaded', '12.1 beheaded', '12.9 beheaded', '13.0 beheaded', '13.0 beheaded', '13.0 beheaded']],
    [0.2, 36.8, ['6.8 crooked', '7.9 crooked', '8.7 crooked', '9.7 crooked', '12.2 beheaded', '13.0 beheaded']],
    [0.4, 43.6, ['3.5 slight', '4.6 slight', '5.4 crooked', '6.4 crooked', '8.9 crooked', '13.0 beheaded']],
    [0.5, 47, ['2.2 slight', '3.3 slight', '4.1 slight', '5.1 crooked', '7.7 crooked', '13.0 beheaded']],
    [0.6, 50.4, ['1.2 clean', '2.3 slight', '3.1 slight', '4.1 slight', '6.6 crooked', '13.0 beheaded']],
    [0.8, 57.2, ['0.0 clean', '0.9 clean', '1.7 slight', '2.7 slight', '5.2 crooked', '13.0 beheaded']],
    [1, 64, ['0.0 clean', '0.4 clean', '1.2 clean', '2.2 slight', '4.7 slight', '13.0 beheaded']],
  ]
  for (const [g, ub, row] of T) {
    assert.equal(Math.round(uBreak(g) * 10) / 10, ub, `u_break at g ${g}`)
    assert.deepEqual(V.map((v) => cell(g, v)), row, `row g ${g}`)
  }
  // the class boundaries
  assert.deepEqual([1.49, 1.5, 4.99, 5, 9.99, 10].map(classOf), [0, 1, 1, 2, 2, 3])
  assert.deepEqual(OUTS, ['clean', 'slight', 'crooked', 'beheaded'])
})

test('the fastest pull that is still clean: 136, 203, 240, 259, 265 px/s; none below about 0.55', () => {
  const want: [number, number][] = [[0.6, 136], [0.7, 203], [0.8, 240], [0.9, 259], [1, 265]]
  for (const [g, v] of want) {
    const vm = cleanVmax(g)
    assert.equal(Math.round(vm), v, `g ${g}`)
    assert.equal(outcome(g, vm - 0.5).out, 0)
    assert.equal(outcome(g, vm + 0.5).out, 1)
  }
  // above 0.6 there is always a clean speed, below about 0.55 there is none
  for (let g = 0.6; g <= 1.0001; g += 0.05) assert.ok(cleanVmax(g) > 0, `g ${g}`)
  for (let g = 0; g <= 0.54; g += 0.02) {
    assert.equal(cleanVmax(g), 0, `g ${g}`)
    assert.notEqual(outcome(g, 0).out, 0)
  }
})

test('a pair with a knot is never clean: 2.3, 2.6, 4.5 slight at g 1', () => {
  assert.deepEqual([60, 100, 250].map((v) => cell(1, v, 0, true)), ['2.3 slight', '2.6 slight', '4.5 slight'])
  for (let g = 0; g <= 1.0001; g += 0.05) for (const v of [0, 50, 100, 300]) assert.notEqual(outcome(g, v, 0, true).out, 0)
  assert.deepEqual([6, 12, 18, 1, 5, 7].map(knotted), [true, true, true, false, false, false])
})

test('two fingers at g 1, v 100: du 0, 4, 8, 16, 30', () => {
  assert.deepEqual([0, 4, 8, 16, 30].map((du) => cell(1, 100, du)), ['0.0 clean', '0.6 clean', '1.9 slight', '4.5 slight', '9.1 crooked'])
})

test('grip from the press height; GA buckets', () => {
  assert.equal(gripOf(440), 0)
  assert.equal(gripOf(676), 1)
  assert.equal(gripOf(300), 0)
  assert.equal(gripOf(700), 1)
  assert.equal(gripOf(pressYOf(0.4)), 0.4)
  assert.deepEqual([0, 149, 150, 299, 300, 499, 500, 900].map(vBucket), [0, 0, 1, 1, 2, 2, 3, 3])
  assert.equal(Math.round(uBreak(1, true) * 10) / 10, 57.6)
})

test('v is the mean pull speed over the last 80 ms', () => {
  const s = new Speed()
  // a steady 300 px/s pull sampled at 60 Hz
  for (let i = 0; i <= 30; i++) s.push(i * (1000 / 60), (300 * i) / 60)
  assert.ok(Math.abs(s.v() - 300) < 1e-6)
  // it slows to 100 for the last 100 ms: only the last 80 count
  const t0 = 30 * (1000 / 60)
  const u0 = 150
  for (let i = 1; i <= 6; i++) s.push(t0 + i * (1000 / 60), u0 + (100 * i) / 60)
  assert.ok(Math.abs(s.v() - 100) < 1e-6)
})

test('the bow: zero at the joint, u at the grip, the tip capped', () => {
  assert.equal(bowAt(430, 50, 676), 0)
  assert.equal(bowAt(676, 50, 676), 50)
  assert.equal(bowAt(553, 40, 676), 10)
  // grip 0 at the break: the straight continuation would reach 1,400 px; it is capped
  assert.ok(bowAt(TIP, 30, 440) <= 30 + TIP_CAP + 1e-9)
  assert.ok(bowAt(TIP, 30, 440) > 30)
})

test('the crack path: 4 or 5 points, from the joint up; its end matches the class, whatever the seed', () => {
  for (const seed of [1, 7, 42, 999]) {
    for (let pair = 1; pair <= 12; pair++) {
      for (const g of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
        for (const v of [100, 250, 400]) {
          const d = depth(g, v)
          for (const side of [-1, 1] as const) {
            const p = crackPath(d, side, seed, pair)
            assert.ok(p.length === 4 || p.length === 5)
            assert.deepEqual(p[0], [CX, 430])
            const end = p[p.length - 1]
            const out = classOf(d)
            if (out === 0) assert.deepEqual(end, [CX, HEAD])
            else if (out < 3) {
              assert.equal(end[1], HEAD)
              assert.ok(Math.abs(end[0] - (CX + side * d)) < 1e-9)
              // every point stays on the pulled side of the groove
              for (const q of p) assert.ok((q[0] - CX) * side >= -1e-9)
            } else {
              assert.equal(end[1], HEAD + STUB)
              assert.ok((end[0] - CX) * side > stickW(HEAD + STUB))
            }
            // upward all the way
            for (let i = 1; i < p.length; i++) assert.ok(p[i][1] < p[i - 1][1] + 1e-9 || out === 3)
          }
        }
      }
    }
  }
  assert.equal(TIP, 676)
})
