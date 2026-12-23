// 使用同一份可被 v3 解码的目录、空存档和已领养存档。每个测试独享可变数据。
export function petCareFixture() {
  const catalog = {
    version: 3,
    activityVersion: 4,
    skills: ['vitality', 'exploration', 'knowledge', 'expression', 'crafting', 'kindness'].map(id => ({ id, name: id, description: '入门技能' })),
    places: [{ id: 'plaza', name: '广场散步', description: '和伙伴走一走', durationMs: 300000,
      cost: { coins: 0, energy: 5, hunger: 2, water: 3 },
      rewards: { coins: 0, proficiency: 0, experience: 10, food: 0, mood: 8, skills: [{ id: 'exploration', experience: 3 }] } }],
    courses: [{ id: 'reading-basics', name: '阅读入门', description: '认识新的知识', durationMs: 600000,
      cost: { coins: 5, energy: 8, hunger: 3, water: 4 },
      rewards: { coins: 0, proficiency: 0, experience: 15, food: 0, mood: 3, skills: [{ id: 'knowledge', experience: 10 }] } }],
    incomeRules: { dailyLimit: 60 },
    jobs: ['delivery-assistant','trail-assistant','library-assistant','broadcast-assistant','craft-assistant','care-assistant'].map((id, index) => ({ id, name: id, description: '见习工作', durationMs: 1200000, cost: { coins: 0, energy: 12, hunger: 4, water: 6 }, rewards: { coins: 12, proficiency: 10, experience: 15, food: 0, mood: 3, skills: [] }, requirement: { skillId: ['vitality','exploration','knowledge','expression','crafting','kindness'][index], experience: 10 } })),
    species: ['momota', 'hexiaotun', 'yubingmiao', 'paixiaoyu'].map(id => ({ id, name: id, description: '社区伙伴' })),
    items: [
      { id: 'food', name: '基础口粮', description: '日常口粮', category: 'food', price: 5, hunger: 35, effects: { hunger: 35, water: 0, mood: 0, energy: 0 } },
      { id: 'fruit', name: '鲜果', description: '香甜鲜果', category: 'food', price: 6, hunger: 20, effects: { hunger: 20, water: 0, mood: 8, energy: 0 } },
      { id: 'spring-water', name: '清泉饮', description: '补充水分', category: 'drink', price: 5, hunger: 0, effects: { hunger: 0, water: 35, mood: 0, energy: 5 } },
      { id: 'reed', name: '芦苇', description: '手作材料', category: 'material', price: 6, hunger: 0, effects: { hunger: 0, water: 0, mood: 0, energy: 0 } },
      { id: 'sea-shell', name: '海贝', description: '海边拾取', category: 'material', price: null, hunger: 0, effects: { hunger: 0, water: 0, mood: 0, energy: 0 } },
    ],
    recipes: [{ id: 'reed-boat', name: '芦苇小舟', description: '留下荷塘的回忆', requirements: [{ skillId: 'exploration', experience: 10 }], ingredients: [{ itemId: 'reed', quantity: 2 }], coins: 2, collectionId: 'reed-boat' }],
    collections: [{ id: 'reed-boat', name: '芦苇小舟', description: '荷塘的回忆' }],
    stories: [{ id: 'care-companion', name: '照顾小伙伴', description: '一起熟悉家园',
      steps: [{ id: 'feed', description: '喂食一次' }, { id: 'water', description: '饮水一次' }, { id: 'play', description: '玩耍一次' }],
      rewards: { items: [{ itemId: 'food', quantity: 2 }] } }],
    readoptionRules: { coins: 512 },
    rules: { maxNameLength: 12, initialCoins: 100, initialFood: 6, dailyCoins: 20, dailyFood: 2,
      restDurationMs: 14400000, restEnergyPerHour: 20, growthDailyLimit: 10 },
  }
  for (const entry of [...catalog.places, ...catalog.courses, ...catalog.jobs]) {
    entry.requirements = entry.requirement ? [entry.requirement] : []
    entry.rewards.items = []
  }
  catalog.places.push({ ...structuredClone(catalog.places[0]), id: 'lotus-pond', name: '荷塘采集',
    requirements: [{ skillId: 'exploration', experience: 10 }],
    rewards: { ...structuredClone(catalog.places[0].rewards), items: [{ itemId: 'reed', quantity: 2 }] } })
  const now = Date.UTC(2026, 10, 12, 10)
  const empty = () => ({ serverNow: now, today: '2026-11-12', catalogVersion: 3, wallet: { coins: 0 },
    income: { date: '2026-11-12', earned: 0, limit: 60, remaining: 60 },
    inventory: [], collections: [], stories: [{ id: 'care-companion', completedSteps: 0, status: 'active', completedAt: null, claimedAt: null }], dailySupply: { claimed: false, coins: 20, food: 2 }, pet: null })
  const adopted = () => ({ ...empty(), wallet: { coins: 100 }, inventory: [{ itemId: 'food', quantity: 6 }], pet: {
    id: 'pet-a', speciesId: 'hexiaotun', name: '荷小豚', hunger: 90, water: 90, mood: 90, energy: 80,
    experience: 0, level: 1, friendship: 0, adoptedAt: now - 3600000, activity: null,
    skills: catalog.skills.map(skill => ({ id: skill.id, experience: 0, level: 1 })),
    jobs: catalog.jobs.map(job => ({ id: job.id, experience: 0, level: 1, completed: 0 })),
    cooldowns: { pet: 0, play: 0 }, growthToday: { used: 0, limit: 10 },
  } })
  const response = data => ({ code: 0, data: structuredClone(data) })
  return { catalog, now, empty, adopted, response }
}
