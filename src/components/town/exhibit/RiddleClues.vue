<script setup lang="ts">
import { computed } from 'vue'
import { clues, curios, type Puzzle } from './riddle'

const props = defineProps<{ puzzle: Puzzle; hints?: boolean }>()
const puzzleClues = computed(() => clues(props.puzzle))
</script>

<template>
  <div class="riddle-clues">
    <ul>
      <li v-for="(id, i) in puzzleClues.items" :key="id">
        <b>{{ puzzleClues.letters[i] }}</b>
        <span>{{ curios[id].line }}<small v-if="hints">{{ curios[id].hint }}</small></span>
      </li>
    </ul>
    <p>{{ puzzleClues.rule }}</p>
  </div>
</template>
