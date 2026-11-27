import type { CultivationCatalog, CultivationGearItem } from '@/api/v3-cultivation'

const pills = new Set(['qi', 'spirit', 'barrier', 'entry', 'guard', 'violet', 'recovery', 'heal', 'treasure'])
const gear = new Set(['bamboo-sword', 'linen-robe', 'wood-seal', 'tide-sword', 'rain-robe', 'tide-seal'])
const shopColors = new Map([['leaf-dye', '#588260'], ['rose-dye', '#aa5156']])

export function pillArt(id: string) {
  return pills.has(id) ? '/images/cultivation/pill-' + id + '.webp' : undefined
}

export function gearArt(item: CultivationGearItem) {
  if (item.id === 'fisher') return '/images/cultivation/outfit-fisher.webp'
  return gear.has(item.id) ? '/images/cultivation/gear-' + item.id + '.webp' : undefined
}

export function dyeColor(catalog: CultivationCatalog, id: string) {
  return catalog.journey.seeds.find(seed => seed.dye === id)?.swatch ?? shopColors.get(id)
}
