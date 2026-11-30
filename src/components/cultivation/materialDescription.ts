import type { CultivationCatalog, CultivationInput, CultivationReagent, CultivationReagents, CultivationState } from '@/api/v3-cultivation'
import type { ItemHintSection } from './itemHint'

export type MaterialKind = 'herb' | 'beast' | 'catalyst' | 'stones' | 'food' | 'legacy' | CultivationReagent
export type KilnRecipe = Omit<Extract<CultivationInput, { action: 'refine' }>, 'action'>
export function kilnFormula(catalog: CultivationCatalog, choice: KilnRecipe) {
  const pill = catalog.pills.find(p => p.id === choice.pill)
  const variant = choice.recipe ? pill?.variants?.find(v => v.id === choice.recipe) : undefined
  const formula = choice.recipe ? variant : pill
  if (pill && formula && catalog.catalysts[choice.grade]) return { pill, formula, variant }
}
export const reagentKinds = ['dew', 'grit', 'marrow'] as const
const reagentTitles = { dew: '灵露', grit: '灵砂', marrow: '兽髓' }
export function reagentName(catalog: CultivationCatalog, realm: number, kind: CultivationReagent) {
  return catalog.realms.find(row => row.id === realm)?.reagents?.[kind] || reagentTitles[kind]
}

export function craftMaterialCost(catalog: CultivationCatalog, player: CultivationState, realm: number,
  recipe: { herb: number; beast: number; reagents?: CultivationReagents } & ({ feeUnits: number; stones?: undefined } | { stones: number; feeUnits?: undefined })) {
  const tier = catalog.realms.find(row => row.id === realm)
  const stock = player.materials.find(row => row.realm === realm)
  const fee = recipe.stones ?? recipe.feeUnits * (tier?.stoneRate ?? 0)
  const short = Math.max(0, recipe.herb - (stock?.herb ?? 0)) + Math.max(0, recipe.beast - (stock?.beast ?? 0))
  const credit = Math.min(stock?.legacyMain ?? 0, short)
  const reagents = reagentKinds.flatMap(kind => {
    const amount = recipe.reagents?.[kind] ?? 0
    if (!amount) return []
    const held = stock?.reagents?.[kind] ?? 0
    return [{ kind, name: reagentName(catalog, realm, kind), amount, held }]
  })
  const affordable = !!tier && !!stock && short === credit && player.stones >= fee && reagents.every(row => row.amount <= row.held)
  return { tier, stock, fee, short, credit, reagents, affordable }
}

export function materialHintSections(catalog: CultivationCatalog, kind: MaterialKind, realm: number, grade?: number, held?: number) {
  let source = '', purpose = ''
  switch (kind) {
    case 'dew':
    case 'grit':
    case 'marrow': {
      const area = catalog.world.regions.find(row => row.id === realm)?.name ?? '本图'
      const interval = kind === 'dew' ? catalog.hunt.dewHours : catalog.hunt.gritHours
      const drop = kind === 'marrow' ? '来源为有奖励的普通魔兽战斗。' : interval ?
        '每累计 ' + interval + ' 个有效巡猎小时获得 1 份。' : '随本图巡猎获得。'
      const recipes = catalog.pills.filter(pill => (pill.reagents?.[kind] ?? 0) > 0 ||
        pill.variants?.some(variant => (variant.reagents?.[kind] ?? 0) > 0))
      source = area + ' · ' + drop
      if (recipes.length) purpose = '可炼制' + recipes.map(pill => pill.name).join('、') + '。'
      const marks = catalog.gear?.marks?.filter(mark => mark.realm === realm && mark.cost[kind])
      if (marks?.length) purpose += '可用于刻' + marks.map(mark => mark.name + '纹').join('、') + '。'
      break
    }
    case 'herb':
    case 'beast': {
      const region = catalog.world.regions.find(area => area.id === realm)
      if (region) source = region.name + '的' + (kind === 'herb' ? '灵植。' : '兽材。')
      purpose = '可用于同阶炼丹、打造和重铸。'
      break
    }
    case 'stones':
      purpose = '各境通用。炼丹、炼器和拓印画页时用灵石支付费用。'
      break
    case 'food':
      purpose = '携宠迎战时可喂食一份，减轻首次反击造成的伤害。'
      break
    case 'legacy':
      purpose = '旧主材每份可抵扣一份缺少的同阶灵植或兽材。'
      break
    case 'catalyst': {
      const odds = grade === undefined ? undefined : catalog.odds[grade]
      const floor = odds?.findIndex(chance => chance > 0) ?? -1
      const quality = catalog.grades[floor]
      purpose = quality ? '用于同阶炼丹，最低可炼出' + quality + '丹药。' : '用于同阶炼丹，药引决定成丹品质。'
      break
    }
  }
  const sections: ItemHintSection[] = []
  if (source) sections.push({ title: '来源', rows: [{ text: source }] })
  if (purpose) {
    const label = kind === 'catalyst' && grade !== undefined ? catalog.catalysts[grade] : undefined
    sections.push({ title: '材料用途', rows: [label ? { label, grade, text: purpose } : { text: purpose }] })
  }
  if (held !== undefined) sections.push({ title: '库存', rows: [{ label: '持有', text: held.toLocaleString('zh-CN') }] })
  return sections
}

export function materialDescription(catalog: CultivationCatalog, kind: MaterialKind, realm: number, grade?: number) {
  return materialHintSections(catalog, kind, realm, grade).flatMap(section => section.rows.map(row => row.text)).join('\n')
}
