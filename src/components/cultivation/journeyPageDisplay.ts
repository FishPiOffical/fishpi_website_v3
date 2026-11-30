import { cultivationImage } from '@/utils/cultivationImages'
import type { CultivationJourneyPage } from '@/api/v3-cultivation'
import { petSpeciesChoices } from '@/components/pets/species'
import { formatDateTime } from '@/utils/time'

const mountNames = new Map([['paipai-scooter', '派派小电驴'], ['paper-plane', '摸鱼纸飞机'], ['deepsea-submarine', '深海潜艇']])
export const journeyPageRoutes = ['foot', 'pet', 'cart'] as const

export function journeyPageArt(region: number, route: string) {
  if (Number.isInteger(region) && region >= 0 && region < 9 && journeyPageRoutes.some(id => id === route)) {
    return cultivationImage('page-' + region + '-' + route + '.webp')
  }
}

export function journeyPageDisplay(page: CultivationJourneyPage) {
  const species = petSpeciesChoices.find(s => s.id === page.pet)?.name ?? page.pet
  const petRole = page.route === 'cart' ? '随车灵宠' : '引路灵宠'
  const petName = [page.petName, species].filter(Boolean).join(' · ')
  const mountName = mountNames.get(page.mount) ?? page.mount
  const detail = [
    page.story,
    page.travelers && '发起人 ' + page.travelers.hostName + ' · 应邀搭子 ' + page.travelers.guestName,
    page.pet && petRole + ' ' + petName,
    page.vehicle && '驿车 ' + page.vehicle.name,
    page.mount && '坐骑外观 ' + mountName,
    page.completedAt !== undefined ? '成行于 ' + formatDateTime(page.completedAt) : '成行时间未记录',
  ].filter(Boolean).join('\n')
  return { petRole, petName, mountName, detail }
}
