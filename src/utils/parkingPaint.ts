const creekSwatches: Record<string, string> = {
  koi: 'linear-gradient(135deg, #f1e7d1 45%, #c44727 45% 72%, #d1a855 72%)',
  celadon: 'linear-gradient(135deg, #c9dec8 59%, #356481 59%)',
  nightfin: 'linear-gradient(135deg, #302e45 54%, #615176 54% 68%, #5ad6d8 68%)',
  soda: 'linear-gradient(135deg, #eda15c 43%, #f7e8be 43% 70%, #6aafd6 70%)',
}

export function parkingPaintSwatch(car: string, paint: string) {
  return car === 'creek' && Object.hasOwn(creekSwatches, paint) ? creekSwatches[paint] : undefined
}

export function parkingCarArt(car: string, paint?: string) {
  return paint && parkingPaintSwatch(car, paint)
    ? '/images/parking/paint/' + car + '-' + paint + '.webp'
    : '/images/parking/' + car + '.webp'
}
