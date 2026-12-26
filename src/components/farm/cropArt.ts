import type { CropId } from '@/api/v3-farm-mix'
import { pic } from '../town/picture'

// 每张图两类作物，普通品种占第 1、3 行，变异品种在正下方。按品种取图，独立于商店排位。
const leaves = 'leaf-root', melons = 'melon-grain', fruits = 'fruit-flower', herbs = 'herb-water'
const crops: Record<CropId, [string, number]> = {
  scallion: [leaves, 0], lettuce: [leaves, 1], bokchoy: [leaves, 2],
  spinach: [leaves, 3], cabbage: [leaves, 4], iceplant: [leaves, 5],
  radish: [leaves, 12], potato: [leaves, 13], sweetpotato: [leaves, 14],
  taro: [leaves, 15], yam: [leaves, 16], lily: [leaves, 17],
  tomato: [melons, 0], cucumber: [melons, 1], pepper: [melons, 2],
  pumpkin: [melons, 3], eggplant: [melons, 4], melon: [melons, 5],
  wheat: [melons, 12], rice: [melons, 13], soy: [melons, 14],
  corn: [melons, 15], buckwheat: [melons, 16], goldrice: [melons, 17],
  cherry: [fruits, 0], grape: [fruits, 1], berry: [fruits, 2],
  apple: [fruits, 3], peach: [fruits, 4], pear: [fruits, 5],
  daisy: [fruits, 12], sunflower: [fruits, 13], rapeseed: [fruits, 14],
  lavender: [fruits, 15], rose: [fruits, 16], peony: [fruits, 17],
  mint: [herbs, 0], basil: [herbs, 1], rosemary: [herbs, 2],
  perilla: [herbs, 3], lemongrass: [herbs, 4], vanilla: [herbs, 5],
  cress: [herbs, 12], chestnut: [herbs, 13], caltrop: [herbs, 14],
  cane: [herbs, 15], lotus: [herbs, 16], gorgon: [herbs, 17],
}

export function cropArt(id: CropId, variant = false) {
  const [sheet, index] = crops[id]
  return pic('farm/' + sheet, 6, 4, index + (variant ? 6 : 0))
}
