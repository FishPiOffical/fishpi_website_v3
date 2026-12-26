import { townImage } from './townImageUrls.ts'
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
  if (car !== 'nightray' || (paint && !parkingPaintSwatch(car, paint))) return
  return parkingImageUrls['motion/' + (small ? 'small/' : '') + car + (paint ? '-' + paint : '') + '.webp']
}

// 小镇的夜鳐与手绘车队共用画风。先按原目录检查车漆，未知涂装只显示原厂静帧。
export function townCarArt(car: string, paint?: string, motion?: 'small' | 'full') {
  if (car !== 'nightray') return motion ? parkingCarMotion(car, paint, motion === 'small') : parkingCarArt(car, paint)
  const known = paint && parkingPaintSwatch(car, paint)
  if (motion && paint && !known) return
  const prefix = motion === 'small' ? 'small-' : motion === 'full' ? 'motion-' : ''
  return townImage('town/cars/' + prefix + 'nightray' + (known ? '-' + paint : '') + '.webp')
}
