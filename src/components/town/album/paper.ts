import { illustration } from '@/utils/illustration'
import type { Picture } from './pages'

// 只解码由小镇插画目录选出的图片。所有画片共用裁切规则，避免导出时把相邻格画进来。
export async function preparePaint(pictures: Picture[]) {
  const images = new Map<string, HTMLImageElement>()
  function load(p: Picture) {
    if (images.has(p.src)) return
    images.set(p.src, illustration(p.src))
  }
  pictures.forEach(load)
  await Promise.all([...images.values()].map(i => i.decode()))
  return (c: CanvasRenderingContext2D) => {
    c.imageSmoothingQuality = 'high'
    return function paint(p: Picture, x: number, y: number, width: number, height: number, background = false) {
      const img = images.get(p.src)!
      const cellW = img.naturalWidth / p.columns
      const cellH = img.naturalHeight / p.rows
      const scale = background ? Math.max(width / cellW, height / cellH) : 1
      const sw = background ? width / scale : cellW
      const sh = background ? height / scale : cellH
      const sx = (p.index % p.columns) * cellW + (cellW - sw) / 2
      const sy = Math.floor(p.index / p.columns) * cellH + (cellH - sh) / 2
      c.drawImage(img, sx, sy, sw, sh, x, y, width, height)
    }
  }
}
export type Paint = ReturnType<Awaited<ReturnType<typeof preparePaint>>>

export function png(sheet: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    sheet.toBlob(blob => blob ? resolve(blob) : reject(new Error('生成图片失败')), 'image/png')
  })
}
