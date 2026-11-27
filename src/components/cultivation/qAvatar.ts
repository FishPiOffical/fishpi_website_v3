import type { CultivationFace, CultivationPaperDoll } from '@/api/v3-cultivation'
import { defaultCultivationFace } from './paperDoll'

export const avatarDirections = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'] as const
export type AvatarDirection = (typeof avatarDirections)[number]
export const avatarSize = 64
const columns = 9 // Idle followed by one eight-frame walk cycle.
const width = avatarSize * columns
const height = avatarSize * avatarDirections.length
const artRoot = '/images/cultivation/q-doll/'

interface Palette {
  colors: string[]
  skin: Record<CultivationFace['skin'], string[]>
  dye: number[]
}

export function avatarParts(look: CultivationPaperDoll) {
  const face = look.face ?? defaultCultivationFace
  const parts = [look.robe ? 'robe' : 'shirt', 'face-' + face.shape + '-' + face.eyes, 'hair-' + face.hair]
  if (look.basket) parts.push('basket')
  if (look.sword) parts.push('sword')
  if (look.hat) parts.push('hat')
  return parts
}

// Only the public source art is shared. A rejected load can be retried on the next request.
const sheets = new Map<string, Promise<Uint8ClampedArray>>()
let palette: Promise<Palette> | undefined
function readSheet(name: string) {
  let sheet = sheets.get(name)
  if (!sheet) {
    sheet = (async () => {
      const image = new Image()
      image.src = artRoot + name + '.png'
      await image.decode()
      if (image.naturalWidth !== width || image.naturalHeight !== height) throw new Error('图集尺寸错误')
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) throw new Error('无法读取角色图层')
      ctx.drawImage(image, 0, 0)
      return ctx.getImageData(0, 0, width, height).data
    })().catch(error => { sheets.delete(name); throw error })
    sheets.set(name, sheet)
  }
  return sheet
}
export async function loadAvatarArt(parts: string[]) {
  palette ??= fetch(artRoot + 'palette.json', { credentials: 'omit' }).then(async response => {
    if (!response.ok) throw new Error('无法读取角色色板')
    const data: Palette = await response.json()
    if (!data.colors.length || data.colors.length > 256 || !Array.isArray(data.dye) ||
        Object.values(data.skin).some(row => row.length !== data.colors.length)) throw new Error('角色色板不完整')
    return data
  }).catch(error => { palette = undefined; throw error })
  const [colors, layers] = await Promise.all([palette, Promise.all(parts.map(readSheet))])
  return { colors, layers }
}
function rgb(hex: string) {
  return [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16))
}
export function avatarColors(palette: Palette, skin: CultivationFace['skin'], dye?: string) {
  const colors = palette.skin[skin].map(rgb)
  if (dye && /^#[\da-f]{6}$/i.test(dye)) {
    const target = rgb(dye)
    for (const index of palette.dye) {
      const [r, g, b] = rgb(palette.colors[index]!) as [number, number, number]
      const light = r * .2126 + g * .7152 + b * .0722
      // Keep the fold shadows and highlights of the original jade fabric (mid-tone luma 104).
      colors[index] = target.map(channel => light < 104
        ? Math.round(channel * light / 104)
        : Math.round(channel + (255 - channel) * (light - 104) / 151))
    }
  }
  return colors
}

// All layers share one camera. The nearest opaque sample wins, including across an arm or a brim.
export function paintAvatarRow(target: ImageData, layers: Uint8ClampedArray[], colors: number[][], direction: AvatarDirection) {
  const rowOffset = avatarDirections.indexOf(direction) * avatarSize * width
  for (let y = 0; y < avatarSize; y++) {
    for (let x = 0; x < target.width; x++) {
      const src = (rowOffset + y * width + x) * 4
      let nearest = Infinity
      let color: number[] | undefined
      for (const layer of layers) {
        if (layer[src + 3] === 0) continue
        const depth = layer[src + 1]! * 256 + layer[src + 2]!
        if (depth <= nearest) {
          nearest = depth
          color = colors[layer[src]!]
        }
      }
      if (color) {
        const dst = (y * target.width + x) * 4
        target.data[dst] = color[0]!
        target.data[dst + 1] = color[1]!
        target.data[dst + 2] = color[2]!
        target.data[dst + 3] = 255
      }
    }
  }
}
