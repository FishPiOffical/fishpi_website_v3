import { onBeforeUnmount, onMounted } from 'vue'

const reasons = {
  post: '文章还有未保存的修改，请先存草稿或提交修改，再更新。',
  comment: '评论还有未保存的内容，请先提交或清空，再更新。',
  chat: '还有未发送的消息，请先发送或清空，再更新。',
  breezemoon: '清风明月还有未保存的内容，请先提交或清空，再更新。',
  upload: '文件正在上传，请稍后再更新。',
  editor: '编辑器里还有未保存的输入，请先完成编辑，再更新。',
  transaction: '请先完成或核对会员操作，再更新。',
}

type Guard = { kind: keyof typeof reasons; active: () => boolean }
const guards = new Set<Guard>()

/** 仅在当前标签页挂载期间检查。由组件比较自己的内容，不收集正文、账号或上传信息。 */
export function useUpdateGuard(kind: Guard['kind'], active: Guard['active']) {
  const guard = { kind, active }
  onMounted(() => { guards.add(guard) })
  onBeforeUnmount(() => { guards.delete(guard) })
}

export function draftReason(): string | null {
  for (const guard of guards) {
    try {
      if (guard.active()) return reasons[guard.kind]
    } catch {
      // 编辑器暂时无法读取时保留当前页，不能将异常或其中的原文传给更新提示。
      return '暂时无法确认编辑状态，请稍后再更新。'
    }
  }
  return null
}
