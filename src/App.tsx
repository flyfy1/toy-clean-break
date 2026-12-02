// Clean Break / 掰筷子 (split.integ.life): a pair of disposable chopsticks on an office desk at lunch. Take the two tips
// and pull them apart; the wood bows and creaks, then gives with one crack. Hold low and pull slowly and it splits
// clean; otherwise one fat stick and one thin one, or one that leaves with the other's head.
import { useEffect, useRef, useState } from 'react'
import { MoreMenu } from './components/MoreMenu'
import { Hint } from './components/Hint'
import { Tag } from './components/Tag'
import { applyMeta, t, type Key } from './i18n'
import { type GameApi, startGame } from './game'

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')
const OG = SHOT === 'og'
/** shots that show the interface */
const UI = !SHOT || ['head', 'strain', 'clean', 'crooked', 'beheaded', 'split', 'knot', 'row', 'receipt', 'dinner'].includes(SHOT)
/** ?date= overrides the device's date */
const today = () => {
  const q = Q.get('date')
  if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return q
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** 除夕 to 初七: 5 to 12 February 2027 */
const DINNER = today() >= '2027-02-05' && today() <= '2027-02-12'

type Line = { text: string; id: number; ms: number }

/** light pills on the pale desk (split joins LIGHT_TOYS in the shared MoreMenu at launch; until then styled here) */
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
    let n = 0
    let p = 0
    let beheadRun = 0
    let cleanRun = 0
    let letGo = false
    let colleague: 'off' | 'asked' | 'done' = 'off'
    const verdicts: Key[] = ['split_v0', 'split_v1', 'split_v2', 'split_v3']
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
        onTouch() {},
        onCrack(info) {
          n++
          if (info.out === 0) p++
          setCounts({ n, p })
          cleanRun = info.out === 0 ? cleanRun + 1 : 0
          beheadRun = info.out === 3 ? beheadRun + 1 : 0
          if (colleague === 'asked') {
            colleague = 'done'
            show(t(info.out === 0 ? 'split_colleague_clean' : 'split_colleague_other'), 3600)
          } else show(t(verdicts[info.out]))
          if (info.v > 500) oneLine('split_l5')
          if (beheadRun === 3) show(t('split_l6', { n }), 3600)
          if (cleanRun === 2) oneLine('split_l10')
          if (DINNER && n === 12) say(t('split_twelve'))
          if (n === 10 && colleague === 'off') {
            colleague = 'asked'
            say(t('split_colleague'))
          }
        },
        onApart() {},
        onLetGo() {
          if (!letGo) {
            letGo = true
            show(t('split_l7'))
          }
        },
        onHairline() {},
        onCreak() {},
        onSpring() {},
        onPairIn(_pair, knot) {
          if (knot) oneLine('split_l8')
        },
        onSwap(knot) {
          if (knot) oneLine('split_l9')
        },
        onWhisker() {
          oneLine('split_l11')
        },
        onReceipt() {
          show(t('split_receipt_tap'), 3200)
        },
        onSleeve() {},
        onRowed() {},
      },
      { red: DINNER, receipt: t('split_receipt'), knotFirst: Q.get('knot') === '1' || SHOT === 'knot' },
    )
    api.current = g
    if (DINNER) window.setTimeout(() => say(t('split_mum')), SHOT ? 0 : 700)
    return () => {
      window.clearTimeout(lineTimer)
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
