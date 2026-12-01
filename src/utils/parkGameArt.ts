const artwork = {
  stall: 'https://file.fishpi.cn/yui/files/2026/12/01/275466.webp',
  'clear-cup': 'https://file.fishpi.cn/yui/files/2026/12/01/275470.webp',
  'pepper-skewer': 'https://file.fishpi.cn/yui/files/2026/12/01/275468.webp',
  'kelp-pot': 'https://file.fishpi.cn/yui/files/2026/12/01/275469.webp',
  yard: 'https://file.fishpi.cn/yui/files/2026/12/01/275461.webp',
  rain: 'https://file.fishpi.cn/yui/files/2026/12/01/275462.webp',
  boat: 'https://file.fishpi.cn/yui/files/2026/12/01/275463.webp',
  chime: 'https://file.fishpi.cn/yui/files/2026/12/01/275465.webp',
  frame: 'https://file.fishpi.cn/yui/files/2026/12/01/275464.webp',
} as const

export function gameScene(name: keyof typeof artwork) {
  return artwork[name]
}
