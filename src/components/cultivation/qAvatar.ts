import type { CultivationPaperDoll } from '@/api/v3-cultivation'
import { drawIllustratedBody, drawMeditatingBody } from './illustratedBody'
import { drawIllustratedHead } from './illustratedHead'
import { defaultCultivationFace } from './paperDoll'

export const avatarDirections = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'] as const
export type AvatarDirection = (typeof avatarDirections)[number]
export type AvatarSize = 'small' | 'large' | 'portrait' | 'swatch' | 'map'
export type AvatarPose = 'standing' | 'meditate'
export const walkFrames = 12

// Paint an idle frame followed by one full stride. CSS advances this strip without a per-character timer.
export function paintAvatar(canvas: HTMLCanvasElement, look: CultivationPaperDoll, dye: string | undefined,
  direction: AvatarDirection, size: AvatarSize, walking: boolean, pixelRatio: number, pose: AvatarPose = 'standing') {
  const face = look.face ?? defaultCultivationFace
  const portrait = size === 'portrait' || size === 'swatch'
  const frames = walking && !portrait && pose === 'standing' ? walkFrames + 1 : 1
  const logicalSize = { large: 304, portrait: 112, swatch: 56, small: 64, map: 108 }[size]
  // Stay below 4096 px for a moving strip even on high-density mobile displays.
  const pixels = Math.min(frames > 1 ? 304 : 512, Math.round(logicalSize * Math.max(1, Math.min(2, pixelRatio))))
  canvas.width = pixels * frames
  canvas.height = pixels
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法绘制角色')
  for (let i = 0; i < frames; i++) {
    ctx.save()
    try {
      ctx.translate(i * pixels, 0)
      ctx.beginPath()
      ctx.rect(0, 0, pixels, pixels)
      ctx.clip()
      if (portrait) {
        ctx.scale(pixels / 153, pixels / 153)
        ctx.translate(-51.5, -5)
        drawIllustratedHead(ctx, face, 's', false)
      } else {
        ctx.scale(pixels / 256, pixels / 256)
        if (pose === 'meditate') {
          drawMeditatingBody(ctx, look, dye, () => drawIllustratedHead(ctx, face, 's', look.hat, true))
        } else {
          const phase = i === 0 ? null : (i - 1) * Math.PI * 2 / walkFrames
          drawIllustratedBody(ctx, look, dye, direction, phase, () => drawIllustratedHead(ctx, face, direction, look.hat))
        }
      }
    } finally {
      ctx.restore()
    }
  }
}
