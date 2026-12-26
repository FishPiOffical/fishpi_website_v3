<script setup lang="ts">
import type { Curio, ExhibitCover } from '@/api/town-catalog'
import type { Memory } from '@/api/v3-town-exhibit'
import { pic, spriteStyle, sealPic } from '../album/pages'
import { ornaments, positions } from './art'
import { curios, frames } from './riddle'
import { labelFor, stops, story } from './story'

defineProps<{
  cover: ExhibitCover
  title: string
  caption: string
  memory?: Memory
  items?: readonly Curio[]
  solved?: boolean
}>()
</script>

<template>
  <div class="winter-stage">
    <div class="winter-print">
      <img class="winter-landscape" :src="pic(frames[cover].view).src" alt="" width="1200" height="800">
      <div class="winter-name">
        <span>{{ caption }}</span>
        <h1>{{ title }}</h1>
      </div>
      <div v-if="solved" class="winter-mark">解谜<br>留念</div>
      <div v-if="memory" class="winter-ticket">
        <span class="winter-object" :style="spriteStyle(sealPic({ stop: memory.stop, day: memory.day ?? '' }))"></span>
        <div>
          <strong>{{ labelFor(memory) }}</strong>
          <small>{{ story(memory.piece).season }} · {{ memory.piece.startsWith('stamp-') ? memory.day : stops[memory.stop] }}</small>
        </div>
      </div>
      <img v-else-if="!items" class="winter-sparrow" src="/images/town/album/bird-small.webp" alt="">
    </div>
    <ol v-if="items" class="winter-ledge" aria-label="展台上的三件摆件">
      <li v-for="(side, i) in positions" :key="side">
        <span v-if="items[i]" class="winter-object" :style="spriteStyle(ornaments[items[i]!])"></span>
        <span v-else class="winter-blank" aria-hidden="true">?</span>
        <span class="winter-plaque">{{ side }}<template v-if="items[i]"> · {{ curios[items[i]!].name }}</template></span>
      </li>
    </ol>
  </div>
</template>
