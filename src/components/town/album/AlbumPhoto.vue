<script setup lang="ts">
import { townImage } from '@/utils/townImageUrls'
import { computed } from 'vue'
import { snowSeats, type Arrangement } from '@/api/v3-town-album'
import { dateLabel, messages, paper, photo, seats, sealPic, spriteStyle, stampName, type Chapter } from './pages'

const props = defineProps<{ page: Chapter; layout: Arrangement; movable: boolean }>()
const emit = defineEmits<{ move: [seat: Arrangement['seat']] }>()
const snowSources = `${townImage('town/album/postcard.webp')} 344w, ${townImage('town/album/snow-preview.webp')} 660w`
const frame = computed(() => photo(props.layout, props.page))
const scene = computed(() => props.page === 'seal' ? 'winter' : props.page)
const caption = computed(() => scene.value === 'winter' ? messages[props.layout.note] : frame.value?.line)

let startX = 0
function point(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement
  if (e.type === 'pointerdown') {
    if (e.button !== 0 || !e.isPrimary) return
    startX = e.clientX
    el.setPointerCapture(e.pointerId)
    return
  }
  // 竖向滑动页面时浏览器会取消触点，不要把一次滚动误认为移动雪伙伴。
  if (!el.hasPointerCapture(e.pointerId) || (e.type === 'pointermove' && Math.abs(e.clientX - startX) < 8)) return
  const rect = el.getBoundingClientRect()
  const x = (e.clientX - rect.left) / rect.width
  emit('move', x < 0.445 ? 'pond' : x < 0.585 ? 'yard' : 'window')
}
function step(delta: number) {
  emit('move', snowSeats[(snowSeats.indexOf(props.layout.seat) + delta + 3) % 3])
}
</script>

<template>
  <div class="album-photo" :key="scene">
    <div class="print">
      <div v-if="frame" class="picture" :class="scene" role="img" :aria-label="frame.title + (scene === 'winter' ? '在' + seats[layout.seat] : '')">
        <img v-if="scene === 'winter'" :src="townImage('town/album/snow-preview.webp')" width="660" height="440"
          :srcset="snowSources"
          sizes="(max-width: 720px) min(83vw, 39svh, 390px), 450px" alt="" draggable="false">
        <img v-else :src="frame.image.src" width="660" height="440" alt="" draggable="false">
        <i v-for="(item, index) in frame.layers" :key="item.image.src" class="piece" :class="{ visitor: index === 1 }"
          :style="{ ...spriteStyle(item.image), left: item.x * 100 + '%', top: item.y * 100 + '%',
            width: item.width * 100 + '%', height: item.height * 100 + '%' }"></i>
        <span v-if="scene === 'winter'" class="snow" aria-hidden="true"></span>
      </div>
      <div v-else-if="scene !== 'winter'" class="picture blank">
        <img :src="townImage('town/walk/' + scene + '-day.webp')" width="1536" height="1024" alt="" draggable="false">
        <span>{{ paper[scene].title }}<small>这页暂时留白</small></span>
      </div>
      <button v-if="movable" class="move-here" type="button" aria-label="移动雪伙伴，可用左右方向键"
        @pointerdown="point" @pointermove="point" @pointerup="point" @click="!$event.detail && step(1)"
        @keydown.left.stop.prevent="step(-1)" @keydown.right.stop.prevent="step(1)"></button>
      <span v-if="layout.stamp && scene === 'winter'" class="imprint" :style="spriteStyle(sealPic(layout.stamp))"
        role="img" :aria-label="stampName(layout.stamp) + '印章'"></span>
    </div>
    <div class="caption" aria-live="polite">
      <strong v-if="frame && scene !== 'winter'">{{ frame.title }}<time v-if="frame.day">{{ dateLabel(frame.day) }}</time></strong>
      <p v-if="caption">{{ caption }}</p>
      <p v-else>留给下次来小镇的你。</p>
    </div>
  </div>
</template>

<style scoped>
.album-photo { width: 100%; text-align: center; }
.print {
  position: relative; background: #fffff7; rotate: -2.2deg; padding: 2.2% 2.2% 4%;
  box-shadow: 0 0 1px 1px #67400d25, 0 4px 6px #4c361e26, 0 10px 17px -6px #733a0640;
}
.print::before, .print::after {
  content: ''; position: absolute; z-index: 1; height: 8%; width: 28%; top: 2%; left: -8%;
  background: repeating-linear-gradient(90deg, #ffe5a24a 0 4px, transparent 4px 8px), #ead4a8ca;
  rotate: -34deg; pointer-events: none; box-shadow: 0 1px 1px #41280414;
  clip-path: polygon(0 0, 100% 0, 99% 26%,100% 51%,99% 74%,100% 100%,0 100%,1% 76%,0 56%,1% 30%);
}
.print::after { left: auto; right: -8%; top: auto; bottom: 5%; rotate: -36deg; }
.picture { position: relative; aspect-ratio: 3 / 2; overflow: hidden; }
.picture img { display: block; width: 100%; height: 100%; object-fit: cover; }
.piece { position: absolute; transform: translate(-50%,-100%); filter: drop-shadow(1px 3px 2px #1d101554); }
.winter .piece { transition: left .35s ease, top .35s ease; filter: drop-shadow(3px 4px 2px #13296957); }
.winter .piece::before, .summer .piece::before {
  content: ''; position: absolute; z-index: -1; inset: 90% 0 -5%; border-radius: 50%; background: radial-gradient(ellipse,#35478077,transparent 68%);
}
.visitor { clip-path: inset(0 3% 0 3%); }
.move-here { position: absolute; inset: 2.2% 2.2% 4%; width: 95.6%; cursor: grab; touch-action: pan-y; }
.move-here:active { cursor: grabbing; }
.snow, .snow::after {
  position: absolute; content: ''; inset: 0; pointer-events: none;
  background: radial-gradient(circle at 21% 23%, #fff 1px, transparent 2px) 0 0 / 93px 91px,
    radial-gradient(circle at 70% 60%, #fffe 1px, transparent 2.3px) 0 0 / 133px 124px;
  opacity: .8;
}
.snow::after { background-size: 71px 61px, 113px 115px; opacity: .58; }
.blank { display: grid; place-items: center; background: #f3ead3; }
.blank img { position: absolute; inset: 0; opacity: .3; filter: sepia(.8); }
.blank span {
  z-index: 1; background: #fffcf1dc; border: 3px double #9c835b66; padding: 11px 26px;
  font: 800 22px/1.5 var(--town-title);
}
.blank small { display: block; font: 500 13px/1.6 sans-serif; color: var(--ink-soft); margin-top: 3px; }
.imprint {
  display: block; position: absolute; bottom: -7%; right: 3%; width: 18%; aspect-ratio: 1; z-index: 2; rotate: 11deg;
  opacity: .89; pointer-events: none; border-radius: 50%; background-color: #fff5df;
}
.caption { margin: clamp(22px, 2.5vw, 32px) auto 0; line-height: 1.7; min-height: 40px; }
.caption strong { font: 800 18px/1.3 var(--town-title); color: var(--deep); }
.caption time { margin-left: 12px; font: 500 13px/1.6 sans-serif; color: var(--ink-soft); }
.caption p { font: 600 clamp(15px, 1.2vw, 18px)/1.7 var(--town-title); letter-spacing: .025em; }
.caption strong + p { font-size: 14px; margin-top: 6px; }
@media (prefers-reduced-motion: no-preference) {
  .album-photo { animation: unfold .35s ease-out; transform-origin: right center; }
  .snow { animation: snowing 4.9s linear; }
  .snow::after { animation: flurry 4.2s linear; }
  .summer .piece { animation: rock 4s ease-in-out; }
}
@media (prefers-reduced-motion: reduce) {
  .winter .piece { transition: none; }
}
@keyframes snowing { to { background-position: 0 91px, -133px 124px; } }
@keyframes flurry { to { background-position: -71px 61px, 0 115px; } }
@keyframes rock { 50% { transform: translate(-52%, -97%) rotate(4deg); } }
@keyframes unfold { from { opacity: .4; transform: perspective(720px) rotateY(-12deg); } }
@media (max-width: 720px) {
  .album-photo { display: grid; justify-items: center; }
  .print { width: min(93%, 39svh, 390px); rotate: -1deg; padding: 5px 5px 9px; }
  .caption { margin: 13px 0 0; min-height: 0; }
  .caption :is(p, strong) { font-size: 15px; }
  .caption strong + p { margin-top: 0; font-size: 13px; }
  .imprint { width: 17%; bottom: -3%; }
}
</style>
