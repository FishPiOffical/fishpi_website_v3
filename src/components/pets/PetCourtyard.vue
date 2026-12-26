<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { YardObject, YardPose, YardScene } from '@/api/v3-pets'
import { fpConfirm } from '@/composables/useDialog'
import { usePetsStore } from '@/stores/pets'
import { gameScene } from '@/utils/parkGameArt'
import { petAnimationClip, type PetAnimationAction } from './animations'
import PetAnimation from './PetAnimation.vue'

const emit = defineEmits<{ workshop: [] }>()
const pets = usePetsStore()
const decorations = [
  { id: 'reed-boat', name: '芦苇小舟', art: 'boat', spot: '池塘' },
  { id: 'forest-chime', name: '森林风铃', art: 'chime', spot: '窗檐' },
  { id: 'shell-frame', name: '贝壳相框', art: 'frame', spot: '窗台' },
] as const
const poses = [{ id: 'idle', name: '乖乖坐好' }, { id: 'play', name: '玩耍瞬间' }, { id: 'sleep', name: '午睡时分' }] as const
const scenes = [{ id: 'yard', name: '晴日小院' }, { id: 'rain', name: '雨夜窗台' }] as const
const yard = computed(() => pets.state?.courtyard)
const selection = ref<YardObject>('reed-boat')
const decoration = computed(() => decorations.find(item => item.id === selection.value)!)
const owned = (id: YardObject) => !!pets.state?.collections.some(item => item.id === id)
const placed = (id: YardObject) => !!yard.value?.placed.includes(id)
const preview = ref<YardScene | null>(null)
const scene = computed(() => preview.value ?? yard.value?.scene ?? 'yard')
const away = computed(() => !!pets.pet?.activity && pets.pet.activity.kind !== 'rest')
const resting = computed(() => pets.pet?.activity?.kind === 'rest')
const busy = computed(() => pets.loading || pets.busy || pets.offline || !!pets.pending || pets.refreshNeeded)
const mode = ref<'objects' | 'scenes'>('objects')
const message = ref('')
const shore = ref<'left' | 'right' | null>(null)
const interaction = ref<'boat' | 'chime' | null>(null)
const pose = ref<YardPose | null>(null)
const action = computed<PetAnimationAction>(() => resting.value ? 'sleep'
  : interaction.value === 'boat' ? 'explore' : interaction.value === 'chime' ? 'play' : 'idle')
const photo = computed(() => pets.pet && yard.value?.pose ? petAnimationClip(pets.pet.speciesId, yard.value.pose)?.poster : '')
const soundEnabled = ref(false)
const supportsAudio = typeof AudioContext !== 'undefined'
let audio: AudioContext | null = null
let lastTone = -1
let timer: ReturnType<typeof setTimeout> | undefined
let confirmation: AbortController | null = null

function clearInteraction() {
  clearTimeout(timer)
  interaction.value = null
  shore.value = null
}
function releaseAudio() {
  const previous = audio
  audio = null
  lastTone = -1
  if (previous) void previous.close().catch(() => {})
}
watch(soundEnabled, enabled => { if (!enabled) releaseAudio() })
onBeforeUnmount(() => { clearInteraction(); releaseAudio(); confirmation?.abort() })
watch([() => yard.value?.revision, () => pets.pet?.id], () => {
  confirmation?.abort()
  preview.value = null
  pose.value = null
  message.value = ''
  clearInteraction()
})
watch([away, resting], clearInteraction)

function inspect(id: YardObject) {
  mode.value = 'objects'
  preview.value = null
  selection.value = id
  pose.value = null
  message.value = ''
}
function sail(side: 'left' | 'right') {
  inspect('reed-boat')
  clearInteraction()
  interaction.value = 'boat'
  shore.value = side
  message.value = away.value || resting.value ? '小舟划开了一圈涟漪。' : `${pets.pet?.name}沿着池岸追小舟。`
  timer = setTimeout(clearInteraction, 4200)
}
async function soundChime() {
  if (!soundEnabled.value || !supportsAudio) return
  try {
    const context = audio ??= new AudioContext()
    if (context.state === 'suspended') await context.resume()
    const start = context.currentTime
    if (audio !== context || start - lastTone < .3) return
    lastTone = start
    for (const frequency of [880, 1320]) {
      const note = context.createOscillator(), volume = context.createGain()
      note.frequency.value = frequency
      volume.gain.setValueAtTime(.0001, start)
      volume.gain.exponentialRampToValueAtTime(.018, start + .015)
      volume.gain.exponentialRampToValueAtTime(.0001, start + .75)
      note.connect(volume).connect(context.destination)
      note.start(start); note.stop(start + .75)
      note.onended = () => { note.disconnect(); volume.disconnect() }
    }
  } catch { /* 浏览器禁用声音时，风铃仍可摆动。 */ }
}

function ring() {
  inspect('forest-chime')
  clearInteraction()
  void soundChime()
  interaction.value = 'chime'
  message.value = away.value || resting.value ? '窗檐下的风铃轻轻摇晃。' : `${pets.pet?.name}循着铃声抬起了头。`
  timer = setTimeout(clearInteraction, 2200)
}
async function arrange() {
  const id = selection.value, pet = pets.pet, current = yard.value
  if (!pet || !current || busy.value || !owned(id)) return
  const remove = placed(id)
  if (await pets.changeCourtyard({ petId: pet.id, revision: current.revision, action: remove ? 'remove' : 'place', value: id })) {
    message.value = remove ? '已收回藏品。' : `已摆在${decoration.value.spot}。`
  }
}
async function savePose() {
  const pet = pets.pet, current = yard.value, value = pose.value
  if (!pet || !current || !value || busy.value || away.value) return
  if (await pets.changeCourtyard({ petId: pet.id, revision: current.revision, action: 'pose', value })) message.value = '合影已放入相框。'
}
async function useScene() {
  const pet = pets.pet, current = yard.value, value = scene.value
  if (!pet || !current || busy.value || value === current.scene || confirmation) return
  const target = { petId: pet.id, revision: current.revision }
  if (value === 'rain' && !current.rainOwned) {
    const price = current.rainPrice, balance = pets.coins
    if (balance === null || balance < price) return
    const controller = new AbortController()
    confirmation = controller
    try {
      const ok = await fpConfirm({ title: '解锁雨夜窗台', cancelText: '再看看', confirmText: `支付 ${price} 游园币`,
        message: `本次支付 ${price} 游园币，永久解锁并换上雨夜窗台。余额 ${balance} → ${balance - price} 游园币。`, signal: controller.signal })
      if (!ok || controller.signal.aborted) return
      if (await pets.changeCourtyard({ ...target, action: 'buy', value, price })) message.value = '雨夜窗台已解锁并换上。'
    } finally { confirmation = null }
  } else if (await pets.changeCourtyard({ ...target, action: 'scene', value })) message.value = '已换上布景。'
}
</script>

<template>
  <section v-if="yard && pets.pet" class="courtyard">
    <div class="courtyard-scene" :class="{ night: scene === 'rain' }">
      <img class="courtyard-backdrop" :src="gameScene(scene)" alt="" draggable="false">
      <header class="nameplate"><h2>{{ scene === 'rain' ? '雨夜窗台' : '晴日小院' }}</h2>
        <span>{{ preview && preview !== yard.scene ? '布景预览' : away ? pets.pet.name + '外出中' : resting ? pets.pet.name + '在休息' : pets.pet.name + '在家' }}</span></header>
      <div v-if="!away" class="yard-pet" :class="{ following: !resting && interaction === 'boat', near: shore === 'left' }">
        <PetAnimation :species="pets.pet.speciesId" :action="action" :image="petAnimationClip(pets.pet.speciesId, action)?.poster" :alt="pets.pet.name" />
      </div>
      <template v-if="placed('reed-boat')">
        <button class="prop boat" :class="{ across: shore === 'right', near: shore === 'left' }" type="button" aria-label="放芦苇小舟" @click="sail(shore === 'right' ? 'left' : 'right')"><img :src="gameScene('boat')" alt=""></button>
        <button class="pond left" type="button" aria-label="把小舟放到左岸" @click="sail('left')"></button>
        <button class="pond right" type="button" aria-label="把小舟放到右岸" @click="sail('right')"></button>
      </template>
      <button v-if="placed('forest-chime')" class="prop chime" :class="{ ringing: interaction === 'chime' }" type="button" aria-label="摇森林风铃" @click="ring"><img :src="gameScene('chime')" alt=""></button>
      <button v-if="placed('shell-frame')" class="prop frame" type="button" aria-label="查看贝壳相框" @click="inspect('shell-frame')">
        <img :src="gameScene('frame')" alt=""><img v-if="photo" class="framed" :src="photo" :alt="pets.pet.name + '的小像'">
      </button>
      <span class="caption" role="status">{{ message }}</span>
    </div>
    <div class="yard-desk">
      <div class="controls" aria-label="小院布置">
        <button type="button" :aria-pressed="mode === 'objects'" @click="mode = 'objects'; preview = null; message = ''">手作藏品</button>
        <button type="button" :aria-pressed="mode === 'scenes'" @click="mode = 'scenes'; message = ''">小院布景</button>
      </div>
      <template v-if="mode === 'objects'">
        <div class="choices"><button v-for="item in decorations" :key="item.id" type="button" :aria-pressed="selection === item.id" @click="inspect(item.id)">
          <img :src="gameScene(item.art)" alt=""><span>{{ item.name }}</span><small>{{ placed(item.id) ? '已摆放' : owned(item.id) ? '可摆放' : '待制作' }}</small>
        </button></div>
        <div class="detail">
          <h3>{{ decoration.name }}<small>{{ decoration.spot }}</small></h3>
          <p v-if="!owned(selection)">先在手作坊制成这件收藏，就能摆进小院。</p>
          <p v-else-if="selection === 'reed-boat'">点池塘左右两边放船。宠物在家时，会沿着池岸追过去。</p>
          <template v-else-if="selection === 'forest-chime'">
            <p>轻点窗檐下的风铃，看看宠物听见铃声的样子。</p>
            <label v-if="placed(selection) && supportsAudio" class="sound"><input v-model="soundEnabled" type="checkbox">敲击时播放铃声</label>
          </template>
          <template v-else-if="placed(selection)">
            <img v-if="photo" class="snapshot" :src="photo" :alt="pets.pet.name + '保存的小像'">
            <p>{{ away ? '等宠物回来，就能拍一张新照片。' : '挑一个姿态，为它留一张小像。' }}</p>
            <div v-if="!away" class="pose-choices"><button v-for="item in poses" :key="item.id" type="button" :aria-pressed="(pose ?? yard.pose) === item.id" @click="pose = item.id"><img :src="petAnimationClip(pets.pet.speciesId, item.id)?.poster" alt="">{{ item.name }}</button></div>
            <button v-if="pose && pose !== yard.pose && !away" type="button" class="primary" :disabled="busy" @click="savePose">保存小像</button>
          </template>
          <p v-else>摆上相框，就能保存这只宠物的小像。</p>
          <button v-if="owned(selection)" type="button" :class="placed(selection) ? 'minor' : 'primary'" :disabled="busy" @click="arrange">{{ placed(selection) ? '收回藏品' : '摆到' + decoration.spot }}</button>
          <button v-else type="button" class="minor" @click="emit('workshop')">去手作坊 →</button>
        </div>
      </template>
      <template v-else>
        <div class="scene-choices"><button v-for="item in scenes" :key="item.id" type="button" :aria-pressed="scene === item.id" @click="preview = item.id; message = ''">
          <img :src="gameScene(item.id)" alt=""><span>{{ item.name }}</span><small>{{ yard.scene === item.id ? '使用中' : item.id === 'yard' || yard.rainOwned ? '已拥有' : yard.rainPrice + ' 游园币' }}</small>
        </button></div>
        <div class="detail"><h3>{{ scene === 'rain' ? '雨夜窗台' : '晴日小院' }}</h3>
          <p v-if="scene === 'rain' && !yard.rainOwned">永久布景 · 钱包余额 {{ pets.coins }} 游园币</p>
          <button v-if="scene !== yard.scene" type="button" class="primary" :disabled="busy || (scene === 'rain' && !yard.rainOwned && (pets.coins ?? 0) < yard.rainPrice)" @click="useScene">{{ scene === 'rain' && !yard.rainOwned ? '解锁雨夜窗台 · ' + yard.rainPrice + ' 游园币' : '换上布景' }}</button>
          <p v-else>正在使用这套布景。</p>
        </div>
      </template>
    </div>
  </section>
</template>

<style scoped>
.courtyard {
  display: grid;
  grid-template-columns: minmax(0,1.7fr) minmax(250px,.85fr);
  overflow: hidden;
  border: 1px solid var(--fp-border);
  border-radius: 14px;
  background: var(--fp-card);
  color: var(--fp-text);
}

.courtyard-scene {
  aspect-ratio: 3/2;
  position: relative;
  align-self: start;
  isolation: isolate;
  overflow: hidden;
  background: #e5dfc4;
}

.courtyard-backdrop {
  position: absolute;
  inset: 0;
  z-index: -1;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.nameplate {
  position: absolute;
  z-index: 2;
  left: 3%;
  top: 4%;
  padding: 8px 13px;
  background: #fffae9eb;
  border-left: 3px solid #a87540;
  border-radius: 0 5px 5px 0;
  color: #473a28;
  pointer-events: none;
}

.nameplate h2 {
  font: 600 clamp(17px,2vw,24px)/1.3 Georgia,serif;
  margin: 0;
}

.nameplate span {
  font-size: 12px;
}

.yard-pet {
  position: absolute;
  left: 51%;
  bottom: 18%;
  width: 21%;
  transform: translateX(-50%);
  transition: left 2s ease;
  pointer-events: none;
}

.yard-pet.following {
  left: 35%;
}

.yard-pet.following.near {
  left: 24%;
}

.yard-pet :deep(.pet-animation) {
  display: block;
  width: 100%;
  height: auto;
}

.prop,.pond {
  position: absolute;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.prop {
  z-index: 2;
}

.prop img {
  display: block;
  width: 100%;
  height: auto;
}

.prop:hover img:first-child {
  filter: drop-shadow(0 0 4px #f8e8a7);
}

.boat {
  width: 14%;
  left: 17%;
  bottom: 13%;
  transform: translateX(-50%);
  transition: left 2s ease;
}

.boat.near {
  left: 9%;
}

.boat.across {
  left: 27%;
}

.pond {
  width: 14%;
  height: 22%;
  bottom: 4%;
  border-radius: 50%;
  z-index: 1;
}

.pond:hover,.pond:focus-visible {
  box-shadow: inset 0 -3px #f0ffe797;
}

.pond.left {
  left: 0;
}

.pond.right {
  left: 18%;
}

.chime {
  width: 14%;
  left: 75%;
  top: 16%;
  transform: translateX(-50%);
  transform-origin: 50% 2%;
}

.chime.ringing {
  animation: sway .8s ease-in-out 2;
}

@keyframes sway {
  25% {
    transform: translateX(-50%) rotate(12deg);
  }
  75% {
    transform: translateX(-50%) rotate(-9deg);
  }
}

.frame {
  width: 12%;
  left: 81%;
  bottom: 36%;
}

.frame .framed {
  position: absolute;
  left: 21%;
  bottom: 34%;
  width: 56%;
  height: 36%;
  object-fit: contain;
}

.caption:not(:empty) {
  position: absolute;
  bottom: 3%;
  left: 50%;
  transform: translateX(-50%);
  max-width: 84%;
  padding: 5px 12px;
  border-radius: 15px;
  background: #fffae9ee;
  color: #443d2f;
  font-size: 13px;
  text-align: center;
  pointer-events: none;
  z-index: 3;
}

.yard-desk {
  padding: clamp(14px,2vw,24px);
  align-self: start;
}

.controls,.choices,.scene-choices,.pose-choices {
  display: flex;
  gap: 6px;
}

.yard-desk button {
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.controls {
  margin-bottom: 18px;
  border-bottom: 1px solid var(--fp-border);
  gap: 16px;
}

.controls button {
  padding: 4px 0 8px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
}

.controls [aria-pressed=true] {
  color: var(--fp-primary);
  border-color: var(--fp-primary);
  font-weight: 650;
}

.choices button,.scene-choices button,.pose-choices button {
  flex: 1;
  min-width: 0;
  display: grid;
  justify-items: center;
  align-content: start;
  gap: 4px;
  padding: 7px 3px;
  border: 1px solid var(--fp-border);
  border-radius: 8px;
  background: var(--fp-card);
  font-size: 13px;
}

.choices [aria-pressed=true],.scene-choices [aria-pressed=true],.pose-choices [aria-pressed=true] {
  border-color: var(--fp-primary);
  background: var(--fp-primary-soft);
}

.choices img,.pose-choices img {
  width: 100%;
  height: clamp(42px,5.5vw,70px);
  object-fit: contain;
}

.scene-choices img {
  width: 100%;
  aspect-ratio: 3/2;
  object-fit: cover;
  border-radius: 4px;
}

.scene-choices button {
  padding: 5px;
}

.yard-desk small {
  font-size: 12px;
  color: var(--fp-muted);
}

.detail {
  margin-top: 19px;
}

.detail h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 18px;
}

.detail small {
  font-weight: 400;
}

.detail p {
  margin: 7px 0 12px;
  color: var(--fp-muted);
  font-size: 14px;
  line-height: 1.55;
}

.detail .primary,.detail .minor {
  padding: 7px 12px;
  border-radius: 7px;
  margin: 6px 6px 0 0;
  font-size: 14px;
}

.detail .primary {
  background: var(--fp-primary);
  color: #fff;
  border: 1px solid transparent;
}

.detail .minor {
  background: var(--fp-card);
  border: 1px solid var(--fp-border);
}

.detail button:disabled {
  opacity: .55;
  cursor: default;
}

.sound {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}

.snapshot {
  float: right;
  max-width: 70px;
  height: 64px;
  object-fit: contain;
}

.pose-choices {
  clear: both;
}

.pose-choices img {
  height: 36px;
}

.courtyard button:focus-visible {
  outline: 2px solid var(--fp-primary);
  outline-offset: 2px;
}

@media(max-width:760px) {
  .courtyard {
    grid-template-columns: 1fr;
  }
  .courtyard-scene {
    width: 100%;
  }
  .yard-desk {
    width: 100%;
    box-sizing: border-box;
  }
  .choices img {
    height: 46px;
  }
}

@media(prefers-reduced-motion:reduce) {
  .chime.ringing {
    animation: none;
  }
  .yard-pet,.boat {
    transition: none;
  }
}
</style>
