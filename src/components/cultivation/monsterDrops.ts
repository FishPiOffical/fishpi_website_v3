import type { CultivationCatalog } from '@/api/v3-cultivation'
import { reagentKinds, reagentName } from './materialDescription'

type Loot = CultivationCatalog['world']['regions'][number]['ordinaryLoot']
export type RegionReward = Omit<Loot, 'forageHerb' | 'reagents'> & Partial<Pick<Loot, 'forageHerb' | 'reagents'>>

export function regionLootItems(catalog: CultivationCatalog, regionId: number, reward: RegionReward) {
  const tier = catalog.realms.find(row => row.id === regionId)
  const rows = [
    { kind: 'herb', name: tier?.herbName ?? '灵植', count: reward.herb },
    { kind: 'beast', name: tier?.beastName ?? '兽材', count: reward.beast },
    ...reagentKinds.map(kind => ({ kind, name: reagentName(catalog, regionId, kind), count: reward.reagents?.[kind] ?? 0 })),
    ...reward.catalysts.map((count, grade) => ({
      kind: 'catalyst' as const, grade, name: catalog.catalysts[grade] ?? '药引', count,
    })),
    { kind: 'stones', name: '灵石', count: reward.stones },
    { kind: 'food', name: '灵宠兽粮', count: reward.food },
  ] as const
  return rows.filter(row => row.count > 0)
}

export function monsterDropDescription(catalog: CultivationCatalog, regionId: number, monster: 'normal' | 'elite') {
  const { world } = catalog
  const area = world.regions.find(row => row.id === regionId)
  const reward = monster === 'elite' ? area?.eliteLoot : area?.ordinaryLoot
  if (!reward) return '该区域的掉落资料暂不可用。'
  const items = regionLootItems(catalog, regionId, reward)
  const amounts = items.map(row => row.name + ' ×' + row.count.toLocaleString('zh-CN')).join('、')
  const lines = [amounts ? (monster === 'elite' ? '全队奖池' : '基础掉落') + ' · ' + amounts : '无基础掉落']
  if (monster === 'normal') {
    if (world.normalFoodChance > 0) lines.push('灵宠兽粮 ×1 · ' + world.normalFoodChance + '% 概率额外掉落')
    if (world.treasureBeast > 0) {
      const beast = catalog.realms.find(row => row.id === regionId)?.beastName ?? '兽材'
      lines.push('寻珍丹触发时，额外获得' + beast + ' ×' + world.treasureBeast)
    }
  } else {
    const odds = (world.eliteCatalystOdds ?? []).flatMap((chance, grade) =>
      chance > 0 && grade > 0 ? [(catalog.catalysts[grade] ?? '药引') + ' ' + chance + '%'] : [])
    if (odds.length) lines.push('全队额外抽取一次 · ' + odds.join('、'))
    lines.push('按有效伤害分配。抽中的药引和单份兽粮各按伤害占比抽给一人。')
  }
  return lines.join('\n')
}
