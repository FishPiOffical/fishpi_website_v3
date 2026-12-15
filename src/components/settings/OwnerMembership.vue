<script setup lang="ts">
import { formatDateTime } from '@/utils/time'
import { useUpdateGuard } from '@/updates/drafts'

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { storeToRefs } from 'pinia'
import { ApiError, getAuthContextVersion } from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import { fpConfirm } from '@/composables/useDialog'
import { invalidateVipName, parseVipNameConfig, vipNameClass, vipNameStyle } from '@/composables/useVipNickname'
import { profileOperationKey } from '@/api/v3-profile'
import { fetchV3Membership, fetchV3MembershipLevels, membershipDisplayFields, membershipEffects, membershipColor, membershipOpening, openV3Membership, saveV3MembershipDisplay,
  type MembershipState, type MembershipLevel, type MembershipDisplay, type MembershipOpening, type MembershipTrial } from '@/api/v3-membership'
const auth = useAuthStore(), { accessToken, account } = storeToRefs(auth)
const mounted = ref(false), active = computed(() => mounted.value && !!accessToken.value)
const levels = ref<MembershipLevel[]>([]), state = ref<MembershipState | null>(null), levelsReady = ref(false)
const levelsLoading = ref(false), stateLoading = ref(false), levelsError = ref(''), stateError = ref('')
const busy = ref(false), confirming = ref(false), error = ref(''), message = ref(''), coupon = ref('')
const draft = ref<{ bold: boolean | ''; underline: boolean | ''; color: string }>({ bold: '', underline: '', color: '' })
type Intent = { key: string } & ({ kind: 'open'; input: MembershipOpening } | { kind: 'config'; changes: MembershipDisplay })
const pending = ref<Intent | null>(null)
useUpdateGuard('transaction', () => busy.value || confirming.value || !!pending.value)
let generation = 0, stateSequence = 0, levelsSequence = 0
function identity() { return JSON.stringify([getAuthContextVersion(), !!accessToken.value, account.value?.oId || '']) }
let boundary = identity()
const support = computed(() => {
  if (!levelsReady.value || !state.value) return { fields: [] as (keyof MembershipDisplay)[], error: '' }
  try { return { fields: membershipDisplayFields(levels.value, state.value), error: '' } }
  catch (failure) { return { fields: [] as (keyof MembershipDisplay)[], error: failure instanceof Error ? failure.message : '展示定义不可用' } }
})
const advanced = computed(() => state.value?.levelCode === 'VIP4_YEAR' || state.value?.levelCode === 'VIP4_MONTH')
const disabled = computed(() => busy.value || confirming.value || !!pending.value || stateLoading.value || levelsLoading.value)
const preview = computed(() => parseVipNameConfig(!!state.value?.active, { ...(draft.value.bold !== '' ? { bold: draft.value.bold } : {}), ...(draft.value.underline !== '' ? { underline: draft.value.underline } : {}), ...(membershipColor(draft.value.color) ? { color: draft.value.color } : {}) }))
const selectedPeriod = ref('')
const periods = computed(() => [...new Set(levels.value.map(level => level.durationType))])
const currentPeriod = computed(() => periods.value.includes(selectedPeriod.value) ? selectedPeriod.value : periods.value[0])
const visibleLevels = computed(() => levels.value.filter(level => level.durationType === currentPeriod.value))
const trialLevels = computed(() => levels.value.filter(level => level.trialOptions?.length))
const currentLevelName = computed(() => {
  const level = levels.value.find(level => level.code === state.value?.levelCode)
  // 日卡、周卡和月卡共用 VIP1 权益码，仅凭等级不能判断开通时长。
  return level?.trialOptions ? 'VIP1' : level?.name || state.value?.levelCode
})
const effectNames: Record<string, string> = { rainbow: '彩虹', neon: '霓虹', fire: '火焰', ocean: '海洋', forest: '森林', sunset: '日落', metal: '金属', galaxy: '星空' }
function benefitText(key: string, value: unknown) {
  // 展示字段的存在表示可配置，false 是默认值，并非不包含该权益。
  if (['bold', 'underline', 'color'].includes(key)) return '✓'
  if (key === 'checkinCard') return `${value} 张`
  if (typeof value === 'boolean') return value ? '✓' : '—'
  return benefit(value)
}
const benefitNames = { bold: '昵称加粗', underline: '昵称下划线', color: '昵称颜色', autoCheckin: '自动签到', checkinCard: '签到卡数量', metal: '勋章权益', jointVip: '联合会员权益' }
function benefit(value: unknown) { return typeof value === 'boolean' ? value ? '是' : '否' : String(value) }
function date(value: number) { return value === 0 ? '永久' : formatDateTime(value) }
function reset() {
  generation++; stateSequence++; levelsSequence++; levels.value = []; state.value = null; levelsReady.value = false
  draft.value = { bold: '', underline: '', color: '' }; coupon.value = ''; pending.value = null
  levelsError.value = stateError.value = error.value = message.value = ''; levelsLoading.value = stateLoading.value = busy.value = confirming.value = false
}
function guard() { const owner = identity(), current = generation; return () => mounted.value && !!accessToken.value && owner === identity() && current === generation }
async function loadState() {
  if (!accessToken.value) return
  const valid = guard(), sequence = ++stateSequence
  state.value = null; stateLoading.value = true; stateError.value = ''
  try { const value = await fetchV3Membership(); if (valid() && sequence === stateSequence) { state.value = value; draft.value = { bold: value.config.bold ?? '', underline: value.config.underline ?? '', color: value.config.color ?? '' } } }
  catch (failure) { if (valid() && sequence === stateSequence) stateError.value = failure instanceof Error ? failure.message : '会员状态读取失败' }
  finally { if (valid() && sequence === stateSequence) stateLoading.value = false }
}
async function loadLevels() {
  if (!accessToken.value) return
  const valid = guard(), sequence = ++levelsSequence
  levels.value = []; levelsReady.value = false; levelsLoading.value = true; levelsError.value = ''
  try { const value = await fetchV3MembershipLevels(); if (valid() && sequence === levelsSequence) { levels.value = value; levelsReady.value = true } }
  catch (failure) { if (valid() && sequence === levelsSequence) levelsError.value = failure instanceof Error ? failure.message : '会员档位读取失败' }
  finally { if (valid() && sequence === levelsSequence) levelsLoading.value = false }
}
async function execute(intent: Intent) {
  if (!accessToken.value || busy.value) return
  const valid = guard()
  pending.value = intent; busy.value = true; error.value = message.value = ''
  try {
    if (intent.kind === 'open') {
      const result = await openV3Membership(intent.input, intent.key)
      if (valid()) message.value = `开通结果已确认，实际扣除 ${result.paidPoints} 积分（${result.levelCode}）`
    } else {
      await saveV3MembershipDisplay(intent.changes, intent.key)
      if (valid()) message.value = '会员展示设置已保存'
    }
    if (valid()) {
      pending.value = null
      invalidateVipName(account.value?.oId, account.value?.userName)
      void auth.reloadAccount().catch(() => {})
      await loadState()
    }
  } catch (failure) {
    if (valid()) { error.value = failure instanceof Error ? failure.message : '会员操作失败'; if (failure instanceof ApiError && failure.status >= 400 && failure.status < 500) pending.value = null }
  } finally { if (valid()) busy.value = false }
}
async function buy(level: MembershipLevel, trial?: MembershipTrial) {
  if (disabled.value || !state.value || state.value.active || !levelsReady.value || !accessToken.value) return
  if (trial && !level.trialOptions?.some(item => item.days === trial.days && item.price === trial.price)) return
  const valid = guard()
  error.value = message.value = ''
  let input: MembershipOpening
  try { input = membershipOpening(level.id, trial ? '' : coupon.value, trial?.days) } catch (failure) { error.value = failure instanceof Error ? failure.message : '优惠券格式不合法'; return }
  confirming.value = true
  try {
    const summary = trial
      ? `用 ${trial.price} 积分开通 VIP1 体验${trial.days === 1 ? '日卡' : '周卡'}，立即生效，有效期 ${trial.days * 24} 小时。不使用优惠券，不自动续费。`
      : `开通「${level.name}」${level.durationType}，${level.durationValue}天，当前显示标价 ${level.price} 积分。${input.couponCode ? '已填写优惠券。' : ''}服务器按提交时档位价格与优惠券校验结果结算，失败不扣积分。是否继续？`
    const accepted = await fpConfirm({ title: '确认积分开通会员', message: summary, confirmText: '确认开通' })
    if (accepted && valid()) await execute({ kind: 'open', input, key: profileOperationKey() })
  } finally { if (valid()) confirming.value = false }
}
async function save() {
  if (disabled.value || !state.value?.active || !support.value.fields.length) return
  const changes: MembershipDisplay = {}
  error.value = message.value = ''
  for (const key of support.value.fields) {
    const value = draft.value[key]
    if (value === state.value.config[key] || value === '' && state.value.config[key] === undefined) continue
    if (key === 'color') {
      if (typeof value !== 'string' || !membershipColor(value) || !advanced.value && !/^#[0-9a-fA-F]{6}$/.test(value)) { error.value = '颜色须为#RRGGBB；仅VIP4可使用预设效果'; return }
      changes.color = value
    } else {
      if (typeof value !== 'boolean') { error.value = '请选择要保存的布尔值'; return }
      changes[key] = value
    }
  }
  if (!Object.keys(changes).length) { message.value = '没有需要保存的更改'; return }
  await execute({ kind: 'config', changes, key: profileOperationKey() })
}
function retry() { if (pending.value && !busy.value) void execute(pending.value) }
onMounted(() => { mounted.value = true; void loadLevels(); void loadState() })
watch(() => auth.isVip, vip => {
  if (!vip && active.value && state.value?.active && !busy.value) void loadState()
})
watch([accessToken, () => account.value?.oId], () => {
  const current = identity()
  if (current === boundary) return
  boundary = current; reset()
  if (mounted.value) { void loadLevels(); void loadState() }
}, { flush: 'sync' })
onBeforeUnmount(() => { mounted.value = false; reset() })
</script>

<template>
  <div class="membership">
    <header class="vip-hero">
      <span class="vip-hero-eyebrow">FISHPI MEMBERSHIP</span>
      <div class="vip-hero-copy">
        <h1 class="fp-page-title">摸鱼派会员</h1>
        <p class="vip-hero-sub">让每一次相遇，都有你的色彩。</p>
      </div>
    <div class="vip-pass" aria-hidden="true"><span>摸鱼派 · 会员</span><strong>VIP<span>+</span></strong><small>在社区，留下自己的风格</small></div></header>
    <div v-if="!active" class="vip-guest-card"><div><h2>找到适合你的会员</h2><p>登录后查看档位、积分价格和专属权益。</p></div><RouterLink class="vip-login" :to="{ path: '/login', query: { redirect: '/vips' } }">登录查看会员 →</RouterLink></div>
    <template v-else>
      <section class="state" :class="{ 'is-active': state?.active }">
        <div class="state-header">
          <div>
            <h2>我的会员</h2>
            <p v-if="stateLoading" role="status">正在读取会员状态…</p>
            <p v-if="stateError" class="error" role="alert">{{ stateError }}</p>
            <template v-if="state">
              <p class="state-badge-line">
                <span class="status-pill" :class="{ 'status-pill--active': state.active }">
                  {{ state.active ? currentLevelName : '尚未开通会员' }}
                </span>
                <span v-if="state.active" class="expires-pill">到期：{{ date(state.expiresAt) }}</span>
              </p>
            </template>
          </div>
          <button class="fp-control refresh-vip-btn" aria-label="刷新会员状态" title="刷新会员状态" :class="{ 'is-hidden': state && !stateError }" type="button" :disabled="disabled" @click="loadState">↻</button>
        </div>
      </section>
      <p v-if="error" role="alert" class="error">{{ error }}</p>
      <p v-if="message" role="status" class="vip-message">{{ message }}</p>
      <div v-if="pending" class="vip-pending-box">
        <p v-if="!busy">操作结果尚未确认，重试将恢复同一次操作，不重新选择档位或优惠券。</p>
        <button class="fp-control" type="button" :disabled="busy" @click="retry">重试未确认的会员操作</button>
      </div>
      <section v-if="state?.active" class="display">
        <div class="section-heading"><h2>你的昵称，你的风格</h2><p>调整颜色与效果，预览满意后再保存。</p></div>
        <p v-if="support.error" class="error" role="alert">{{ support.error }}</p>
        <p v-if="levelsReady && !support.error && !support.fields.length">当前档位没有可设置的昵称展示字段。</p>
        <form v-if="support.fields.length" @submit.prevent="save">
          <fieldset :disabled="disabled">
            <div class="display-form-grid">
              <label v-if="support.fields.includes('bold')">昵称加粗<select class="fp-control" v-model="draft.bold" aria-label="昵称加粗"><option value="" disabled>尚未设置</option><option :value="true">加粗</option><option :value="false">不加粗</option></select></label>
              <label v-if="support.fields.includes('underline')">昵称下划线<select class="fp-control" v-model="draft.underline" aria-label="昵称下划线"><option value="" disabled>尚未设置</option><option :value="true">显示下划线</option><option :value="false">不显示下划线</option></select></label>
              <label v-if="support.fields.includes('color')">昵称颜色<input class="fp-control" v-model="draft.color" aria-label="昵称颜色" maxlength="32" placeholder="#RRGGBB" /></label>
            </div>
            <div v-if="support.fields.includes('color') && advanced" class="effects">
              <span class="effects-label">炫彩效果</span>
              <button class="fp-control effect-btn" v-for="effect in membershipEffects" :key="effect" type="button" :aria-pressed="draft.color === effect" @click="draft.color = effect">{{ effectNames[effect] || effect }}</button>
            </div>
            <div class="preview-box">
              <p class="preview-line">预览：<span class="preview-nickname" :class="vipNameClass(preview)" :style="vipNameStyle(preview)">{{ account?.userNickname || account?.userName || '我的昵称' }}</span></p>
              <button data-tone="primary" class="fp-control save-display-btn" type="submit">保存会员展示</button>
            </div>
          </fieldset>
        </form>
        <div class="readonly-benefits">
          <h3>当前权益</h3>
          <ul class="benefit-pills">
            <li v-for="(value, key) in state.config" :key="key">
              <span class="benefit-key">{{ benefitNames[key] }}</span>
              <span class="benefit-val">{{ benefit(value) }}</span>
            </li>
          </ul>
        </div>
      </section>
      <section v-for="level in trialLevels" :key="level.id" class="trial">
        <div>
          <h2>VIP1 体验卡</h2>
          <p class="hint">享受 VIP1 月卡权益，开通即生效。体验卡不使用优惠券，到期不自动续费。</p>
        </div>
        <div class="trial-actions">
          <button v-for="option in level.trialOptions" :key="option.days" class="fp-control" type="button"
            :disabled="disabled || !state || state.active" @click="buy(level, option)">
            {{ option.days === 1 ? '日卡' : '周卡' }} · {{ option.price }} 积分
          </button>
        </div>
      </section>
      <section class="plans">
        <div class="plans-head">
          <div>
            <h2>选择适合你的会员</h2>
            <p class="hint">使用社区积分开通。有效期内无需重复购买，到期后可重新选择。</p>
          </div>
          <label v-if="levelsReady" class="coupon">
            <span>优惠券（可选）</span>
            <input class="fp-control" v-model="coupon" aria-label="会员优惠券" maxlength="128" autocomplete="off" :disabled="disabled || !state || state.active" placeholder="不使用时留空" />
          </label>
        </div>
        <p v-if="levelsLoading" role="status">正在读取会员档位…</p>
        <p v-if="levelsError" role="alert" class="error">{{ levelsError }}</p>
        <button class="fp-control refresh-vip-btn" aria-label="刷新会员档位" title="刷新会员档位" :class="{ 'is-hidden': levelsReady && !levelsError }" type="button" :disabled="disabled" @click="loadLevels">↻</button>
        <p v-if="levelsReady && !levels.length">暂无可用会员档位。</p>
        <div v-if="periods.length" class="period-switch" role="group" aria-label="会员期限"><button v-for="period in periods" :key="period" type="button" :aria-pressed="currentPeriod === period" @click="selectedPeriod = period">{{ period }}</button></div>
        <div class="plan-grid">
          <article v-for="level in visibleLevels" :key="level.id" class="plan" :class="{ 'plan--featured': level.code.includes('VIP4') }">
            <div class="plan-top">
              <div class="plan-title-row">
                <h3>{{ level.name }}</h3>
                <span class="plan-code-badge">{{ level.code.split('_')[0] }}</span>
              </div>
              <p class="plan-duration">{{ level.durationType }} · {{ level.durationValue }}天</p>
              <p class="price"><span class="price-num">{{ level.price.toLocaleString() }}</span> <span class="price-unit">积分</span></p>
            </div>
            <ul class="plan-benefits">
              <li v-for="(value, key) in level.benefits" :key="key">
                <span class="plan-benefit-name">{{ benefitNames[key] }}</span>
                <span class="benefit-detail" :class="{ 'benefit-detail--included': benefitText(key, value) === '✓' }" :aria-label="benefitText(key, value) === '✓' ? '支持' : benefitText(key, value) === '—' ? '不包含' : undefined">{{ benefitText(key, value) }}</span>
              </li>
            </ul>
            <button class="fp-control plan-cta" data-tone="primary" type="button" :disabled="disabled || !state || state.active" @click="buy(level)">
              {{ state?.active ? '已有有效会员' : `开通${level.name}` }}
            </button>
          </article>
        </div>
      </section>
      <section class="questions">
        <h2>开通说明</h2>
        <div class="faq-list">
          <details><summary>有效会员可以续购或升级吗？</summary><p>当前有效或永久会员不能重复开通。已到期账号可按届时档位与资格重新申请。</p></details>
          <details><summary>优惠券无效或余额不足会怎样？</summary><p>开通会被拒绝，不扣积分。使用优惠券后的实际费用以服务端结算结果为准。</p></details>
          <details><summary>网络中断后如何确认结果？</summary><p>留在本页使用“重试未确认的会员操作”恢复同一次请求。若已离开本页，请重新读取会员状态、积分流水和背包核实，不要把读取失败当作未开通。</p></details>
          <details><summary>年卡礼包有哪些？</summary><p>VIP1、VIP2、VIP3 年卡分别赠送20、50、120张免签卡，VIP4 年卡增加366天免签额度；其他档位不含这组礼包。礼包与扣费一起提交，背包数量达到上限时保持上限。</p></details>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped lang="scss" src="./membership.scss"></style>
