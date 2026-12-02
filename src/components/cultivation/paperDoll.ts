import type { CultivationCatalog, CultivationFace, CultivationPaperDoll, CultivationState } from '@/api/v3-cultivation'

export const avatarDirections = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'] as const
export type AvatarDirection = (typeof avatarDirections)[number]
export type AvatarSize = 'small' | 'large' | 'portrait' | 'swatch' | 'map'
export type AvatarPose = 'standing' | 'meditate'

export const defaultCultivationFace: CultivationFace = { shape: 'oval', skin: 'wheat', hair: 'knot', eyes: 'calm' }

export const wardrobeOutfits = {
  robe: { name: '素色道袍', detail: '交领长袍 · 云纹宽袖', unlock: '' },
  training: { name: '练功短衫', detail: '窄袖短衫 · 束脚长裤', unlock: '' },
  fisher: { name: '烟波钓客', detail: '斗笠蓑衣 · 短褂绑腿 · 鱼篓', unlock: 'fisher' },
  'bamboo-traveler': { name: '青篁行者', detail: '竹纹披风 · 交领行袍 · 云履', unlock: 'bamboo-traveler' },
} as const
export type WardrobeOutfit = keyof typeof wardrobeOutfits

export function wornOutfit(look: CultivationPaperDoll, equipped?: string): WardrobeOutfit {
  if ((look.outfit ?? equipped) === 'bamboo-traveler') return 'bamboo-traveler'
  // Early wardrobes could save either half of the fisher outfit.
  if (look.hat || look.basket) return 'fisher'
  return look.robe ? 'robe' : 'training'
}

export function wearOutfit(look: CultivationPaperDoll, outfit: WardrobeOutfit): CultivationPaperDoll {
  const fisher = outfit === 'fisher'
  const { outfit: previous, ...layers } = look
  const named = outfit === 'bamboo-traveler' || previous !== undefined ? { outfit: wardrobeOutfits[outfit].unlock } : {}
  return { ...layers, ...named, robe: outfit !== 'training', hat: fisher, basket: fisher }
}

export function lookFromAppearance(saved: CultivationPaperDoll | null | undefined, outfit: string, face?: CultivationFace): CultivationPaperDoll {
  const look = { robe: true, hat: false, basket: false, sword: false, ...saved, face: saved?.face ?? face ?? defaultCultivationFace }
  return wearOutfit(look, !saved && outfit === 'fisher' ? 'fisher' : wornOutfit(look, outfit))
}

export function playerLookFromGear(gear: CultivationState['gear']): CultivationPaperDoll {
  return lookFromAppearance(gear.paperDoll, gear.equipped.outfit, gear.face)
}

export function outfitDye(catalog: CultivationCatalog, outfit: WardrobeOutfit, dye: string) {
  if (!dye) return ''
  const required = catalog.gear.items.find(item => item.id === dye)?.requires
  return required && required !== wardrobeOutfits[outfit].unlock ? '' : dye
}

export type FaceFeature = 'shape' | 'skin' | 'hair' | 'eyes'
export const faceNames = {
  shape: { oval: '鹅蛋脸', square: '方脸', round: '团子脸', heart: '心形脸' },
  skin: { wheat: '小麦', fair: '白皙', umber: '深棕', honey: '蜜金', rose: '桃粉' },
  hair: { knot: '束发', short: '短发', silver: '披肩直发', twin: '双髻', braid: '长辫', pony: '高马尾', wave: '微卷披发' },
  eyes: { calm: '平眉', keen: '英眉', apricot: '杏眼', smile: '弯月笑眼', peach: '桃花眼' },
} as const satisfies { [K in FaceFeature]: Record<CultivationFace[K], string> }

const originalOptions: Record<FaceFeature, readonly string[]> = {
  shape: ['oval', 'square'], skin: ['wheat', 'fair', 'umber'], hair: ['knot', 'short', 'silver'], eyes: ['calm', 'keen'],
}

export function supportsFaceOption(options: CultivationCatalog['gear']['faceOptions'], key: FaceFeature, value: string) {
  return (options ?? originalOptions)[key].includes(value)
}

export const faceColorSwatches = {
  hairColor: [
    { name: '墨青', value: '#334450' }, { name: '栗棕', value: '#784c41' }, { name: '霜银', value: '#bfced2' },
    { name: '绛紫', value: '#865675' }, { name: '松绿', value: '#47796f' },
  ],
  irisColor: [
    { name: '琥珀', value: '#ac753c' }, { name: '湖绿', value: '#438776' }, { name: '碧蓝', value: '#467bb0' },
    { name: '紫晶', value: '#8d69ab' }, { name: '烟灰', value: '#777e87' },
  ],
}

export function faceDescription(face: CultivationFace) {
  const details: string[] = [faceNames.shape[face.shape], faceNames.skin[face.skin] + '肤色', faceNames.hair[face.hair], faceNames.eyes[face.eyes]]
  for (const key of ['hairColor', 'irisColor'] as const) {
    const value = face[key]
    if (value) {
      const swatch = faceColorSwatches[key].find(color => color.value === value)
      details.push((key === 'hairColor' ? '发色 ' : '瞳色 ') + (swatch?.name ?? value.toUpperCase()))
    }
  }
  return details.join('、')
}

export function paperDollDescription(look: CultivationPaperDoll) {
  return wardrobeOutfits[wornOutfit(look)].name
}
