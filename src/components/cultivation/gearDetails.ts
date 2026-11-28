import type { CultivationCatalog, CultivationGearItem, CultivationOwnedGear, CultivationState } from '@/api/v3-cultivation'
import { craftMaterialCost } from './materialDescription'

export type EquipmentArea = 'forge' | 'gear' | 'wardrobe' | 'shop' | 'spar' | 'path'
export const battleSlots = ['weapon', 'robe', 'relic', 'crown', 'bracer', 'boots'] as const
export type BattleSlot = typeof battleSlots[number]
export const slotNames = { weapon: '主手', robe: '法衣', relic: '本命法宝', crown: '发冠', bracer: '护腕', boots: '战靴', outfit: '时装', dye: '配色' } as const
export function combatItem(item: CultivationGearItem) {
  return item.slot !== 'outfit' && item.slot !== 'dye'
}

export function gearForgeCost(catalog: CultivationCatalog, player: CultivationState, realm: number) {
  const cost = craftMaterialCost(catalog, player, realm, catalog.gear)
  return cost.tier && cost.stock ? cost : undefined
}

const amount = (value: number) => value.toLocaleString('zh-CN')

export function gearEffect(item: CultivationGearItem, piece?: CultivationOwnedGear | null) {
  const rolls = item.rolls
  if (!item.powerEffect || !rolls?.length || (piece && piece.power === undefined)) return item.description
  const power = piece ? String(piece.power) : Math.min(...rolls.map(r => r.min)) + '～' + Math.max(...rolls.map(r => r.max))
  const effect = item.powerEffect.replace('{power}', power)
  return item.discipline ? effect + ' ' + item.description : effect
}

export function gearItemDescription(catalog: CultivationCatalog, player: CultivationState,
  item: CultivationGearItem, forgeRealm = player.realm, piece?: CultivationOwnedGear | null) {
  const owned = piece === undefined ? player.gear.owned.find(row => row.id === item.id) : piece
  const lines = [gearEffect(item, owned)]
  if (item.technique) {
    // 专属器物的目录文案有时只引用普通器物；依据明确的引用展开同阶属性。
    const base = catalog.gear.items.find(row => row.source === 'craft' && row.slot === item.slot
      && item.description.startsWith('普通属性同' + row.name + '。'))
    if (base) {
      const skill = item.description.slice(('普通属性同' + base.name + '。').length)
      lines[0] = base.description
      if (skill) lines.push('战技 · ' + skill)
    }
    const activeId = player.gear.activeInstance || player.gear.active
    lines.push(owned && activeId === (owned.instanceId || owned.id) ? '出战战技已激活。' : '装备后可激活此战技。')
  }
  const affix = owned?.affix && item.affixes?.find(a => a.id === owned.affix)
  if (affix) lines.push(affix.name + ' · ' + affix.description)
  if (item.source === 'points' && !owned) lines.push('首次兑换 · ' + amount(item.price) + ' 社区积分')
  if (item.source === 'draw' && !owned) lines.push('洞府神器 · 定向抽取')
  const mark = owned?.mark && catalog.gear.marks?.find(recipe => recipe.id === owned.mark)
  if (mark) lines.push(mark.name + '纹 · ' + mark.description)
  if (item.requires) lines.push('需要时装 · ' + (catalog.gear.items.find(row => row.id === item.requires)?.name || item.requires))
  if (!combatItem(item)) return lines.join('\n')

  const reforge = !!owned || item.source === 'points' || item.source === 'draw'
  const realm = reforge ? (owned?.realm ?? item.minRealm) + 1 : Math.max(forgeRealm, item.minRealm)
  const cost = craftMaterialCost(catalog, player, realm, catalog.gear)
  if (!cost.tier) {
    const current = owned?.realm ?? item.minRealm
    const atMaximum = reforge && catalog.realms.some(row => row.id === current) && catalog.realms.every(row => row.id <= current)
    lines.push(atMaximum ? '已是最高境阶。' : '该境阶的用料资料暂不可用。')
    return lines.join('\n')
  }
  const operation = reforge ? '重铸' : '打造'
  const requirements = [
    [cost.tier.herbName, catalog.gear.herb, cost.stock?.herb],
    [cost.tier.beastName, catalog.gear.beast, cost.stock?.beast],
    ['灵石', cost.fee, player.stones],
  ] as const
  const recipe = requirements.map(([name, needed, held]) => name + ' ×' + amount(needed)
    + (held === undefined ? '' : '（有 ' + amount(held) + '）')).join('、')
  lines.push(cost.tier.name + '阶' + operation + ' · ' + recipe)
  if (!cost.stock) lines.push('本境材料库存暂不可用。')
  else if (cost.credit) {
    const missing = cost.short - cost.credit
    lines.push('旧主材可抵 ' + cost.credit + ' 份' + (missing ? '，灵植和兽材合计仍缺 ' + missing + ' 份。' : '。'))
  } else if (cost.short) {
    const missing = []
    if (cost.stock.herb < catalog.gear.herb) missing.push(cost.tier.herbName + ' ×' + amount(catalog.gear.herb - cost.stock.herb))
    if (cost.stock.beast < catalog.gear.beast) missing.push(cost.tier.beastName + ' ×' + amount(catalog.gear.beast - cost.stock.beast))
    lines.push('还缺 · ' + missing.join('、'))
  }
  if (player.stones < cost.fee) lines.push('灵石仍缺 ' + amount(cost.fee - player.stones) + '。')
  return lines.join('\n')
}
