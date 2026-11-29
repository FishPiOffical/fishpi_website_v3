const units = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']] as const

export function formatCultivationQuantity(value: number): string {
  for (const [scale, suffix] of units) {
    if (Math.abs(value) >= scale) {
      // 保留一位小数，避免 999,999 提前显示为 1M。
      const tenths = Math.trunc(value / (scale / 10))
      return String(tenths / 10) + suffix
    }
  }
  return String(value)
}
