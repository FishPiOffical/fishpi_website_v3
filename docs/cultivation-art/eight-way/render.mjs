// Offline study. The upstream renderer is loaded from a separate, pinned checkout.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createContext, runInContext } from 'node:vm'

const [source, rawOutput, ...pieces] = process.argv.slice(2)
const allowed = new Set(['hat', 'creel', 'rod'])
if (!source || !rawOutput || pieces.some(piece => !allowed.has(piece))) {
  throw new Error('Usage: node render.mjs SPRITE_STUDIO_CHECKOUT OUTPUT.rgba [hat] [creel] [rod]')
}
const pinned = '8184a8d8eb8d8112223f9aac9c3dea2a76096a55'
if (execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim() !== pinned) {
  throw new Error('Check out Sprite Studio revision ' + pinned)
}
const context = createContext({ window: {} })
for (const name of ['core', 'model', 'pose', 'build', 'render']) {
  const filename = join(resolve(source), 'js', name + '.js')
  runInContext(readFileSync(filename, 'utf8'), context, { filename })
}
const ss = context.window.SS
const cfg = ss.mergeCharacter({
  name: 'river-angler', skin: '#c99570', body: { build: 1.05, head: 1.05 },
  hair: { style: 'ponytail', color: '#373736' },
  top: { type: 'longsleeve', color: '#48857a', accent: '#d9cfac' },
  bottom: { type: 'jeans', color: '#484e50' }, shoes: { type: 'boots', color: '#5c5040' },
  hat: { type: 'none', color: '#be9553' }, extras: { beltColor: '#78523d', packColor: '#a16e3f' },
  style: { outline: 'selout', tilt: 0.19, palette: 'free', ink: '#2d3435' },
})
const proportions = ss.proportions(cfg)
const materials = ss.buildMaterials(cfg)
function pigment(name, hex, layer) {
  const index = materials.list.length
  materials.list.push({ name, base: hex, ramp: ss.makeRamp(hex), layer })
  return index
}
const tones = { ...materials.index, bamboo: pigment('bamboo', '#827348', 'weapon'),
  fish: pigment('fish', '#70a39a', 'acc'), red: pigment('red', '#ae5043', 'weapon') }

// Pieces live in the frame of a joint. World rotation and occlusion are the renderer's job.
function appendGear(build, joints) {
  function at(origin, rotation) {
    const point = offset => ss.v3.add(origin, ss.m3.v(rotation, offset))
    return {
      oval(id, xyz, radii, mat, extra = {}) {
        build.prims.push({ type: 0, c: point(xyz), R: rotation, r: radii, mat, obj: id, ...extra })
      },
      stem(id, start, end, r1, r2, mat) {
        build.prims.push({ type: 1, a: point(start), b: point(end), ra: r1, rb: r2, sx: 1, sz: 1, mat, obj: id })
      },
    }
  }
  const chest = at(joints.waist, joints.Rc)
  const hips = at(joints.pelvis, joints.Rp)
  // Split the hem above the knees so the existing walking legs remain visible.
  hips.oval('tunic', [0,-3.7,0], [7.6,9.1,5.1], tones.top, {
    clip: ([u,v,w]) => v > -5.7 + Math.max(0, 2.1 - Math.abs(u)) * (w > 0 ? 1.1 : 0),
    matFn: ([u,v,w]) => w > 0 && v < -2 && u > 1.1 && u < 2.1 ? tones.topAcc : tones.top,
  })
  if (!pieces.includes('hat')) {
    const head = at(joints.head, joints.Rh)
    head.oval('topknot', [0,4.8,-1.1], [2.5,2.4,2.4], tones.hair)
    head.oval('ribbon', [0,4.1,-1.1], [2.6,0.65,2.4], tones.topAcc)
  }
  // A cloth sash and crossed collar give the everyday tunic a distinct silhouette.
  chest.oval('sash', [0, -0.2, 0.2], [6.15, 1.35, 4.65], tones.belt)
  chest.stem('lapel', [-2.8, 12.6, 2.5], [1, 7.6, 4.8], 0.65, 0.75, tones.topAcc)
  chest.stem('lapel', [1, 7.6, 4.8], [3.4, 4.1, 3.9], 0.75, 0.65, tones.topAcc)
  if (pieces.includes('hat')) {
    const head = at(joints.head, joints.Rh)
    // Overlapping straw rings taper towards the crown of the conical hat.
    for (let ring = 0; ring < 7; ring++) {
      const radius = 11.2 - 1.55 * ring
      head.oval('hat', [0, 2.7 + 0.88 * ring, 0.25], [radius, 0.93, radius * 0.94], tones.hat)
    }
    head.oval('cap-tie', [0, 8.2, 0.25], [1.7, 0.85, 1.7], tones.strap)
  }
  if (pieces.includes('creel')) {
    chest.stem('sling', [-3.5, 12.1, -1.6], [-3.7, 10.8, 3.7], 0.68, 0.7, tones.strap)
    chest.stem('sling', [-3.7, 10.8, 3.7], [4, 1.0, 4.0], 0.7, 0.75, tones.strap)
    chest.stem('sling', [4, 1.0, 4.0], [7.3, -1.0, -4.8], 0.75, 0.8, tones.strap)
    chest.stem('sling', [-3.5, 12.1, -1.6], [6.4, 0, -6.5], 0.7, 0.8, tones.strap)
    const [x,y,z] = [6.2, -2.7, -5.0]
    chest.oval('creel', [x,y,z], [4.05,5.0,3.6], tones.pack, {
      matFn: ([u,v,w]) => (Math.floor((v+6)*0.8) + Math.floor((u+w)*0.55)) % 3 === 0 ? tones.hat : tones.pack,
    })
    chest.oval('rim', [x,y+3.6,z], [3.65,0.85,3.1], tones.hat)
    chest.oval('opening', [x,y+4.15,z], [2.65,0.5,2.2], tones.strap)
    chest.stem('fishtail', [x-0.4,y+3.8,z], [x+1.15,y+6.7,z-0.5], 1.05,0.85,tones.fish)
    chest.stem('fishtail', [x+1.15,y+6.7,z-0.5], [x+3.0,y+8.3,z-0.7], 0.85,0.46,tones.fish)
    chest.stem('fishtail', [x+1.15,y+6.7,z-0.5], [x+0.9,y+8.8,z-1.0], 0.85,0.46,tones.fish)
  }
  if (pieces.includes('rod')) {
    const hand = at(joints.handR, joints.RwR)
    hand.stem('handle', [0,-1.3,-2], [0,1.7,2.8], 0.95,0.9,tones.grip)
    hand.stem('bamboo', [0,1.7,2.8], [-1,6.2,10.0], 0.82,0.70,tones.bamboo)
    hand.stem('bamboo', [-1,6.2,10.0], [-1.8,9.8,16.0], 0.70,0.62,tones.bamboo)
    hand.stem('bamboo', [-1.8,9.8,16.0], [-2.5,12.1,21.0], 0.62,0.5,tones.bamboo)
    hand.stem('line', [-2.5,12.1,21.0], [-2.5,8.4,21.4], 0.43,0.43,tones.topAcc)
    hand.oval('float', [-2.5,8.0,21.4], [0.85,1.2,0.85], tones.red)
  }
}

const angles = [0,45,90,135,180,-135,-90,-45] // S, SE, E, NE, N, NW, W, SW
const walk = ss.animFrames('walk', cfg, proportions, { stride: 10.5, swing: 17, ms: 120 })
const output = []
for (const yaw of angles) {
  for (const {pose} of walk.frames) {
    const joints = ss.solve(proportions, pose)
    const build = ss.buildCharacter(cfg, proportions, materials, joints, pose)
    appendGear(build, joints)
    const frame = ss.renderFrame(ss.toCamera(build, yaw), materials, {
      W:64, H:96, cx:32, ground:83, tilt:cfg.style.tilt, ss:3, outline:cfg.style.outline,
    })
    output.push(Buffer.from(frame.rgba))
  }
}
writeFileSync(rawOutput, Buffer.concat(output))
