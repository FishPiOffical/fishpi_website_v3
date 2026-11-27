import type { CultivationFace, CultivationPaperDoll } from '@/api/v3-cultivation'

export const defaultCultivationFace: CultivationFace = { shape: 'oval', skin: 'wheat', hair: 'knot', eyes: 'calm' }

export const faceNames = {
  shape: { oval: '鹅蛋脸', square: '方脸' },
  skin: { wheat: '小麦', fair: '白皙', umber: '深棕' },
  hair: { knot: '束发', short: '短发', silver: '银发' },
  eyes: { calm: '平眉', keen: '英眉' },
} as const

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
