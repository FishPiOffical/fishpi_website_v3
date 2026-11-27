import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'

// The browser suites deliberately tolerate missing images. Check the shipped art separately.
const root = new URL('../public/images/cultivation/', import.meta.url)
const names = ['abode','abode-small','furnace','outfit-robe','outfit-robe-mask','outfit-fisher','outfit-fisher-mask']
const pills = ['qi','spirit','barrier','entry','guard','violet','recovery','heal','treasure']
const gear = ['bamboo-sword','linen-robe','wood-seal','tide-sword','rain-robe','tide-seal']
names.push(...pills.map(id => 'pill-' + id), ...gear.map(id => 'gear-' + id))
for (let grade = 0; grade < 4; grade++) names.push('grade-' + grade)
for (let guild = 0; guild < 3; guild++) names.push('guild-' + guild)
for (let region = 0; region < 9; region++) {
  names.push('map-' + region, 'seed-' + region, 'flower-' + region)
  for (const type of ['normal','elite']) names.push('monster-' + region + '-' + type)
  for (const route of ['foot','pet','cart']) names.push('page-' + region + '-' + route)
}
const files = new Set(await readdir(root))
for (const name of names) {
  const file = name + '.webp'
  assert.ok(files.has(file), '缺少修仙素材 ' + file)
  const bytes = await readFile(new URL(file, root))
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', file)
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', file)
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, '文件被截断 ' + file)
}
console.log('修仙正式素材可读，共 ' + names.length + ' 个 WebP 文件')
