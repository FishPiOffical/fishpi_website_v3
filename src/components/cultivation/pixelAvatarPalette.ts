// Colours of the paper, ink, face, silk, brass, and straw shared by the game illustrations.
const pigments = [
  '#282636', '#374356', '#516574', '#8495a1', '#bdc8cb',
  '#465254', '#627775', '#8fa9a1', '#bdd0ba', '#f1eed6', '#fff8e6',
  '#4c3436', '#71504b', '#a27364', '#c99b80', '#e9ad93', '#f4c5a9', '#ffdec0', '#fff0d8',
  '#b87878', '#d1958e', '#edbeb5', '#5a4342', '#866146', '#af8655', '#d2ad71', '#ebcc8f',
  '#2e5355', '#448781', '#6ca49a', '#9ec3ac', '#566d4d', '#7d9062',
].map(hex => {
  const packed = Number.parseInt(hex.slice(1), 16)
  return [packed >> 16, (packed >> 8) & 255, packed & 255] as const
})

export function applySpritePalette(ctx: CanvasRenderingContext2D) {
  const image = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height)
  const data = image.data
  for (let p = 0; p < data.length; p += 4) {
    const alpha = data[p + 3]!
    if (alpha < 116) {
      data[p + 3] = 0
      continue
    }
    // Partial edge cells take on a little of the drawing ink before they become fully opaque.
    const tint = (255 - alpha) / 255 * .74
    const r = data[p]! * (1 - tint) + 43 * tint
    const g = data[p + 1]! * (1 - tint) + 48 * tint
    const b = data[p + 2]! * (1 - tint) + 51 * tint
    let nearest = pigments[0]!
    let best = Infinity
    for (const color of pigments) {
      const distance = 2 * (r - color[0]) ** 2 + 3 * (g - color[1]) ** 2 + (b - color[2]) ** 2
      if (distance < best) { nearest = color; best = distance }
    }
    if (best <= 1250) {
      data[p] = nearest[0]
      data[p + 1] = nearest[1]
      data[p + 2] = nearest[2]
    } else {
      // Custom pigments outside the familiar ramps keep their own hues. Quantising by the
      // pixel's *input* colour ensures a change of iris can never recolour a coat or hat.
      data[p] = Math.round(r / 24) * 24
      data[p + 1] = Math.round(g / 24) * 24
      data[p + 2] = Math.round(b / 24) * 24
    }
    data[p + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
}
