import type { CultivationState } from '@/api/v3-cultivation'

type World = CultivationState['world']
export type EncounterPath = NonNullable<World['groveJournal']>[number]['path']

export function encounterPagesForRegion(world: World, region: number) {
  return world.encounterJournal?.filter(page => page.region === region)
    ?? (region === 0 ? world.groveJournal : undefined)
}

export function encounterPageArt(region: number, path: EncounterPath, thumbnail = false) {
  if (!Number.isInteger(region) || region < 0 || region > 8) return undefined
  return '/images/cultivation/encounter-' + region + '-' + path + (thumbnail ? '-thumb' : '') + '.webp'
}
