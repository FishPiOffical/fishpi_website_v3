import type { CultivationCatalog, CultivationGearItem } from '@/api/v3-cultivation'

const pills = new Set(['qi', 'spirit', 'barrier', 'entry', 'guard', 'violet', 'recovery', 'heal', 'treasure', 'mend', 'ward', 'forage'])
const gear = new Set(['bamboo-sword', 'linen-robe', 'wood-seal', 'tide-sword', 'rain-robe', 'tide-seal', 'mist-bell',
  'bamboo-crown', 'stone-crown', 'vine-bracer', 'scale-bracer', 'cloud-boots', 'rock-boots'])
const shopColors = new Map([['leaf-dye', '#588260'], ['rose-dye', '#aa5156']])

const relicNames = new Map([['wood-seal', '青木印'], ['tide-seal', '归潮印'], ['mist-bell', '听澜铃']])

export function relicArt(id?: string) {
  const name = id && relicNames.get(id)
  return name ? { name, src: '/images/cultivation/gear-' + id + '.webp' } : undefined
}

export function outfitArtBase(outfit: string) {
  if (outfit === '') return '/images/cultivation/outfit-robe'
  if (outfit === 'fisher') return '/images/cultivation/outfit-fisher'
  if (outfit === 'bamboo-traveler') return '/images/cultivation/outfit-bamboo-traveler'
}

export function pillArt(id: string) {
  return pills.has(id) ? '/images/cultivation/pill-' + id + '.webp' : undefined
}

export function gearArt(item: CultivationGearItem) {
  const outfit = item.id && outfitArtBase(item.id)
  if (outfit) return outfit + '.webp'
  return gear.has(item.id) ? '/images/cultivation/gear-' + item.id + '.webp' : undefined
}

export function dyeColor(catalog: CultivationCatalog, id: string) {
  return catalog.journey.seeds.find(seed => seed.dye === id)?.swatch ?? shopColors.get(id)
}
