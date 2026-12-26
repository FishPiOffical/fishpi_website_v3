<script setup lang="ts">
import { computed } from 'vue'
import type { Farm } from '@/api/v3-farm'
import { materials, places, type Material, type Nursery, type Place } from '@/api/v3-farm-nursery'
import { useFarmStore } from '@/stores/farm'
import FarmArt from '../FarmArt.vue'
import CraftArt from './CraftArt.vue'
import { crafts, displayPlaces } from './nursery'

const props = defineProps<{ farm: Farm; nursery: Nursery }>()
defineEmits<{ breed: [id: Material]; expand: [] }>()
const store = useFarmStore()
const book = computed(() => props.nursery.workshop)
const options = computed(() => materials.map(id => {
  const c = props.farm.crops.find(c => c.id === id)!
  return { id, c, name: crafts[id], variant: c.line!.variant, stable: c.line!.grown === 2,
    made: book.value.made.includes(id), place: places.find(p => book.value.placed[p] === id) }
}))
const stable = computed(() => props.nursery.lines.filter(l => l.grown === 2))
function craft(crop: Material, name: string) {
  void store.submit('craft', { crop, count: 3 }, {
    title: '制作' + crafts[crop], message: '从仓库取 3 份普通' + name + '，做成一件永久纪念品。不会收购或返还食材。',
  })
}
function place(crop: Material, next: Place | '', old?: Place) {
  if (next === old || (!next && !old)) return
  const removed = next && book.value.placed[next]
  void store.submit('place-craft', { crop: next ? crop : '', place: next || old! }, removed ? {
    title: '更换' + displayPlaces[next as Place] + '的摆设', message: crafts[removed] + '会回到收藏里，换上' + crafts[crop] + '。',
  } : undefined)
}
function display(e: Event) {
  const select = e.target as HTMLSelectElement
  const crop = select.value
  select.value = book.value.windmill
  if (crop !== book.value.windmill) void store.submit('windmill', { crop })
}
</script>

<template>
  <section class="workshop town-col" aria-label="余粮工坊">
    <div class="town-row"><h2>余粮工坊</h2><small>已收藏 {{ book.made.length }} / {{ materials.length }}</small></div>
    <p class="town-small">留下变种后，用 3 份同种普通收成做一件纪念品。每件只做一次，换地方摆放或收回都免费，只有自己能看见。</p>
    <article v-for="o in options" :key="o.id" class="town-line town-col">
      <div class="town-row item">
        <CraftArt :crop="o.id" />
        <div><h3>{{ o.name }}</h3>
          <small>{{ o.made ? o.place ? '摆在' + displayPlaces[o.place] : '已收进收藏' : o.stable ? '库存 ' + o.c.name + ' × ' + o.c.stock : '先留种' + o.variant }}</small>
        </div>
        <button v-if="!o.made && (!o.stable || o.c.stock < 3)" type="button" class="town-link" @click="$emit('breed', o.id)">
          {{ o.stable ? '去种植' : '看配方' }}
        </button>
        <button v-else-if="!o.made" type="button" class="town-secondary" :disabled="store.blocked" @click="craft(o.id, o.c.name)">用 3 份制作</button>
        <button v-else-if="o.place" type="button" class="town-link" :disabled="store.blocked" @click="place(o.id, '', o.place)">收回</button>
      </div>
      <div v-if="o.made" class="places" role="group" :aria-label="'摆放' + o.name">
        <button v-for="p in places" :key="p" type="button" :aria-pressed="p === o.place" :disabled="store.blocked || p === o.place"
          @click="place(o.id, p, o.place)">{{ displayPlaces[p] }}</button>
      </div>
    </article>
    <div class="town-line town-col">
      <div class="town-row">
        <h3>风车展架</h3>
        <FarmArt v-if="book.windmill" :name="book.windmill" variant />
      </div>
      <button v-if="farm.beds.length < 24" type="button" class="town-link" @click="$emit('expand')">扩建到 24 块地后开放</button>
      <small v-else-if="!stable.length">留下一种变种，就能展示在风车上。</small>
      <label v-else class="town-row">选择留种品种
        <select :value="book.windmill" :disabled="store.blocked" @change="display">
          <option value="">收起展品</option>
          <option v-for="l in stable" :key="l.crop" :value="l.crop">{{ l.variant }}</option>
        </select>
      </label>
    </div>
    <RouterLink class="town-secondary" to="/town?page=flower">去花市招待回头客</RouterLink>
  </section>
</template>

<style scoped>
.workshop .item > div { flex: 1; }
.workshop .item .town-secondary { font-size: 13px; padding-inline: 6px; }
.workshop h3 { font-size: 17px; }
.places { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 6px; }
.places button, .workshop select {
  color: var(--town-ink); background: var(--town-plain); border: 1px solid var(--town-line);
  border-radius: 8px; font-size: 13px; padding: 7px; min-height: 39px;
}
.places button[aria-pressed=true] { color: var(--town-green); border-color: currentColor; background: var(--town-tint); font-weight: 750; }
@media (max-width: 370px) { .workshop .craft-art { width: 45px; } }
</style>
