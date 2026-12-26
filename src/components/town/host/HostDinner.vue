<script setup lang="ts">
import { computed, ref } from 'vue'
import { useTownStore } from '@/stores/town'
import { dishes } from '@/api/town-catalog'
import { dishIds, guestIds, type Guest } from '@/api/v3-town-harvest'
import { mixedMenu, servesInOrder, servesTaste,
  type HostActive, type HostDish as Meal, type HostMenu, type HostOrder } from '@/api/v3-town-host'
import PetIcon from '@/components/pets/PetIcon.vue'
import { guests } from '../harvest/menu'
import HostDish from './HostDish.vue'
import HostTable from './HostTable.vue'
import { dishName, invitations, nameOrder, tasteFor } from './banquet'

const props = defineProps<{ active: HostActive; disabled: boolean }>()
const game = useTownStore()
// 同一桌重读、看手记或去钱包都保留试排。父组件只在已确认的进度变化时重建此处。
const mode = computed(() => props.active.order ? 'return' : props.active.menu ? 'order' : 'cook')
const party = computed(() => invitations[props.active.group])
const selected = ref<Guest | undefined>(props.active.menu ? undefined : 'boat')
const draft = ref<Partial<Record<Guest, Meal>>>({})
const positions = ref<Guest[]>([])
const again = ref<Meal>()
const feedback = ref('')
const courses = [{ title: '小食', items: dishIds }, { title: '鱼丸', items: dishes }]
const seats = computed(() => guestIds.map((guest, i) => ({
  guest, dish: props.active.menu?.[i] ?? draft.value[guest],
  position: (props.active.order ?? positions.value).indexOf(guest) + 1,
  hint: tasteFor(props.active.group, guest).name,
})))
const menu = computed<HostMenu | undefined>(() => {
  const { boat, post, herb } = draft.value
  if (boat && post && herb) return [boat, post, herb]
})
const order = computed<HostOrder | undefined>(() => {
  const [a, b, c] = positions.value
  if (a && b && c) return [a, b, c]
})
const visitor = computed(() => props.active.order?.[1])
const wrongGuest = computed(() => !!visitor.value && selected.value !== visitor.value)
const choice = computed(() => mode.value === 'return' ? again.value : selected.value && draft.value[selected.value])
const allowed = computed(() => {
  if (feedback.value) return false
  if (mode.value === 'cook') return !!menu.value && mixedMenu(menu.value)
  if (mode.value === 'order') return !!order.value && servesInOrder(props.active.group, order.value)
  return !wrongGuest.value && !!again.value
})
const request = computed(() => {
  const guest = selected.value
  if (mode.value === 'cook' && guest) return guests[guest].name + '说，' + tasteFor(props.active.group, guest)[guest]
  if (mode.value === 'order') return party.value.hurry
  if (!guest || wrongGuest.value) return '第二位吃上饭的客人回来了。记得是哪一位吗？'
  return guests[guest].name + '想换一道菜，口味还要和刚才一样。'
})
const guidance = computed(() => {
  if (feedback.value) return feedback.value
  if (mode.value === 'cook') {
    if (!menu.value) return '给三个人各点一道，小食和鱼丸都要有。'
    return allowed.value ? '三道菜齐了。点客人还能改菜。' : '小食和鱼丸各要有一道。点一位客人换换菜。'
  }
  if (mode.value === 'order') {
    if (!order.value) return '第二位吃上饭的客人还会再回来。'
    return allowed.value ? '轮到' + guests[order.value[1]].short + '回访了。' : '有一位等不及了。再排一排，别耽误赶路。'
  }
  if (!selected.value) return '先点桌边的一位客人，再选一道菜。'
  if (wrongGuest.value) return '再想想，这位是第' + (props.active.order!.indexOf(selected.value) + 1) + '个吃上的。'
  if (again.value) return '再来一份' + dishName(again.value) + '，正合心意。'
  return '刚才吃的是' + dishName(props.active.menu![guestIds.indexOf(selected.value)]!) + '。'
})
const captions = {
  cook: { title: '拟定菜单', action: '定下菜单' }, order: { title: '安排出餐', action: '按序上菜' },
  return: { title: '招待回访', action: '招待回头客' },
}

function choose(guest: Guest) {
  if (props.disabled) return
  feedback.value = ''
  if (mode.value === 'order') {
    const at = positions.value.indexOf(guest)
    if (at < 0) positions.value.push(guest)
    else positions.value.splice(at, 1)
  } else {
    if (selected.value !== guest) again.value = undefined
    selected.value = guest
  }
}
function pick(dish: Meal) {
  const guest = selected.value
  if (props.disabled || !guest || wrongGuest.value) return
  feedback.value = ''
  if (visitor.value) again.value = undefined
  if (!servesTaste(props.active.group, guest, dish)) {
    feedback.value = guests[guest].short + '想要的是「' + tasteFor(props.active.group, guest).name + '」，再选一道。'
    return
  }
  if (visitor.value) {
    if (props.active.menu![guestIds.indexOf(guest)] === dish) feedback.value = '这道刚才吃过了，想尝尝另一道。'
    else again.value = dish
  } else {
    draft.value[guest] = dish
    selected.value = guestIds.find(person => !draft.value[person]) ?? guest
  }
}
function save() {
  if (!allowed.value || props.disabled) return
  if (mode.value === 'cook' && menu.value) void game.submit('host-menu', { menu: menu.value })
  if (mode.value === 'order' && order.value) void game.submit('host-serve', { order: order.value })
  if (mode.value === 'return' && again.value && selected.value) {
    void game.submit('host-return', { guest: selected.value, dish: again.value })
  }
}
function cancel() {
  if (!props.disabled) void game.submit('host-cancel', {}, {
    title: '确认散席', message: '这桌未完成的安排会取消。已经收好的回访手记都会留下。',
  })
}
</script>

<template>
  <div class="host-columns" :class="'host-' + mode">
    <HostTable :seats="seats" :selected="selected" :mode="mode" :disabled="disabled" @choose="choose" />
    <aside class="host-sheet">
      <div>
        <p class="host-kicker">{{ party.name }} · {{ mode === 'cook' ? 1 : mode === 'order' ? 2 : 3 }} / 3</p>
        <h2>{{ captions[mode].title }}</h2>
        <p class="host-copy" aria-live="polite">{{ request }}</p>
      </div>
      <section v-if="mode === 'order'" class="host-arrange" aria-label="出餐顺序">
        <div class="town-row">
          <strong>按顺序点三位客人</strong>
          <button type="button" class="host-link" :disabled="!positions.length || disabled" @click="positions = []">
            <PetIcon name="refresh" />重排
          </button>
        </div>
        <ol aria-live="polite">
          <li v-for="i in 3" :key="i" :class="{ filled: positions[i - 1] }">
            <b>{{ i }}</b>{{ positions[i - 1] ? guests[positions[i - 1]!].short : '待选' }}
          </li>
        </ol>
      </section>
      <div v-else>
        <p v-if="active.order" class="host-served">刚才的次序　{{ nameOrder(active.order) }}</p>
        <div class="host-meals">
          <section v-for="course in courses" :key="course.title" :aria-label="course.title">
            <h3>{{ course.title }}</h3>
            <button v-for="item in course.items" :key="item" type="button" :data-dish="item"
              :aria-pressed="choice === item" :disabled="disabled || wrongGuest" @click="pick(item)">
              <HostDish :name="item" />{{ dishName(item) }}
            </button>
          </section>
        </div>
      </div>
      <div>
        <p class="host-status" role="status" :class="{ warning: feedback || (selected && wrongGuest)
          || (!allowed && (menu || order)) }">{{ guidance }}</p>
        <button type="button" class="town-cta" :disabled="!allowed || disabled" @click="save">
          {{ captions[mode].action }}<PetIcon name="chevron" />
        </button>
      </div>
      <div class="host-exit town-row">
        <span>{{ game.busy ? '正在保存…' : game.stale || game.pending ? '等核对后再继续。' : '确认每一步后可续玩。' }}</span>
        <button type="button" class="host-link" :disabled="disabled" @click="cancel">散席</button>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.host-status { font-size: 14px; line-height: 1.6; color: var(--town-green); margin-bottom: 10px; }
.host-status.warning { color: var(--town-danger); }
.host-meals { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.host-meals section { display: grid; gap: 7px; }
.host-meals h3 { font-size: 16px; text-align: center; }
.host-meals button {
  display: flex; align-items: center; justify-content: start; min-height: 50px;
  gap: 6px; padding-inline: 7px; font-size: 14px; font-weight: 700; border: 1px solid var(--town-line);
  border-radius: 10px; background: var(--town-plain); touch-action: manipulation;
}
.host-meals .host-dish { width: clamp(32px, 3vw, 42px); }
.host-meals button:disabled { opacity: .68; }
.host-meals button:enabled:hover { border-color: var(--town-green); }
.host-meals [aria-pressed=true] {
  background: var(--town-tint); color: var(--town-green); border-color: currentColor; box-shadow: 0 0 0 1px;
}
.host-exit {
  color: var(--town-muted); font-size: 13px; margin-bottom: -10px; border-top: 1px dashed var(--town-line);
}
.host-served { text-align: center; color: var(--town-green); margin-bottom: 11px; font-size: 14px; }
.host-arrange ol {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px;
  list-style: none; padding: 0; margin: 8px 0;
}
.host-arrange li {
  display: flex; justify-content: center; align-items: center; gap: 5px; border-radius: 9px;
  min-height: 48px; border: 1px dashed var(--town-line); color: var(--town-muted); font-weight: 700;
}
.host-arrange li.filled { border: 1px solid; color: var(--town-green); background: var(--town-tint); }
.host-arrange b {
  display: grid; place-items: center; border-radius: 50%; background: var(--town-plain); width: 20px; aspect-ratio: 1; font-size: 13px;
}
@media (max-width: 1160px) {
  .host-meals button { font-size: 13px; min-height: 46px; }
  .host-meals .host-dish { width: 33px; }
}
@media (max-width: 440px), (max-width: 880px) and (max-height: 510px) {
  .host-meals { gap: 6px; }
  .host-meals section { gap: 5px; }
  .host-meals h3 { font-size: 15px; }
  .host-meals button { padding-inline: 5px; gap: 4px; }
  .host-meals .host-dish { width: 29px; }
  .host-status { font-size: 13px; margin-bottom: 7px; }
  .host-served { font-size: 13px; margin-bottom: 7px; }
  .host-exit { font-size: 12px; }
}
</style>
