<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import type { CultivationCatalog, CultivationFace, CultivationInput, CultivationPaperDoll, CultivationState } from '@/api/v3-cultivation'
import CultivationAvatar from './CultivationAvatar.vue'
import CultivationRelic from './CultivationRelic.vue'
import LayeredCultivationPortrait from './LayeredCultivationPortrait.vue'
import PortraitVariantPicker from './PortraitVariantPicker.vue'
import { useCultivationPortraitVariant, type CultivationPortraitVariant } from '@/composables/useCultivationPortraitVariant'
import { avatarDirections, type AvatarPixelGrid } from './qAvatar'
import { dyeColor } from './itemArt'
import { defaultHairColor, defaultIrisColor } from './faceColors'
import { defaultCultivationFace, faceColorSwatches, faceNames, outfitDye, paperDollDescription, playerLookFromGear, supportsFaceOption, wardrobeOutfits, wearOutfit, wornOutfit, type FaceFeature, type WardrobeOutfit } from './paperDoll'

const props = defineProps<{ catalog: CultivationCatalog; gear: CultivationState['gear']; locked: boolean; view: 'outfit' | 'face'; initialItem?: string; accountId?: string }>()
const emit = defineEmits<{ command: [input: CultivationInput]; drawOutfit: [] }>()
const { variant, selectVariant, sync, error, temporary, refresh } = useCultivationPortraitVariant(() => props.accountId)
const mapPreview = ref(false)
function choosePortrait(value: CultivationPortraitVariant) {
  selectVariant(value)
  mapPreview.value = false
  walking.value = false
}

const features = [
  { key: 'shape', name: '脸型', options: faceNames.shape },
  { key: 'skin', name: '肤色', options: faceNames.skin },
  { key: 'hair', name: '发型', options: faceNames.hair },
  { key: 'eyes', name: '眼神', options: faceNames.eyes },
] as const
const id = useId()
const activeFeature = ref<FaceFeature>('hair')
const saved = computed(() => props.gear.paperDoll)
const current = computed(() => playerLookFromGear(props.gear))
const facing = ref(avatarDirections.indexOf('sw'))
const walking = ref(false)
const previewAvailable = import.meta.env?.DEV
const pixelGrid = ref<AvatarPixelGrid>()
const compass = ['南', '东南', '东', '东北', '北', '西北', '西', '西南']
function turn(step: number) {
  facing.value = (facing.value + step + avatarDirections.length) % avatarDirections.length
}
const draft = ref<CultivationPaperDoll | null>(null)
const look = computed(() => draft.value ?? current.value)
const face = computed(() => look.value.face ?? defaultCultivationFace)
const currentFace = computed(() => current.value.face ?? defaultCultivationFace)
const colorsChanged = computed(() => face.value.hairColor !== currentFace.value.hairColor || face.value.irisColor !== currentFace.value.irisColor)
const outfit = computed(() => wornOutfit(look.value))
const changed = computed(() => outfit.value !== wornOutfit(current.value)
  || features.some(({ key }) => face.value[key] !== currentFace.value[key]) || colorsChanged.value)
const colorEditor = computed(() => {
  if (activeFeature.value === 'hair') return { key: 'hairColor', label: '发色', natural: defaultHairColor(face.value.hair) } as const
  if (activeFeature.value === 'eyes') return { key: 'irisColor', label: '瞳色', natural: defaultIrisColor(face.value.eyes) } as const
  return null
})
const trialDye = ref<string | null>(null)
const dyeChanged = computed(() => trialDye.value !== null && trialDye.value !== props.gear.equipped.dye)
const dye = computed(() => outfitDye(props.catalog, outfit.value, trialDye.value ?? props.gear.equipped.dye))
const ownedDyes = computed(() => props.catalog.gear.items.filter(i => i.slot === 'dye' && props.gear.owned.some(row => row.id === i.id)))
const fixedOutfit = computed(() => wardrobeOutfits[outfit.value].unlock)
const canWearFixed = computed(() => !saved.value && outfit.value !== 'training' && !missing.value && props.gear.equipped.outfit !== fixedOutfit.value)
const canApplyDye = computed(() => trialDye.value !== null && trialDye.value !== props.gear.equipped.dye && (trialDye.value === '' ||
  (owns(trialDye.value) && outfitDye(props.catalog, wornOutfit(current.value), trialDye.value) === trialDye.value
  && dye.value === trialDye.value)))
function applyDye() {
  if (!props.locked && canApplyDye.value && trialDye.value !== null) emit('command', { action: 'gear-equip', slot: 'dye', item: trialDye.value })
}
function wearFixed() {
  if (!props.locked && canWearFixed.value) emit('command', { action: 'gear-equip', slot: 'outfit', item: fixedOutfit.value })
}
watch(() => props.gear.equipped.dye, worn => { if (trialDye.value === worn) trialDye.value = null })
const shade = computed(() => dyeColor(props.catalog, dye.value))
const owns = (item: string) => !item || props.gear.owned.some(owned => owned.id === item)
const outfits = computed(() => (Object.keys(wardrobeOutfits) as WardrobeOutfit[]).filter(key =>
  key !== 'bamboo-traveler' || owns(key) || props.catalog.gear.items.some(item => item.id === key)))
watch(() => props.initialItem, id => {
  const item = props.catalog.gear.items.find(row => row.id === id)
  const style = item?.slot === 'dye' ? item.requires : id
  const initialOutfit = outfits.value.find(key => key === style)
  if (initialOutfit) draft.value = wearOutfit(current.value, initialOutfit)
  if (item?.slot === 'dye' && owns(item.id)) trialDye.value = item.id
}, { immediate: true })
defineExpose({ getSelection: () => trialDye.value || outfit.value })
const itemName = (item: string) => props.catalog.gear.items.find(i => i.id === item)?.name || item
const missing = computed(() => {
  const needed = wardrobeOutfits[outfit.value].unlock
  return owns(needed) ? '' : itemName(needed)
})
const unsupported = computed(() => features.some(({ key }) => !supportsFaceOption(props.catalog.gear.faceOptions, key, face.value[key])))
const unsupportedColors = computed(() => colorsChanged.value && !props.catalog.gear.customFaceColors)
const canSave = computed(() => saved.value !== undefined && !props.locked && !missing.value && !unsupported.value && !unsupportedColors.value && (!saved.value || changed.value))

// 回读确认当前造型后释放草稿。玩家在请求途中继续试穿时保留新选择。
watch([draft, changed], ([fitting, dirty]) => { if (fitting && !dirty) draft.value = null })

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
function sampleFace(key: FaceFeature, value: string) {
  return { ...face.value, [key]: value }
}
function save() {
  if (!canSave.value) return
  const { hairColor, irisColor, ...features } = face.value
  // 旧客户端只发造型；服务端只在显式收到 null 时清除对应的自选颜色。
  const colors = props.catalog.gear.customFaceColors ? {
    ...(hairColor !== currentFace.value.hairColor ? { hairColor: hairColor ?? null } : {}),
    ...(irisColor !== currentFace.value.irisColor ? { irisColor: irisColor ?? null } : {}),
  } : {}
  // Old wardrobes require this field. A lost ownership record must not prevent saving a face.
  const sword = !!current.value.sword && owns('tide-sword')
  emit('command', { action: 'gear-look', ...look.value, sword, face: { ...features, ...colors } })
}
function undoFitting() {
  draft.value = null
  trialDye.value = null
}
function reset() {
  if (props.locked || !saved.value) return
  undoFitting()
  emit('command', { action: 'gear-look', reset: true })
}
</script>

<template>
  <section class="fitting" aria-label="角色试衣间">
    <figure v-if="view === 'outfit'" class="mirror">
      <span class="mirror-label">{{ changed || dyeChanged ? '试穿中' : '当前装扮' }}</span>
      <div class="mirror-stage" :class="{ 'portrait-stage': !mapPreview }">
        <CultivationAvatar v-if="mapPreview" :look="look" :relic="gear.equipped.relic" :dye="shade" :direction="avatarDirections[facing]" :walking="walking" :pixel-grid="pixelGrid" size="large" />
        <div v-else class="portrait-figure">
          <LayeredCultivationPortrait :variant="variant" :outfit="outfit" :face="face" :dye="shade" />
          <CultivationRelic :relic="gear.equipped.relic" />
        </div>
      </div>
      <div class="mirror-controls" role="group" aria-label="试衣镜视图">
        <button type="button" :aria-pressed="!mapPreview" @click="mapPreview = false; walking = false">时装立绘</button>
        <button type="button" :aria-pressed="mapPreview" @click="mapPreview = true">地图形象</button>
      </div>
      <div v-if="mapPreview" class="mirror-controls" role="group" aria-label="查看动作和朝向">
        <button type="button" aria-label="向左转" title="向左转" @click="turn(1)">↶</button>
        <span aria-live="polite">朝{{ compass[facing] }}</span>
        <button type="button" aria-label="向右转" title="向右转" @click="turn(-1)">↷</button>
        <button type="button" class="mirror-walk" @click="walking = !walking">{{ walking ? '停下' : '试走' }}</button>
      </div>
      <figcaption>{{ paperDollDescription(look) }}<template v-if="dye"> · {{ itemName(dye) }}</template></figcaption>
    </figure>
    <figure v-if="view === 'face'" class="face-mirror">
      <LayeredCultivationPortrait class="face-portrait" :variant="variant" :outfit="outfit" :face="face" :dye="shade" framing="face" />
      <figcaption>正面细看</figcaption>
    </figure>
    <div class="fitting-controls">
      <PortraitVariantPicker v-if="accountId" class="fitting-variant" :variant="variant" :sync="sync" :error="error" :temporary="temporary" @select="choosePortrait" @retry="refresh" />
      <label v-if="previewAvailable && mapPreview && view === 'outfit'" class="mirror-style">地图小像画风
        <select v-model="pixelGrid" aria-label="试衣镜画风">
          <option :value="undefined">手绘原画</option><option :value="48">像素 · 48 格</option><option :value="64">像素 · 64 格</option>
        </select>
      </label>
      <fieldset v-if="view === 'outfit'" class="outfit-picker">
        <legend>整套时装</legend>
        <div class="outfit-options">
          <label v-for="key in outfits" :key="key">
            <input type="radio" :name="id + '-outfit'" :value="key" :aria-label="wardrobeOutfits[key].name" :aria-describedby="id + '-' + key"
              :checked="outfit === key" @change="draft = wearOutfit(look, key)">
            <span class="outfit-card">
              <LayeredCultivationPortrait class="outfit-portrait" :variant="variant" :outfit="key" :face="face"
                :dye="key === outfit ? shade : dyeColor(catalog, outfitDye(catalog, key, gear.equipped.dye))" aria-hidden="true" />
              <strong>{{ wardrobeOutfits[key].name }}</strong>
              <small :id="id + '-' + key">{{ wardrobeOutfits[key].detail }}</small>
              <small>{{ !wardrobeOutfits[key].unlock ? '初始衣装' : owns(wardrobeOutfits[key].unlock) ? '已拥有' : '可试穿' }}</small>
            </span>
          </label>
        </div>
      </fieldset>
      <fieldset v-if="view === 'outfit' && ownedDyes.length" class="wardrobe-dyes">
        <legend>已藏配色</legend>
        <div class="dye-swatches" role="group" aria-label="试穿配色">
          <button type="button" :aria-pressed="!dye" @click="trialDye = ''">原色</button>
          <button v-for="item in ownedDyes" :key="item.id" type="button" :aria-pressed="dye === item.id"
            :disabled="!outfitDye(catalog, outfit, item.id)" :data-item-name="item.name" :aria-description="item.description" @click="trialDye = item.id">
            <i aria-hidden="true" :style="{ backgroundColor: dyeColor(catalog, item.id) }"></i>{{ item.name }}
          </button>
          <button v-if="dyeChanged" type="button" :disabled="locked || !canApplyDye" @click="applyDye">
            {{ canApplyDye ? '应用配色' : '先穿上对应时装' }}
          </button>
        </div>
      </fieldset>
      <div v-show="view === 'face'" class="face-editor">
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
                  <LayeredCultivationPortrait v-if="view === 'face' && activeFeature === f.key" class="feature-portrait"
                    :variant="variant" :outfit="outfit" :face="sampleFace(f.key, value)" :dye="shade" framing="face" aria-hidden="true" />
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
      <p class="fitting-hint" role="status">
        <template v-if="saved === undefined">当前服务暂未开放 Q 版装扮保存。</template>
        <template v-else-if="unsupportedColors">当前服务暂未开放自定义调色，可以先试色。</template>
        <template v-else-if="unsupported">当前服务暂未开放这款面容，仍可试穿。</template>
        <template v-else-if="missing">这身装扮还需拥有「{{ missing }}」。</template>
        <template v-else-if="dyeChanged">试色中，应用配色后在洞府和地图展示。</template>
        <template v-else-if="saved && !changed">洞府和同图道友看到的是这身装扮。</template>
        <template v-else>保存后在洞府和地图展示这身装扮。</template>
      </p>
      <div class="fitting-actions">
        <button v-if="view === 'outfit' && canWearFixed" type="button" :disabled="locked" @click="wearFixed">换上固定立绘</button>
        <button type="button" class="cult-primary" :disabled="!canSave" @click="save">保存装扮</button>
        <button id="equipment-draw" v-if="outfit === 'bamboo-traveler' && !owns(outfit) && catalog.artifacts?.gearTargets?.some(row => row.id === outfit)"
          type="button" @click="emit('drawOutfit')">前往定向抽取</button>
        <button type="button" :disabled="!changed && !dyeChanged" @click="undoFitting">撤销试穿</button>
        <button v-if="saved" type="button" :disabled="locked" @click="reset">使用固定立绘</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.mirror-style { display: flex; align-items: center; gap: .65rem; width: fit-content; color: var(--cult-reading); }
.fitting { display: grid; grid-template-columns: minmax(0, 4fr) minmax(0, 5fr); align-items: stretch; gap: clamp(1rem, 4vw, 3rem); padding-block: .4rem 1.45rem; border-block-end: 1px solid var(--fp-border); }
.mirror { position: relative; align-self: start; margin: 0; display: grid; justify-items: center; align-items: center; padding: 0 0 .85rem; overflow: hidden; color: #294c46; background: #f5f4e9; border: 1px solid #b6c4b9; border-radius: .5rem; }
.mirror-label { position: absolute; top: .7rem; left: .7rem; z-index: 1; padding: .25rem .55rem; border: 1px solid #b5b9a0; border-radius: .15rem; background: #f9f5e6ed; font-size: .78rem; letter-spacing: .1em; }
.mirror-stage { display: grid; place-items: end center; width: 100%; aspect-ratio: 1; background: #e4ecdf url('https://file.fishpi.cn/yui/files/2026/11/30/275243.webp') center / cover; }
.mirror-stage .cult-avatar { margin-bottom: 4%; width: min(88%, 302px); height: auto; aspect-ratio: 1; }
.mirror-stage.portrait-stage { background: radial-gradient(ellipse at 50% 36%, #fffdf1 10%, #eeeada 75%, #d5d5bf); }
.portrait-figure { position: relative; height: 96%; aspect-ratio: 2 / 3; max-width: 100%; --relic-x: 78%; --relic-y: 52%; --relic-size: 17%; }
.portrait-figure > :first-child { width: 100%; height: 100%; }
.fitting-variant { margin-bottom: .9rem; }
.mirror-controls button[aria-pressed=true] { background: var(--cult-jade); color: var(--cult-paper); border-color: var(--cult-jade); }
.mirror-controls { margin-top: .7rem; }
.mirror-controls { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: .25rem; }
.mirror-controls button { min-width: 44px; padding: .25rem .55rem; border: 1px solid #94ad9f; border-radius: .3rem; background: #f3f6ed; color: #24483a; }
.mirror-controls span { min-width: 3.5em; text-align: center; font-size: .85rem; }
.mirror figcaption { margin-top: .55rem; text-align: center; font-size: .85rem; line-height: 1.6; }
.wardrobe-dyes { margin: .7rem 0 0; padding: .3rem 0 0; border: 0; border-block-start: 1px solid var(--cult-line); }
.wardrobe-dyes legend { padding-inline-end: .5rem; font-size: .88rem; }
.dye-swatches { display: flex; flex-wrap: wrap; gap: .3rem; }
.dye-swatches button { font-size: .82rem; padding: .2rem .45rem; }
.dye-swatches button[aria-pressed=true] { border-color: var(--cult-jade); color: var(--cult-jade); }
.dye-swatches i { display: inline-block; inline-size: .8rem; block-size: .8rem; border: 1px solid #0003; border-radius: 50%; margin-inline-end: .25rem; vertical-align: -.05em; }
.fitting-controls { align-self: center; min-width: 0; }
.fitting-actions { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem; }
.outfit-picker { border: 0; padding: 0; margin: 0; min-inline-size: 0; }
.outfit-picker legend { padding: 0; margin-bottom: .6rem; font-size: 1.1rem; font-weight: 650; }
.outfit-options { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(5.15rem, 100%), 1fr)); gap: .35rem; }
.outfit-options label { position: relative; display: grid; cursor: pointer; min-width: 0; }
.outfit-options input { position: absolute; inset: .45rem auto auto .45rem; margin: 0; accent-color: var(--cult-jade); z-index: 1; }
.outfit-card { display: flex; flex-direction: column; align-items: center; gap: .2rem; padding: .4rem .22rem; text-align: center; line-height: 1.4; border: 1px solid var(--fp-border); border-radius: .35rem; }
.outfit-portrait { width: 100%; height: clamp(5rem, 9vw, 7rem); }
.outfit-card small { font-size: .74rem; color: var(--fp-muted); }
.outfit-card small:last-child { margin-top: auto; }
.outfit-options input:checked + .outfit-card { border-color: var(--cult-jade); background: var(--fp-primary-soft); }
.outfit-options input:focus-visible + .outfit-card { outline: 2px solid var(--cult-jade); outline-offset: 2px; }
.fitting p.fitting-hint { margin-block: .75rem .55rem; color: var(--fp-muted); font-size: .85rem; }
.fitting button { min-block-size: 44px; }
.fitting-actions button { padding-inline: .75rem; }
.face-mirror {
  align-self: start; margin: 0; display: grid; justify-items: center; align-content: center; gap: .6rem;
  padding: 1rem .75rem .65rem; border: 1px solid #b6c4b9; border-radius: .5rem; color: #294c46;
  background: linear-gradient(#f6f3e594,#f7f3e7d9), #eceee1 url('https://file.fishpi.cn/yui/files/2026/11/30/275243.webp') center / cover;
}
.face-mirror .face-portrait {
  width: min(100%, 16rem); aspect-ratio: 1; overflow: hidden; border-radius: 50%;
  background: radial-gradient(ellipse at 42% 34%,#fff9e9,#e6e7d5 70%,#cbd5bf);
  outline: 1px solid #948f73; box-shadow: 0 0 0 4px #f7f3e6c9;
}
.face-mirror figcaption { font-size: .75rem; }
.features { min-width: 0; }
.feature-nav { display: flex; flex-wrap: wrap; gap: .1rem; border-block-end: 1px solid var(--fp-border); margin-bottom: .45rem; }
.fitting .feature-nav button { flex: auto; padding: 0 .25rem; background: transparent; border: 0; border-radius: 0; border-bottom: 2px solid transparent; font-size: .82rem; }
.feature-nav button[aria-pressed=true] { border-bottom-color: var(--cult-jade); color: var(--cult-jade); font-weight: 700; }
.features fieldset { border: 0; margin: 0; padding: 0; }
.feature-options { display: grid; grid-template-columns: repeat(auto-fill, minmax(60px, 1fr)); gap: .3rem; }
.feature-options label { position: relative; display: grid; margin: 0; cursor: pointer; }
.feature-legend, .feature-options input { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; white-space: nowrap; }
.feature-choice { position: relative; display: grid; grid-template-rows: 52px auto; justify-items: center; padding: .12rem 0 .24rem; font-size: .75rem; line-height: 1.3; border: 1px solid var(--fp-border); border-radius: .3rem; }
.feature-portrait { width: min(100%, 52px); height: 52px; }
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
  .fitting { grid-template-columns: minmax(0, 1fr); gap: .6rem; padding-bottom: .5rem; }
  .mirror { width: 100%; padding-bottom: .4rem; }
  .mirror-stage { height: clamp(7.5rem, 18dvh, 11rem); aspect-ratio: auto; place-items: center; }
  .mirror-stage .cult-avatar { width: auto; height: 100%; margin: 0; }
  .mirror-controls { margin-top: .25rem; }
  .mirror figcaption { margin-top: .2rem; }
  .face-mirror { gap: .3rem; padding: .5rem; }
  .face-mirror .cult-avatar { width: clamp(5.5rem, 15dvh, 8rem); }
}
@media (max-width: 420px) and (max-height: 740px) {
  .fitting-actions { position: sticky; bottom: 0; z-index: 1; padding-block: .25rem; border-top: 1px solid var(--fp-border); background: var(--fp-card); }
}
</style>
