<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import type { LimitedProduct, LimitedProductId } from '@/api/v3-limited-shop'
import { useLimitedShopStore } from '@/stores/limitedShop'
import { useAuthStore } from '@/stores/auth'
import { formatDateTime } from '@/utils/time'
import { avatarStyle, avatarUrl } from '@/utils/avatar'
import { topSiteDialog } from '@/composables/useDialog'
import FpDialog from '@/components/FpDialog.vue'
import LimitedArtwork from './LimitedArtwork.vue'

const details: Record<LimitedProductId, { type: string; note: string }> = {
  'night-voyage': {
    type: '限定头像框',
    note: '佩戴后，新发的聊天消息优先使用夜航。卸下后恢复原头像框，历史消息保持原样。',
  },
  aquarium: { type: '主页背景', note: '佩戴后展示在你的个人主页。可随时卸下，原有资料保留。' },
  moonrise: {
    type: '私人纪念章',
    note: '每人限购一枚，购买后默认展示。隐藏或展示会同步到主页和新发的聊天消息，历史消息保持原样。',
  },
  lighthouse: {
    type: '互助赞助',
    note: '全站同时仅一席。赞助人将在互助入口公开展示。积分的 50% 回收，30% 用于社区任务，20% 用于新人和好帖。',
  },
}
const auth = useAuthStore()
const shop = useLimitedShopStore()
const { inventory, selected, product, confirming, pending } = storeToRefs(shop)
const displayName = computed(() => auth.account?.userNickname || auth.account?.userName)
const portrait = computed(() => avatarStyle(avatarUrl(auth.account, 'large'), selected.value === 'aquarium' ? 84 : 186))
const sponsor = computed(() => inventory.value?.lighthouse)
const previewName = computed(() => sponsor.value ? sponsor.value.userNickname || sponsor.value.userName || '匿名赞助人' : displayName.value)
const canRepeat = (p: LimitedProduct) => p.productId === 'night-voyage' || p.productId === 'aquarium'
const action = (p: LimitedProduct) => p.productId === 'lighthouse' ? '赞助' : canRepeat(p) && p.owned ? '续期' : '购买'
const term = (p: LimitedProduct) => p.days ? p.days + ' 天' : '永久'
const wearAction = (p: LimitedProduct) => p.productId === 'moonrise' ? (p.equipped ? '隐藏' : '展示') : (p.equipped ? '卸下' : '佩戴')
const number = (n: number) => n.toLocaleString('zh-CN')
const occupied = computed(() => selected.value === 'lighthouse' && !!sponsor.value)
const bought = computed(() => selected.value === 'moonrise' && product.value?.owned)
const paused = ref(false)
const artwork = ref<InstanceType<typeof LimitedArtwork>>()
const cancel = ref<HTMLButtonElement>()
const closeButton = ref<HTMLButtonElement>()
const route = useRoute()
watch(() => route.fullPath, () => {
  // 网络中断可能触发全站离线页跳转，此时仍需能在原弹窗中核对收费结果。
  if (shop.open && !(route.name === 'offline' && pending.value)) shop.close()
})
watch(() => shop.open, () => { paused.value = false })

// 二次确认先聚焦取消键，避免键盘连按直接扣分。只约束当前顶层弹窗。
watch(closeButton, (button, _, cleanup) => {
  if (!button) return
  const trigger = document.activeElement
  button.focus({ preventScroll: true })
  function trap(event: KeyboardEvent) {
    if (event.key !== 'Tab' || event.defaultPrevented) return
    const dialog = topSiteDialog()
    if (!dialog?.contains(cancel.value ?? button ?? null)) return
    const targets = [...dialog.querySelectorAll<HTMLButtonElement>('button:enabled')]
    const target = event.shiftKey ? targets[0] : targets.at(-1)
    if (document.activeElement === target || !dialog.contains(document.activeElement)) {
      event.preventDefault()
      ;(event.shiftKey ? targets.at(-1) : targets[0])?.focus()
    }
  }
  document.addEventListener('keydown', trap)
  cleanup(() => {
    document.removeEventListener('keydown', trap)
    if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
  })
})
watch(cancel, (button, previous) => {
  if (button) button.focus()
  else if (previous && shop.open) {
    const purchase = closeButton.value?.closest('.limited-shop')?.querySelector<HTMLButtonElement>('[data-limited-buy]:enabled')
    ;(purchase ?? closeButton.value)?.focus({ preventScroll: true })
  }
}, { flush: 'post' })

function choose(id: LimitedProductId) {
  if (shop.busy || pending.value || confirming.value) return
  shop.notice = shop.writeError = ''
  selected.value = id
}
</script>

<template>
  <FpDialog :open="shop.open" title="深海鎏金" hide-header flush :width="680" @close="shop.close">
    <section class="limited-shop">
      <header class="heading">
        <h2>深海鎏金</h2>
        <span v-if="inventory" class="balance">余额 <strong>{{ number(inventory.balance) }}</strong> 积分</span>
        <button ref="closeButton" type="button" aria-label="关闭" class="close" @click="shop.close">✕</button>
      </header>

      <p v-if="shop.writeError" role="alert" class="warning">{{ shop.writeError }}</p>
      <p v-if="shop.notice" role="status" class="notice">{{ shop.notice }}</p>
      <div v-if="pending && !shop.busy" class="recovery">
        <span>{{ details[pending.productId].type }} · {{ pending.kind === 'buy' ? number(pending.price) + ' 积分' : '展示设置' }}待核对</span>
        <button type="button" class="light" @click="shop.retry">恢复原操作</button>
      </div>
      <p v-if="!auth.isLoggedIn" class="state">请登录后查看限定外观。</p>
      <p v-else-if="shop.error" role="alert" class="state">
        {{ shop.error }} <button type="button" class="light" @click="shop.load">重新读取</button>
      </p>
      <p v-else-if="shop.loading || shop.busy" class="state" role="status">{{ shop.busy ? '正在确认操作…' : '正在读取限定外观…' }}</p>
      <template v-else-if="inventory && product">
        <div class="choices" role="group" aria-label="选择限定外观">
          <button v-for="item in inventory.list" :key="item.productId" type="button"
            :aria-pressed="item.productId === selected" :disabled="!!pending || !!confirming"
            :data-limited-product="item.productId" @click="choose(item.productId)">
            <strong>{{ item.name }}</strong>
            <span>{{ details[item.productId].type }}</span>
          </button>
        </div>

        <div class="stage" :class="{ wide: selected === 'aquarium' || selected === 'lighthouse' }">
          <LimitedArtwork :key="selected" ref="artwork" :product-id="selected" :animated="!paused && !confirming && shop.open">
            <span v-if="selected === 'night-voyage'" class="portrait" :style="portrait" />
            <span v-else-if="selected === 'aquarium'" class="cover">
              <span class="portrait" :style="portrait" />
              <strong>{{ displayName }}</strong>
            </span>
            <span v-else-if="selected === 'lighthouse'" class="cover beacon">
              <strong>点亮灯塔</strong>
              <span>{{ occupied ? '本期赞助人' : '赞助预览' }} · {{ previewName }}</span>
            </span>
          </LimitedArtwork>
          <button v-if="artwork?.motionAllowed" class="motion" type="button" @click="paused = !paused">{{ paused ? '播放动效' : '暂停动效' }}</button>
        </div>

        <div class="detail">
          <div class="summary">
            <h3>{{ product.name }}</h3>
            <span>{{ number(product.price) }} 积分 / {{ term(product) }}</span>
          </div>
          <p>{{ details[selected].note }}</p>
          <p v-if="canRepeat(product)">购买后手动佩戴，续期叠加时长，不自动扣费。</p>
          <div v-if="occupied && sponsor" class="status">本期已有人赞助，{{ formatDateTime(sponsor.expiresAt) }} 到期。</div>
          <div v-else-if="product.owned" class="status">
            {{ product.equipped ? '展示中' : '未展示' }} · {{ product.expiresAt ? formatDateTime(product.expiresAt) + ' 到期' : '永久拥有' }}
          </div>
          <div v-else-if="product.expiresAt" class="status">已于 {{ formatDateTime(product.expiresAt) }} 到期</div>
          <div v-if="!pending" class="actions">
            <button type="button" class="reload" @click="shop.load">刷新状态</button>
            <span v-if="!bought && !occupied && inventory.balance < product.price">还差 {{ number(product.price - inventory.balance) }} 积分</span>
            <button v-if="product.owned && selected !== 'lighthouse'" type="button" class="light"
              :disabled="shop.blocked || !!confirming" @click="shop.wear">{{ wearAction(product) }}</button>
            <button v-if="!bought && !occupied" class="gold" type="button" aria-haspopup="dialog" data-limited-buy
              :disabled="!shop.canBuy(product) || !!confirming" @click="shop.ask">{{ action(product) }} · {{ number(product.price) }} 积分</button>
          </div>
        </div>
      </template>
    </section>
  </FpDialog>

  <FpDialog :open="!!confirming && shop.open" :title="confirming ? '确认' + action(confirming) : ''" layer="top" :width="408"
    @close="confirming = null">
    <template v-if="confirming && inventory">
      <strong>{{ confirming.name }} · {{ term(confirming) }}</strong>
      <p>本次扣除 <strong>{{ number(confirming.price) }} 积分</strong>，预计余额 {{ number(inventory.balance - confirming.price) }} 积分。</p>
      <p v-if="canRepeat(confirming)">
        {{ confirming.owned ? '从当前有效期结束时起续期，保留佩戴状态。' : '购买后请手动佩戴。' }}不会自动续费。
      </p>
      <p v-else>{{ details[confirming.productId].note }}</p>
      <div class="confirm-actions">
        <button ref="cancel" type="button" class="cancel" @click="confirming = null">取消</button>
        <button type="button" class="accept" @click="shop.confirm">确认{{ action(confirming) }}</button>
      </div>
    </template>
  </FpDialog>
</template>

<style scoped lang="scss">
.limited-shop {
  --sand: #ffdfa4;
  --subtle: #b2c8dc;
  --line: #36506a;
  --display: "Songti SC", "Noto Serif CJK SC", STSong, serif;
  color: #f2f6fa;
  background: linear-gradient(130deg, #132c44, #0a192c 48%, #0b1c2e);
  padding: 0 22px 22px;
  font-size: 14px;
  button { border: 0; color: inherit; border-radius: 7px; font: inherit; padding: 8px 12px; background: transparent; cursor: pointer; }
  button:hover:not(:disabled) { background: #223e59; }
  button:disabled { cursor: default; opacity: .55; }
  button:focus-visible { outline: 2px solid #ffe6ad; outline-offset: 2px; }
  h2, h3, p { margin: 0; }
  h2, h3 { font-family: var(--display); color: #fff1cf; font-weight: 650; }
  .heading, .summary, .recovery, .actions { display: flex; align-items: center; gap: 8px 12px; flex-wrap: wrap; }
  .heading { padding: 14px 0; border-bottom: 1px solid var(--line); flex-wrap: nowrap; }
  .heading h2 { margin-right: auto; font-size: 22px; letter-spacing: .12em; }
  .balance { color: var(--subtle); font-size: 12px; font-variant-numeric: tabular-nums; }
  .balance strong { color: var(--sand); font-size: 14px; }
  .close { font-size: 16px; line-height: 1; width: 32px; height: 32px; padding: 0; }
  .warning, .notice, .recovery { margin-top: 12px; }
  .warning { color: #ffc6b8; }
  .notice, .status { color: var(--sand); }
  .recovery { justify-content: space-between; color: var(--subtle); }
  .state { min-height: 180px; display: flex; justify-content: center; align-items: center; flex-wrap: wrap; gap: 8px; }
  .choices { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; margin: 14px 0; }
  .choices button { display: grid; align-content: center; gap: 3px; padding: 6px 4px; }
  .choices button[aria-pressed=true] { color: var(--sand); background: #213b54; box-shadow: inset 0 0 0 1px #b19b6b; }
  .choices strong { font-size: 15px; line-height: 1.45; }
  .choices span { font-size: 12px; color: var(--subtle); }
  .stage {
    container-type: inline-size;
    position: relative; isolation: isolate; overflow: hidden;
    aspect-ratio: 600/264;
    border-radius: 10px;
    background: radial-gradient(ellipse at center,#1c415a,#0c2339 47%,#091525 85%);
    display: grid; place-items: center;
    &:not(.wide) > :first-child { width: 40%; }
  }
  .portrait { display: block; width: 100%; height: 100%; border-radius: 50%; background-size: cover; background-position: center; }
  .cover {
    position: absolute; inset: 0; display: flex; align-items: flex-start; justify-content: flex-end;
    flex-direction: column; padding: 6%; gap: 5%; color: white; text-shadow: 0 2px 8px #0009;
    background: linear-gradient(90deg,#031326a1,transparent 56%);
    strong, span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 58%; }
    strong { font-size: clamp(16px, 4cqw, 28px); }
    .portrait { width: 13%; height: auto; aspect-ratio: 1; border: 2px solid #fff2cc; }
  }
  .beacon {
    justify-content: center;
    strong { font-family: var(--display); font-size: 6cqw; letter-spacing: .12em; }
    span { font-size: clamp(11px, 2.5cqw, 16px); }
  }
  .motion { position: absolute; z-index: 2; top: 8px; right: 8px; background: #041427c9; font-size: 12px; padding: 4px 8px; }
  .detail { color: var(--subtle); margin-top: 14px; font-size: 13px; }
  .summary { justify-content: space-between; color: var(--sand); margin-bottom: 5px; font-size: 15px; }
  .summary h3 { font-size: 20px; }
  .status { margin-top: 6px; }
  .actions { margin-top: 14px; justify-content: flex-end; }
  .reload { color: var(--subtle); padding-left: 0; margin-right: auto; }
  .light { border: 1px solid #738eaa; color: white; }
  .gold { background: #eac58b; color: #14253c; font-weight: 650; }
  .gold:hover:not(:disabled) { background: #ffe4a9; }
}
.confirm-actions {
  display: flex; justify-content: flex-end; gap: 12px; margin-top: 16px;
  button { padding: 9px 14px; font: inherit; border: 0; cursor: pointer; border-radius: 7px; }
  .cancel { background: var(--fp-hover); color: var(--fp-text); }
  .accept { background: var(--fp-primary); color: white; }
}
@media (max-width: 520px) {
  .limited-shop {
    padding: 0 12px 14px;
    .heading { gap: 5px; padding: 9px 0; }
    .heading h2 { font-size: 17px; letter-spacing: .04em; }
    .balance { font-size: 11px; }
    .balance strong { font-size: 12px; }
    .choices { grid-template-columns: repeat(2, minmax(0,1fr)); margin: 10px 0; gap: 4px; }
    .choices button { padding: 5px 2px; gap: 0; }
    .choices strong { font-size: 14px; }
    .stage:not(.wide) { aspect-ratio: 1.6; }
    .stage:not(.wide) > :first-child { width: 57%; }
    .actions { gap: 8px; }
  }
}
</style>
