import { townImage } from '@/utils/townImageUrls'

// 画面和相纸使用同一套格子，避免预览与导出的裁切不一致。
export type Picture = { src: string; preview?: string; columns: number; rows: number; index: number }
export function pic(name: string, columns = 1, rows = 1, index = 0): Picture {
  return { src: townImage(name + '.webp'), columns, rows, index }
}

export function wholePicture(src: string): Picture {
  return { src, columns: 1, rows: 1, index: 0 }
}

export function spriteStyle(p: Picture) {
  const x = (p.index % p.columns) / Math.max(1, p.columns - 1)
  const y = Math.floor(p.index / p.columns) / Math.max(1, p.rows - 1)
  return {
    backgroundImage: p.preview ? `image-set(url("${p.preview}") 1x, url("${p.src}") 2x)` : `url("${p.src}")`,
    backgroundSize: p.columns * 100 + '% ' + p.rows * 100 + '%',
    backgroundPosition: x * 100 + '% ' + y * 100 + '%',
  }
}
