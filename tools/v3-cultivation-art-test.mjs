import assert from 'node:assert/strict'
import { cultivationImage } from '../src/utils/cultivationImages.ts'
import { readFile } from 'node:fs/promises'

// The browser suites deliberately tolerate missing images. Check the shipped art separately.
const root = new URL('../public/images/cultivation/', import.meta.url)
const names = ['wardrobe-pavilion','abode','abode-small','furnace','forge-hearth','garden-bed','trial-sky','spirit-array','outfit-robe','outfit-robe-mask','outfit-bamboo-traveler','outfit-bamboo-traveler-mask']
names.push('station-supplies')
const pills = ['qi','spirit','barrier','entry','guard','violet','recovery','heal','treasure','mend','ward','forage']
const gear = ['bamboo-sword','linen-robe','wood-seal','tide-sword','rain-robe','tide-seal','mist-bell','bamboo-crown','stone-crown','vine-bracer','scale-bracer','cloud-boots','rock-boots']
names.push(...pills.map(id => 'pill-' + id), ...gear.map(id => 'gear-' + id))
names.push('materials/stones', 'materials/food', 'materials/legacy', 'materials/dew', 'materials/grit', 'materials/marrow')
for (let grade = 0; grade < 4; grade++) names.push('grade-' + grade, 'materials/catalyst-' + grade)
for (let guild = 0; guild < 3; guild++) names.push('guild-' + guild)
for (let region = 0; region < 9; region++) {
  names.push('map-' + region, 'seed-' + region, 'flower-' + region, 'materials/herb-' + region, 'materials/beast-' + region)
  for (const path of ['footprints', 'scent']) names.push(`encounter-${region}-${path}`, `encounter-${region}-${path}-thumb`)
  for (const type of ['normal','elite']) names.push('monster-' + region + '-' + type)
  for (const route of ['foot','pet','cart']) names.push('page-' + region + '-' + route)
}
async function checkWebp(file) {
  const bytes = await readFile(file)
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', file.pathname)
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', file.pathname)
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, '文件被截断 ' + file.pathname)
}
for (const name of names) {
  const file = name + '.webp'
  assert.match(cultivationImage(file), /^https:\/\/file\.fishpi\.cn\//, file)
  await checkWebp(new URL(file, root))
}
console.log('修仙正式素材可读，共 ' + names.length + ' 个 WebP 文件')

const plates = new URL('../src/assets/cultivation-portraits/', import.meta.url)
for (const variant of ['m', 'f']) {
  for (const outfit of ['robe', 'training', 'fisher', 'bamboo']) {
    for (const pose of ['layers', 'seated']) {
      const body = pose + '/' + variant + '-' + outfit
      await checkWebp(new URL(body + '.webp', plates))
      await checkWebp(new URL(body + '-dye.webp', plates))
      if (pose === 'seated' || outfit === 'fisher' || outfit === 'bamboo') {
        await checkWebp(new URL(body + '-skin.webp', plates))
      }
    }
  }
}
console.log('四套男女款的站姿、坐姿及配色图层均完整')

// Keep the archived eight-way illustration study reproducible.
const { moduleFrom, moduleUrl } = await import('./helpers/cultivation-ui-fixture.mjs')
const source = name => new URL('../src/components/cultivation/' + name, import.meta.url).pathname
const { relicArt } = await import(await moduleFrom(source('itemArt.ts')))
for (const id of gear) {
  const isRelic = ['wood-seal', 'tide-seal', 'mist-bell'].includes(id)
  assert.equal(relicArt(id)?.src, isRelic ? cultivationImage('gear-' + id + '.webp') : undefined)
}
assert.equal(relicArt('unknown-relic'), undefined)
const description = await moduleFrom(source('paperDoll.ts'))
const { defaultCultivationFace, avatarDirections } = await import(description)
const { paintAvatar, walkFrames } = await import(await moduleFrom(source('qAvatar.ts'), {
  './paperDoll': description,
  './pixelAvatarPalette': moduleUrl('export function applySpritePalette(ctx) { ctx.pixelPalette = true }'),
  './illustratedHead': moduleUrl('export const drawIllustratedHead = (ctx, ...args) => ctx.heads.push(args)'),
  './illustratedBody': moduleUrl(`
    export function drawIllustratedBody(ctx, look, dye, dir, phase, head, showHat = true) {
      ctx.bodies.push({look, dye, dir, phase, showHat}); head()
    }
    export function drawMeditatingBody(ctx, look, dye, head) {
      ctx.bodies.push({look, dye, pose: 'meditate'}); head()
    }
  `),
}))
function surface() {
  const ctx = { heads: [], bodies: [], offsets: [], save() {}, restore() {}, translate(x,y) { this.offsets.push([x,y]) }, beginPath() {}, rect() {}, clip() {}, scale() {} }
  return { width: 0, height: 0, getContext: () => ctx, ctx }
}
const { defaultHairColor, defaultIrisColor, hairPaint, irisPaint } = await import(await moduleFrom(source('faceColors.ts')))
for (const hair of ['knot', 'short', 'silver', 'twin', 'braid', 'pony', 'wave']) {
  assert.deepEqual(hairPaint(hair), hairPaint(hair, defaultHairColor(hair)))
  assert.deepEqual(hairPaint(hair, '#249bd0'), hairPaint('knot', '#249bd0'), '染过的发色应随发型保留')
}
for (const eyes of ['calm', 'keen', 'apricot', 'smile', 'peach']) {
  assert.deepEqual(irisPaint(eyes), irisPaint(eyes, defaultIrisColor(eyes)))
  assert.deepEqual(irisPaint(eyes, '#bc732e'), irisPaint('calm', '#bc732e'), '换眼形应保留瞳色')
}
const face = { shape: 'heart', skin: 'rose', hair: 'twin', eyes: 'peach', hairColor: '#249bd0', irisColor: '#bc732e' }
const look = { robe: true, hat: true, sword: true, basket: true, face }
const seated = surface()
paintAvatar(seated, look, '#aa5156', 'nw', 'large', true, 2, 'meditate')
assert.equal(seated.width, seated.height, '打坐只画一帧')
assert.deepEqual(seated.ctx.bodies, [{look, dye: '#aa5156', pose: 'meditate'}])
assert.deepEqual(seated.ctx.heads, [[face, 's', true, true]], '打坐时沿用自己的脸和斗笠，正面闭目')
for (const dir of avatarDirections) {
  const map = surface()
  paintAvatar(map, look, '#aa5156', dir, 'map', true, 3)
  const { heads, bodies } = map.ctx
  const cell = map.height / 2
  assert.equal(map.width, cell * (walkFrames / 2 + 1))
  assert.deepEqual(map.ctx.offsets, [[0,0], ...[0,1].flatMap(row =>
    Array.from({length: walkFrames / 2}, (_, step) => [(step + 1) * cell, row * cell]))])
  assert.equal(bodies.length, walkFrames + 1)
  assert.equal(bodies[0].phase, null, '每个朝向都保留静止帧')
  assert.equal(new Set(bodies.slice(1).map(p => p.phase)).size, walkFrames)
  assert.ok(bodies.every(p => p.look === look && p.dir === dir && p.dye === '#aa5156'))
  assert.ok(heads.every(([saved, angle, hat]) => saved === face && angle === dir && hat === true))
}
for (const size of ['portrait', 'swatch']) {
  const closeup = surface()
  paintAvatar(closeup, look, undefined, 'nw', size, true, 2)
  assert.deepEqual(closeup.ctx.heads, [[face, 's', false]], '细看和选项均显示同一人物的正面素颜')
  assert.deepEqual(closeup.ctx.bodies, size === 'swatch' ? [] : [{ look, dye:undefined, dir:'s', phase:null, showHat:false }],
    '主镜保留衣领，近景和选项均不让帽檐遮脸')
  assert.equal(closeup.width, closeup.height)
}
for (const [focus, expectedHeight, origin] of [['shape', 112, [-68, -26]], ['eyes', 56, [-89, -70]]]) {
  const sample = surface()
  paintAvatar(sample, look, undefined, 's', 'swatch', false, 2, 'standing', focus)
  assert.deepEqual([sample.width, sample.height], [112, expectedHeight])
  assert.deepEqual(sample.ctx.offsets.at(-1), origin)
  assert.deepEqual(sample.ctx.heads, [[face, 's', false]], '部位特写保留同一张脸和自选色')
}
const legacy = surface()
paintAvatar(legacy, { robe: true, hat: false, sword: false, basket: false }, undefined, 's', 'large', true, 3)
assert.deepEqual(legacy.ctx.heads[0], [defaultCultivationFace, 's', false])
assert.ok(legacy.width < 4096 && legacy.height < 4096, '高分屏步态仍在纹理预算内')
assert.ok(legacy.height / 2 >= 560, '大试衣镜的试走保留接近两倍屏幕密度')
assert.equal(legacy.ctx.pixelPalette, undefined)
const { applySpritePalette } = await import(await moduleFrom(source('pixelAvatarPalette.ts')))
function spriteSample(iris) {
  const data = new Uint8ClampedArray([98, 112, 115, 255, ...iris, 255, 60, 64, 77, 45])
  const image = { data }
  applySpritePalette({ canvas: { width: 3, height: 1 }, getImageData: () => image, putImageData: () => {} })
  return data
}
const greenEyes = spriteSample([67, 135, 118])
const blueEyes = spriteSample([70, 123, 176])
assert.deepEqual(greenEyes.slice(0, 4), blueEyes.slice(0, 4), '改瞳色不应带偏同画布上的衣服')
assert.notDeepEqual(greenEyes.slice(4, 7), blueEyes.slice(4, 7))
assert.equal(greenEyes[11], 0, '去除轮廓外半透明杂色')
for (const grid of [48, 64]) {
  const sprite = surface()
  paintAvatar(sprite, look, '#aa5156', 'nw', 'large', true, 3, 'standing', 'head', grid)
  assert.deepEqual([sprite.width, sprite.height], [(walkFrames / 2 + 1) * grid, 2 * grid])
  assert.equal(sprite.ctx.pixelPalette, true)
  assert.equal(sprite.ctx.bodies.length, walkFrames + 1)
  assert.ok(sprite.ctx.heads.every(([features, dir, hat, closed, pixelArt]) =>
    features === face && dir === 'nw' && hat && !closed && pixelArt))
}
console.log('插画造型、面容特写、八个方向及高分屏步态通过')
