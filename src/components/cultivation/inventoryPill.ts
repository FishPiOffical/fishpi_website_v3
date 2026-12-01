import type { CultivationCatalog, CultivationState } from '@/api/v3-cultivation'
import type { ItemHintSection } from './itemHint'

type Stack = CultivationState['inventory'][number]
interface InventoryPillView {
  name: string
  fullName: string
  realmLabel: string
  gradeLabel: string
  gradeEffect: string
  benefit: string
  reason: string
  usable: boolean
  doses?: number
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

export const protectionRule = '普通护劫丹与紫霄护劫丹每次只能选一枚，实际提高成功率才消耗。首次筑基必成。其余境界前三次最高 95%，第四次必成。'
type Trial = CultivationState['trial']
export function consumesGuard(trial: Trial, option: Trial['options'][number]) {
  // 旧版本在达到 95% 后仍可能返回 consumes=true。
  return !trial.guaranteed && option.consumes && option.chance > trial.chance
}
const firstEntryEffect = '首次筑基成功率为 100%。'
const pillNotes: Record<string, string | undefined> = {
  qi: '本境门槛指修满当前整个大境界所需的修为。快升一层时可用来补差额，实际所得受剩余修为和丹药额度限制。',
  spirit: '打坐时药效也会暂停，下次巡猎接着算。已有一枚生效时，须等药效结束才能再服。',
  barrier: '刚升层时服用，可以跳过完整的一小层。升层本身不占丹药额度，到了本境最后一重就不能再用。',
  entry: '开启突破时锁定这枚丹的药力。渡劫失败后，等调息结束即可重试，无需再服引境丹。',
  guard: protectionRule,
  violet: protectionRule,
  recovery: '刚开始调息时服用，能省下更多时间。已经等过的时间不会计入药效。',
  heal: '手动服用和低血量自动服用共用一次机会。最多补回已损失的气血，力竭后无法靠它起身。',
  treasure: '暂停巡猎时保留药效，升境后剩余时长仍可用。它只增加普通魔兽的兽材，不增加首领奖励，也不能叠服。',
  mend: '适合打完一场、准备再出发时服用。最多补回已损失的气血，满血时会保留丹药。',
  ward: '小怪和低境地图的首领都不会消耗护身药效。药效尚在时不能叠服。',
  forage: '奇遇只记手记、没有领到奖励时会保留药效。药效尚在时不能叠服。',
}

export function cultivationPillSections(catalog: CultivationCatalog, pill: string, realm: number, grade?: number): ItemHintSection[] {
  const recipe = catalog.pills.find(row => row.id === pill)
  if (!recipe) return [{ title: '用途', rows: [{ text: '当前目录未提供这颗丹药的用途。' }] }]
  const origin = catalog.artifacts && (grade === undefined || grade === 4)
    ? [{ title: '神品来源', rows: [{ text: '用凝霞丹瓶点化同境阶的上品或极品丹药。' }] }] : []
  if (pill === 'entry' && realm === 0) {
    return [
      { title: '用途', rows: [{ text: '炼气大圆满后，在行囊服用一枚筑基丹即可开启突破。' }] },
      { title: '品级药效', rows: [{ label: grade === undefined ? undefined : catalog.grades[grade], grade,
        text: firstEntryEffect + '下品即可开启。' }] },
      ...origin,
    ]
  }
  const description = pill === 'entry' ? '本境大圆满后，在行囊服用一枚即可开启大突破。' : recipe.description
  const sections: ItemHintSection[] = []
  if (description) sections.push({ title: '用途', rows: [{ text: description }] })
  const effects = catalog.grades.flatMap((label, i) => {
    const text = recipe.effectLabels[i]
    return text && (grade === undefined || i === grade) ? [{ label, grade: i, text }] : []
  })
  if (effects.length) sections.push({ title: '品级药效', rows: effects })
  if (grade !== undefined && effects.length && pill === 'spirit') {
    const qi = catalog.pills.find(row => row.id === 'qi')
    if (qi?.effectLabels[grade]) sections.push({ title: '同品对照', rows: [{ text: qi.name + ' · ' + qi.effectLabels[grade] }] })
  }
  const note = Object.hasOwn(pillNotes, pill) && pillNotes[pill]
  if (note) sections.push({ title: '使用条件', rows: [{ text: note }] })
  return [...sections, ...origin]
}

export function remainingPillQuota(player: CultivationState) {
  return Math.max(0, player.bonusLimit - player.bonusUsed)
}

export function inventoryPill(catalog: CultivationCatalog, player: CultivationState, stack: Stack): InventoryPillView {
  const recipe = catalog.pills.find(row => row.id === stack.pill)
  const name = cultivationPillName(catalog, stack.pill, stack.realm)
  const realm = catalog.realms.find(row => row.id === stack.realm)
  const realmLabel = realm ? realm.name + '阶' : '境阶 ' + stack.realm
  const gradeLabel = catalog.grades[stack.grade] ?? '品质 ' + stack.grade
  const result = {
    name, realmLabel, gradeLabel,
    fullName: [name, realmLabel, gradeLabel].join(' · '),
    gradeEffect: recipe && catalog.grades[stack.grade]
      ? (stack.pill === 'entry' && stack.realm === 0 ? firstEntryEffect : recipe.effectLabels[stack.grade] || '')
      : '',
    benefit: '', reason: '', usable: false,
  }
  if (!recipe || !catalog.grades[stack.grade]) return { ...result, reason: '当前目录未提供这颗丹药的服用资料。' }
  if (stack.quantity <= 0) return { ...result, reason: '行囊里已没有这颗丹药。' }
  // A preview only belongs to the current realm, even if an older stack has the same pill and grade.
  if (stack.realm !== player.realm) {
    return { ...result, reason: realm ? '这颗丹药仅适用于' + realm.name + '境。' : '这颗丹药的境阶与当前境界不同。' }
  }
  if (stack.pill === 'guard' || stack.pill === 'violet') {
    if (player.ascended) return { ...result, reason: '已经飞升。' }
    const trial = player.trial
    const option = trial.options.find(row => row.guard === stack.pill && row.grade === stack.grade)
    if (!option) return { ...result, reason: '本关的护劫效果暂不可用。' }
    const consumes = consumesGuard(trial, option)
    const benefit = consumes
      ? '本关成功率 ' + trial.chance + '% → ' + option.chance + '%，实际增加 ' + (option.chance - trial.chance) + ' 个百分点。'
      : (trial.guaranteed ? '本关必成，成功率 ' : '本关成功率 ') + trial.chance + '%，保留这枚丹药。'
    return { ...result, benefit, reason: consumes ? '在洞府「渡劫调息」选择护劫丹。' : '可在洞府「渡劫调息」查看本关。' }
  }
  const preview = player.previews.find(row => row.pill === stack.pill && row.grade === stack.grade)
  if (!preview || (!preview.reason && !preview.detail)) return { ...result, reason: '当前未提供可用的服药预览。' }
  const growthPill = stack.pill === 'qi' || stack.pill === 'spirit'
  const room = remainingPillQuota(player)
  const missingXp = Math.max(0, player.threshold - player.xp)
  if (!preview.usable || !preview.detail) {
    let reason = preview.reason || '当前未提供可用的服药预览。'
    if (growthPill && ['本境修为已满或丹药额度已用完', '本境已无可获得的额外修为'].includes(reason)) {
      if (player.ascended) reason = '已经飞升，服丹无法再增加修为。'
      else if (missingXp === 0) reason = '本境修为已满。'
      else if (room === 0) reason = '本境丹药额度已用尽。'
    }
    return { ...result, reason, doses: !preview.usable && (growthPill || stack.pill === 'barrier') ? 0 : undefined }
  }
  let doses: number | undefined
  if (stack.pill === 'qi' && preview.actual > 0) {
    // A partial final dose still consumes one pill.
    doses = Math.min(stack.quantity, Math.ceil(Math.min(room, missingXp) / preview.actual))
  } else if (stack.pill === 'spirit' || stack.pill === 'barrier') {
    doses = 1
  }
  const benefit = stack.pill === 'recovery'
    ? '按服用时的剩余调息结算。上次核对时的药效为「' + preview.detail + '」。'
    : preview.detail
  return { ...result, benefit, doses, actual: preview.actual, usable: true }
}
