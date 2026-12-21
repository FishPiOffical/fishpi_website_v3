import { onBeforeUnmount, ref } from 'vue'
import type { ValleyRoute } from '@/api/v3-town'

const melodies = {
  foot: [659.25, 880, 987.77, 1318.51],
  pet: [783.99, 587.33, 783.99, 1174.66, 783.99],
  cart: [523.25, 392, 523.25, 659.25, 392],
}

/** 只响应手动敲击，切出页面立即停声。 */
export function useWindChime() {
  const ringing = ref(false)
  const silent = ref(false)
  let audio: AudioContext | undefined
  let timeout: ReturnType<typeof setTimeout>
  function release() {
    clearTimeout(timeout)
    const previous = audio
    audio = undefined
    ringing.value = false
    if (previous) void previous.close().catch(() => {})
  }
  function leave() { if (document.hidden) release() }
  async function play(tune: ValleyRoute) {
    if (ringing.value || document.hidden) return
    ringing.value = true
    silent.value = false
    document.addEventListener('visibilitychange', leave)
    timeout = setTimeout(() => { ringing.value = false }, 1800)
    try {
      const context = audio ??= new AudioContext()
      if (context.state !== 'running') await context.resume()
      if (audio !== context || !ringing.value) return
      melodies[tune].forEach((frequency, i) => {
        const at = context.currentTime + i * (tune === 'cart' ? .18 : .24)
        for (const harmonic of [1, 2.015]) {
          const node = context.createOscillator(), envelope = context.createGain()
          node.frequency.value = frequency * harmonic
          const level = (harmonic === 1 ? .064 : .015) * Math.pow(.9, i)
          const end = at + (tune === 'cart' ? .46 : 1.34) / harmonic
          envelope.gain.setValueAtTime(0, at)
          envelope.gain.linearRampToValueAtTime(level, at + .009)
          envelope.gain.exponentialRampToValueAtTime(.0001, end)
          node.connect(envelope).connect(context.destination)
          node.start(at)
          node.stop(end + .01)
        }
      })
    } catch {
      silent.value = true
    }
  }
  onBeforeUnmount(() => {
    release()
    document.removeEventListener('visibilitychange', leave)
  })
  return { ringing, silent, play, release }
}
