<script setup lang="ts">
import { computed } from 'vue'
import { recipients, senderOf, type Reply, type Letter } from '@/api/v3-town-post'
import { heirlooms } from '@/components/farm/trial'
import { guests } from '../harvest/menu'
import PetIcon from '@/components/pets/PetIcon.vue'
import { neighbors, notes } from './letters'
import PostScene from './PostScene.vue'
import PostMark from './PostMark.vue'

const props = defineProps<{ letters: Reply[]; active: boolean }>()
const index = defineModel<number>({ required: true })
defineEmits<{ repeat: [letter: Letter]; next: []; return: [] }>()
const page = computed(() => props.letters[index.value])
const driver = computed(() => props.letters.filter(l => l.car).length)
const name = (letter: Letter) => heirlooms[neighbors[recipients[letter]]].guest
</script>

<template>
  <div class="post-stage">
    <PostScene v-if="page" :recipient="recipients[page.letter]" :caption="name(page.letter)" />
    <PostScene v-else sender="post" caption="小邮差" />
    <div class="post-sheet">
      <div class="town-row">
        <h2>回信册</h2><small>步行 {{ letters.length - driver }}/9　驿车 {{ driver }}/9</small>
      </div>
      <template v-if="page">
        <div class="post-letter" aria-live="polite">
          <div class="town-row">
            <span class="town-kicker">{{ notes[page.letter].title }} · {{ page.car ? '驿车绕行' : '石桥步行' }}</span>
            <PostMark :name="page.car ? 'car' : 'bridge'" />
          </div>
          <h3>{{ name(page.letter) }}的回信</h3>
          <p>{{ page.car ? notes[page.letter].car : notes[page.letter].foot }}</p>
          <div class="town-row"><small>托信人　{{ guests[senderOf(page.letter)].name }}</small><small>{{ page.day }}</small></div>
        </div>
        <div class="town-row post-pages">
          <button type="button" class="town-secondary" aria-label="上一封" :disabled="index === 0" @click="index--">
            <PetIcon name="chevron" /><span>上一封</span>
          </button>
          <select v-model="index" aria-label="翻到回信" class="post-index">
            <option v-for="(item, i) in letters" :key="item.letter + item.car" :value="i">
              {{ notes[item.letter].title }} · {{ item.car ? '驿车' : '步行' }}
            </option>
          </select>
          <button type="button" class="town-secondary" aria-label="下一封" :disabled="index === letters.length - 1" @click="index++">
            <span>下一封</span><PetIcon name="chevron" />
          </button>
        </div>
        <small v-if="letters.length === 18">两岸的 18 封回信都收齐了。重走同一条路，只留最近的一次。</small>
        <small v-else>回信只有你能看见。同一封信走同一条路，只留最近的一次。</small>
      </template>
      <p v-else class="post-quote">信箱还空着。替街坊把口信送过河，收信人会给你写一封回信。</p>
      <button v-if="active" type="button" class="town-cta" @click="$emit('return')">接着送信</button>
      <template v-else>
        <button type="button" class="town-cta" @click="$emit('next')">
          {{ letters.length === 18 ? '回去选口信' : page ? '再接一封' : '去接信' }}
        </button>
        <button v-if="page" type="button" class="town-link" @click="$emit('repeat', page.letter)">重选这封信的邮路</button>
      </template>
    </div>
  </div>
</template>
