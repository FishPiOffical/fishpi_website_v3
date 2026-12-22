<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import type { Town } from '@/api/v3-town'
import type { CultivationPaperDoll } from '@/api/v3-cultivation'
import { paintAvatar, walkFrames } from '@/components/cultivation/qAvatar'
import type { AvatarDirection } from '@/components/cultivation/paperDoll'

const props = defineProps<{
  mountain: Town['mountain']
  direction: AvatarDirection
  stride: number
  walking: boolean
}>()

// 未入山也能逛小镇。使用免费短衫，不创建修仙存档。
const plain: CultivationPaperDoll = { robe: false, hat: false, basket: false, sword: false }
const surface = ref<HTMLCanvasElement>()
const sheets = new Map<AvatarDirection, HTMLCanvasElement>()
let current = ''

function draw() {
  const canvas = surface.value
  const context = canvas?.getContext('2d')
  if (!canvas || !context) return
  const look = props.mountain?.look ?? plain
  const dye = props.mountain?.wornDye
  const key = JSON.stringify([look, dye])
  if (key !== current) {
    current = key
    sheets.clear()
  }
  let sheet = sheets.get(props.direction)
  if (!sheet) {
    sheet = document.createElement('canvas')
    paintAvatar(sheet, look, dye, props.direction, 'map', true, 1.5)
    sheets.set(props.direction, sheet)
  }
  // 按移动距离取帧，低帧率和转向不重置脚步。每排第一格留给站姿。
  const frame = Math.floor(props.stride / 9) % walkFrames
  const half = walkFrames / 2
  const x = props.walking ? frame % half + 1 : 0
  const y = props.walking && frame >= half ? 1 : 0
  const size = sheet.height / 2
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.drawImage(sheet, x * size, y * size, size, size, 0, 0, canvas.width, canvas.height)
}

watch([() => props.mountain, () => props.direction, () => props.walking, () => Math.floor(props.stride / 9)], draw)
onMounted(draw)
</script>

<template>
  <canvas ref="surface" width="162" height="162" aria-hidden="true" />
</template>
