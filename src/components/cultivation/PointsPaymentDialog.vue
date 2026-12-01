<script setup lang="ts">
import { inject, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { siteDialogCountKey } from '@/composables/useDialog'

const props = defineProps<{
  item: string; price: number; balance: number; drawChance?: number; locked: boolean
}>()
const emit = defineEmits<{ cancel: []; confirm: [] }>()
const dialog = ref<HTMLDialogElement>()
const titleId = useId(), itemId = useId(), detailId = useId()
const points = (amount: number) => amount.toLocaleString('zh-CN')
const siteDialogs = inject(siteDialogCountKey, null)

function cancel() {
  dialog.value?.close()
  emit('cancel')
}
function pay() {
  if (!dialog.value?.open || props.locked || props.price > props.balance || siteDialogs?.value) return
  dialog.value.close()
  emit('confirm')
}
onMounted(() => {
  if (siteDialogs?.value) cancel()
  else dialog.value?.showModal()
})
// 全站弹窗出现时，修仙工作台会暂时关闭。把尚未确认的扣款也一起收起。
if (siteDialogs) watch(siteDialogs, count => { if (count > 0) cancel() }, { flush: 'sync' })
onBeforeUnmount(() => { if (dialog.value?.open) dialog.value.close() })
</script>

<template>
  <dialog ref="dialog" class="points-payment" :aria-labelledby="titleId" :aria-describedby="itemId + ' ' + detailId" @cancel.stop.prevent="cancel">
    <h2 :id="titleId">确认使用社区积分</h2>
    <div class="payment-item">
      <slot name="icon" />
      <div :id="itemId"><small>{{ drawChance === undefined ? '永久兑换' : '定向抽取一次' }}</small><h3>{{ item }}</h3></div>
    </div>
    <div :id="detailId">
      <div class="payment-cost"><span>本次扣除</span><strong>{{ points(price) }} 社区积分</strong></div>
      <p class="payment-balance">社区积分余额 <b>{{ points(balance) }}</b> → 支付后 <b>{{ points(balance - price) }}</b></p>
      <p v-if="drawChance !== undefined" class="payment-odds">本次命中率 {{ drawChance }}%，未抽中也会扣除本次积分。</p>
    </div>
    <footer>
      <button type="button" autofocus @click="cancel">取消</button>
      <button type="button" class="cult-primary" :disabled="locked || price > balance" @click="pay">确认支付 {{ points(price) }} 社区积分</button>
    </footer>
  </dialog>
</template>

<style scoped>
.points-payment { position: fixed; inset: 0; margin: auto; box-sizing: border-box; width: min(24rem, calc(100vw - 2rem)); max-height: calc(100dvh - 2rem); overflow: auto; padding: 1.35rem;
  border: 1px solid var(--cult-gilt); border-radius: .65rem; background: var(--cult-paper); color: var(--cult-ink); box-shadow: var(--cult-shadow); }
.points-payment::backdrop { background: rgb(15 33 27 / .52); }
.points-payment h2 { margin: 0; font: 600 1.35rem/1.35 var(--cult-display); }
.payment-item { display: flex; align-items: center; gap: .7rem; margin-block: .85rem; }
.payment-item :slotted(img) { width: 4rem; height: 3.5rem; object-fit: contain; }
.payment-item small, .payment-balance { color: var(--cult-reading); }
.payment-item h3 { margin: .15rem 0 0; font: 600 1.15rem var(--cult-display); }
.payment-cost, .points-payment footer { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: .5rem; }
.payment-cost { border-top: 1px solid var(--cult-line); padding-top: .8rem; }
.payment-cost strong { color: var(--cult-cinnabar); font-size: 1.2rem; font-variant-numeric: tabular-nums; }
.payment-balance, .payment-odds { margin: .45rem 0 0; font-size: .9rem; }
.payment-balance b { color: var(--cult-ink); font-variant-numeric: tabular-nums; }
.points-payment footer { justify-content: flex-end; margin-top: 1.1rem; }
</style>
