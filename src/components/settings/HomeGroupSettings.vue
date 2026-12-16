<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { HOME_MODULES, type HomeModuleId } from '@/home/modules'
import { useHomeLayoutStore } from '@/stores/homeLayout'

const home = useHomeLayoutStore()
const titles = new Map(HOME_MODULES.map(m => [m.id, m.title]))
const editing = ref<number | null>(null)
const draft = ref<HomeModuleId[]>([])
const available = computed(() => {
  const used = new Set(home.state.groups.filter((_, index) => index !== editing.value).flat())
  return home.orderedModules.filter(m => !used.has(m.id) && !draft.value.includes(m.id))
})

function edit(index: number) {
  editing.value = index
  draft.value = [...(home.state.groups[index] || [])]
}

function draftTitle(id: HomeModuleId) {
  const title = titles.get(id)
  if (!home.isHidden(id) || editing.value === null) return title
  return title + (home.state.groups[editing.value]?.includes(id) ? '（已隐藏）' : '（同时显示）')
}

function move(index: number, delta: number) {
  const [id] = draft.value.splice(index, 1)
  draft.value.splice(index + delta, 0, id)
}

function add(event: Event) {
  const select = event.target as HTMLSelectElement
  if (select.value) draft.value.push(select.value as HomeModuleId)
  select.value = ''
}

watch(() => home.state.groups, () => { editing.value = null; draft.value = [] })
</script>

<template>
  <section class="groups">
    <header>
      <h3>左右切换</h3>
      <button v-if="editing === null" type="button" :disabled="available.length < 2" @click="edit(home.state.groups.length)">＋ 新建切换组</button>
    </header>
    <p>每组只显示一张卡片，放在第一张的位置。拖动时整组移动。</p>
    <template v-if="editing === null">
      <div v-for="(group, index) in home.state.groups" :key="group[0]" class="group">
        <span>{{ group.map(id => titles.get(id) + (home.isHidden(id) ? '（已隐藏）' : '')).join(' · ') }}</span>
        <button type="button" :aria-label="`编辑切换组 ${index + 1}`" @click="edit(index)">编辑</button>
        <button type="button" :aria-label="`拆分切换组 ${index + 1}`" @click="home.setGroup(index, [])">拆分</button>
      </div>
    </template>
    <template v-else>
      <ol>
        <li v-for="(id, i) in draft" :key="id">
          <span>{{ i + 1 }}. {{ draftTitle(id) }}</span>
          <button type="button" :disabled="!i" :aria-label="`上移${titles.get(id)}`" @click="move(i, -1)">↑</button>
          <button type="button" :disabled="i === draft.length - 1" :aria-label="`下移${titles.get(id)}`" @click="move(i, 1)">↓</button>
          <button type="button" :aria-label="`移出${titles.get(id)}`" @click="draft.splice(i, 1)">移出</button>
        </li>
      </ol>
      <select aria-label="添加卡片" @change="add">
        <option value="">＋ 添加卡片</option>
        <option v-for="m in available" :key="m.id" :value="m.id">{{ m.title }}{{ home.isHidden(m.id) ? '（同时显示）' : '' }}</option>
      </select>
      <p>至少选择两张。每张卡片只能加入一组，移出后回到原位。</p>
      <footer>
        <button type="button" @click="editing = null; draft = []">取消</button>
        <button type="button" class="save" :disabled="draft.length < 2" @click="home.setGroup(editing, draft)">保存切换组</button>
      </footer>
    </template>
  </section>
</template>

<style scoped>
.groups { border-block: 1px solid var(--fp-border); padding: 12px 0; font-size: 13px; color: var(--fp-title); }
header, footer, .group, li { display: flex; align-items: center; gap: 6px; }
h3, span { flex: 1; margin: 0; font-size: 13px; }
p { color: var(--fp-muted); font-size: 12px; line-height: 1.6; margin: 6px 0; }
ol { padding: 0; margin: 0; list-style: none; }
li, .group { padding: 5px 0; }
button, select { min-height: 30px; border: 1px solid var(--fp-border); border-radius: 7px; background: var(--fp-card); color: inherit; font: inherit; font-size: 12px; cursor: pointer; padding: 4px 9px; }
select { width: 100%; margin-block: 5px; }
button:enabled:hover, .save:enabled { background: var(--fp-primary-soft); color: var(--fp-primary-ink); }
button:disabled { cursor: default; opacity: .5; }
footer { justify-content: flex-end; }
@media (pointer: coarse) { button, select { min-height: 38px; min-width: 36px; } }
</style>
