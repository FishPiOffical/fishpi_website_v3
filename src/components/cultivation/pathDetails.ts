import type { CultivationCatalog, CultivationDiscipline, CultivationOath, CultivationGearItem, CultivationOwnedGear, CultivationState } from '@/api/v3-cultivation'

export const disciplines = { body: '体修', qi: '气修' } as const
export const oaths = { immortal: '仙道', demon: '魔道' } as const
export const qualityNames = ['下品', '中品', '上品', '极品'] as const
export type PathRefinement = { discipline: CultivationDiscipline; oath: CultivationOath | ''; level: number; realm: number }
export function nextPathLevel(catalog: CultivationCatalog, player: CultivationState) {
  const path = player.path
  if (path?.discipline) return catalog.path?.levels.find(row => row.level === path.level + 1)
}
export function pathName(method: CultivationDiscipline | '', direction: CultivationOath | '') {
  if (!method) return '尚未定主修'
  return disciplines[method] + (direction ? ' · ' + oaths[direction] : '')
}
export function pathAllows(item: CultivationGearItem, path: CultivationState['path']) {
  return (!item.discipline || item.discipline === path?.discipline) && (!item.oath || item.oath === path?.oath)
}
export function pieceLabel(piece: CultivationOwnedGear, item: CultivationGearItem) {
  const quality = piece.grade === undefined ? '' : qualityNames[piece.grade]
  const affix = item.affixes?.find(a => a.id === piece.affix)
  return [quality, piece.power !== undefined ? piece.power + '%' : '', affix?.name].filter(Boolean).join(' · ')
}
export function techniqueText(method: CultivationDiscipline, direction: CultivationOath | '', percent: number) {
  if (method === 'body') {
    if (direction === 'demon') return '每实际承受三次反击，下一拳追加本击 ' + percent * 1.5 + '% 的伤害。'
    return '每第' + (direction === 'immortal' ? '二' : '三') + '次反击，格挡本次反击的 ' + percent + '%。'
  }
  if (direction === 'demon') return '每积三印，引爆追加本击 ' + percent + '% 的伤害。对手在半血及以下时，两印即可引爆。'
  return '每第三次有效出招，术击追加本击 ' + percent + '% 的伤害。' + (direction === 'immortal' ? '结盾抵挡下一次反击的 ' + percent / 2 + '%。' : '')
}
