// Clean Break / 掰筷子 (split.integ.life): a pair of disposable chopsticks on an office desk at lunch. Take the two tips
// and pull them apart; the wood bows and creaks, then gives with one crack. Hold low and pull slowly and it splits
// clean; otherwise one fat stick and one thin one, or one that leaves with the other's head.
import { useEffect, useRef, useState } from 'react'
import { MoreMenu } from './components/MoreMenu'
import { Hint } from './components/Hint'
import { Tag } from './components/Tag'
import { applyMeta, t, type Key } from './i18n'
import { type BreakInfo, type GameApi, startGame } from './game'
import { gTenths, vBucket } from './model'
import { landing, live, offer, peakEvery, sharePeak, trackLanding } from './share'
import { act, startAnalytics, track } from './analytics'
import { sound } from './sound'

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')
const OG = SHOT === 'og'
/** shots that show the interface */
const UI = !SHOT || ['head', 'strain', 'clean', 'crooked', 'beheaded', 'split', 'knot', 'row', 'receipt', 'dinner', 'rival'].includes(SHOT)
/** ?date= overrides the device's date */
const today = () => {
  const q = Q.get('date')
  if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return q
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** 除夕 to 初七: 5 to 12 February 2027 */
const DINNER = today() >= '2027-02-05' && today() <= '2027-02-12'
/** the sender's best clean run (?a=), for a recipient only: cards.ts splitRival, copied so the main bundle does not pull in
 *  cards.ts. Anything not ^\d{1,2}$ is ignored. Never sent to GA. */
const RIVAL: number | null = (() => {
  if (!landing.recipient && SHOT !== 'rival') return null
  const m = /^\d{1,2}$/.exec(Q.get('a') || '')
  return m ? Number(m[0]) : null
})()

type Line = { text: string; id: number; ms: number }
let booted = false

/** light pills on the pale desk (split joins LIGHT_TOYS in the shared MoreMenu at launch; the counter is styled here) */
const LIGHT_PILL =
  'inline-flex min-h-[34px] items-center rounded-full border border-[#2B2A28]/10 bg-[#FBFAF5]/88 px-[13px] text-[13px] font-medium leading-none tabular-nums text-[#2B2A28]/90 shadow-[inset_0_1px_0_rgba(255,255,255,.7),0_3px_10px_rgba(40,40,36,.14)]'

export default function App() {
  const host = useRef<HTMLDivElement>(null)
  const api = useRef<GameApi | null>(null)
  const [touched, setTouched] = useState(false)
  const [card, setCard] = useState('')
  const [line, setLine] = useState<Line | null>(null)
  const [tag, setTag] = useState<Line | null>(null)
  const [counts, setCounts] = useState({ n: 0, p: 0 })

  useEffect(() => {
    applyMeta('split')
    if (!SHOT && !booted) {
      booted = true
      startAnalytics('split')
      trackLanding({ rival: RIVAL !== null ? 1 : 0 })
    }
    let lineTimer = 0
    const show = (text: string, ms = 2600) => {
      window.clearTimeout(lineTimer)
      setLine({ text, id: performance.now() + Math.random(), ms: SHOT ? 60000 : ms })
      if (!SHOT) lineTimer = window.setTimeout(() => setLine(null), ms)
    }
    const say = (text: string, ms = 5200) => setTag({ text, id: performance.now() + Math.random(), ms: SHOT ? 60000 : ms })
    const once = new Set<string>()
    const oneLine = (key: Key, vars: Record<string, string | number> = {}) => {
      if (once.has(key)) return
      once.add(key)
      show(t(key, vars))
    }
    // the tallies: pairs, clean, beheaded, the current and best clean runs
    let n = 0
    let p = 0
    let b = 0
    let run = 0
    let best = 0
    let beheadRun = 0
    let prevOut = -1
    let letGo = false
    let colleague: 'off' | 'asked' | 'done' = 'off'
    let dinnerSent = false
    let last: BreakInfo | null = null
    let goodOffered = 0
    const verdicts: Key[] = ['split_v0', 'split_v1', 'split_v2', 'split_v3']
    const data = () => ({ n, p, b, s: best })
    // the card's picture: the two sticks 0.15 s after the crack, still flying apart
    let snap: HTMLCanvasElement | null = null
    // 20 s without touching
    let idle = 0
    const idleArm = () => {
      window.clearTimeout(idle)
      if (!SHOT) idle = window.setTimeout(() => oneLine('split_l12'), 20000)
    }
    idleArm()
    const g = startGame(
      host.current!,
      {
        onReady() {
          if (SHOT === 'card') {
            void import('./card').then(async (m) => {
              const cd = await m.makeCard('split', { snap: g.snapshot(), data: { n: 7, p: 2, b: 2, s: 1 } })
              setCard(cd.url)
              document.body.dataset.ready = '1'
            })
            return
          }
          if (SHOT === 'receipt') show(t('split_receipt_tap'))
          document.body.dataset.ready = '1'
        },
        onFirst() {
          setTouched(true)
        },
        onTouch() {
          idleArm()
        },
        onCrack(info) {
          last = info
          n++
          if (info.out === 0) p++
          if (info.out === 3) b++
          setCounts({ n, p })
          run = info.out === 0 ? run + 1 : 0
          best = Math.max(best, run)
          beheadRun = info.out === 3 ? beheadRun + 1 : 0
          sound.crack(info.out === 0)
          if (colleague === 'asked') {
            colleague = 'done'
            show(t(info.out === 0 ? 'split_colleague_clean' : 'split_colleague_other'), 3600)
            if (!SHOT) track('colleague', { out: info.out })
          } else show(t(verdicts[info.out]))
          if (info.v > 500) oneLine('split_l5')
          if (beheadRun === 3) show(t('split_l6', { n }), 3600)
          if (run === 2) oneLine('split_l10')
          if (DINNER && n === 12) {
            say(t('split_twelve'))
            if (!SHOT && !dinnerSent) {
              dinnerSent = true
              track('dinner', { n: 12 })
            }
          }
          if (n === 10 && colleague === 'off') {
            colleague = 'asked'
            say(t('split_colleague'))
          }
          if (SHOT) return
          act('split')
          if (info.out === 0) act('perfect')
          if (info.out === 3) act('behead')
          track('split', { out: info.out, g: gTenths(info.g), v: vBucket(info.v), fingers: info.fingers, knot: info.knot ? 1 : 0 })
        },
        onApart() {
          if (SHOT || !last) return
          snap = g.snapshot()
          const peak = { snap, data: data() }
          const o = last.out
          // peaks: the first clean pair; a clean pair after a beheaded one; the third beheaded in a row; every tenth pair
          if ((o === 0 && p === 1) || (o === 0 && prevOut === 3) || (o === 3 && beheadRun === 3) || n % 10 === 0) sharePeak('split', peak)
          else peakEvery('split', n, peak)
          prevOut = o
        },
        onLetGo(at) {
          if (!letGo) {
            letGo = true
            show(t('split_l7'))
          }
          if (!SHOT) track('let_go', { at })
        },
        onHairline() {
          sound.hairline()
        },
        onCreak(f) {
          sound.creak(f)
        },
        onSpring() {
          sound.spring()
        },
        onPairIn(_pair, knot) {
          sound.slide()
          if (knot) oneLine('split_l8')
        },
        onSwap(knot) {
          if (knot) oneLine('split_l9')
          if (!SHOT) track('swap', { knot: knot ? 1 : 0 })
        },
        onWhisker() {
          sound.whisker()
          oneLine('split_l11')
          if (!SHOT) track('whisker')
        },
        onReceipt() {
          show(t('split_receipt_tap'), 3200)
        },
        onSleeve() {
          // the empty sleeve: its second tap opens the way to peel (the shared code counts the taps)
          if (!SHOT) offer('split', 'sleeve', () => api.current?.sleeveAt() ?? null)
        },
        onRowed(pair, clean) {
          // a perfect pair in the row: the way to stamp, beside its red tick (an event link; offered again with each
          // clean pair until it has shown, since the caps may say not yet)
          if (!clean || SHOT || goodOffered >= 6) return
          goodOffered++
          offer('split', 'good', () => api.current?.tickOf(pair) ?? null)
        },
      },
      { red: DINNER, receipt: t('split_receipt'), knotFirst: Q.get('knot') === '1' || SHOT === 'knot' },
    )
    api.current = g
    if (DINNER) window.setTimeout(() => say(t('split_mum')), SHOT ? 0 : 700)
    else if (RIVAL !== null && RIVAL >= 1) window.setTimeout(() => say(t('split_rival', { a: RIVAL }), 7000), SHOT ? 0 : 500)
    if (!SHOT) {
      live.data = data
      live.snap = () => snap ?? api.current?.snapshot() ?? null
      const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: object) => number }).requestIdleCallback
      if (ric) ric(() => sound.prewarm(), { timeout: 1500 })
      else window.setTimeout(() => sound.prewarm(), 600)
    }
    // the session, on leaving: once per new count
    let sent = ''
    const onVis = () => {
      if (SHOT || document.visibilityState !== 'hidden' || !n) return
      const key = `${n}|${p}|${b}`
      if (key === sent) return
      sent = key
      track('session_split', { pairs: n, clean: p, beheaded: b })
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.clearTimeout(lineTimer)
      window.clearTimeout(idle)
      document.removeEventListener('visibilitychange', onVis)
      g.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const counter = DINNER ? t('split_count_dinner', { n: Math.min(12, counts.n + 1) }) : t('split_count', counts)
  return (
    <>
      <div ref={host} />
      {UI && !OG && (
        <div className="pointer-events-none fixed left-3 top-3 z-10 select-none">
          <span className={LIGHT_PILL}>{counter}</span>
        </div>
      )}
      {line && UI && !OG && (
        <div key={line.id} style={SHOT ? { animation: 'none' } : { animationDuration: `${line.ms}ms` }} className="split-line pointer-events-none fixed left-3 top-[54px] z-10 max-w-[300px] select-none">
          <span className="inline-block rounded-2xl bg-[#22262B]/88 px-3.5 py-1.5 text-[15px] font-medium leading-snug tracking-wide text-[#F7F6F1] shadow-[0_4px_14px_rgba(0,0,0,.18)]">
            {line.text}
          </span>
        </div>
      )}
      {tag && !OG && <Tag key={tag.id} text={tag.text} ms={tag.ms} className="bottom-[124px]" paper="bg-[#FFFFFF] text-[#22262B] font-medium" />}
      {(!SHOT || Q.has('hint')) && <Hint text={t('hint_split')} hidden={touched} toy="split" />}
      {card && <img src={card} alt="" className="fixed inset-0 z-30 m-auto max-h-full max-w-full bg-[#D8D9D6] object-contain" />}
      {UI && !OG && <MoreMenu current="split" />}
    </>
  )
}
