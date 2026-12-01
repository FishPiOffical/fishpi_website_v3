import type { CultivationPaperDoll } from '@/api/v3-cultivation'
import { drawIllustratedBody, drawMeditatingBody } from './illustratedBody'
import { drawIllustratedHead } from './illustratedHead'
import { defaultCultivationFace } from './paperDoll'
import { applySpritePalette } from './pixelAvatarPalette'

export const avatarDirections = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'] as const
export type AvatarDirection = (typeof avatarDirections)[number]
export type AvatarSize = 'small' | 'large' | 'portrait' | 'swatch' | 'map'
export type AvatarPose = 'standing' | 'meditate'
export type AvatarPixelGrid = 48 | 64
export const walkFrames = 12
const swatchViews = {
  head: { x: 51.5, y: 5, width: 153, height: 153 },
  shape: { x: 68, y: 26, width: 120, height: 120 },
  eyes: { x: 89, y: 70, width: 78, height: 39 },
}
export type SwatchFocus = keyof typeof swatchViews

// Column zero holds the idle pose. Each row then contains half a stride, read left to right.
export function paintAvatar(canvas: HTMLCanvasElement, look: CultivationPaperDoll, dye: string | undefined,
  direction: AvatarDirection, size: AvatarSize, walking: boolean, pixelRatio: number, pose: AvatarPose = 'standing',
  focus: SwatchFocus = 'head', pixelGrid?: AvatarPixelGrid) {
  const face = look.face ?? defaultCultivationFace
  const drawHead: typeof drawIllustratedHead = pixelGrid
    ? (c, features, angle, hat, closed = false) => drawIllustratedHead(c, features, angle, hat, closed, true)
    : drawIllustratedHead
  const portrait = size === 'portrait' || size === 'swatch'
  const frames = walking && !portrait && pose === 'standing' ? walkFrames + 1 : 1
  const halfStride = walkFrames / 2
  const columns = frames > 1 ? halfStride + 1 : 1
  const rows = frames > 1 ? 2 : 1
  const logicalSize = { large: 304, portrait: 192, swatch: 56, small: 64, map: 108 }[size]
  // Pixel art is rasterised on its own grid, independent of display density and CSS scale.
  const pixels = pixelGrid ?? Math.min(Math.floor(4095 / columns), Math.round(logicalSize * Math.max(1, Math.min(2, pixelRatio))))
  const swatch = swatchViews[focus]
  canvas.width = pixels * columns
  canvas.height = size === 'swatch' ? Math.round(pixels * swatch.height / swatch.width) : pixels * rows
  const ctx = canvas.getContext('2d', pixelGrid ? { willReadFrequently: true } : undefined)
  if (!ctx) throw new Error('无法绘制角色')
  for (let i = 0; i < frames; i++) {
    ctx.save()
    try {
      const column = i === 0 ? 0 : (i - 1) % halfStride + 1
      ctx.translate(column * pixels, i > halfStride ? pixels : 0)
      ctx.beginPath()
      ctx.rect(0, 0, pixels, pixels)
      ctx.clip()
      if (size === 'swatch') {
        // The eye picker frames both brows and eyes; the shape picker includes the whole jaw.
        ctx.scale(pixels / swatch.width, pixels / swatch.width)
        ctx.translate(-swatch.x, -swatch.y)
        drawHead(ctx, face, 's', false)
      } else if (size === 'portrait') {
        // Crop the very same outfit at the chest. Leave the brim out of the fitting mirror.
        ctx.scale(pixels / 157, pixels / 157)
        ctx.translate(-49.5, -2)
        drawIllustratedBody(ctx, look, dye, 's', null, () => drawHead(ctx, face, 's', false), false)
      } else {
        ctx.scale(pixels / 256, pixels / 256)
        if (pose === 'meditate') {
          drawMeditatingBody(ctx, look, dye, () => drawHead(ctx, face, 's', look.hat, true))
        } else {
          const phase = i === 0 ? null : (i - 1) * Math.PI * 2 / walkFrames
          drawIllustratedBody(ctx, look, dye, direction, phase, () => drawHead(ctx, face, direction, look.hat))
        }
      }
    } finally {
      ctx.restore()
    }
  }
  if (pixelGrid) applySpritePalette(ctx)
}
