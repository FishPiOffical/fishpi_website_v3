import { townImageUrls } from '@/utils/townImageUrls'
import { cultivationImageUrls } from '@/utils/cultivationImages'
import { parkingImageUrls } from '@/utils/parkingImageUrls'
import { gameScene } from '@/utils/parkGameArt'
import { petAnimationActions, petAnimationClip, petPortrait } from '@/components/pets/animations'
import { petSpeciesChoices } from '@/components/pets/species'

// 只有项目内同一张原画才可兜底，不从接口、头像或任意外链推算文件路径。
function originals() {
  const paths = new Map<string, string>()
  for (const [file, url] of Object.entries(townImageUrls)) {
    paths.set(url, file === 'town/logo.png' ? '/logo.png' : '/images/' + file)
  }
  for (const [file, url] of Object.entries(cultivationImageUrls)) paths.set(url, '/images/cultivation/' + file)
  for (const [file, url] of Object.entries(parkingImageUrls)) paths.set(url, '/images/parking/' + file)
  for (const { id } of petSpeciesChoices) {
    const portrait = petPortrait(id)
    if (portrait) paths.set(portrait, '/images/pets/' + id + '.webp')
    for (const action of petAnimationActions) {
      const clip = petAnimationClip(id, action)
      if (clip) paths.set(clip.poster, '/images/pets/animations/' + id + '-v1/' + action + '.webp')
    }
  }
  for (const name of ['yard', 'rain', 'boat', 'chime', 'frame'] as const) {
    paths.set(gameScene(name), '/images/pets/courtyard/' + name + '.webp')
  }
  for (const name of ['stall', 'clear-cup', 'pepper-skewer', 'kelp-pot'] as const) {
    const file = name === 'clear-cup' ? 'clear-cup-fishpi' : name
    paths.set(gameScene(name), '/images/partners/night-market/' + file + '.webp')
  }
  return paths
}
let paths: Map<string, string> | undefined
export function recoverTownImage(event: Event) {
  const img = event.target
  if (!(img instanceof HTMLImageElement) || !img.src || img.getAttribute('src')?.startsWith('/images/')) return
  // 车漆动图先由 ParkingCarImage 切换到同款静态图。
  if (img.parentElement instanceof HTMLPictureElement && img.currentSrc !== img.src) return
  const src = (paths ??= originals()).get(img.currentSrc || img.src)
  if (!src) return
  img.removeAttribute('srcset')
  img.src = src
}
