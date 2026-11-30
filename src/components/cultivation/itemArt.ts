import { cultivationImage } from '../../utils/cultivationImages.ts'
import type { CultivationCatalog, CultivationGearItem } from '@/api/v3-cultivation'

const pills = new Set(['qi', 'spirit', 'barrier', 'entry', 'guard', 'violet', 'recovery', 'heal', 'treasure', 'mend', 'ward', 'forage'])
const gear = new Set(['bamboo-sword', 'linen-robe', 'wood-seal', 'tide-sword', 'rain-robe', 'tide-seal', 'mist-bell',
  'bamboo-crown', 'stone-crown', 'vine-bracer', 'scale-bracer', 'cloud-boots', 'rock-boots',
  'bamboo-gauntlet', 'bamboo-armor', 'verdant-blade', 'spring-robe', 'mountain-bell', 'scarlet-fist', 'water-mirror', 'ember-banner'])
const shopColors = new Map([['leaf-dye', '#588260'], ['rose-dye', '#aa5156']])

const relicNames = new Map([['wood-seal', '青木印'], ['tide-seal', '归潮印'], ['mist-bell', '听澜铃'],
  ['mountain-bell','镇岳钟'], ['scarlet-fist','赤煞拳印'], ['water-mirror','照水灵镜'], ['ember-banner','烬魂幡']])

export function relicArt(id?: string) {
  const name = id && relicNames.get(id)
  return name ? { name, src: cultivationImage('gear-' + id + '.webp') } : undefined
}

export function outfitArtBase(outfit: string) {
  if (outfit === '') return 'outfit-robe'
  if (outfit === 'fisher') return 'outfit-fisher'
  if (outfit === 'bamboo-traveler') return 'outfit-bamboo-traveler'
}

export function pillArt(id: string) {
  return pills.has(id) ? cultivationImage('pill-' + id + '.webp') : undefined
}

export function gearArt(item: CultivationGearItem) {
  const outfit = item.id && outfitArtBase(item.id)
  if (outfit) return cultivationImage(outfit + '.webp')
  return gear.has(item.id) ? cultivationImage('gear-' + item.id + '.webp') : undefined
}

export function dyeColor(catalog: CultivationCatalog, id: string) {
  return catalog.journey.seeds.find(seed => seed.dye === id)?.swatch ?? shopColors.get(id)
}
