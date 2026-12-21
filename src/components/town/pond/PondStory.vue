<script setup lang="ts">
import { computed, ref, watch, watchEffect } from 'vue'
import { colors, spots, type LampColor, type Pond } from '@/api/v3-town-pond'
import { useTownPond } from '@/stores/townPond'
import { parkingCarArt } from '@/utils/parkingPaint'
import PetIcon from '@/components/pets/PetIcon.vue'
import { remaining } from '@/components/farm/farm'
import { day, lamps, places, type PondTab } from './pond'
import PondArt from './PondArt.vue'

const props = defineProps<{ state: Pond; now: number; start: boolean }>()
const emit = defineEmits<{ open: [tab: PondTab]; preview: [color?: LampColor] }>()
const game = useTownPond()
const chosen = ref<LampColor>('moon')
const car = ref('')
const repeat = ref(props.start)
const last = computed(() => [...props.state.lamps].sort((a, b) => b.at - a.at)[0])
const draft = computed(() => props.state.draft)
const ready = computed(() => !!draft.value && draft.value.readyAt <= props.now)
const gather = computed(() => props.state.spots.length < spots.length)
const fold = computed(() => !gather.value && !draft.value && (!last.value || repeat.value))
const offer = computed(() => draft.value?.offer)
const pending = computed(() => offer.value?.active && offer.value.expiresAt > props.now ? offer.value : null)
watch(() => props.state.car?.id, () => { car.value = '' })
watch(() => props.start, value => { repeat.value = value })
watch(draft, (next, old) => { if (old && !next) repeat.value = false })
watchEffect(() => emit('preview', fold.value ? chosen.value : undefined))

function bringHome() {
  void game.submit('home', {}, pending.value ? {
    title: '收回并放灯', message: '好友还没接灯。收回后邀请就会失效，灯船会留在你的池塘。',
  } : undefined)
}
</script>

<template>
  <template v-if="gather">
    <div class="town-col pond-heading">
      <span class="town-kicker">第二章　·　渡口捎来的信</span>
      <h2>池塘来信</h2>
    </div>
    <div class="letter">
      <PondArt name="letter" />
      <p>见信安。</p>
      <p>昨晚收摊时，有只小船在桥下兜了好几个圈。天黑了，它怕是找不到回家的路。</p>
      <p>你愿意做一盏灯，照它过桥吗？</p>
      <p>摆渡人阿禾<span>渡</span></p>
    </div>
    <div class="town-row town-line">
      <strong>沿岸拾芦苇</strong><small aria-live="polite">已拾 {{ state.spots.length }} / 3</small>
    </div>
    <div class="town-picks reed-list">
      <button v-for="spot in spots" :key="spot" type="button" :disabled="game.blocked || state.spots.includes(spot)"
        :class="{ done: state.spots.includes(spot) }" @click="game.submit('gather', { spot })">
        <PetIcon v-if="state.spots.includes(spot)" name="check" />
        <PondArt name="reeds" />{{ places[spot] }}{{ state.spots.includes(spot) ? '已拾' : '拾取' }}
      </button>
    </div>
    <template v-if="state.pattern">
      <button class="town-cta" type="button" :disabled="game.blocked" @click="game.submit('gather', { spot: 'pattern' })">
        照着家里的芦苇描样
      </button>
      <small>已有芦苇或芦苇小舟，可直接描好三根灯骨，原物品保留。</small>
    </template>
    <small v-else>点水面或信里的三处芦苇，采齐就能做灯。灯骨以后还能用。</small>
  </template>
  <template v-else-if="fold">
    <div class="town-col pond-heading">
      <span class="town-kicker">第二章　·　手作台</span>
      <h2>给灯纸染个颜色</h2>
      <p>青竹谷的月色，或是山尖最后一缕晚霞？选一盏，看看水里的倒影。</p>
    </div>
    <div class="pond-options dye" aria-label="选择灯色" role="group">
      <button v-for="c in colors" :key="c" class="town-secondary" type="button"
        :aria-pressed="chosen === c" @click="chosen = c">
        <PondArt :name="c" />{{ lamps[c] }}<PetIcon v-if="chosen === c" name="check" />
      </button>
    </div>
    <div class="town-col town-line">
      <strong>带回一张纪念页</strong>
      <button type="button" class="town-secondary journey" :aria-pressed="!car" @click="car = ''">
        <PetIcon name="outing" />沿溪步行<small>手写路牌</small>
      </button>
      <button v-if="state.car" type="button" class="town-secondary journey" :aria-pressed="!!car" @click="car = state.car.id">
        <img :src="parkingCarArt(state.car.id, state.car.paint)" alt="" />搭驿车<small>{{ state.car.name }}合影</small>
      </button>
      <small v-else>车库有空闲车辆时，还可以带回一张驿车合影。</small>
    </div>
    <div class="town-col pond-foot">
      <small>晾晒用时 {{ remaining(state.dryMs) }}，离开也会晾干。</small>
      <button type="button" class="town-cta" :disabled="game.blocked" @click="game.submit('fold', { color: chosen, car })">
        做一盏{{ lamps[chosen] }}
      </button>
      <button v-if="last" type="button" class="town-secondary" @click="repeat = false">暂时不做</button>
    </div>
  </template>
  <template v-else-if="draft">
    <div class="town-col pond-heading">
      <span class="town-kicker">第二章　·　{{ lamps[draft.color] }}</span>
      <h2>{{ !ready ? '等一阵山风' : pending ? '等好友回信' : '把灯放到哪里？' }}</h2>
    </div>
    <figure class="pond-snapshot">
      <PondArt :name="draft.color" />
      <figcaption>{{ draft.carName || '沿溪步行' }}</figcaption>
    </figure>
    <template v-if="!ready">
      <div class="town-row"><strong>晾晒灯纸</strong><span>{{ remaining(draft.readyAt - now) }}</span></div>
      <progress max="1" :value="Math.max(0, 1 - (draft.readyAt - now) / state.dryMs)">晾晒进度</progress>
      <p>等灯纸干了，再放进水里。可以先去看看渡口，随时回来点灯。</p>
      <button type="button" class="town-secondary" @click="emit('open', 'ferry')">看看大家修的渡口</button>
    </template>
    <template v-else>
      <p v-if="pending">灯笺已经送到{{ pending.name }}的池塘。还有 {{ remaining(pending.expiresAt - now) }}，随时可以收回。</p>
      <p v-else-if="offer">邀请已失效。你的灯还在这里，可以直接放回家。</p>
      <p v-else-if="draft.returned">好友婉拒了这盏灯。灯船已经回到你手里。</p>
      <p v-else>把灯留在池塘，或给好友的摊位送去一份祝福。好友应邀后，你的灯船也会回家，两人各得一张纪念页。</p>
      <div class="town-col pond-foot">
        <button v-if="pending" type="button" class="town-secondary" :disabled="game.blocked" @click="game.reload()">看看回信</button>
        <button type="button" class="town-cta" :disabled="game.blocked" @click="bringHome">
          {{ pending ? '收回并放在自家池塘' : '放在自家池塘' }}
        </button>
        <button v-if="offer" type="button" class="town-secondary" :disabled="game.blocked" @click="game.submit('withdraw')">收回灯笺，重新选择</button>
        <button v-else type="button" class="town-secondary" @click="emit('open', 'friends')">去好友家送灯</button>
      </div>
    </template>
  </template>
  <template v-else-if="last">
    <div class="town-col pond-heading">
      <span class="town-kicker">第二章　·　回信</span>
      <h2>小船认得回家的路了</h2>
    </div>
    <figure class="pond-snapshot">
      <PondArt :name="last.color" />
      <figcaption>{{ day(last.at) }} · {{ lamps[last.color] }}</figcaption>
    </figure>
    <p>阿禾托人捎来口信。昨晚最后一条渡船也平安靠了岸，船上的孩子说，水里多了一颗星星。</p>
    <button type="button" class="town-row ferry-note town-line" @click="emit('open', 'ferry')">
      <PetIcon name="check" />{{ state.ferry.contributed ? '本周已为渡口添了一盏灯' : '本周可以再为渡口点灯' }}<PetIcon name="chevron" />
    </button>
    <div class="town-col pond-foot">
      <button type="button" class="town-cta" @click="emit('open', 'album')">布置灯船与纪念页</button>
      <button type="button" class="town-secondary" @click="repeat = true; chosen = last.color === 'moon' ? 'sun' : 'moon'">再做一盏灯</button>
    </div>
  </template>
</template>

<style scoped>
.letter {
  position: relative; padding: 5px 2px 0; font: 600 16px/2 var(--town-title);
  background: repeating-linear-gradient(transparent 0 31px, #ad936426 31px 32px) 0 5px;
}
.letter .pond-art { width: 75px; float: right; rotate: 8deg; }
.pond-book .letter p { line-height: 32px; color: var(--town-ink); }
.letter p:last-child { text-align: right; font-size: 14px; margin-top: 13px; }
.letter p span {
  display: inline-block; rotate: 7deg; color: var(--pond-red); border: 3px double; border-radius: 6px;
  margin-left: 10px; line-height: 1; font-size: 17px; padding: 3px;
}
.reed-list .pond-art { width: 51px; }
.reed-list .done { color: var(--town-green); background: var(--town-tint); }
.dye button { flex-direction: column; position: relative; }
.dye .pond-art { width: min(100%, 96px); }
.dye svg { position: absolute; top: 8px; right: 7px; }
.journey { justify-content: start; }
.journey small { margin-left: auto; }
.journey img { width: 34px; }
progress { width: 100%; height: 12px; accent-color: var(--town-green); }
.ferry-note { font-weight: 600; color: var(--town-green); justify-content: start; }
.ferry-note svg:last-child { margin-left: auto; }
</style>
