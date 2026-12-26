import type { Town } from '@/api/v3-town'
import { townImage } from '@/utils/townImageUrls'

export const seasons = { 春: 'spring', 夏: 'summer', 秋: 'autumn', 冬: 'winter' } as const

export function landscape(season: Town['season'], night: boolean) {
  return townImage('town/walk/' + seasons[season] + (night ? '-night.webp' : '-day.webp'))
}
