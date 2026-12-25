<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { dishes, type Town, type TownDish } from '@/api/v3-town'
import { useTownStore } from '@/stores/town'
import { gameScene } from '@/utils/parkGameArt'
import PetIcon from '@/components/pets/PetIcon.vue'
import TownArt from './TownArt.vue'
import { ingredients, menu, type Ingredient, type TownPanel } from './town'

const props = defineProps<{ state: Town }>()
const emit = defineEmits<{ open: [panel: TownPanel] }>()
const game = useTownStore()
const remaining = computed(() => dishes.find(id => !props.state.recipes.includes(id)))
const dish = ref<TownDish>(remaining.value ?? dishes[0])
const chosen = ref<Ingredient[]>([])
const cooked = computed(() => props.state.recipes.includes(dish.value))
const guest = computed(() => menu[dish.value])
const message = ref('')
watch([dish, cooked], () => { chosen.value = []; message.value = '' })
function choose(id: Ingredient) {
  if (game.blocked) return
  message.value = ''
  if (chosen.value.includes(id)) chosen.value = chosen.value.filter(item => item !== id)
  else if (chosen.value.length < 2) chosen.value.push(id)
  else message.value = '已经选好两样了，点一下选中的备料可以换掉它。'
}
async function cook() {
  const [first, second] = chosen.value
  if (!first || !second || cooked.value || game.blocked) return
  const ok = await game.submit('cook', { customer: guest.value.customer, first, second })
  if (!ok && !game.pending && !game.stale && game.error) {
    message.value = game.error
    game.error = ''
  }
}
</script>

<template>
  <div class="town-row">
    <h2>夜市鱼丸摊</h2><small>个人菜谱 {{ state.recipes.length }} / 3</small>
  </div>
  <div class="town-picks town-dishes" role="group" aria-label="今晚的客人">
    <button v-for="id in dishes" :key="id" type="button" :disabled="game.busy" :aria-pressed="id === dish" @click="dish = id">
      <img :src="gameScene(id)" alt="" />{{ menu[id].guest }}<PetIcon v-if="state.recipes.includes(id)" name="check" />
    </button>
  </div>
  <template v-if="!cooked">
    <div class="town-col town-request">
      <strong>{{ guest.guest }}</strong>
      <p>“{{ guest.wish }}”</p>
    </div>
    <div class="town-row"><b>为鱼丸配两样东西</b><small>{{ chosen.length }} / 2</small></div>
    <div class="town-picks ingredients" role="group" aria-label="摊主的备料">
      <button v-for="(name, id) in ingredients" :key="id" type="button" :aria-pressed="chosen.includes(id)" :disabled="game.blocked" @click="choose(id)">
        <TownArt :name="id" />{{ name }}<PetIcon v-if="chosen.includes(id)" name="check" />
      </button>
    </div>
    <p v-if="message" class="town-kicker" role="status">{{ message }}</p>
    <button class="town-cta" type="button" :disabled="game.blocked || chosen.length !== 2" @click="cook">开锅出餐</button>
    <small>摊主提供备料，选错可以重来。做好第一道菜就能拿到风铃线。</small>
  </template>
  <div v-else class="town-col served">
    <img :src="gameScene(dish)" :alt="guest.name" />
    <h3>{{ guest.name }}</h3>
    <p>菜谱和风铃线已经收进手记。</p>
    <button v-if="remaining" type="button" class="town-cta" @click="dish = remaining">招呼下一位客人</button>
    <button type="button" :class="remaining ? 'town-secondary' : 'town-cta'" @click="emit('open', 'book')">翻开收藏</button>
  </div>
  <button v-if="state.shift" type="button" class="town-row town-line town-link" @click="emit('open', 'shift')">
    {{ state.shift.active ? '继续换班掌勺' : '去换班掌勺' }}<PetIcon name="chevron" />
  </button>
  <button v-if="state.harvest" type="button" class="town-row town-line town-link" @click="emit('open', 'harvest')">
    去丰收夜市摆餐车<PetIcon name="chevron" />
  </button>
  <RouterLink to="/partners?tab=stall&from=town" class="town-row town-line town-link">
    {{ state.market.order ? '去搭子摊位查看客单' : '和搭子做联名菜谱' }}<PetIcon name="chevron" />
  </RouterLink>
</template>

<style scoped>
.town-request { padding: 12px 14px; border-radius: 12px 12px 12px 2px; background: var(--town-tint); gap: 4px; }
.town-request strong { color: var(--town-green); }
.served { text-align: center; }
.served img { width: min(52%, 180px); margin: 5px auto; }
.town-picks.ingredients button { padding-block: 9px; }
</style>
