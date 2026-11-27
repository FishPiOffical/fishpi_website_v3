import type { CultivationCatalog, CultivationFace, CultivationPaperDoll, CultivationState } from '@/api/v3-cultivation'

export const defaultCultivationFace: CultivationFace = { shape: 'oval', skin: 'wheat', hair: 'knot', eyes: 'calm' }

// Earlier saves store the outfit as a whole. A map avatar can use it before the first wardrobe save.
export function playerLookFromGear(gear: CultivationState['gear']): CultivationPaperDoll {
  const fisher = gear.equipped.outfit === 'fisher'
  const pieces = gear.paperDoll ?? { robe: true, hat: fisher, basket: fisher, sword: false }
  return { ...pieces, face: pieces.face ?? gear.face ?? defaultCultivationFace }
}

export const faceNames = {
  shape: { oval: '鹅蛋脸', square: '方脸', round: '团子脸', heart: '心形脸' },
  skin: { wheat: '小麦', fair: '白皙', umber: '深棕', honey: '蜜金', rose: '桃粉' },
  hair: { knot: '束发', short: '短发', silver: '银发', twin: '双髻', braid: '长辫', pony: '高马尾', wave: '微卷披发' },
  eyes: { calm: '平眉', keen: '英眉', apricot: '杏眼', smile: '弯月笑眼', peach: '桃花眼' },
} as const satisfies { [K in keyof CultivationFace]: Record<CultivationFace[K], string> }

const originalOptions: Record<keyof CultivationFace, readonly string[]> = {
  shape: ['oval', 'square'], skin: ['wheat', 'fair', 'umber'], hair: ['knot', 'short', 'silver'], eyes: ['calm', 'keen'],
}

export function supportsFaceOption(options: CultivationCatalog['gear']['faceOptions'], key: keyof CultivationFace, value: string) {
  return (options ?? originalOptions)[key].includes(value)
}

export function faceDescription(face: CultivationFace) {
  return [faceNames.shape[face.shape], faceNames.skin[face.skin] + '肤色', faceNames.hair[face.hair], faceNames.eyes[face.eyes]].join('、')
}

export function paperDollDescription(look: CultivationPaperDoll) {
  const parts = [look.robe ? '素色道袍' : '练功短衫']
  if (look.hat) parts.push('斗笠')
  if (look.basket) parts.push('鱼篓')
  if (look.sword) parts.push('潮生剑')
  return parts.join(' · ')
}
