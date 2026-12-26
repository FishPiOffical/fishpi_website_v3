// 画册、明信片和捏脸需要读取画布像素。先设置跨域模式，避免浏览器将画布标为不可导出。
export function illustration(src: string) {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.referrerPolicy = 'no-referrer'
  image.src = src
  return image
}
