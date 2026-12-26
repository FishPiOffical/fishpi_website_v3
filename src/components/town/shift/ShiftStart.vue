<script setup lang="ts">
import { gameScene } from '@/utils/parkGameArt'
import { computed, ref } from 'vue'
import { dishes, type Town, type TownDish } from '@/api/v3-town'
import { guestIds, type Guest } from '@/api/v3-town-harvest'
import type { ShiftLead, TownShift } from '@/api/v3-town-shift'
import { useTownStore } from '@/stores/town'
import PetIcon from '@/components/pets/PetIcon.vue'
import { guests } from '../harvest/menu'
import { menu } from '../town'
import { invitations, openings, roles, stallLink } from './counter'
import ShiftScene from './ShiftScene.vue'

const props = defineProps<{ shift: TownShift; market: Town['market'] }>()
const game = useTownStore()
const guest = ref<Guest>('boat')
const favorite = ref<TownDish>(dishes.find(id => props.shift.pages.filter(p => p.dish === id).length < 3) ?? dishes[0])
const lead = ref<ShiftLead>('listen')
const ticket = ref('')
const offer = computed(() => props.shift.offers.find(o => o.ticket === ticket.value))
const stale = computed(() => !!ticket.value && !offer.value)
const pick = computed(() => lead.value === 'listen' ? guest.value : offer.value?.dish ?? favorite.value)
const joined = computed(() => props.market.order === 'invited' ? '查看邀请'
  : props.market.order === 'accepted' ? '查看已接的客单' : '去双人摊')
function choose(id: Guest | TownDish) {
  if (game.blocked) return
  const name = guestIds.find(g => g === id)
  if (name) {
    guest.value = name
    lead.value = 'listen'
    return
  }
  const dish = dishes.find(d => d === id)
  if (dish) {
    const match = props.shift.offers.find(o => o.dish === dish)
    if (ticket.value && !match) return
    if (ticket.value && match) ticket.value = match.ticket
    favorite.value = dish
    lead.value = 'cook'
  }
}
// 从手记带回主菜，保留匹配的客单。只有玩家点开摊才会提交。
function prepare(dish: TownDish) {
  if (offer.value?.dish !== dish) ticket.value = ''
  favorite.value = dish
  lead.value = 'cook'
}
defineExpose({ prepare })

function start() {
  if (game.blocked || stale.value) return
  void game.submit('shift-start', { lead: lead.value, pick: pick.value, ticket: ticket.value })
}
</script>

<template>
  <ShiftScene :pick="pick" :disabled="game.blocked" :available="ticket ? shift.offers.map(o => o.dish) : undefined" @choose="choose" />
  <section class="shift-sheet" aria-label="开摊">
    <div class="opening-title">
      <div class="shift-kicker">第二年 · 秋夜</div>
      <h2>{{ lead === 'listen' ? '先听谁点菜？' : '哪道鱼丸打头阵？' }}</h2>
    </div>
    <div class="shift-tabs" role="group" aria-label="开摊方式">
      <button v-for="(title, key) in openings" :key="key" type="button" :disabled="game.blocked"
        :aria-pressed="lead === key" @click="lead = key">{{ title }}</button>
    </div>
    <div class="preface" aria-live="polite">
      <template v-if="lead === 'listen'">
        <h3>{{ guests[guest].name }}</h3>
        <p>“{{ invitations[guest] }}”</p>
        <small>点客人选首位。先分主菜，换位后再配小食。</small>
      </template>
      <template v-else>
        <h3>{{ menu[offer?.dish ?? favorite].name }}</h3>
        <p>先配好三份小食，再听街坊的要求，帮他们找座位。</p>
        <small>{{ offer ? '双人摊做过的主菜都可以点。' : '点桌上的主菜，选今晚的招牌。' }}</small>
      </template>
    </div>
    <section class="shift-origins">
      <div class="town-row">
        <strong>双人摊的成果</strong>
        <RouterLink :to="stallLink" class="town-inline town-link">{{ joined }}<PetIcon name="chevron" /></RouterLink>
      </div>
      <div v-if="shift.offers.length || stale" role="group" aria-label="今晚的搭档" class="tickets">
        <button type="button" :disabled="game.blocked" :aria-pressed="!ticket" @click="ticket = ''">
          <PetIcon name="shop" />街坊
        </button>
        <button v-for="item in shift.offers" :key="item.ticket" type="button" :disabled="game.blocked"
          :aria-pressed="ticket === item.ticket" :aria-label="'带上' + menu[item.dish].name + '，上回' + roles[item.role] + '，' + item.stars + '星'"
          @click="ticket = item.ticket">
          <img :src="gameScene(item.dish)" alt="" width="40" height="29" />
          {{ menu[item.dish].name.slice(0, 2) }}
        </button>
      </div>
      <small role="status">
        <template v-if="stale">这张出餐单已更新，请重新选一张，或选街坊。</template>
        <template v-else-if="offer">上回{{ roles[offer.role] }} · {{ offer.stars }} 星{{ menu[offer.dish].name }}。搭子不必在线。</template>
        <template v-else-if="shift.offers.length">可带一张出餐单。跟街坊也能集齐 9 道招牌。</template>
        <template v-else>双人摊出餐后，双方都能带菜来。和街坊也能集齐 9 道招牌。</template>
      </small>
    </section>
    <button class="town-cta" type="button" :disabled="game.blocked || stale" @click="start">
      {{ offer ? '带上联名菜开摊' : '和街坊开摊' }}<PetIcon name="chevron" />
    </button>
  </section>
</template>

<style scoped>
.preface { display: grid; gap: 6px; }
.preface p { min-height: 3.2em; }
.preface h3 { color: var(--town-amber); }
.shift-origins { display: grid; gap: 6px; border-top: 1px dashed var(--town-line); padding-top: 5px; }
.shift-origins a { font-size: 13px; min-height: 44px; gap: 3px; }
.shift-origins a svg { width: 14px; }
.tickets { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 5px; }
.tickets button {
  border: 1px solid var(--town-line); border-radius: 9px; display: grid;
  justify-items: center; padding: 4px 1px; background: var(--town-plain); font-size: 12px;
}
.tickets button[aria-pressed=true] {
  background: var(--town-tint); color: var(--town-green); border-color: currentColor; box-shadow: inset 0 0 0 1px;
  font-weight: 800;
}
.tickets :is(img, svg) { height: 29px; width: 40px; object-fit: contain; }
@media (max-width: 520px) {
  .opening-title { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px; }
  .opening-title .shift-kicker { order: 1; letter-spacing: .05em; }
  .preface { display: block; }
  .preface h3 { display: inline; font-size: 16px; margin-right: .5em; }
  .preface p { display: inline; }
  .preface small { display: block; margin-top: 3px; }
  .shift-origins { padding-top: 0; gap: 4px; }
}
</style>
