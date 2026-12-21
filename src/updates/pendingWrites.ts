import type { Pinia, PiniaPlugin } from 'pinia'
import { onScopeDispose } from 'vue'

// 只检查有写操作的模块。登录恢复、列表加载等读取也会使用 pending，不能据此阻止更新。
const writeAreas: [string, string[]][] = [
  ['积分转账或邀请码购买', ['v3-finance']],
  ['红包操作', ['v3-chat-red-packets']],
  ['积分领取', ['v3-activity-write', 'pointRewards']],
  ['外观商城操作', ['appearance-shop', 'limited-shop']],
  ['背包操作', ['v3-inventory']],
  ['文章导出', ['v3-post-export']],
  ['企业认证', ['v3-identity']],
  ['文章发布或存稿', ['v3-posts']],
  ['文章管理', ['v3-article-owner', 'v3-article-admin']],
  ['文章或评论互动', ['v3-article-interactions', 'v3-comments']],
  ['关注或表态', ['v3-content-relations', 'v3-reactions', 'v3-user-follow']],
  ['私信', ['v3-messages']],
  ['聊天室操作', ['v3-chat-publication', 'v3-chat-revoke', 'v3-chat-topic-write', 'v3-chat-barrage-write',
    'v3-chat-music', 'v3-chat-weather', 'v3-chat-appearance', 'v3-chat-tail', 'chatGameDisplaySetting']],
  ['游园币操作', ['garden']],
  ['农场操作', ['farm']],
  ['小镇操作', ['town']],
  ['宠物操作', ['pets']],
  ['修仙操作', ['cultivation']],
  ['抢车位操作', ['parking']],
  ['抢搭子操作', ['partners']],
  ['游戏操作', ['v3-fish-games-write', 'v3-game-saves-write']],
  ['评选操作', ['v3-contests']],
  ['社区操作', ['v3-breezemoons', 'v3-milestones-write', 'v3-repeater-write', 'v3-reports', 'feedback']],
]

// 这两个模块只通过计算属性公开待核对状态。按实例绑定读取器，不导入或主动创建业务 store。
const readPending = new WeakMap<object, () => boolean>()
export const trackPendingWrites: PiniaPlugin = ({ store }) => {
  if (store.$id !== 'v3-contests' && store.$id !== 'pointRewards') return
  const state = store.$state
  const field = store.$id === 'pointRewards' ? 'pendingDate' : 'pending'
  readPending.set(state, () => Boolean(store[field]))
  onScopeDispose(() => readPending.delete(state))
}

function hasOperation(value: unknown) {
  return value instanceof Map || value instanceof Set ? value.size > 0 : Boolean(value)
}

/** 在用户请求刷新时读取当前状态。原请求和恢复凭据只在业务模块内存里，更新逻辑不保存、不重发。 */
export function pendingWriteReason(pinia: Pinia): string | null {
  const states = pinia.state.value
  if (states.auth?.logoutPending) return '请先完成退出登录，再更新。'
  if (states.auth?.loading) return '正在登录，请稍后再更新。'
  for (const [label, ids] of writeAreas) {
    for (const id of ids) {
      const state = states[id]
      if (!state) continue
      if (hasOperation(state.busy) || state.saving || state.transferBusy || state.invitationBusy) {
        return `正在处理${label}，请稍后再更新。`
      }
      if (state.confirming || state.transferConfirming || state.invitationConfirming || state.needsConfirmation) {
        return `请先确认或取消${label}，再更新。`
      }
      if (hasOperation(state.pending) || state.pendingKey || state.transferPending || state.invitationPending ||
          (state.commands && Object.keys(state.commands).length) || readPending.get(state)?.()) {
        return `请先核对${label}的结果，再更新。`
      }
    }
  }
  return null
}
