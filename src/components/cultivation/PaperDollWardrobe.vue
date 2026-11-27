<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import type { CultivationCatalog, CultivationFace, CultivationInput, CultivationPaperDoll, CultivationState } from '@/api/v3-cultivation'
import CultivationAvatar from './CultivationAvatar.vue'
import { avatarDirections } from './qAvatar'
import { dyeColor } from './itemArt'
import { defaultCultivationFace, faceNames, paperDollDescription, playerLookFromGear } from './paperDoll'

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
const changed = computed(() => pieces.some(({ key }) => look.value[key] !== current.value[key])
  || features.some(({ key }) => face.value[key] !== currentFace.value[key]))
const shade = computed(() => dyeColor(props.catalog, props.gear.equipped.dye))
const owns = (item: string) => !item || props.gear.owned.some(owned => owned.id === item)
const itemName = (item: string) => props.catalog.gear.items.find(i => i.id === item)?.name || item
const missing = computed(() => [...new Set(pieces.filter(p => look.value[p.key] && !owns(p.unlock)).map(p => itemName(p.unlock)))])
const canSave = computed(() => saved.value !== undefined && !props.locked && !missing.value.length && (!saved.value || changed.value))

// 回读确认当前造型后释放草稿。玩家在请求途中继续试穿时保留新选择。
watch([draft, changed], ([fitting, dirty]) => { if (fitting && !dirty) draft.value = null })

function toggle(key: (typeof pieces)[number]['key']) {
  draft.value = { ...look.value, [key]: !look.value[key] }
}
function setFeature<K extends keyof CultivationFace>(key: K, value: CultivationFace[K]) {
  draft.value = { ...look.value, face: { ...face.value, [key]: value } }
}
function save() {
  if (canSave.value) emit('command', { action: 'gear-look', ...look.value, face: { ...face.value } })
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
      <details class="face-fit">
        <summary>捏脸</summary>
        <div class="face-editor">
          <figure class="face-mirror">
            <CultivationAvatar :look="{ ...look, hat: false }" :dye="shade" direction="s" size="portrait" />
            <figcaption>面容细看</figcaption>
          </figure>
          <div class="features">
            <fieldset v-for="f in features" :key="f.key">
              <legend>{{ f.name }}</legend>
              <div class="feature-options">
                <label v-for="(label, value) in f.options" :key="value">
                  <input type="radio" :name="id + '-' + f.key" :value="value" :checked="face[f.key] === value"
                    @change="setFeature(f.key, value)">
                  <span>{{ label }}</span>
                </label>
              </div>
            </fieldset>
          </div>
        </div>
      </details>
      <p class="fitting-hint" role="status">
        <template v-if="saved === undefined">当前服务仅支持试穿，暂时无法保存分件装扮。</template>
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
.mirror { margin: 0; display: grid; grid-template-rows: auto 1fr auto auto; justify-items: center; align-items: center; padding: 1rem .75rem; color: #214b43; background: linear-gradient(165deg, #e9eee0 12%, #d6e3d8 63%, #cadbcc); border: 1px solid #bfccc0; }
.mirror-label { justify-self: start; padding-inline-start: .5rem; border-inline-start: 2px solid #628575; font-size: .8rem; letter-spacing: .13em; }
.mirror-stage { display: grid; place-items: center; width: 100%; min-height: 12rem; }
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
.face-editor { display: flex; align-items: flex-start; flex-wrap: wrap; gap: .65rem 1.1rem; padding-bottom: .75rem; }
.face-mirror { margin: 0; display: grid; justify-items: center; align-content: center; padding: .4rem; background: #d6e3d8; color: #214b43; }
.face-mirror figcaption { font-size: .75rem; }
.features { flex: 1 1 14rem; min-width: 0; }
.features fieldset { border: 0; margin: 0; padding: 0; }
.features legend { color: var(--fp-muted); padding: 0; font-size: .78rem; }
.feature-options { display: flex; flex-wrap: wrap; gap: 0 .35rem; }
.feature-options label { display: inline-flex; align-items: center; min-height: 44px; margin: 0; gap: .25rem; padding-inline: .15rem; cursor: pointer; }
.feature-options input { inline-size: 1rem; block-size: 1rem; margin: 0; padding: 0; accent-color: var(--cult-jade); }
@media (prefers-reduced-motion: reduce) { .mirror-walk { display: none; } }
@media (max-width: 48rem) {
  .fitting { grid-template-columns: minmax(0, 1fr); gap: .9rem; }
  .mirror { padding: .65rem; }
  .mirror-stage { min-height: 0; }
}
</style>
