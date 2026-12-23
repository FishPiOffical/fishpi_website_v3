import type { Crop, CropId, Farm } from '@/api/v3-farm'
import type { SeedCounts } from '@/api/v3-farm-mix'

export function total(counts: SeedCounts) {
  return Object.values(counts).reduce((sum, n) => sum + n, 0)
}

export function describe(crops: Crop[], counts: SeedCounts) {
  return crops.filter(c => counts[c.id]).map(c => c.name + ' × ' + counts[c.id]).join('、')
}

export function placement(farm: Farm, counts: SeedCounts) {
  const plots: Partial<Record<number, CropId>> = {}
  const empty = farm.beds.flatMap((bed, i) => bed ? [] : [i + 1])
  if (total(counts) > empty.length) return plots
  let next = 0
  for (const crop of farm.crops) {
    const n = counts[crop.id] ?? 0
    for (let i = 0; i < n; i++) plots[empty[next++]!] = crop.id
  }
  return plots
}

// 逐份倒序试卖。相同收购金额优先多卖几份，避免高单价优先导致额度用不满。
// 总量最多 24 份，表长不超过本茬总售价；不把收购额度当成一个无界的数组长度。
export function bestSale(goods: Crop[], quota: number) {
  const value = goods.reduce((sum, crop) => sum + crop.sell, 0)
  if (value <= quota) return { income: value, leftover: 0 }
  const sold = new Int8Array(quota + 1).fill(-1)
  sold[0] = 0
  for (const { sell } of goods) {
    for (let sum = quota; sum >= sell; sum--) {
      const previous = sold[sum - sell]!
      if (previous >= 0 && previous + 1 > sold[sum]!) sold[sum] = previous + 1
    }
  }
  let income = quota
  while (income && sold[income]! < 0) income--
  return { income, leftover: goods.length - sold[income]! }
}

export function maturity(farm: Farm, minutes: number, now: number) {
  const full = minutes * 60_000
  const watered = full * (100 - farm.waterPercent) / 100
  if (farm.weather === 'rain' || farm.beds.length >= 20) return watered
  const midnight = farm.nextDay - now
  return farm.tomorrow === 'rain' && full > midnight ? Math.max(midnight, watered) : full
}

export function forecast(farm: Farm, counts: SeedCounts, now: number) {
  const goods: Crop[] = []
  const missing: SeedCounts = {}
  let cost = 0, shortage = 0, delay = 0
  for (const crop of farm.crops) {
    const n = counts[crop.id] ?? 0
    if (!n) continue
    cost += crop.buy * n
    if (n > crop.seeds) {
      missing[crop.id] = n - crop.seeds
      shortage += (n - crop.seeds) * crop.buy
    }
    delay = Math.max(delay, maturity(farm, crop.minutes, now))
    for (let i = 0; i < n; i++) goods.push(crop)
  }
  // 假设整茬收齐后卖出。跨日只展示次日没有其他卖菜、配送占额时的估值。
  const tomorrow = now + delay >= farm.nextDay
  const quota = farm.salesLimit - (tomorrow ? 0 : farm.sales)
  const empty = farm.beds.filter(bed => !bed).length
  const space = farm.tier.capacity - farm.used
  return { ...bestSale(goods, quota), quota, tomorrow, delay, cost, shortage, missing, space, empty, size: goods.length }
}
