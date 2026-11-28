import type { CultivationCatalog, CultivationState } from '@/api/v3-cultivation'

type Stack = CultivationState['inventory'][number]
interface InventoryPillView {
  name: string
  fullName: string
  purpose: string
  benefit: string
  reason: string
  usable: boolean
  actual?: number
}

export function cultivationPillName(catalog: CultivationCatalog, pill: string, realm: number) {
  const entry = pill === 'entry' && catalog.realms.find(row => row.id === realm)?.entryName
  return entry || catalog.pills.find(row => row.id === pill)?.name || pill
}

export function inventoryPillName(catalog: CultivationCatalog, stack: Stack) {
  const realm = catalog.realms.find(row => row.id === stack.realm)?.name ?? stack.realm
  const grade = catalog.grades[stack.grade] ?? '品质 ' + stack.grade + ' · '
  return realm + '阶 · ' + grade + cultivationPillName(catalog, stack.pill, stack.realm)
}

export function inventoryPill(catalog: CultivationCatalog, player: CultivationState, stack: Stack): InventoryPillView {
  const recipe = catalog.pills.find(row => row.id === stack.pill)
  const quality = stack.pill === 'entry' && stack.realm === 0
    ? '首次筑基固定成功，四种品质均可开启。'
    : recipe?.effectLabels[stack.grade]
  const purpose = [recipe?.description, quality].filter(Boolean).join(' ') || '当前目录未提供这颗丹药的用途。'
  const result = {
    name: cultivationPillName(catalog, stack.pill, stack.realm),
    fullName: inventoryPillName(catalog, stack),
    purpose, benefit: '', reason: '', usable: false,
  }
  if (!recipe || !catalog.grades[stack.grade]) return { ...result, reason: '当前目录未提供这颗丹药的服用资料。' }
  if (stack.quantity <= 0) return { ...result, reason: '行囊里已没有这颗丹药。' }
  // A preview only belongs to the current realm, even if an older stack has the same pill and grade.
  if (stack.realm !== player.realm) {
    const realm = catalog.realms.find(row => row.id === stack.realm)
    return { ...result, reason: realm ? '这颗丹药仅适用于' + realm.name + '境。' : '这颗丹药的境阶与当前境界不同。' }
  }
  if (stack.pill === 'guard' || stack.pill === 'violet') {
    if (player.ascended) return { ...result, reason: '已经飞升。' }
    const trial = player.trial
    const option = trial.options.find(row => row.guard === stack.pill && row.grade === stack.grade)
    if (!option) return { ...result, reason: '本关的护劫效果暂不可用。' }
    const benefit = option.consumes
      ? '本关成功率 ' + trial.chance + '% → ' + option.chance + '%，实际增加 ' + (option.chance - trial.chance) + ' 个百分点。'
      : '本关必成，成功率 ' + option.chance + '%，保留这枚丹药。'
    return { ...result, benefit, reason: option.consumes ? '在洞府「渡劫调息」选择护劫丹。' : '可在洞府「渡劫调息」查看本关。' }
  }
  const preview = player.previews.find(row => row.pill === stack.pill && row.grade === stack.grade)
  if (!preview?.usable || !preview.detail) return { ...result, reason: preview?.reason || '当前未提供可用的服药预览。' }
  const benefit = stack.pill === 'recovery'
    ? '按服用时的剩余调息结算。上次核对时的药效为「' + preview.detail + '」。'
    : preview.detail
  return { ...result, benefit, actual: preview.actual, usable: true }
}
