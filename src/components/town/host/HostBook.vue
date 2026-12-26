<script setup lang="ts">
import { computed, ref } from 'vue'
import { guestIds } from '@/api/v3-town-harvest'
import type { Host, HostGroup } from '@/api/v3-town-host'
import PetIcon from '@/components/pets/PetIcon.vue'
import { guests } from '../harvest/menu'
import { dishName, dishFor, invitations } from './banquet'
import HostDish from './HostDish.vue'
import HostStall from './HostStall.vue'

const props = defineProps<{ host: Host; exhibit: boolean }>()
defineEmits<{ back: []; prepare: [group: HostGroup]; exhibit: [] }>()
const fromEnd = ref(0)
const index = computed(() => Math.max(0, props.host.pages.length - 1 - fromEnd.value))
const page = computed(() => props.host.pages[index.value])
const missed = computed(() => guestIds.filter(id =>
  !props.host.pages.some(p => p.group === page.value?.group && p.guest === id)).map(id => guests[id].short))
</script>

<template>
  <div class="host-columns host-book">
    <HostStall :group="page?.group ?? host.active?.group ?? 'street'" :page="page" />
    <aside class="host-sheet">
      <template v-if="page">
        <div aria-live="polite" aria-atomic="true">
          <p class="host-kicker">{{ invitations[page.group].name }} · {{ page.day }}</p>
          <h2>{{ guests[page.guest].short }}又来了一趟</h2>
          <p class="host-copy">{{ invitations[page.group].ending[page.guest] }}</p>
        </div>
        <ol aria-label="当天的出餐次序">
          <li v-for="(id, i) in page.order" :key="id">
            <HostDish :name="dishFor(page, id)" />
            <b>{{ i + 1 }} · {{ guests[id].short }}</b>
            <span>{{ dishName(dishFor(page, id)) }}</span>
          </li>
        </ol>
        <div class="second-helping">
          <HostDish :name="page.dish" />
          <span>回访加菜<b>{{ dishName(page.dish) }}</b></span>
          <small>{{ missed.length ? '本桌还差' + missed.join('、') + '回访。' : '这桌三位都回来过了！' }}</small>
        </div>
        <div v-if="host.pages.length > 1" class="town-row flip">
          <button type="button" class="host-link" :disabled="index === 0" @click="fromEnd++">
            <PetIcon name="chevron" />上一篇
          </button>
          <small role="status">第 {{ index + 1 }} / {{ host.pages.length }} 篇</small>
          <button type="button" class="host-link" :disabled="fromEnd === 0" @click="fromEnd--">
            下一篇<PetIcon name="chevron" />
          </button>
        </div>
      </template>
      <div v-else>
        <p class="host-kicker">东家手记</p>
        <h2>等一位回头客</h2>
        <p class="host-copy">招待完回头客，这里就会留下一篇故事。换个出餐顺序，还能遇见另外两位街坊。</p>
      </div>
      <button v-if="!host.active && page" type="button" class="town-cta" @click="$emit('prepare', page.group)">
        再请这一桌<PetIcon name="chevron" />
      </button>
      <button v-else type="button" class="town-cta" @click="$emit('back')">
        {{ host.active ? '接着招待' : '去请客' }}
      </button>
      <button v-if="page && exhibit && !host.active" type="button" class="town-secondary" @click="$emit('exhibit')">
        去三年小展<PetIcon name="chevron" />
      </button>
      <small>手记仅自己可见。同一桌、同一位回头客只留最近一次。</small>
    </aside>
  </div>
</template>

<style scoped>
.host-book ol {
  display: grid; gap: 6px; grid-template-columns: repeat(3, minmax(0, 1fr)); list-style: none;
  margin: 0; padding: 0; line-height: 1.6;
}
.host-book li { display: grid; justify-items: center; font-size: 13px; min-width: 0; }
.host-book li b { color: var(--town-green); font-size: 14px; }
.host-book .host-dish { width: clamp(46px, 4.3vw, 60px); }
.second-helping {
  display: grid; align-items: center; grid-template-columns: auto auto 1fr; gap: 10px;
  padding: 9px 0; border-block: 1px dashed var(--town-line); color: var(--town-amber); font-size: 13px;
}
.second-helping b { display: block; font-size: 14px; color: var(--town-ink); }
.second-helping small { justify-self: end; text-align: end; text-wrap: balance; }
.host-book .flip { margin-block: -6px; }
.flip button:first-child svg { transform: rotate(180deg); }
@media (max-width: 400px), (max-width: 880px) and (max-height: 510px) {
  .host-book li, .second-helping { font-size: 12px; }
  .second-helping { gap: 6px; padding-block: 5px; }
  .host-book .host-dish { width: 39px; }
}
</style>
