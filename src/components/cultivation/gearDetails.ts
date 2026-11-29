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

function gearEffects(catalog: CultivationCatalog, item: CultivationGearItem, piece?: CultivationOwnedGear | null) {
  const power = rolledEffect(item, piece)
  if (!item.technique) return { primary: power || item.description, technique: '' }
  // Some fixed items name the ordinary blueprint whose base effect they share.
  const base = catalog.gear.items.find(i => i.source === 'craft' && i.slot === item.slot
    && item.description.startsWith('普通属性同' + i.name + '。'))
  if (base) return { primary: base.description, technique: item.description.slice(('普通属性同' + base.name + '。').length) }
  return { primary: power, technique: item.description }
}

export function gearEffect(catalog: CultivationCatalog, item: CultivationGearItem, piece?: CultivationOwnedGear | null) {
  const { primary, technique } = gearEffects(catalog, item, piece)
  return [primary, technique].filter(Boolean).join(' ')
}

export function gearHint(catalog: CultivationCatalog, player: CultivationState, item: CultivationGearItem,
  piece: CultivationOwnedGear | null | undefined) {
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
  const slot = slotNames[item.slot] + (!piece && item.source === 'craft' ? '图纸' : '')
  const identity = [tier && (piece ? tier + '阶' : tier + '可用'), slot,
    item.discipline && pathName(item.discipline, item.oath || ''),
    piece && !piece.affix && item.rolls?.length ? (piece.affix === '' ? '无词条' : '词条未记录') : ''].filter(Boolean).join(' · ')
  const attributes: ItemHintSection = { layout: 'gear-summary', title: '主属性', rows: [{ text: identity, grade: piece?.grade,
    label: piece?.grade !== undefined ? qualityNames[piece.grade] : undefined }] }
  groups.push(attributes)
  const { primary, technique } = gearEffects(catalog, item, piece)
  if (primary) {
    // The forge panel shows the complete scaling rule. Keep its same-tier effect on the card.
    const sameTier = primary.split(/。装备比地图|，每低一阶|，低阶减免/)[0]
    attributes.rows.push({ text: sameTier.replace(/。$/, '') })
  }

  if (piece?.affix) {
    const affix = item.affixes?.find(a => a.id === piece.affix)
    groups.push({ title: '本件词条', rows: [{ label: affix?.name ?? piece.affix, text: affix?.description || '效果暂未收录。' }] })
  } else if (!piece && item.rolls?.length && item.affixes?.length) {
    groups.push({ title: '可能词条', rows: [{ label: '上品／极品', text: '随机获得' + item.affixes.map(a => a.name).join('或') }] })
  }
  if (piece?.mark) {
    const mark = catalog.gear.marks?.find(m => m.id === piece.mark)
    groups.push({ title: '器纹', rows: [{ label: mark ? mark.name + '纹' : piece.mark, text: mark?.description || '目录暂未提供效果说明。' }] })
  }
  if (technique) {
    const activeId = player.gear.activeInstance || player.gear.active
    const active = piece && activeId === (piece.instanceId || piece.id)
    groups.push({ title: active ? '专属战技 · 已激活' : '专属战技', rows: [{ text: technique }] })
  }
  groups.push({ title: '获取', rows: acquisition })
  return itemHintAttributes(groups)
}
