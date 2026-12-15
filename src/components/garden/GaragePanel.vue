<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { GarageSlot } from '@/api/garden-showcase'
import { useGardenAction, coins } from './WalletActions'
import GarageScene from './GarageScene.vue'

const { store, submit, confirming } = useGardenAction()
const data = computed(() => store.garage)
const selectedId = ref('')
const selected = computed(() => data.value?.catalog.find(item => item.id === selectedId.value))
const names: Record<GarageSlot, string> = { plate: '车牌', backdrop: '车库背景', trail: '尾焰', car: '收藏座驾' }
const plate = ref('')
const validPlate = computed(() => /^[A-Z0-9]{3,6}$/.test(plate.value))
const preview = computed(() => {
  const current = { ...data.value?.equipped }
  if (selected.value) current[selected.value.slot] = selected.value.id
  return current
})
const owned = computed(() => selected.value && data.value?.owned.includes(selected.value.id))
const wearing = computed(() => selected.value && data.value?.equipped[selected.value.slot] === selected.value.id)
const custom = computed(() => selectedId.value === 'custom')
const changeText = computed(() => wearing.value && custom.value && data.value?.plate !== plate.value)
const locked = computed(() => confirming.value || store.loading || store.busy || !!store.pending || !store.identity)
const affordable = computed(() => !!selected.value && store.wallet && store.wallet.balance >= selected.value.price)
watch([() => store.identity, () => data.value?.plate], () => {
  plate.value = data.value?.plate ?? ''
}, { immediate: true, flush: 'sync' })
watch(() => store.identity, () => { selectedId.value = '' }, { flush: 'sync' })
async function activate() {
  const item = selected.value
  if (!item || !data.value?.joined || locked.value) return
  if (!owned.value) {
    if (!affordable.value) return
    await submit('确认解锁', '花费 ' + coins(item.price) + ' 游园币永久解锁「' + item.name + '」？解锁后可免费装配，不提升停车收益。',
      'garage-buy', { item: item.id, price: item.price })
    return
  }
  const enabled = !wearing.value || !!changeText.value
  if (enabled && custom.value && !validPlate.value) return
  if (await store.submit('garage-equip', { item: item.id, enabled, ...(enabled && custom.value ? { plate: plate.value } : {}) })) {
    selectedId.value = ''
  }
}
</script>

<template>
  <section v-if="data" class="fp-card garage-panel">
    <div class="garden-title"><h2>豪华车库 · 已解锁 {{ data.owned.length }} / {{ data.catalog.length }}</h2><RouterLink to="/parking">抢车位 ↗</RouterLink></div>
    <div class="garden-columns">
      <div>
        <GarageScene :equipped="preview" :plate="custom ? validPlate ? plate : 'FISHPI' : data.plate" />
        <div class="garden-title garage-caption">
          <strong>{{ selected ? '试装 · ' + selected.name : '当前陈列' }}</strong>
          <button v-if="selected" class="fp-control" type="button" :disabled="locked" @click="selectedId = ''">退出试装</button>
        </div>
        <p class="garden-note">收藏车与装饰展示在这里和抢车位的车库中。试装免费，外观不会增加收益或改变出停车辆。</p>
      </div>
      <div class="garage-buy">
        <div class="garage-items">
          <button v-for="item in data.catalog" :key="item.id" type="button" :aria-pressed="selectedId === item.id" :disabled="locked"
            @click="selectedId = item.id">
            <span>{{ names[item.slot] }}</span>
            <b>{{ item.name }}</b>
            <strong>{{ data.equipped[item.slot] === item.id ? '已装配' : data.owned.includes(item.id) ? '已解锁' : coins(item.price) + ' 币' }}</strong>
          </button>
        </div>
        <p v-if="!data.joined" class="garden-note">先到<RouterLink to="/parking">抢车位免费领车</RouterLink>，即可解锁外观。</p>
        <p v-else-if="!selected" class="garden-note">选择外观即可试装。每类同时装配一件。</p>
        <form v-else @submit.prevent="activate">
          <p v-if="custom && !owned" class="garden-note">解锁后可自定 3 至 6 位车牌号，随时免费更换。</p>
          <label v-if="custom && owned">车牌号 · 3 至 6 位大写字母或数字
            <input :value="plate" class="fp-control" maxlength="6" placeholder="FISHPI" autocomplete="off" :disabled="locked" @input="plate = ($event.target as HTMLInputElement).value.toUpperCase()">
          </label>
          <button type="submit" data-tone="primary" class="fp-control" :disabled="locked || (owned ? custom && !validPlate : !affordable)">
            {{ !owned ? '解锁 · ' + coins(selected.price) + ' 游园币' : changeText ? '免费更换号码' : wearing ? '卸下' : '免费装配' }}
          </button>
          <p v-if="!owned && !affordable" class="garden-note">{{ store.wallet ? '还差 ' + coins(selected.price - store.wallet.balance) + ' 币' : '暂未读到钱包余额' }}</p>
        </form>
      </div>
    </div>
  </section>
</template>

<style scoped>
.garage-panel { padding:clamp(14px,2vw,24px); }
.garage-caption { margin-top:.8rem; min-height:36px; }
.garage-items { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.55rem; margin-bottom:.85rem; }
.garage-items button { display:grid; text-align:left; gap:5px; min-width:0; font:inherit; padding:10px 12px; border-radius:10px; border:1px solid var(--fp-border); background:var(--fp-card); color:var(--fp-title); cursor:pointer; }
.garage-items button[aria-pressed=true] { border-color:var(--fp-primary); background:var(--fp-primary-soft); }
.garage-items span { font-size:12px; color:var(--fp-muted); }
.garage-items strong { font-size:13px; color:var(--gp-green); }
.garage-buy form, .garage-buy label { display:grid; gap:.6rem; }
.garage-buy input { text-transform:uppercase; }
</style>
