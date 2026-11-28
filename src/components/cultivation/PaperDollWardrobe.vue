<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import type { CultivationCatalog, CultivationFace, CultivationInput, CultivationPaperDoll, CultivationState } from '@/api/v3-cultivation'
import CultivationAvatar from './CultivationAvatar.vue'
import { avatarDirections } from './qAvatar'
import { dyeColor } from './itemArt'
import { defaultHairColor, defaultIrisColor } from './faceColors'
import { defaultCultivationFace, faceColorSwatches, faceNames, paperDollDescription, playerLookFromGear, supportsFaceOption, type FaceFeature } from './paperDoll'

const props = defineProps<{ catalog: CultivationCatalog; gear: CultivationState['gear']; locked: boolean }>()
const emit = defineEmits<{ command: [input: CultivationInput] }>()

const pieces = [
  { key: 'robe', name: '素色道袍', slot: '衣装', unlock: '' },
  { key: 'hat', name: '斗笠', slot: '头饰', unlock: 'fisher' },
  { key: 'basket', name: '鱼篓', slot: '背饰', unlock: 'fisher' },
  { key: 'sword', name: '潮生剑', slot: '佩剑', unlock: 'tide-sword' },
] as const
const features = [
  { key: 'shape', name: '脸型', options: faceNames.shape },
  { key: 'skin', name: '肤色', options: faceNames.skin },
  { key: 'hair', name: '发型', options: faceNames.hair },
  { key: 'eyes', name: '眼神', options: faceNames.eyes },
] as const
const id = useId()
const editorOpen = ref(true)
const activeFeature = ref<FaceFeature>('hair')
const saved = computed(() => props.gear.paperDoll)
const current = computed(() => playerLookFromGear(props.gear))
const facing = ref(avatarDirections.indexOf('sw'))
const walking = ref(false)
const compass = ['南', '东南', '东', '东北', '北', '西北', '西', '西南']
function turn(step: number) {
  facing.value = (facing.value + step + avatarDirections.length) % avatarDirections.length
}
const draft = ref<CultivationPaperDoll | null>(null)
const look = computed(() => draft.value ?? current.value)
const face = computed(() => look.value.face ?? defaultCultivationFace)
const currentFace = computed(() => current.value.face ?? defaultCultivationFace)
const colorsChanged = computed(() => face.value.hairColor !== currentFace.value.hairColor || face.value.irisColor !== currentFace.value.irisColor)
const changed = computed(() => pieces.some(({ key }) => look.value[key] !== current.value[key])
  || features.some(({ key }) => face.value[key] !== currentFace.value[key]) || colorsChanged.value)
const colorEditor = computed(() => {
  if (activeFeature.value === 'hair') return { key: 'hairColor', label: '发色', natural: defaultHairColor(face.value.hair) } as const
  if (activeFeature.value === 'eyes') return { key: 'irisColor', label: '瞳色', natural: defaultIrisColor(face.value.eyes) } as const
  return null
})
const shade = computed(() => dyeColor(props.catalog, props.gear.equipped.dye))
const owns = (item: string) => !item || props.gear.owned.some(owned => owned.id === item)
const itemName = (item: string) => props.catalog.gear.items.find(i => i.id === item)?.name || item
const missing = computed(() => [...new Set(pieces.filter(p => look.value[p.key] && !owns(p.unlock)).map(p => itemName(p.unlock)))])
const unsupported = computed(() => features.some(({ key }) => !supportsFaceOption(props.catalog.gear.faceOptions, key, face.value[key])))
const unsupportedColors = computed(() => colorsChanged.value && !props.catalog.gear.customFaceColors)
const canSave = computed(() => saved.value !== undefined && !props.locked && !missing.value.length && !unsupported.value && !unsupportedColors.value && (!saved.value || changed.value))

// 回读确认当前造型后释放草稿。玩家在请求途中继续试穿时保留新选择。
watch([draft, changed], ([fitting, dirty]) => { if (fitting && !dirty) draft.value = null })

function toggle(key: (typeof pieces)[number]['key']) {
  draft.value = { ...look.value, [key]: !look.value[key] }
}
function setFeature<K extends FaceFeature>(key: K, value: CultivationFace[K]) {
  draft.value = { ...look.value, face: { ...face.value, [key]: value } }
}
function setColor(key: 'hairColor' | 'irisColor', value?: string) {
  const next = { ...face.value }
  if (value === undefined) delete next[key]
  else if (/^#[\da-f]{6}$/i.test(value)) next[key] = value.toLowerCase()
  else return
  draft.value = { ...look.value, face: next }
}
function sample(key: FaceFeature, value: string) {
  return { ...look.value, hat: false, face: { ...face.value, [key]: value } }
}
function onEditorToggle(event: Event) {
  editorOpen.value = (event.currentTarget as HTMLDetailsElement).open
}
function save() {
  if (!canSave.value) return
  const { hairColor, irisColor, ...features } = face.value
  // 旧客户端只发造型；服务端只在显式收到 null 时清除对应的自选颜色。
  const colors = props.catalog.gear.customFaceColors ? {
    ...(hairColor !== currentFace.value.hairColor ? { hairColor: hairColor ?? null } : {}),
    ...(irisColor !== currentFace.value.irisColor ? { irisColor: irisColor ?? null } : {}),
  } : {}
  emit('command', { action: 'gear-look', ...look.value, face: { ...features, ...colors } })
}
function reset() {
  if (props.locked || !saved.value) return
  draft.value = null
  emit('command', { action: 'gear-look', reset: true })
}
</script>

<template>
  <section class="fitting" aria-label="Q 版试衣间">
    <figure class="mirror">
      <span class="mirror-label">{{ saved && !changed ? '当前装扮' : 'Q 版试穿' }}</span>
      <div class="mirror-stage"><CultivationAvatar :look="look" :dye="shade" :direction="avatarDirections[facing]" :walking="walking" size="large" /></div>
      <div class="mirror-controls" role="group" aria-label="查看动作和朝向">
        <button type="button" aria-label="向左转" title="向左转" @click="turn(1)">↶</button>
        <span aria-live="polite">朝{{ compass[facing] }}</span>
        <button type="button" aria-label="向右转" title="向右转" @click="turn(-1)">↷</button>
        <button type="button" class="mirror-walk" @click="walking = !walking">{{ walking ? '停下' : '试走' }}</button>
      </div>
      <figcaption>{{ paperDollDescription(look) }}<template v-if="look.robe && gear.equipped.dye"> · {{ itemName(gear.equipped.dye) }}</template></figcaption>
    </figure>
    <div class="fitting-controls">
      <div class="fitting-heading">
        <h3>分件试穿</h3>
        <button type="button" @click="draft = { ...look, robe: true, hat: true, basket: true, sword: true }">试穿全套</button>
      </div>
      <div class="pieces" role="group" aria-label="装扮部件">
        <button v-for="p in pieces" :key="p.key" type="button" class="piece"
          :aria-label="p.name" :aria-pressed="look[p.key]" :aria-describedby="id + '-' + p.key" @click="toggle(p.key)">
          <span class="piece-slot">{{ p.slot }}</span>
          <span class="piece-detail"><strong>{{ p.name }}</strong>
            <small :id="id + '-' + p.key">{{ !p.unlock ? '初始衣装' : owns(p.unlock) ? '已拥有' : p.unlock === 'fisher' ? '烟波钓客套装 · 可试穿' : '坊市佩剑 · 可试穿' }}</small>
          </span>
          <span class="piece-check" aria-hidden="true">{{ look[p.key] ? '✓' : '+' }}</span>
        </button>
      </div>
      <details class="face-fit" open @toggle="onEditorToggle">
        <summary>捏脸</summary>
        <div v-if="editorOpen" class="face-editor">
          <figure class="face-mirror">
            <CultivationAvatar :look="{ ...look, hat: false }" :dye="shade" direction="s" size="portrait" />
            <figcaption>正面细看</figcaption>
          </figure>
          <div class="features">
            <div class="feature-nav" role="group" aria-label="选择捏脸部位">
              <button v-for="f in features" :key="f.key" type="button" :aria-pressed="activeFeature === f.key"
                @click="activeFeature = f.key">{{ f.name }}</button>
            </div>
            <fieldset v-for="f in features" v-show="activeFeature === f.key" :key="f.key">
              <legend class="feature-legend">{{ f.name }}</legend>
              <div class="feature-options">
                <label v-for="(label, value) in f.options" :key="value">
                  <input type="radio" :name="id + '-' + f.key" :value="value" :aria-label="label" :checked="face[f.key] === value"
                    @change="setFeature(f.key, value)">
                  <span class="feature-choice">
                    <CultivationAvatar v-if="activeFeature === f.key" :look="sample(f.key, value)" direction="s" size="swatch" aria-hidden="true" />
                    <span>{{ label }}</span>
                  </span>
                </label>
              </div>
            </fieldset>
            <fieldset v-if="colorEditor" class="face-colors" :key="colorEditor.key">
              <legend>{{ colorEditor.label }}</legend>
              <div class="color-swatches">
                <button v-for="swatch in faceColorSwatches[colorEditor.key]" :key="swatch.value" type="button"
                  :aria-label="colorEditor.label + '：' + swatch.name" :title="swatch.name"
                  :aria-pressed="face[colorEditor.key] === swatch.value" @click="setColor(colorEditor.key, swatch.value)">
                  <i :style="{ backgroundColor: swatch.value }" aria-hidden="true"></i>
                </button>
              </div>
              <div class="color-tools">
                <label><input type="color" :name="colorEditor.key" :aria-label="'自选' + colorEditor.label"
                  :value="face[colorEditor.key] ?? colorEditor.natural"
                  @input="setColor(colorEditor.key, ($event.target as HTMLInputElement).value)">
                  自选{{ colorEditor.label }}
                </label>
                <span>{{ face[colorEditor.key]?.toUpperCase() ?? '原色' }}</span>
                <button type="button" :disabled="!face[colorEditor.key]" @click="setColor(colorEditor.key)">恢复原{{ colorEditor.label }}</button>
              </div>
              <small v-if="colorEditor.key === 'irisColor' && face.eyes === 'smile'">笑眼闭合，换成睁开的眼型即可看到瞳色。</small>
            </fieldset>
          </div>
        </div>
      </details>
      <p class="fitting-hint" role="status">
        <template v-if="saved === undefined">当前服务仅支持试穿，暂时无法保存分件装扮。</template>
        <template v-else-if="unsupportedColors">当前服务暂未开放自定义调色，可以先试色。</template>
        <template v-else-if="unsupported">当前服务暂未开放这款面容，仍可试穿。</template>
        <template v-else-if="missing.length">这身装扮还需拥有{{ missing.map(name => '「' + name + '」').join('、') }}。</template>
        <template v-else-if="saved && !changed">洞府和同图道友看到的是这身装扮。</template>
        <template v-else>保存后在洞府和地图展示，战斗装配由下方单独设置。</template>
      </p>
      <div class="fitting-actions">
        <button type="button" class="cult-primary" :disabled="!canSave" @click="save">保存装扮</button>
        <button type="button" :disabled="!changed" @click="draft = null">撤销试穿</button>
        <button v-if="saved" type="button" :disabled="locked" @click="reset">穿回整套时装</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.fitting { display: grid; grid-template-columns: minmax(0, 4fr) minmax(0, 5fr); align-items: stretch; gap: clamp(1rem, 4vw, 3rem); padding-block: .4rem 1.45rem; border-block-end: 1px solid var(--fp-border); }
.mirror { position: relative; align-self: start; margin: 0; display: grid; justify-items: center; align-items: center; padding: 0 0 .85rem; overflow: hidden; color: #294c46; background: #f5f4e9; border: 1px solid #b6c4b9; border-radius: .5rem; }
.mirror-label { position: absolute; top: .7rem; left: .7rem; z-index: 1; padding: .25rem .55rem; border: 1px solid #b5b9a0; border-radius: .15rem; background: #f9f5e6ed; font-size: .78rem; letter-spacing: .1em; }
.mirror-stage { display: grid; place-items: end center; width: 100%; aspect-ratio: 1; background: #e4ecdf url('/images/cultivation/wardrobe-pavilion.webp') center / cover; }
.mirror-stage .cult-avatar { margin-bottom: 4%; width: min(88%, 302px); height: auto; aspect-ratio: 1; }
.mirror-controls { margin-top: .7rem; }
.mirror-controls { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: .25rem; }
.mirror-controls button { min-width: 44px; padding: .25rem .55rem; border: 1px solid #94ad9f; border-radius: .3rem; background: #f3f6ed; color: #24483a; }
.mirror-controls span { min-width: 3.5em; text-align: center; font-size: .85rem; }
.mirror figcaption { margin-top: .55rem; text-align: center; font-size: .85rem; line-height: 1.6; }
.fitting-controls { align-self: center; min-width: 0; }
.fitting-heading, .fitting-actions { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem; }
.fitting-heading { justify-content: space-between; margin-block-end: .65rem; }
.fitting-heading h3 { margin: 0; font-size: 1.1rem; }
.fitting-heading button { background: transparent; }
.pieces { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; }
.pieces .piece { display: grid; grid-template-columns: 1fr auto; grid-template-rows: auto 1fr; gap: .1rem .25rem; text-align: start; align-content: start; padding: .6rem .7rem; border-radius: .25rem; }
.piece[aria-pressed=true] { background: var(--fp-primary-soft); border-color: var(--cult-jade); }
.piece-slot { font-size: .72rem; color: var(--fp-muted); }
.piece-detail { grid-row: 2; grid-column: 1 / -1; }
.piece-detail strong { display: block; font-size: 1rem; }
.piece-detail small { display: block; margin: .15rem 0 0; font-size: .76rem; }
.piece-check { grid-row: 1; grid-column: 2; color: var(--cult-jade); font: 600 .95rem/1.2 system-ui, sans-serif; }
.fitting p.fitting-hint { margin-block: .75rem .55rem; color: var(--fp-muted); font-size: .85rem; }
.fitting button { min-block-size: 44px; }
.fitting-actions button { padding-inline: .75rem; }
.fitting .face-fit { margin-block: .65rem 0; border-block: 1px solid var(--fp-border); }
.face-fit summary { padding-block: .7rem; font-weight: 650; }
.face-editor { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: .5rem .75rem; padding-bottom: .75rem; }
.face-mirror { margin: 0; display: grid; justify-items: center; align-content: center; padding: .3rem; border-radius: .35rem; background: #e7eadc; color: #294c46; }
.face-mirror figcaption { font-size: .75rem; }
.features { min-width: 0; }
.feature-nav { display: flex; flex-wrap: wrap; gap: .1rem; border-block-end: 1px solid var(--fp-border); margin-bottom: .45rem; }
.fitting .feature-nav button { flex: auto; padding: 0 .25rem; background: transparent; border: 0; border-radius: 0; border-bottom: 2px solid transparent; font-size: .82rem; }
.feature-nav button[aria-pressed=true] { border-bottom-color: var(--cult-jade); color: var(--cult-jade); font-weight: 700; }
.features fieldset { border: 0; margin: 0; padding: 0; }
.feature-options { display: grid; grid-template-columns: repeat(auto-fill, minmax(60px, 1fr)); gap: .3rem; }
.feature-options label { position: relative; display: grid; margin: 0; cursor: pointer; }
.feature-legend, .feature-options input { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; white-space: nowrap; }
.feature-choice { position: relative; display: grid; justify-items: center; padding: .12rem 0 .24rem; font-size: .75rem; line-height: 1.3; border: 1px solid var(--fp-border); border-radius: .3rem; }
.feature-options input:checked + .feature-choice { color: var(--cult-jade); box-shadow: inset 0 0 0 1px var(--cult-jade); border-color: var(--cult-jade); font-weight: 650; }
.feature-options input:checked + .feature-choice::after { content: '✓'; position: absolute; top: 1px; right: 2px; line-height: 1; }
.feature-options input:focus-visible + .feature-choice { outline: 2px solid var(--cult-jade); outline-offset: 2px; }
.features .face-colors { margin-top: .7rem; padding-top: .2rem; border-top: 1px solid var(--fp-border); min-inline-size: 0; }
.face-colors legend { padding-inline-end: .55rem; font-weight: 650; font-size: .85rem; }
.color-swatches, .color-tools { display: flex; flex-wrap: wrap; align-items: center; gap: .15rem; }
.fitting .color-swatches button { display: grid; place-items: center; width: 44px; padding: 0; background: transparent; border: 1px solid transparent; border-radius: .3rem; }
.color-swatches i { display: block; width: 1.55rem; height: 1.55rem; border-radius: 50%; box-shadow: inset 0 0 0 1px #0003; }
.color-swatches button[aria-pressed=true] i { outline: 2px solid var(--cult-jade); outline-offset: 3px; }
.color-tools { column-gap: .5rem; font-size: .8rem; }
.color-tools label { display: inline-flex; gap: .3rem; align-items: center; min-height: 44px; cursor: pointer; }
.color-tools input[type=color] { width: 2.1rem; height: 2rem; min-width: 0; margin: 0; padding: 2px; border: 1px solid var(--fp-border); border-radius: .3rem; background: var(--fp-card); cursor: pointer; }
.color-tools > span { font-variant-numeric: tabular-nums; color: var(--fp-muted); }
.fitting .color-tools button { margin-inline-start: auto; padding: .2rem .45rem; font-size: inherit; }
.face-colors small { font-size: .8rem; color: var(--fp-muted); }
@media (prefers-reduced-motion: reduce) { .mirror-walk { display: none; } }
@media (max-width: 48rem) {
  .fitting { grid-template-columns: minmax(0, 1fr); gap: .9rem; }
  .mirror { width: min(100%, 24rem); justify-self: center; }
}
@media (max-width: 35rem) {
  .face-editor { grid-template-columns: minmax(0, 1fr); }
  .face-mirror { justify-self: center; }
}
</style>
