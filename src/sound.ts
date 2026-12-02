// Clean Break's sound (spec section 6), synthesised with the shared AudioEngine. Starting recipes: nobody has listened to
// them on a phone yet. Dry wood and paper. The crack is the toy: the creak stops at 0.97 of the break pull, so there are
// about 60 ms of silence before it.
import { audio } from './engine/AudioEngine'
import { haptic } from './engine/juice'

/** silent while hidden, and in the scripted stills */
const STILL = new URLSearchParams(location.search).has('shot')
const quiet = () => STILL || document.hidden

export const sound = {
  unlock() {
    if (!STILL) audio.unlock()
  },
  prewarm() {
    if (!STILL) audio.prewarm()
  },
  /** one creak burst: 8 ms of noise band-passed from 700 Hz up to 1.6 kHz as the strain grows (f 0 to 1) */
  creak(f: number) {
    if (quiet()) return
    audio.noise({ dur: 0.008, gain: 0.03, filter: 'bandpass', freq: 700 + 900 * f, q: 6 })
  },
  /** a hairline: a 5 ms click at 3 kHz */
  hairline() {
    if (quiet()) return
    audio.noise({ dur: 0.005, gain: 0.05, filter: 'bandpass', freq: 3000, q: 4 })
    haptic(3)
  },
  /** the crack. clean: a full-band click and a bright body; otherwise a lower body and 90 ms of tearing */
  crack(clean: boolean) {
    if (quiet()) return
    audio.noise({ dur: 0.003, gain: 0.5, filter: 'highpass', freq: 200 })
    if (clean) {
      audio.tone({ freq: 1900, dur: 0.07, gain: 0.12, type: 'sine' })
      audio.tone({ freq: 2900, dur: 0.07, gain: 0.12, type: 'sine' })
      haptic(14)
    } else {
      audio.tone({ freq: 1100, dur: 0.07, gain: 0.12, type: 'sine' })
      audio.tone({ freq: 1700, dur: 0.07, gain: 0.1, type: 'sine' })
      audio.noise({ dur: 0.09, gain: 0.12, filter: 'bandpass', freq: 2200, q: 1.5, delay: 0.004 })
      haptic([8, 30, 8])
    }
  },
  /** let go before the break: a 40 ms wooden tock at 500 Hz */
  spring() {
    if (quiet()) return
    audio.tone({ freq: 500, freqEnd: 420, dur: 0.04, gain: 0.14, type: 'triangle' })
  },
  /** the whisker plucked: a 6 ms tick at 4 kHz */
  whisker() {
    if (quiet()) return
    audio.noise({ dur: 0.006, gain: 0.05, filter: 'bandpass', freq: 4000, q: 5 })
  },
  /** a pair slides out of its sleeve: 80 ms of paper, low-passed at 1.2 kHz */
  slide() {
    if (quiet()) return
    audio.noise({ dur: 0.08, gain: 0.02, filter: 'lowpass', freq: 1200, attack: 0.02 })
  },
}
