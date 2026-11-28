import type { CultivationCatalog, CultivationReagents, CultivationState } from '@/api/v3-cultivation'

type Recipe = Pick<CultivationCatalog['pills'][number], 'herb' | 'beast' | 'feeUnits'> & { reagents?: CultivationReagents }
type SynthesisStep = { fromGrade: number; count: number }
export interface AlchemyPreparation {
  commonNeeded: number
  steps: SynthesisStep[]
  hours: number | null
  highestQuality: number | null
}

const isCount = (n: number) => Number.isSafeInteger(n) && n >= 0

function catalystPlan(stock: number[], grade: number, ratio: number) {
  const steps: SynthesisStep[] = []
  let needed = 1
  // 从目标药引向下扣除已有存货，只合成确实缺少的份数。
  for (let i = grade; i > 0; i--) {
    const missing = Math.max(0, needed - stock[i]!)
    if (!missing) return { steps: steps.reverse(), commonNeeded: 0 }
    steps.push({ fromGrade: i - 1, count: missing })
    needed = missing * ratio
    if (!isCount(needed)) return null
  }
  return { steps: steps.reverse(), commonNeeded: Math.max(0, needed - stock[0]!) }
}

function hoursFor(deficit: number, hourlyYield: number) {
  if (deficit <= 0) return 0
  return isCount(hourlyYield) && hourlyYield > 0 ? Math.ceil(deficit / hourlyYield) : Infinity
}

export function planAlchemyPreparation(
  catalog: CultivationCatalog, player: CultivationState, pill: Recipe, grade: number,
): AlchemyPreparation | null {
  const tier = catalog.realms.find(row => row.id === player.realm)
  const stock = player.materials.find(row => row.realm === player.realm)
  const ratio = catalog.synthesisRatio
  if (!tier || !stock || ratio === undefined || !isCount(ratio) || ratio < 2 || !isCount(grade)
    || grade >= catalog.catalysts.length || stock.catalysts.length !== catalog.catalysts.length) return null
  const fee = pill.feeUnits * tier.stoneRate
  if (![fee, pill.feeUnits, tier.stoneRate, pill.herb, pill.beast, player.stones, stock.herb, stock.beast,
    stock.legacyMain, ...stock.catalysts].every(isCount)) return null
  const selected = catalystPlan(stock.catalysts, grade, ratio)
  if (!selected) return null

  const herb = Math.max(0, pill.herb - stock.herb)
  const beast = Math.max(0, pill.beast - stock.beast)
  if (!isCount(herb + beast)) return null
  const legacy = stock.legacyMain
  const herbYield = herb > 0 ? catalog.hunt?.herb : 0
  const beastYield = beast > 0 ? catalog.hunt?.beast : 0
  let localHours = 0
  for (const kind of ['dew', 'grit', 'marrow'] as const) {
    const needed = (pill.reagents?.[kind] ?? 0) - (stock.reagents?.[kind] ?? 0)
    if (needed <= 0) continue
    const interval = kind === 'dew' ? catalog.hunt?.dewHours : kind === 'grit' ? catalog.hunt?.gritHours : undefined
    if (!interval || !stock.reagents) { localHours = Infinity; break }
    const elapsed = (stock.reagentProgressMs ?? 0) % (interval * 3600000)
    localHours = Math.max(localHours, Math.ceil(needed * interval - elapsed / 3600000))
  }
  // 三个条件分别约束灵植、兽材和两种缺口合计，旧主材在同一炉只能抵扣一次。
  const hours = Math.max(
    hoursFor(herb - legacy, herbYield), hoursFor(beast - legacy, beastYield),
    hoursFor(herb + beast - legacy, herbYield + beastYield),
    hoursFor(fee - player.stones, tier.stoneRate), hoursFor(selected.commonNeeded, catalog.hunt?.common), localHours,
  )

  let highestQuality: number | null = null
  if (herb + beast <= legacy && player.stones >= fee && localHours === 0) {
    for (let candidate = 0; candidate < stock.catalysts.length; candidate++) {
      const possible = catalystPlan(stock.catalysts, candidate, ratio)
      if (!possible || possible.commonNeeded > 0) continue
      const odds = catalog.odds[candidate]
      if (!odds || odds.length !== catalog.grades.length || !odds.every(n => Number.isFinite(n) && n >= 0)
        || Math.abs(odds.reduce((sum, n) => sum + n, 0) - 100) > 1e-7) {
        highestQuality = null
        break
      }
      const floor = odds.findIndex(n => n > 0)
      highestQuality = Math.max(highestQuality ?? floor, floor)
    }
  }
  return { ...selected, hours: Number.isFinite(hours) ? hours : null, highestQuality }
}
