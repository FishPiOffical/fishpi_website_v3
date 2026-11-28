import type { CultivationFace } from '@/api/v3-cultivation'

const hairColors = {
  knot:   { line: '#262838', dark: '#303448', mid: '#414960', light: '#66788b', glint: '#a9b5ba' },
  short:  { line: '#31303a', dark: '#3d3945', mid: '#564d5b', light: '#81727a', glint: '#b39c92' },
  silver: { line: '#596276', dark: '#8294a4', mid: '#bfced2', light: '#e7eeea', glint: '#ffffef' },
  twin:   { line: '#3c2e3b', dark: '#493643', mid: '#624351', light: '#8f6970', glint: '#c49b91' },
  braid:  { line: '#27353d', dark: '#33404b', mid: '#455767', light: '#748993', glint: '#acbec0' },
  pony:   { line: '#34293b', dark: '#413449', mid: '#5a4660', light: '#896d86', glint: '#b49bad' },
  wave:   { line: '#4b3437', dark: '#5c4140', mid: '#795952', light: '#aa8272', glint: '#cfb094' },
}
export type HairPaint = (typeof hairColors)[keyof typeof hairColors]

const irises = {
  calm: ['#493b37', '#77553f', '#bf9861'],
  keen: ['#353b3b', '#465b59', '#8aab91'],
  apricot: ['#59403b', '#925b39', '#d5a05f'],
  smile: ['#59403c', '#8c5e4d', '#c88e70'],
  peach: ['#4b373f', '#815262', '#c48889'],
} as const

export function defaultHairColor(hair: CultivationFace['hair']) {
  return hairColors[hair].mid
}

export function defaultIrisColor(eyes: CultivationFace['eyes']) {
  return irises[eyes][1]
}

// sRGB mixes keep the dark outline and the silk/cornea highlights readable even at pure black or white.
function mix(color: string, toward: string, amount: number) {
  const channel = (offset: number) => {
    const a = parseInt(color.slice(offset, offset + 2), 16)
    const b = parseInt(toward.slice(offset, offset + 2), 16)
    return Math.round(a + (b - a) * amount).toString(16).padStart(2, '0')
  }
  return '#' + channel(1) + channel(3) + channel(5)
}

export function hairPaint(hair: CultivationFace['hair'], color?: string): HairPaint {
  if (!color) return hairColors[hair]
  const pigment = color.toLowerCase()
  const original = Object.values(hairColors).find(p => p.mid === pigment)
  if (original) return original
  const mid = mix(pigment, '#938d94', .12)
  return { line: mix(mid, '#080910', .60), dark: mix(mid, '#101222', .32), mid,
    light: mix(mid, '#f7e9df', .22), glint: mix(mid, '#fff6e4', .56) }
}

export function irisPaint(eyes: CultivationFace['eyes'], color?: string): readonly [string, string, string] {
  if (!color) return irises[eyes]
  const pigment = color.toLowerCase()
  const original = Object.values(irises).find(p => p[1] === pigment)
  if (original) return original
  const mid = mix(pigment, '#967b79', .08)
  return [mix(mid, '#241e2b', .53), mid, mix(mid, '#fff3dc', .43)]
}
