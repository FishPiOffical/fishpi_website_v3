import { cultivationImage } from '@/utils/cultivationImages'
import type { CultivationState } from '@/api/v3-cultivation'

type World = CultivationState['world']
export type EncounterPath = NonNullable<World['groveJournal']>[number]['path']

export function encounterPagesForRegion(world: World, region: number) {
  return world.encounterJournal?.filter(page => page.region === region)
    ?? (region === 0 ? world.groveJournal : undefined)
}

export function encounterPageArt(region: number, path: EncounterPath, thumbnail = false) {
  if (!Number.isInteger(region) || region < 0 || region > 8) return undefined
  return cultivationImage('encounter-' + region + '-' + path + (thumbnail ? '-thumb' : '') + '.webp')
}

type ExpeditionEntry = NonNullable<CultivationState['expedition']>['recent'][number]

export function firstEncounterForReport(world: World, entry: ExpeditionEntry) {
  if (entry.kind !== 'encounter' || entry.at <= 0) return undefined
  // Rhythm records the same event time and story in both places. Reward and pet notes follow a space.
  const matches = encounterPagesForRegion(world, entry.region)?.filter(page =>
    page.at === entry.at && page.story.trim() && (entry.message === page.story || entry.message.startsWith(page.story + ' ')))
  return matches?.length === 1 ? matches[0] : undefined
}
