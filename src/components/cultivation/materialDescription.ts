import type { CultivationCatalog, CultivationState } from '@/api/v3-cultivation'

export type MaterialKind = 'herb' | 'beast' | 'catalyst' | 'stones' | 'food' | 'legacy'

export function craftMaterialCost(catalog: CultivationCatalog, player: CultivationState, realm: number,
  recipe: Pick<CultivationCatalog['gear'], 'herb' | 'beast' | 'feeUnits'>) {
  const tier = catalog.realms.find(row => row.id === realm)
  const stock = player.materials.find(row => row.realm === realm)
  const fee = recipe.feeUnits * (tier?.stoneRate ?? 0)
  const short = Math.max(0, recipe.herb - (stock?.herb ?? 0)) + Math.max(0, recipe.beast - (stock?.beast ?? 0))
  const credit = Math.min(stock?.legacyMain ?? 0, short)
  return { tier, stock, fee, short, credit, affordable: !!tier && !!stock && short === credit && player.stones >= fee }
}

export function materialDescription(catalog: CultivationCatalog, kind: MaterialKind, realm: number, grade?: number) {
  switch (kind) {
    case 'herb':
    case 'beast': {
      const region = catalog.world.regions.find(area => area.id === realm)
      return (region ? region.name + '的' : '') + (kind === 'herb' ? '灵植' : '兽材') + '，可用于同阶炼丹、打造和重铸。'
    }
    case 'stones':
      return '各境通用。炼丹、炼器和拓印画页时用灵石支付费用。'
    case 'food':
      return '携宠迎战时可喂食一份，减轻首次反击造成的伤害。'
    case 'legacy':
      return '旧主材每份可抵扣一份缺少的同阶灵植或兽材。'
    case 'catalyst': {
      const odds = grade === undefined ? undefined : catalog.odds[grade]
      const floor = odds?.findIndex(chance => chance > 0) ?? -1
      const quality = catalog.grades[floor]
      return quality ? '用于同阶炼丹，最低可炼出' + quality + '丹药。' : '用于同阶炼丹，药引决定成丹品质。'
    }
  }
}
