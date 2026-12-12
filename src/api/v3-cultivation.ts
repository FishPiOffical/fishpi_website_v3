import { ApiError, request } from './http'

function invalid(): never {
  throw new ApiError('修仙数据格式异常，请重新读取', 502, 'invalid_response')
}
type Reader<T> = (value: unknown) => T
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid()
  return value as Record<string, unknown>
}
const string = (value: unknown) => typeof value === 'string' ? value : invalid()
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : invalid()
const boolean = (value: unknown) => typeof value === 'boolean' ? value : invalid()
function array<T>(read: Reader<T>) {
  return (value: unknown): T[] => Array.isArray(value) ? value.map(read) : invalid()
}
function fields<S extends Record<string, Reader<unknown>>>(shape: S) {
  return (value: unknown) => {
    const row = record(value)
    const result = {} as { [K in keyof S]: ReturnType<S[K]> }
    for (const key of Object.keys(shape) as (keyof S & string)[]) {
      result[key] = shape[key]!(row[key]) as typeof result[typeof key]
    }
    return result
  }
}

export type CultivationReagent = 'dew' | 'grit' | 'marrow'
export type CultivationReagents = Partial<Record<CultivationReagent, number>>
function reagentCounts(value: unknown): CultivationReagents {
  const counts: CultivationReagents = {}
  for (const [kind, count] of Object.entries(record(value))) {
    if (kind !== 'dew' && kind !== 'grit' && kind !== 'marrow') return invalid()
    counts[kind] = natural(count)
  }
  return counts
}
const formulaCost = { herb: natural, beast: natural, feeUnits: natural, reagents: optional(reagentCounts) }
const formulaVariant = fields({ id: string, name: string, ...formulaCost, reagents: reagentCounts })
const realm = fields({ id: number, name: string, threshold: number, daily: number, stages: number, base: number, entryName: string,
  herbName: string, beastName: string, stoneRate: number, reagents: optional(fields({ dew: string, grit: string, marrow: string })) })
const pill = fields({ id: string, name: string, unit: string, effects: array(number), effectLabels: array(string),
  ...formulaCost, variants: optional(array(formulaVariant)), description: string })
function gridSize(value: unknown) {
  const size = number(value)
  return Number.isInteger(size) && size >= 1 && size <= 32 ? size : invalid()
}
const loot = fields({ herb: number, beast: number, catalysts: array(number), stones: number, food: number,
  reagents: optional(reagentCounts), forageHerb: optional(natural) })
const encounterRoutes = fields({ footprints: string, scent: string })
const region = fields({ id: number, name: string, width: gridSize, height: gridSize, ordinaryName: string, eliteName: string,
  source: string, ordinaryLoot: loot, eliteLoot: loot,
  encounter: (v: unknown) => v === undefined ? undefined : encounterRoutes(v) })
const theme = fields({ id: number, name: string, recipe: string, costHerb: number, costBeast: number, feeUnits: number })
const quotas = { normal: number, elite: number, explore: number }
const exploration = fields({ event: string, chance: number, herb: number, beast: number, common: number, stoneUnits: number, food: number })
const integer = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) ? v : invalid()
function natural(value: unknown) {
  const count = integer(value)
  return count >= 0 ? count : invalid()
}
const positive = (v: unknown) => natural(v) > 0 ? v as number : invalid()
function oneOf<const T extends readonly string[]>(...options: T) {
  return (v: unknown): T[number] => typeof v === 'string' && options.includes(v) ? v : invalid()
}
const slot = oneOf('weapon','robe','relic','crown','bracer','boots','outfit','dye')
const discipline = oneOf('', 'body', 'qi')
const oath = oneOf('', 'immortal', 'demon')
export type CultivationDiscipline = Exclude<ReturnType<typeof discipline>, ''>
export type CultivationOath = Exclude<ReturnType<typeof oath>, ''>
const pathLevel = fields({ level: natural, realm: natural, percent: natural, herb: natural, beast: natural, stones: natural })
const pathDirectory = fields({ disciplineRealm: natural, oathRealm: natural, levels: array(pathLevel) })
const pathState = fields({ discipline, oath, level: natural })
const roll = fields({ grade: natural, chance: natural, min: natural, max: natural })
const affixRecipe = fields({ id: string, name: string, description: string, chance: natural })
const item = fields({ id: string, name: string, slot, source: oneOf('craft','points','garden','draw'), minRealm: natural, price: natural,
  revision: natural, requires: string, description: string, technique: string, forgeRealm: optional(natural), discipline: optional(discipline), oath: optional(oath),
  rolls: optional(array(roll)), affixes: optional(array(affixRecipe)), powerEffect: optional(string) })
const faceChoices = fields({ shape: oneOf('oval', 'square', 'round', 'heart'), skin: oneOf('wheat', 'fair', 'umber', 'honey', 'rose'),
  hair: oneOf('knot', 'short', 'silver', 'twin', 'braid', 'pony', 'wave'), eyes: oneOf('calm', 'keen', 'apricot', 'smile', 'peach') })
function readFace(value: unknown): CultivationFace {
  const face: CultivationFace = faceChoices(value)
  const row = record(value)
  for (const field of ['hairColor', 'irisColor'] as const) {
    const color = optionalHexColor(row[field])
    if (color !== undefined) face[field] = color.toLowerCase()
  }
  return face
}
// A server can advertise additional art before this build has learned to draw it.
const faceOptions = fields({ shape: array(string), skin: array(string), hair: array(string), eyes: array(string) })
const markId = oneOf('edge', 'guard')
export type CultivationMark = ReturnType<typeof markId>
const markRecipe = fields({ id: markId, name: string, slot: oneOf('weapon', 'robe'), description: string, realm: natural, cost: reagentCounts })
const readGearDirectory = fields({ items: array(item), pathItems: optional(array(item)), drawItems: optional(array(item)), accessoryItems: optional(array(item)), marks: optional(array(markRecipe)), herb: natural, beast: natural, feeUnits: natural,
  faceOptions: optional(faceOptions), customFaceColors: optional(boolean) })
function gearDirectory(value: unknown) {
  const {items, drawItems, accessoryItems, pathItems, ...directory} = readGearDirectory(value)
  return { ...directory, items: items.concat(drawItems ?? [], accessoryItems ?? [], pathItems ?? []) }
}
const lookLayers = fields({ robe: boolean, hat: boolean, basket: boolean, sword: boolean })
export function readCultivationLook(value: unknown): CultivationPaperDoll {
  const layers: CultivationPaperDoll = lookLayers(value)
  const { face, outfit } = record(value)
  if (face !== undefined) layers.face = readFace(face)
  if (outfit !== undefined) layers.outfit = string(outfit)
  return layers
}
const paperDoll = optional(value => value === null ? null : readCultivationLook(value))
export function publicPortraitVariant(value: unknown): CultivationPortraitVariant | undefined {
  return value === 'male' || value === 'female' ? value : undefined
}
const ownedGear = fields({ id: string, realm: natural, mark: optional(string), instanceId: optional(string),
  grade: optional(natural), power: optional(natural), affix: optional(string), recycleStones: optional(positive) })
export type CultivationOwnedGear = ReturnType<typeof ownedGear>
const equippedInstances = fields({ weapon: optional(string), robe: optional(string), relic: optional(string),
  crown: optional(string), bracer: optional(string), boots: optional(string) })
const gearState = fields({ points: integer, owned: array(ownedGear), equippedInstances: optional(equippedInstances), activeInstance: optional(string),
  equipped: fields({ weapon: string, robe: string, relic: string, crown: optional(string), bracer: optional(string), boots: optional(string),
    outfit: string, dye: string }), active: string, paperDoll,
  face: optional(readFace) })
function optionalHexColor(value: unknown) {
  if (value === undefined) return undefined
  return typeof value === 'string' && value.length === 7 && /^#[0-9a-fA-F]{6}$/.test(value) ? value : invalid()
}
const readSeed = fields({ region: natural, name: string, dye: string, swatch: optionalHexColor })
const legacySeedColors = new Map([['mist-dye', '#87a9a2'], ['ember-dye', '#bb873e']])
function seed(value: unknown) {
  const row = readSeed(value)
  return { ...row, swatch: row.swatch ?? legacySeedColors.get(row.dye) }
}
const journeyDirectory = fields({ routes: array(fields({ id: string, name: string, description: string })),
  seeds: array(seed), growHours: natural })
const invitation = fields({ ticket: string, fromName: string, toName: string, route: string, region: natural, expiresAt: natural })
const invitationResult = fields({ ticket: string, toName: string, region: natural, route: string, status: oneOf('accepted', 'declined') })
const plot = fields({ region: natural, readyAt: natural })
function optional<T>(read: Reader<T>) {
  return (value: unknown) => value === undefined ? undefined : read(value)
}
const journeyPage = fields({
  region: natural, route: string, story: string, pet: string, mount: string,
  sourceId: optional(string), authorName: optional(string), petName: optional(string), completedAt: optional(natural),
  travelers: optional(fields({ hostName: string, guestName: string })),
  vehicle: optional(fields({ id: string, name: string })),
})
const printFrame = oneOf('plain', 'bamboo')
const printInscription = oneOf('story', 'place')
const printSource = fields({ id: string, page: journeyPage, pairEligible: boolean })
const journeyPrint = fields({ id: string, source: string, page: journeyPage, frame: printFrame,
  inscription: printInscription, signature: boolean })
const atelier = fields({ coins: natural, prices: fields({ single: positive, pair: positive, bamboo: positive }),
  bamboo: boolean, sources: array(printSource), works: array(journeyPrint), gifts: array(journeyPrint), mounted: string })
export type CultivationPrint = ReturnType<typeof journeyPrint>
export type CultivationPrintSource = ReturnType<typeof printSource>
export type CultivationAtelier = ReturnType<typeof atelier>
const supplyId = oneOf('food', 'heal', 'ward')
export type CultivationSupplyId = ReturnType<typeof supplyId>
const supplyAmount: Record<CultivationSupplyId, number> = { food: 3, heal: 1, ward: 1 }
const supplyOffer = fields({ id: supplyId, amount: positive, price: positive, remaining: natural })
const readSupplies = fields({ coins: natural, date: string, realm: natural, items: array(supplyOffer) })
function supplies(value: unknown) {
  const shop = readSupplies(value)
  const day = new Date(shop.date + 'T00:00:00Z')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(shop.date) || !Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== shop.date
    || shop.realm > 8 || new Set(shop.items.map(item => item.id)).size !== shop.items.length
    || shop.items.some(item => item.remaining > 1 || item.amount !== supplyAmount[item.id])) return invalid()
  return shop
}
export type CultivationSupplies = ReturnType<typeof supplies>
const journeyState = fields({ atelier: optional(atelier), supplies: optional(supplies), partners: array(fields({ id: string, name: string })), incoming: array(invitation),
  outgoing: (v: unknown) => v === null ? null : invitation(v),
  outgoingResult: optional(v => v === null ? null : invitationResult(v)),
  pages: array(journeyPage), reflections: optional(array(journeyPage)),
  framed: string, seeds: array(natural), plot: (v: unknown) => v === null ? null : plot(v) })
const encounterOdds = fields({ herbs: natural, ore: natural, healer: natural })
const petSpecialty = fields({ species: string, speciesName: string, name: string, normal: string, encounter: string, boss: string,
  encounterOdds, combatSkill: optional(string), fieldSkill: optional(string) })
const readPetGrowth = fields({ level: natural, combatSkill: string, combatExperience: natural, fieldSkill: string,
  fieldExperience: natural, combatBonus: natural, fieldBonus: natural, encounterOdds, nextTraining: string })
function petGrowth(value: unknown): ReturnType<typeof readPetGrowth> & { combatHomeExperience?: number; fieldHomeExperience?: number } {
  const growth = readPetGrowth(value), row = record(value)
  if (row.combatHomeExperience === undefined && row.fieldHomeExperience === undefined) return growth
  const combat = natural(row.combatHomeExperience), field = natural(row.fieldHomeExperience)
  if (combat > growth.combatExperience || field > growth.fieldExperience) return invalid()
  return { ...growth, combatHomeExperience: combat, fieldHomeExperience: field }
}
export type CultivationPetGrowth = ReturnType<typeof petGrowth>
const readPetReport = fields({ species: string, name: string, opening: natural, pursuit: natural, armorBreak: natural,
  wave: natural, blocked: natural, convertedBeast: natural, convertedHerb: natural, usedTide: boolean })
function petReport(value: unknown): ReturnType<typeof readPetReport> & { growthDamage?: number; growthBlocked?: number } {
  const report = readPetReport(value)
  const row = record(value)
  if (row.growthDamage === undefined && row.growthBlocked === undefined) return report
  const damage = natural(row.growthDamage), blocked = natural(row.growthBlocked)
  if (damage > report.opening + report.pursuit + report.armorBreak + report.wave || blocked > report.blocked) return invalid()
  return { ...report, growthDamage: damage, growthBlocked: blocked }
}
export type CultivationPetReport = ReturnType<typeof petReport>
const readHomeGrowth = fields({ petId: string, petName: string, experience: natural, skillExperience: natural,
  archived: boolean, skillId: optional(string), neededHomeExperience: optional(natural) })
function homeGrowth(value: unknown) {
  const receipt = readHomeGrowth(value)
  if (!receipt.petId || !receipt.petName || (!receipt.skillId && receipt.skillExperience > 0)) return invalid()
  if (receipt.neededHomeExperience !== undefined
    && (!receipt.skillId || receipt.skillExperience > 0 || receipt.neededHomeExperience === 0)) return invalid()
  return receipt
}
export type CultivationHomeGrowth = ReturnType<typeof homeGrowth>
const pathReport = fields({ discipline: oneOf('body', 'qi'), oath, level: natural, triggers: natural, damage: natural, blocked: natural,
  lastDamageHit: optional(natural), lastBlockCounter: optional(natural) })
export type CultivationPathReport = ReturnType<typeof pathReport>
const contribution = { pathReport: optional(pathReport), powerDamage: optional(integer), powerBlocked: optional(integer),
  affixDamage: optional(natural), affixBlocked: optional(natural),
  markDamage: optional(natural), markBlocked: optional(natural) }
const combatStats = { ...contribution, hits: natural, counters: natural, remainingHp: natural, monsterRemainingHp: natural,
  won: boolean, totalDamage: natural, damageTaken: natural, wardBlocked: optional(natural), petReport: optional(petReport) }
const battleReport = fields({ ...combatStats,
  markTriggers: optional(natural), edgeTriggers: optional(natural), guardTriggers: optional(natural),
  techniqueDamage: optional(natural), techniqueBlocked: optional(natural), accessoryDamage: optional(natural), accessoryBlocked: optional(natural) })
const sparSpecies = oneOf('solo', 'momota', 'hexiaotun', 'yubingmiao', 'paixiaoyu')
const sparScenario = oneOf('normal', 'full', 'wounded')
const sparTarget = { region: natural, scenario: sparScenario, target: oneOf('normal', 'elite'),
  monsterName: string, monsterHp: natural, monsterMaxHp: natural }
const pathSpar = fields({ ...sparTarget, comparison: oneOf('path'), loanItem: optional(string), discipline: oneOf('body','qi'), oath, level: natural,
  current: battleReport, candidate: battleReport })
export type CultivationPathSpar = ReturnType<typeof pathSpar>
const petSpar = fields({ ...sparTarget, reports: array(fields({ species: sparSpecies, ...combatStats })) })
export type CultivationPetSpar = ReturnType<typeof petSpar>
export type CultivationSparScenario = ReturnType<typeof sparScenario>
const spar = fields({ itemId: string, region: natural, target: string, mark: optional(string), monsterName: string, monsterHp: natural,
  current: battleReport, candidate: battleReport })
export type CultivationGearSlot = ReturnType<typeof slot>
type FaceColors<T> = { hairColor?: T; irisColor?: T }
export type CultivationFace = ReturnType<typeof faceChoices> & FaceColors<string>
export type CultivationPaperDoll = ReturnType<typeof lookLayers> & { outfit?: string; face?: CultivationFace }
type CultivationLookInput = ReturnType<typeof lookLayers> & { outfit?: string; face?: ReturnType<typeof faceChoices> & FaceColors<string | null> }
export type CultivationGearItem = ReturnType<typeof item>
export type CultivationSpar = ReturnType<typeof spar>

function catalogInteger(minimum: number, legacyValue: number): Reader<number> {
  return value => {
    if (value === undefined) return legacyValue
    const count = integer(value)
    return count >= minimum ? count : invalid()
  }
}
const formationLevel = { level: natural, realm: natural, percent: natural, cost: natural }
const formationQuote = fields({ ...formationLevel, dailyGain: natural, unlocked: boolean, ascended: optional(boolean) })
const formation = fields({
  level: natural, mode: oneOf('idle', 'hunt', 'meditate'), remainingMs: natural, percent: natural,
  next: (value: unknown) => value === null ? null : formationQuote(value),
})
const artifactId = oneOf('bottle', 'mirror')
const drawGearId = oneOf('mist-bell', 'bamboo-traveler')
export type CultivationDrawGear = ReturnType<typeof drawGearId>
const mirrorEvent = oneOf('herbs', 'ore', 'healer')
export type CultivationArtifact = ReturnType<typeof artifactId> | CultivationDrawGear
export type CultivationMirrorEvent = ReturnType<typeof mirrorEvent>
const artifactDirectory = fields({
  drawPrice: positive, oddsDenominator: positive, weeklyLimit: positive, drawPeriod: optional(oneOf('day', 'week')),
  bottleMaxCharges: positive, bottleChargeHours: positive, bottleFeeUnits: natural,
  items: array(fields({ id: artifactId, name: string, description: string })),
  gearTargets: optional(array(fields({ id: drawGearId, name: string, description: string, minRealm: natural, kind: oneOf('relic', 'outfit') }))),
})
const artifactState = fields({
  owned: array(artifactId), weeklyUsed: natural, weekResetsAt: natural, drawPeriod: optional(oneOf('day', 'week')),
  bottleCharges: natural, nextBottleChargeAt: natural, mirrorAvailable: boolean,
  mirrorPending: (v: unknown) => v === null ? null : fields({ region: natural, event: mirrorEvent })(v),
})
const recyclingRealm = fields({ realm: natural, prices: (value: unknown) => {
  const prices: Record<string, number[]> = Object.create(null)
  for (const [id, amounts] of Object.entries(record(value))) prices[id] = array(natural)(amounts)
  return prices
} })
function recyclingCatalog(value: unknown) {
  const directory = fields({ maxGroups: natural, maxQuantity: natural, realms: array(recyclingRealm), equipment: optional(boolean) })(value)
  if (!directory.maxGroups || directory.maxGroups > 24 || !directory.maxQuantity || directory.maxQuantity > 1_000_000
      || directory.realms.some(row => row.realm > 8) || new Set(directory.realms.map(row => row.realm)).size !== directory.realms.length) return invalid()
  return directory
}
const catalog = fields({
  recycle: optional(recyclingCatalog),
  artifacts: optional(artifactDirectory),
  formation: optional(fields({ dailyMs: natural, levels: array(fields(formationLevel)) })),
  path: optional(pathDirectory), gear: gearDirectory, journey: journeyDirectory, petSpecialties: optional(array(petSpecialty)),
  realms: array(realm), grades: array(string), catalysts: array(string), pills: array(pill), odds: array(array(number)),
  synthesisRatio: catalogInteger(2, 4), offlineHours: catalogInteger(1, 24),
  rubbing: fields({ herb: number, beast: number, catalysts: number, plainFeeUnits: number, colorFeeUnits: number }),
  hunt: fields({ herb: number, beast: number, common: number, veinChance: number, veinHerb: number, veinCommon: number, foodHours: number,
    dewHours: optional(natural), gritHours: optional(natural) }),
  world: fields({ regions: array(region), themes: array(theme), guildCreateRealm: optional(natural), limits: fields(quotas), exploration: array(exploration),
    guildStudy: optional(fields({ goal: v => positive(v) <= 100 ? v as number : invalid(), herb: positive, beast: positive, feeUnits: positive })),
    normalFoodChance: number, eliteCatalystOdds: array(number), treasureBeast: number }),
})

const inventory = fields({ pill: string, realm: number, grade: number, quantity: number })
const refinedPill = fields({ realm: natural, pill: string, grade: natural, quantity: natural })
export type CultivationRefinedPill = ReturnType<typeof refinedPill>
const materials = fields({ realm: number, herb: number, beast: number, legacyMain: number, catalysts: array(number),
  reagents: optional(reagentCounts), reagentProgressMs: optional(natural) })
const preview = fields({ pill: string, grade: number, actual: number, unit: string, usable: boolean, reason: string, detail: string })
const protection = fields({ guard: string, grade: number, bonus: number, chance: number, consumes: boolean, quantity: number })
const trial = fields({
  base: number, entryBonus: number, failBonus: number, failures: number, guaranteed: boolean,
  chance: number, opened: boolean, readyAt: number, options: array(protection),
})
const guildSummary = { id: string, name: string, theme: natural, members: natural }
const guildStudy = fields({
  contributedToday: boolean,
  projects: array(fields({ theme: natural, count: natural, unlocked: boolean })),
  pages: array(fields({ theme: natural, realm: natural, at: natural, author: string })),
  roster: array(fields({ name: string, realm: natural, ascended: boolean, contributions: natural, me: boolean })),
})
const guild = fields({ ...guildSummary, study: optional(guildStudy) })
function rewardMode(value: unknown) {
  if (value === null || value === 'reward' || value === 'assist') return value
  return invalid()
}
const companionFields = { id: string, name: string, species: string }
const readCompanion = fields(companionFields)
const companion = (v: unknown) => v === null ? null : readCompanion(v)
const readHomeCompanion = fields({ ...companionFields, growth: optional(petGrowth) })
const homeCompanion = (v: unknown) => v === null ? null : readHomeCompanion(v)
const myPetSpar = fields({ ...sparTarget, comparison: oneOf('mine'), companion: homeCompanion,
  base: optional(battleReport), trained: optional(battleReport) })
export type CultivationMyPetSpar = ReturnType<typeof myPetSpar>
const trail = oneOf('footprints', 'scent')
const expedition = fields({
  region: natural, path: trail, companion: homeCompanion, feed: boolean, suppliesOnlyWhenRewarded: optional(boolean),
  preferHerbs: optional(boolean), tideReady: optional(boolean), startedAt: natural, elapsedMs: natural,
  battles: natural, encounters: natural, recent: array(fields({
    ...contribution, at: natural, region: natural, kind: oneOf('battle', 'encounter'), message: string, rewarded: boolean,
    reward: optional(loot), petReport: optional(petReport), homeGrowth: optional(homeGrowth),
  })),
})
const groveEntry = fields({ path: oneOf('footprints','scent'), title: string, story: string, at: natural, companion })
function encounterJournal(value: unknown) {
  if (value === undefined) return undefined
  if (!Array.isArray(value) || value.length > 18) return invalid()
  const seen = new Set<string>()
  return value.map((item: unknown) => {
    const page = groveEntry(item)
    const region = natural(record(item).region)
    const key = region + '/' + page.path
    if (region > 8 || seen.has(key) || (page.path === 'scent') !== (page.companion !== null)) return invalid()
    seen.add(key)
    return { ...page, region }
  })
}
const readWorld = fields({
  region: number, x: number, y: number, nearby: array(fields({
    name: string, x: number, y: number, outfit: string, dye: string, relic: optional(string), paperDoll,
    portraitVariant: publicPortraitVariant,
  })),
  bossReports: optional(array(fields({ region: natural, generation: natural, at: natural,
    ...contribution, outcome: oneOf('victory', 'exhausted'), rewarded: boolean, petReport: optional(petReport), homeGrowth: optional(homeGrowth),
    remainingHp: optional(natural), maxHp: optional(positive), monsterRemainingHp: optional(natural), monsterMaxHp: optional(positive),
    wardBlocked: optional(natural) }))),
  monsters: array(fields({ ...contribution, target: string, name: string, x: number, y: number, generation: number, hp: number, maxHp: number,
    respawnAt: number, mode: rewardMode, countered: boolean, fed: boolean, technique: string, hits: natural, counters: natural, charge: natural,
    autoBattle: optional(boolean), petReport: optional(petReport), queuedSeal: optional(v => v === null ? null : oneOf('attack','guard')(v)) })),
  guild: (value: unknown) => value === null ? null : guild(value), guilds: array(fields(guildSummary)),
  collection: array(fields({ realm: number, theme: number, name: string })),
  recent: array(fields({ event: string, realm: number, herb: number, beast: number, legacyMain: number, food: number,
    catalysts: array(number), stones: number, reagents: optional(reagentCounts), forageHerb: optional(natural), at: number, homeGrowth: optional(homeGrowth) })),
  daily: fields({ date: string, ...quotas }),
  companion: optional(homeCompanion),
  groveJournal: (v: unknown) => v === undefined ? undefined : array(groveEntry)(v),
  encounterJournal,
  fusion: fields({ pet: boolean, garage: boolean, partners: boolean }), nextAttackAt: number, nextExploreAt: number,
})
function world(value: unknown) {
  const location = readWorld(value)
  const study = location.guild?.study
  if (study && (study.projects.length !== 3 || new Set(study.projects.map(p => p.theme)).size !== 3
    || study.projects.some(p => p.theme > 2) || !study.projects.some(p => p.theme === location.guild?.theme && p.unlocked)
    || study.roster.length > 20 || study.roster.some(m => m.realm > 8)
    || study.pages.some(p => p.realm > 8 || !study.projects.some(t => t.theme === p.theme && t.unlocked))
    || new Set(study.pages.map(p => p.theme + '/' + p.realm)).size !== study.pages.length)) return invalid()
  if ((location.companion === undefined) !== (location.groveJournal === undefined)) return invalid()
  const journal = location.encounterJournal
  if (journal !== undefined) {
    if (location.groveJournal === undefined) return invalid()
    // 过渡版本可能仍只在青竹谷旧字段返回部分首篇。每张地图按路线收藏，时间相同也可能是两页。
    const missing = location.groveJournal.filter(page => !journal.some(entry => entry.region === 0 && entry.path === page.path))
    if (missing.length) {
      const combined = [...journal, ...missing.map(page => ({ ...page, region: 0 }))]
      location.encounterJournal = encounterJournal(combined.sort((a, b) => a.at - b.at))
    }
  }
  return location
}
const log = fields({ action: string, at: number, result: record })
const readMilestone = fields({
  realm: natural,
  reachedAt: (v: unknown) => v === null ? null : natural(v),
})
function realmHistory(value: unknown) {
  if (value === undefined) return undefined
  if (!Array.isArray(value) || value.length < 1 || value.length > 10) return invalid()
  return value.map((item: unknown, index: number) => {
    const milestone = readMilestone(item)
    if (milestone.realm !== index || (milestone.reachedAt !== null && milestone.reachedAt > 8_640_000_000_000_000)) return invalid()
    return milestone
  })
}
const readState = fields({
  artifacts: optional(artifactState),
  path: optional(pathState), gear: gearState, journey: journeyState, formation: optional(formation),
  realmHistory,
  realm: number, realmName: string, stage: number, stageName: string, xp: number, threshold: number, daily: number,
  bonusUsed: number, bonusLimit: number, stones: number, hp: number, maxHp: number, hunting: boolean, ascended: boolean,
  inventory: array(inventory), materials: array(materials), food: number, rubbings: array(fields({ realm: number, plain: number, color: number })),
  previews: array(preview), trial,
  buffs: fields({ spiritMs: number, spiritDurationMs: optional(natural), spiritRealmPercent: optional(number), spiritPct: number, treasureMs: number, treasurePct: number,
    wardPercent: optional(number), forageHerb: optional(natural) }),
  autoheal: fields({ grade: number, threshold: number }),
  serverNow: number, world, expedition: optional(expedition), recent: array(log),
})
function state(value: unknown) {
  const snapshot = readState(value)
  const lastRealm = snapshot.ascended ? 9 : snapshot.realm
  if (snapshot.realmHistory && snapshot.realmHistory.length !== lastRealm + 1) return invalid()
  if (snapshot.journey.supplies && snapshot.journey.supplies.realm !== snapshot.realm) return invalid()
  // 旧版服务端在飞升后仍会下发渡劫境的标准日产。
  if (snapshot.ascended) snapshot.daily = 0
  return snapshot
}
export type CultivationCatalog = ReturnType<typeof catalog>
export type CultivationState = ReturnType<typeof state>
export type CultivationJourneyPage = ReturnType<typeof journeyPage>
export type CultivationRecycleItem = { realm: number; item: string; grade: number; quantity: number } | { instanceId: string }
export type CultivationRecycle = { action: 'recycle'; items: CultivationRecycleItem[]; stones: number }

export type CultivationInput =
  | CultivationRecycle
  | { action: 'path-discipline'; discipline: CultivationDiscipline }
  | { action: 'path-oath'; oath: CultivationOath }
  | { action: 'path-refine'; level: number }
  | { action: 'artifact-draw'; artifact: CultivationArtifact; price: number }
  | { action: 'artifact-convert'; realm: number; pill: string; grade: number }
  | { action: 'artifact-designate'; region: number; event: CultivationMirrorEvent }
  | { action: 'meditate'; active: boolean }
  | { action: 'formation-upgrade'; level: number; cost: number; realm?: number; ascended?: boolean }
  | { action: 'refine'; realm: number; pill: string; grade: number; recipe?: string }
  | { action: 'use'; realm: number; pill: string; grade: number }
  | { action: 'synthesize'; realm: number; grade: number }
  | { action: 'gear-buy'; item: string; revision: number; price: number }
  | { action: 'gear-forge' | 'gear-reforge'; item: string; realm: number }
  | { action: 'gear-equip'; slot: CultivationGearSlot; item: string }
  | ({ action: 'gear-look' } & (CultivationLookInput | { reset: true }))
  | { action: 'gear-attune'; item: string }
  | { action: 'gear-engrave'; item: string; mark: CultivationMark }
  | { action: 'trip-go'; region: number; route: string }
  | { action: 'trip-invite'; region: number; route: string; peer: string }
  | { action: 'trip-accept' | 'trip-cancel'; ticket: string }
  | { action: 'trip-frame'; page: string }
  | { action: 'trip-print'; source: string; edition: 'single' | 'pair'; frame: CultivationPrint['frame'];
      inscription: CultivationPrint['inscription']; signature: boolean; price: number }
  | { action: 'trip-frame-buy'; price: number }
  | { action: 'supply-buy'; item: CultivationSupplyId; realm: number; price: number; date: string }
  | { action: 'trip-print-claim' | 'trip-print-hang'; work: string }
  | { action: 'trip-print-style'; work: string; frame: CultivationPrint['frame'] }
  | { action: 'garden-gather' | 'garden-plant'; region: number }
  | { action: 'garden-harvest' }
  | { action: 'hunt'; active: boolean }
  | { action: 'hunt'; active: true; region: number; path: 'footprints'; suppliesOnlyWhenRewarded?: boolean }
  | { action: 'hunt'; active: true; region: number; path: 'scent'; petId: string; feed: boolean; preferHerbs?: boolean; suppliesOnlyWhenRewarded?: boolean }
  | { action: 'breakthrough'; realm: number; guard?: string; grade?: number }
  | { action: 'autoheal'; threshold: number; grade: number }
  | { action: 'travel'; region: number; x: number; y: number }
  | { action: 'boss-join'; region: number; generation: number; mode: 'reward' | 'assist'; feed: boolean }
  | { action: 'boss-leave' }
  | { action: 'attack'; region: number; target: string; generation: number; mode?: 'reward' | 'assist'; feed?: boolean; seal?: 'attack' | 'guard' }
  | { action: 'rubbing'; realm: number; ink: 'plain' | 'color' }
  | { action: 'guild-craft'; realm: number; guildId?: never; theme?: never }
  | GuildStudyInput
  | { action: 'explore' }
  | { action: 'guild-leave'; guildId: string; confirmDissolve: boolean }
  | { action: 'explore'; path: 'footprints'; region?: number }
  | { action: 'explore'; path: 'scent'; petId: string; region?: number }
  | { action: 'guild-create'; name: string; theme: number }
  | { action: 'guild-join'; guildId: string }

export type GuildStudyInput =
  | { action: 'guild-craft'; guildId: string; theme: number; realm: number }
  | { action: 'guild-contribute'; guildId: string; theme: number; realm: number; date: string }
  | { action: 'guild-publish'; guildId: string }

const base = '/api/v3/me/cultivation'
async function data(path: string, init: RequestInit = {}) {
  const response = await request<{ code: number; data: unknown }>(path, { cache: 'no-store', ...init, signal: init.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(20_000)]) : AbortSignal.timeout(20_000) })
  if (response?.code !== 0) return invalid()
  return response.data
}
export async function readCultivationCatalog() { return catalog(await data('/api/v3/cultivation/catalog')) }
export async function readCultivation() { return state(await data(base + '?facePalette=2')) }
export type CultivationPortraitVariant = 'male' | 'female'
function readPortraitVariant(value: unknown): CultivationPortraitVariant {
  const { variant } = record(value)
  return variant === 'male' || variant === 'female' ? variant : invalid()
}
export async function readCultivationPortraitVariant(signal: AbortSignal) {
  return readPortraitVariant(await data(base + '/portrait-style', { signal }))
}
export async function saveCultivationPortraitVariant(variant: CultivationPortraitVariant, key: string) {
  const result = readPortraitVariant(await data(base + '/portrait-style', {
    method: 'PUT', headers: { 'Idempotency-Key': key }, body: JSON.stringify({ variant }),
  }))
  if (result !== variant) return invalid()
}
const rankingRow = fields({
  rank: positive, tied: boolean, userId: string, userName: string, userNickname: string,
  realm: natural, realmName: string, stageName: string, xp: natural, ascended: boolean,
})
const ranking = fields({
  list: array(rankingRow), me: (v: unknown) => v === null ? null : rankingRow(v),
  pagination: fields({ page: positive, pageSize: positive, total: natural, pageCount: natural }),
})
export type CultivationRanking = ReturnType<typeof ranking>
export async function readCultivationRanking(page: number, signal: AbortSignal) {
  const pageSize = 20
  const result = ranking(await data('/api/v3/cultivation/ranking?p=' + page + '&size=' + pageSize, { signal }))
  const pagination = result.pagination
  if (pagination.page !== page || pagination.pageSize !== pageSize || result.list.length > pageSize) return invalid()
  return result
}
export async function readCultivationSpar(itemId: string, target: string, seal: string, signal: AbortSignal, mark?: CultivationMark) {
  const query = new URLSearchParams({ itemId, target, seal })
  if (mark) query.set('mark', mark)
  const result = spar(await data(base + '/spar?' + query, { signal }))
  if (mark && (result.mark !== mark || result.region !== 0 || [result.current, result.candidate].some(
    side => side.markDamage === undefined || side.markBlocked === undefined ||
      (mark === 'edge' ? side.edgeTriggers : side.guardTriggers) === undefined))) return invalid()
  return result.itemId === itemId && result.target === target ? result : invalid()
}
export async function readCultivationPathSpar(region: number, scenario: CultivationSparScenario, method: CultivationDiscipline,
  direction: CultivationOath | '', signal: AbortSignal) {
  const query = new URLSearchParams({ comparison: 'path', region: String(region), scenario, discipline: method })
  if (direction) query.set('oath', direction)
  const result = pathSpar(await data(base + '/spar?' + query, { signal }))
  if (result.discipline !== method || result.oath !== direction || result.region !== region || result.scenario !== scenario
    || result.target !== (scenario === 'normal' ? 'normal' : 'elite') || result.candidate.pathReport?.discipline !== method
    || result.candidate.pathReport.oath !== direction || result.candidate.pathReport.level !== result.level) return invalid()
  return result
}
export async function readCultivationPetSpar(region: number, scenario: CultivationSparScenario, signal: AbortSignal) {
  const query = new URLSearchParams({ region: String(region), scenario })
  const result = petSpar(await data(base + '/spar?' + query, { signal }))
  if (result.region !== region || result.scenario !== scenario || result.target !== (scenario === 'normal' ? 'normal' : 'elite')
    || result.reports.length !== 5 || new Set(result.reports.map(row => row.species)).size !== 5
    || result.reports.some(row => row.petReport && (row.species === 'solo' || row.species !== row.petReport.species))) return invalid()
  return result
}
export async function readCultivationMyPetSpar(region: number, scenario: CultivationSparScenario, signal: AbortSignal) {
  const query = new URLSearchParams({ region: String(region), scenario, comparison: 'mine' })
  const result = myPetSpar(await data(base + '/spar?' + query, { signal }))
  if (result.region !== region || result.scenario !== scenario || result.target !== (scenario === 'normal' ? 'normal' : 'elite')) return invalid()
  const { companion: pet, base: untrained, trained } = result
  if (pet === null ? untrained || trained : !untrained || !trained) return invalid()
  for (const row of [untrained, trained]) {
    if (row?.petReport && (row.petReport.species !== pet?.species || row.petReport.name !== pet.name)) return invalid()
  }
  return result
}
export type CultivationPayment = Extract<CultivationInput, { action: 'gear-buy' | 'artifact-draw' | 'trip-print' | 'trip-frame-buy' | 'supply-buy' }>

export async function readCultivationPaymentReceipt(input: CultivationPayment | CultivationRecycle | GuildStudyInput, key: string) {
  const result = record(await data(base + '/' + input.action + '/receipt', {
    method: 'GET', headers: { 'Idempotency-Key': key },
  }))
  if (result.status === 'not_found' && result.receipt === undefined) return null
  if (result.status !== 'completed') return invalid()
  return decodeCultivationReceipt(input, result.receipt)
}

export async function writeCultivationReceipt(input: CultivationInput, key: string) {
  const { action, ...body } = input
  const result = await data(base + '/' + action, {
    method: 'POST', headers: { 'Idempotency-Key': key }, body: JSON.stringify(body),
  })
  return decodeCultivationReceipt(input, result)
}

function decodeCultivationReceipt(input: CultivationInput, value: unknown) {
  const result = record(value)
  if (result.action !== input.action) return invalid()
  const message = string(result.message)
  if (input.action === 'guild-contribute' || input.action === 'guild-publish' || (input.action === 'guild-craft' && input.guildId)) {
    if (result.guildId !== input.guildId) return invalid()
    if (input.action === 'guild-contribute' && (result.theme !== input.theme || result.realm !== input.realm
      || result.date !== input.date || !positive(result.count))) return invalid()
    if (input.action === 'guild-publish' && !positive(result.added)) return invalid()
    if (input.action === 'guild-craft') {
      const item = record(result.item)
      if (item.theme !== input.theme || item.realm !== input.realm) return invalid()
    }
  }
  if (input.action === 'recycle') {
    const items = array(fields({ realm: natural, item: string, grade: optional(natural), quantity: positive, stones: positive,
      instanceId: optional(string) }))(result.items)
    if (result.stones !== input.stones || items.length !== input.items.length
      || items.reduce((total, item) => total + item.stones, 0) !== input.stones
      || items.some((item, i) => {
        const selected = input.items[i]!
        if ('instanceId' in selected) return item.instanceId !== selected.instanceId || item.quantity !== 1
        return item.instanceId !== undefined || item.realm !== selected.realm || item.item !== selected.item
          || item.grade !== selected.grade || item.quantity !== selected.quantity
      })) return invalid()
  }
  if (input.action === 'trip-frame-buy' && result.paidCoins !== input.price) return invalid()
  if (input.action === 'supply-buy' && (result.item !== input.item || result.realm !== input.realm || result.date !== input.date
      || result.price !== input.price || result.paidCoins !== input.price || result.amount !== supplyAmount[input.item]
      || (input.item === 'food' ? result.grade !== undefined : result.grade !== 0))) return invalid()
  if (input.action === 'trip-print' && (result.source !== input.source || result.edition !== input.edition
      || result.frame !== input.frame || result.inscription !== input.inscription || result.signature !== input.signature
      || result.paidCoins !== input.price || !string(result.work))) return invalid()
  if (input.action === 'gear-buy' && (result.item !== input.item || result.revision !== input.revision
      || result.paidPoints !== input.price)) return invalid()
  if (input.action === 'gear-forge' && result.instanceId !== undefined) {
    if (result.item !== input.item || result.realm !== input.realm || !string(result.instanceId)) return invalid()
    return { message, refined: null, instanceId: string(result.instanceId) }
  }
  if (input.action === 'artifact-draw') {
    if (result.artifact !== input.artifact || typeof result.won !== 'boolean'
      || result.paidPoints !== input.price || !natural(result.weeklyUsed)) return invalid()
  }
  if (input.action === 'artifact-convert') {
    if (result.realm !== input.realm || result.pill !== input.pill || result.grade !== 4
      || result.spentGrade !== input.grade || result.quantity !== 1) return invalid()
    return { message, refined: null, converted: refinedPill(result) }
  }
  if (input.action !== 'refine' || (result.pill === undefined && result.grade === undefined && result.quantity === undefined)) {
    return { message, refined: null }
  }
  const refined = refinedPill(result)
  if (refined.realm !== input.realm || refined.realm > 8 || !refined.pill || refined.pill !== input.pill
    || refined.grade > 3 || refined.quantity === 0) return invalid()
  return { message, refined }
}

export async function writeCultivation(input: CultivationInput, key: string) {
  return (await writeCultivationReceipt(input, key)).message
}
