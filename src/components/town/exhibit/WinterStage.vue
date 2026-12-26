<script setup lang="ts">
import { computed } from 'vue'
import { imageThumbnail } from '@/utils/avatar'
import { townImage } from '@/utils/townImageUrls'
import type { Curio, ExhibitCover } from '@/api/town-catalog'
import type { Memory } from '@/api/v3-town-exhibit'
import { pic, spriteStyle, sealPic } from '../album/pages'
import { ornamentStyle, positions } from './art'
import { curios, frames } from './riddle'
import { labelFor, stops, story } from './story'

const props = defineProps<{
  cover: ExhibitCover
  title: string
  caption: string
  memory?: Memory
  items?: readonly Curio[]
  solved?: boolean
}>()
const scenery = computed(() => pic(frames[props.cover].view).src)
</script>

<template>
  <div class="winter-stage">
    <div class="winter-print">
      <img class="winter-landscape" :src="scenery" :srcset="`${imageThumbnail(scenery, 480)} 960w, ${scenery} 1536w`"
        sizes="(max-width: 940px) 100vw, 62vw" alt="" width="1536" height="1024">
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
      <img v-else-if="!items" class="winter-sparrow" :src="townImage('town/album/bird-small.webp')" alt="">
    </div>
    <ol v-if="items" class="winter-ledge" aria-label="展台上的三件摆件">
      <li v-for="(side, i) in positions" :key="side">
        <span v-if="items[i]" class="winter-object" :style="ornamentStyle(items[i]!, true)"></span>
        <span v-else class="winter-blank" aria-hidden="true">?</span>
        <span class="winter-plaque">{{ side }}<template v-if="items[i]"> · {{ curios[items[i]!].name }}</template></span>
      </li>
    </ol>
  </div>
</template>
