import assert from 'node:assert/strict'
import { planAlchemyPreparation } from '../src/components/cultivation/alchemyPreparation.ts'

const catalog = {
  realms: [{ id: 1, stoneRate: 200 }], synthesisRatio: 4,
  hunt: { herb: 4, beast: 2, common: 1, veinChance: 100, veinHerb: 20, veinCommon: 10 },
  catalysts: ['普通', '精制', '珍稀', '极品'], grades: ['下', '中', '上', '极'],
  odds: [[80, 18, 2, 0], [0, 82, 16, 2], [0, 0, 85, 15], [0, 0, 0, 100]],
}
const recipe = { herb: 6, beast: 2, feeUnits: 2 }
const materials = { realm: 1, herb: 6, beast: 2, legacyMain: 0, catalysts: [0, 0, 0, 0] }
function plan(grade, changes = {}, character = {}, directory = catalog, pill = recipe) {
  const otherRealm = { ...materials, realm: 0, herb: 999, beast: 999, catalysts: [99, 99, 99, 99] }
  return planAlchemyPreparation(directory, {
    realm: 1, stones: 400, hunting: false, materials: [otherRealm, { ...materials, ...changes }], ...character,
  }, pill, grade)
}

for (const [grade, common] of [1, 4, 16, 64].entries()) {
  const held = [common, 0, 0, 0]
  const result = plan(grade, { catalysts: held })
  assert.deepEqual(result, {
    commonNeeded: 0, hours: 0, highestQuality: grade,
    steps: Array.from({ length: grade }, (_, fromGrade) => ({ fromGrade, count: 4 ** (grade - fromGrade - 1) })),
  })
  assert.deepEqual(held, [common, 0, 0, 0], '预估不得修改库存')
  const empty = plan(grade)
  assert.deepEqual(empty.steps, result.steps)
  assert.equal(empty.commonNeeded, common)
  assert.equal(empty.hours, common, '只计算巡猎保底产量，未开启巡猎也可预估')
  assert.equal(empty.highestQuality, null)
}
assert.deepEqual(plan(2, { catalysts: [3, 3, 0, 0] }), {
  hours: 1, commonNeeded: 1, highestQuality: 1,
  steps: [{ fromGrade: 0, count: 1 }, { fromGrade: 1, count: 1 }],
}, '优先用已持有的高档药引，只合剩下的一个精制和一个珍稀')
assert.deepEqual(plan(2, { catalysts: [0, 4, 0, 0] }).steps, [{ fromGrade: 1, count: 1 }])
assert.deepEqual(plan(2, { catalysts: [64, 4, 1, 0] }).steps, [])
assert.equal(plan(1, { catalysts: [0, 0, 0, 1] }).hours, 4, '极品药引不能拆成所选精制')
assert.equal(plan(1, { catalysts: [0, 0, 0, 1] }).highestQuality, 3)
assert.equal(plan(0, { catalysts: [10, 0, 0, 0] }, { stones: 0 }).highestQuality, null)
assert.equal(plan(0, { herb: 0, beast: 0 }, { stones: 0 }).hours, 2, '丹材、药引和炉费同时积累')
assert.equal(plan(0, { herb: 0, beast: 0, legacyMain: 6, catalysts: [1, 0, 0, 0] }).hours, 1)

// 对照逐小时实际补仓，同时覆盖两种材料共享旧主材、单项零产出和无法保证的情况。
for (const herbYield of [0, 1, 4]) for (const beastYield of [0, 2]) {
  const directory = { ...catalog, hunt: { ...catalog.hunt, herb: herbYield, beast: beastYield } }
  for (let herb = 0; herb <= 6; herb++) for (let beast = 0; beast <= 3; beast++) {
    for (let legacyMain = 0; legacyMain <= 8; legacyMain++) {
      let expected = null
      for (let h = 0; h <= 8; h++) {
        if (Math.max(0, recipe.herb - herb - h * herbYield) + Math.max(0, recipe.beast - beast - h * beastYield) <= legacyMain) {
          expected = h
          break
        }
      }
      assert.equal(plan(0, { herb, beast, legacyMain, catalysts: [1, 0, 0, 0] }, {}, directory).hours, expected)
    }
  }
}
const otherOdds = [[0, 0, 0, 100], ...catalog.odds.slice(1)]
assert.equal(plan(1, { catalysts: [4, 0, 0, 0] }, {}, { ...catalog, odds: otherOdds }).highestQuality, 3,
  '当前最高保底应按可用药引的实际概率取最大值')
assert.equal(plan(1, { catalysts: [0, 0, 0, 0] }, {}, { ...catalog, synthesisRatio: 3 }).hours, 3)
assert.equal(plan(0, {}, {}, { ...catalog, hunt: { ...catalog.hunt, common: 0 } }).hours, null)
assert.equal(plan(0, {}, {}, { ...catalog, hunt: undefined }).hours, null)
assert.equal(plan(0, { catalysts: [1, 0, 0, 0] }, {}, { ...catalog, hunt: undefined }).hours, 0)
assert.equal(plan(0, { catalysts: [1, 0, 0, 0] }, {}, { ...catalog, odds: [] }).highestQuality, null)
const localCatalog = { ...catalog, hunt: { ...catalog.hunt, dewHours: 2, gritHours: 4 } }
const localCost = { ...recipe, reagents: { dew: 2, grit: 1, marrow: 1 } }
const localStock = { catalysts: [1, 0, 0, 0], legacyMain: 100, reagents: { dew: 0, grit: 0, marrow: 1 },
  reagentProgressMs: 3 * 3600000 }
assert.equal(plan(0, localStock, {}, localCatalog, localCost).hours, 3, '在本图已巡猎三小时，接下来第一和第三小时各得一露，第一小时得一砂')
const marrowMissing = plan(0, { ...localStock, reagents: { dew: 2, grit: 1, marrow: 0 } }, {}, localCatalog, localCost)
assert.equal(marrowMissing.hours, null, '兽髓取决于有奖战斗，不能承诺固定巡猎小时')
assert.equal(marrowMissing.highestQuality, null, '旧主材只能抵扣灵植兽材')
assert.equal(plan(0, { ...localStock, reagents: { dew: 2, grit: 1, marrow: 1 } }, {}, localCatalog, localCost).hours, 0)
assert.equal(plan(0, {}, { realm: 7 }), null)
assert.equal(plan(0, {}, { materials: [] }), null)
assert.equal(plan(0, { catalysts: [1] }), null)
assert.equal(plan(0, {}, {}, { ...catalog, synthesisRatio: undefined }), null)
console.log('PASS 单炉备丹、药引最少合成、旧主材抵扣与保底巡猎小时')
