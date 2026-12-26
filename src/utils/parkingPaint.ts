import { parkingImageUrls } from './parkingImageUrls.ts'

type PaintColors = readonly [string, string, string?]
const palettes: Record<string, Record<string, PaintColors>> = {
  creek: {
    koi: ['#f1e7d1', '#c44727', '#d1a855'], celadon: ['#c9dec8', '#356481'],
    nightfin: ['#302e45', '#615176', '#5ad6d8'], soda: ['#eda15c', '#f7e8be', '#6aafd6'],
  },
  punch: {
    dango: ['#ec9d9b', '#fee8c3', '#9caf52'], marble: ['#345db9', '#5bd2d7'],
    sesame: ['#453f46', '#f8d5aa'], lemon: ['#f7c43f', '#99bf46'],
  },
  lotus: {
    blossom: ['#f3c0c0', '#b6506b'], porcelain: ['#f6f1da', '#335f99'],
    firefly: ['#26395d', '#f2da6e'], reed: ['#dea848', '#934a31'],
  },
  waffle: {
    matcha: ['#94a966', '#f1e5c2', '#86454b'], berry: ['#eda9b7', '#ac344d'],
    cocoa: ['#61422f', '#c89248'], mint: ['#b7e5d4', '#388e8d', '#fff5dc'],
  },
  tide: {
    icebay: ['#f0efe4', '#559dc3'], coral: ['#e87963', '#306d74'],
    eel: ['#203c54', '#c8df4a'], sandbar: ['#f1b382', '#943f58', '#e1b562'],
  },
  nightbus: {
    aurora: ['#214e48', '#48bcaa', '#c5d778'], brick: ['#aa483b', '#ecd8a6'],
    fogline: ['#adcad0', '#2a546d', '#ecebdb'], starlane: ['#514368', '#a594bf', '#ddd9cf'],
  },
  pine: {
    ranger: ['#4d6c4e', '#c4b089'], rescue: ['#f1eada', '#ed7033'],
    mesa: ['#b45e46', '#e3aa79'], berry: ['#673e70', '#ba99c3', '#514771'],
  },
  moon: {
    osmanthus: ['#f4e7d3', '#c9914b'], rosemoon: ['#9c5054', '#eab7a7'],
    starchart: ['#454663', '#d4aa64'], jadebay: ['#517166', '#f0dcb9'],
  },
  fin: {
    bluering: ['#364e73', '#87b4c6'], hornet: ['#efb558', '#503d37'],
    shark: ['#c3b7aa', '#655c61'], manta: ['#d46e62', '#813f50', '#f7d6c3'],
  },
  scarlet: {
    panda: ['#eddfc9', '#493933'], sakura: ['#65414c', '#e6a89e'],
    rally: ['#c96743', '#f7e7ce'], glacier: ['#c0ccd2', '#526484'],
  },
  nightray: {
    glacier: ['#ece4d7', '#526382', '#b9e5ff'], ember: ['#af5144', '#563c3a', '#ffbc60'],
    ion: ['#74557c', '#c8b1c5', '#ffc2eb'], eclipse: ['#d5a663', '#57413b', '#fff0b4'],
  },
  qingluan: {
    frost: ['#f6ecd9', '#9ebedc', '#56b9bd'], peony: ['#a43a35', '#f4a89d', '#efc46b'],
    iris: ['#754584', '#c6a7e0', '#f5d5ae'], midnight: ['#243457', '#edbd61'],
  },
  flamekoi: {
    indigo: ['#faf1df', '#3a649f'], tangerine: ['#f98928', '#ffe8b1', '#eeb443'],
    obsidian: ['#383031', '#d44525', '#f1a042'], lotus: ['#9dc6ad', '#ffa68c', '#fff2d4'],
  },
  cloudwhale: {
    blush: ['#e79898', '#fff1de'], forest: ['#466452', '#b7c5a6', '#f8e7ca'],
    sunset: ['#f4ae4a', '#bc5239', '#fff2cb'], aurora: ['#48416d', '#a0e5d8', '#c5a6de'],
  },
}

export function parkingPaintSwatch(car: string, paint: string) {
  const swatches = Object.hasOwn(palettes, car) ? palettes[car] : undefined
  const colors = swatches && Object.hasOwn(swatches, paint) ? swatches[paint] : undefined
  if (!colors) return
  const [base, accent, trim] = colors
  return trim ? `linear-gradient(135deg, ${base} 50%, ${accent} 50% 76%, ${trim} 76%)`
    : `linear-gradient(135deg, ${base} 60%, ${accent} 60%)`
}

export function parkingCarArt(car: string, paint?: string) {
  if (!Object.hasOwn(palettes, car)) return
  const file = paint && parkingPaintSwatch(car, paint) ? 'paint/' + car + '-' + paint : car
  return parkingImageUrls[file + '.webp']
}

export function parkingCarMotion(car: string, paint?: string, small = false) {
  if (!Object.hasOwn(palettes, car) || (paint && !parkingPaintSwatch(car, paint))) return
  return parkingImageUrls['motion/' + (small ? 'small/' : '') + car + (paint ? '-' + paint : '') + '.webp']
}

// 小院、散步和池塘都用车行同款的透明原画。
export function townCarArt(car: string, paint?: string, motion?: 'small' | 'full') {
  return motion ? parkingCarMotion(car, paint, motion === 'small') : parkingCarArt(car, paint)
}
