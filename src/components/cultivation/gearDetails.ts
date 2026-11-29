import type { CultivationCatalog, CultivationGearItem, CultivationOwnedGear, CultivationState } from '@/api/v3-cultivation'
import { itemHintAttributes, type ItemHintSection } from './itemHint'
import { qualityNames, pathName } from './pathDetails'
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

function rolledEffect(item: CultivationGearItem, piece?: CultivationOwnedGear | null) {
  const rolls = item.rolls
  let power: string
  if (piece?.power !== undefined) power = String(piece.power)
  else if (!piece && rolls?.length) power = Math.min(...rolls.map(r => r.min)) + '～' + Math.max(...rolls.map(r => r.max))
  else return
  return item.powerEffect?.replace('{power}', power) ?? '同境主属性 ' + power + '%。'
}

export function gearEffect(item: CultivationGearItem, piece?: CultivationOwnedGear | null) {
  const effect = rolledEffect(item, piece)
  if (!effect) return item.description
  return item.technique || (!piece && item.discipline) ? effect + ' ' + item.description : effect
}

function gearCostSection(catalog: CultivationCatalog, player: CultivationState, realm: number, reforge: boolean): ItemHintSection {
  const title = reforge ? '重铸用料' : '打造用料'
  const cost = craftMaterialCost(catalog, player, realm, catalog.gear)
  if (!cost.tier) {
    const atMaximum = reforge && catalog.realms.some(r => r.id === realm - 1) && catalog.realms.every(r => r.id < realm)
    return { title, rows: [{ text: atMaximum ? '已是最高境阶。' : '该境阶的用料资料暂不可用。' }] }
  }
  const requirements = [
    [cost.tier.herbName, catalog.gear.herb, cost.stock?.herb],
    [cost.tier.beastName, catalog.gear.beast, cost.stock?.beast],
    ['灵石', cost.fee, player.stones],
  ] as const
  const rows = [{ text: cost.tier.name + '阶 · ' + requirements.map(([name, needed, held]) => name + ' ×' + amount(needed)
    + (held === undefined ? '' : '（有 ' + amount(held) + '）')).join('、') }]
  if (!cost.stock) rows.push({ text: '本境材料库存暂不可用。' })
  else if (cost.credit) {
    const missing = cost.short - cost.credit
    rows.push({ text: '旧主材可抵 ' + cost.credit + ' 份' + (missing ? '，灵植和兽材合计仍缺 ' + missing + ' 份。' : '。') })
  } else if (cost.short) {
    const missing = []
    if (cost.stock.herb < catalog.gear.herb) missing.push(cost.tier.herbName + ' ×' + amount(catalog.gear.herb - cost.stock.herb))
    if (cost.stock.beast < catalog.gear.beast) missing.push(cost.tier.beastName + ' ×' + amount(catalog.gear.beast - cost.stock.beast))
    rows.push({ text: '还缺 · ' + missing.join('、') })
  }
  if (player.stones < cost.fee) rows.push({ text: '灵石仍缺 ' + amount(cost.fee - player.stones) + '。' })
  return { title, rows }
}

export function gearHint(catalog: CultivationCatalog, player: CultivationState, item: CultivationGearItem,
  piece: CultivationOwnedGear | null | undefined, forgeRealm = player.realm) {
  const groups: ItemHintSection[] = []
  const realmName = (id: number) => catalog.realms.find(r => r.id === id)?.name
  const acquisition = []
  if (item.source === 'points' && !piece) acquisition.push({ text: '首次兑换 · ' + amount(item.price) + ' 社区积分' })
  if (item.source === 'draw' && !piece) acquisition.push({ text: '洞府神器 · 定向抽取' })
  if (item.requires) acquisition.push({ text: '需要时装 · ' + (catalog.gear.items.find(i => i.id === item.requires)?.name || item.requires) })
  if (!combatItem(item)) {
    return itemHintAttributes([{ title: '外观', rows: [{ text: item.description }] }, { title: '获取', rows: acquisition }])
  }

  const tier = realmName(piece?.realm ?? item.minRealm)
  const identity = [tier && (piece ? tier + '阶' : tier + '可用'), slotNames[item.slot],
    item.discipline && pathName(item.discipline, item.oath || '')].filter(Boolean).join(' · ')
  const attributes: ItemHintSection = { title: '主属性', rows: [{ text: identity, grade: piece?.grade,
    label: piece?.grade !== undefined ? qualityNames[piece.grade] : undefined }] }
  groups.push(attributes)
  let effect = rolledEffect(item, piece)
  let technique = item.technique ? item.description : ''
  if (technique) {
    // Some fixed equipment descriptions reference the base equipment by name.
    const base = catalog.gear.items.find(i => i.source === 'craft' && i.slot === item.slot && technique.startsWith('普通属性同' + i.name + '。'))
    if (base) {
      effect = base.description
      technique = technique.slice(('普通属性同' + base.name + '。').length)
    }
  }
  if (effect || !item.technique) attributes.rows.push({ text: effect || item.description })

  if (piece && (piece.affix || item.rolls?.length)) {
    const affix = item.affixes?.find(a => a.id === piece.affix)
    const row = piece.affix ? { label: affix?.name ?? piece.affix, text: affix?.description || '目录暂未提供效果说明。' }
      : { text: piece.affix === '' ? '无附加词条。' : '此件未记录随机词条。' }
    groups.push({ title: '本件词条', rows: [row] })
  } else if (!piece && item.rolls?.length) {
    groups.push({ title: '出炉品质', rows: item.rolls.map(r => ({ grade: r.grade, label: qualityNames[r.grade],
      text: '出炉 ' + r.chance + '% · 主属性 ' + r.min + '%～' + r.max + '%' })) })
    if (item.affixes?.length) groups.push({ title: '可能词条', rows: [
      { text: '炼出上品或极品时，随机附一条。' },
      ...item.affixes.map(a => ({ label: a.name, text: a.chance + '% · ' + a.description })),
    ] })
  }
  if (piece?.mark) {
    const mark = catalog.gear.marks?.find(m => m.id === piece.mark)
    groups.push({ title: '器纹', rows: [{ label: mark ? mark.name + '纹' : piece.mark, text: mark?.description || '目录暂未提供效果说明。' }] })
  }
  if (technique) {
    const activeId = player.gear.activeInstance || player.gear.active
    const active = piece && activeId === (piece.instanceId || piece.id)
    groups.push({ title: '专属战技', rows: [{ text: technique }, { text: active ? '出战战技已激活。' : '装备后可激活此战技。' }] })
  }
  groups.push({ title: '获取', rows: acquisition })
  const reforge = !!piece || item.source === 'points' || item.source === 'draw'
  const realm = reforge ? (piece?.realm ?? item.minRealm) + 1 : item.forgeRealm ?? Math.max(forgeRealm, item.minRealm)
  groups.push(gearCostSection(catalog, player, realm, reforge))
  return itemHintAttributes(groups)
}
