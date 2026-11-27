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

// Exercise the same palette and depth compositor used by the wardrobe and the map.
const { moduleFrom } = await import('./helpers/cultivation-ui-fixture.mjs')
const source = name => new URL('../src/components/cultivation/' + name, import.meta.url).pathname
const lookModule = await moduleFrom(source('paperDoll.ts'))
const { avatarColors, avatarDirections, avatarParts, paintAvatarRow } = await import(await moduleFrom(source('qAvatar.ts'), {
  './paperDoll': lookModule,
}))
const palette = JSON.parse(await readFile(new URL('q-doll/palette.json', root), 'utf8'))
const artNames = new Set()
for (const shape of ['oval', 'square']) for (const eyes of ['calm', 'keen']) for (const hair of ['knot', 'short', 'silver']) {
  for (const robe of [false, true]) {
    for (const part of avatarParts({ face: { shape, eyes, hair, skin: 'wheat' }, robe, hat: true, sword: true, basket: true })) {
      artNames.add(part)
    }
  }
}
assert.equal(artNames.size, 12)
for (const name of artNames) {
  const png = await readFile(new URL('q-doll/' + name + '.png', root))
  assert.equal(png.readUInt32BE(16), 9 * 64, name)
  assert.equal(png.readUInt32BE(20), 8 * 64, name)
}
const natural = avatarColors(palette, 'wheat'), fair = avatarColors(palette, 'fair'), umber = avatarColors(palette, 'umber')
assert.notDeepEqual(fair, umber)
const dyed = avatarColors(palette, 'umber', '#aa5156')
for (let i = 0; i < natural.length; i++) {
  if (palette.dye.includes(i)) assert.notDeepEqual(dyed[i], umber[i], '布料应随已穿戴染方换色')
  else assert.deepEqual(dyed[i], umber[i], '染衣应保留皮肤与装备原色')
}
const sheetWidth = 576, sheetHeight = 512
const body = new Uint8ClampedArray(sheetWidth * sheetHeight * 4)
const item = new Uint8ClampedArray(body.length)
const colors = [[24,35,46], [143,154,165]]
for (const [row, direction] of avatarDirections.entries()) {
  for (let frame = 0; frame < 9; frame++) {
    const p = (row * 64 * sheetWidth + frame * 64) * 4
    body.set([0, 1, 3, 255], p)
    // Equal high bytes distinguish two close surfaces; directions and frames change their depth.
    item.set([1, 1, (row + frame) % 2 ? 2 : 4, 255], p)
  }
  const target = { width: sheetWidth, data: new Uint8ClampedArray(sheetWidth * 64 * 4) }
  paintAvatarRow(target, [body,item], colors, direction)
  for (let frame = 0; frame < 9; frame++) {
    const pixel = frame * 64 * 4
    assert.deepEqual([...target.data.subarray(pixel, pixel + 4)], [...colors[(row + frame) % 2], 255])
    assert.equal(target.data[pixel + 7], 0, '留白应透明')
  }
}
console.log('Q 版图层、染色、八方向站姿与步态遮挡通过')
